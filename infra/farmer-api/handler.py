"""Mkulima farmer staging API.

Stores SELF_REPORTED farmer evidence in DynamoDB. Does not write scores or
canonical underwriting state. Optional staff-auth proxy to the core API.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import os
import re
import secrets
import time
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any

import boto3
from boto3.dynamodb.conditions import Key

from ask_context import build_packet, classify_risk, high_risk_answer
from ask_llm import provider_info, rewrite_answer
from ask_orchestrator import run_ask
from insight_generator import generate_insights
from ask_orchestrator.actions import build_confirmation_records
from ask_orchestrator.ops import enqueue_review, evaluation_catalog, prompt_version_info
from farmer_views import handle_view_routes
from knowledge import search_knowledge
from agricultural_intelligence import build_intelligence_context
try:
    from evidence_extractor import extract_evidence as _extract_evidence
    _HAS_EVIDENCE_EXTRACTOR = True
except ImportError:
    _HAS_EVIDENCE_EXTRACTOR = False
try:
    from geometry_versioning import submit_geometry as _submit_geometry
    from eo_readiness import compute_eo_readiness as _compute_eo_readiness
    _HAS_GEO_VERSIONING = True
except ImportError:
    _HAS_GEO_VERSIONING = False
from market_intelligence import nearby_intelligence, market_registry
from pipeline_bridge import (
    ConflictError,
    check_idempotency,
    dispatch_outbox_item,
    enrich_farm_geo,
    enqueue_outbox,
    finalize_evidence_upload,
    handle_sqs_batch,
    land_raw_evidence,
    parse_submission_request,
    presign_evidence_upload,
    quarantine_submission,
    record_idempotency,
    validate_staging_qc,
)
from places_intelligence import find_duplicate, nearby_places
from weather_api import handle_weather_routes

TABLE_NAME = os.environ["TABLE_NAME"]
JWT_SECRET = os.environ["JWT_SECRET"]
GOOGLE_CLIENT_ID = os.environ.get("GOOGLE_CLIENT_ID", "")
TEST_OTP = os.environ.get("TEST_OTP", "")
ALLOW_TEST_OTP = os.environ.get("ALLOW_TEST_OTP", "0") == "1"
TEST_OTP_PHONES = {
    p.strip()
    for p in os.environ.get("TEST_OTP_PHONES", "").split(",")
    if p.strip()
}
ACCESS_TOKEN_TTL_SECS = int(os.environ.get("ACCESS_TOKEN_TTL_SECS", "3600"))
REFRESH_TOKEN_TTL_SECS = int(os.environ.get("REFRESH_TOKEN_TTL_SECS", str(60 * 60 * 24 * 30)))
CORE_API_URL = os.environ.get("CORE_API_URL", "").rstrip("/")
CONSENT_REF = "farmer-app-consent-v1"

dynamodb = boto3.resource("dynamodb")
table = dynamodb.Table(TABLE_NAME)
_sns = None


def _sns_client():
    global _sns
    if _sns is None:
        _sns = boto3.client("sns")
    return _sns

CORS = {
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "authorization,content-type,idempotency-key,x-request-id",
    "access-control-allow-methods": "GET,POST,OPTIONS",
}


def handler(event, _context):
    if isinstance(event, dict) and "Records" in event:
        return handle_sqs_batch(table, event)
    method = (event.get("requestContext") or {}).get("http", {}).get("method") or event.get("httpMethod") or "GET"
    path = event.get("rawPath") or event.get("path") or "/"
    if method == "OPTIONS":
        return respond(200, {"ok": True})
    try:
        return route(method.upper(), path, event)
    except AuthError as exc:
        return respond(exc.status, {"detail": exc.detail})
    except ConflictError as exc:
        return respond(409, {"status": "CONFLICT", "detail": exc.detail, **exc.existing})
    except ValueError as exc:
        return respond(400, {"detail": str(exc)})
    except Exception as exc:
        print(f"HANDLER_ERR {type(exc).__name__} {exc}")
        return respond(500, {"detail": "FARMER_API_ERROR"})


def route(method: str, path: str, event: dict[str, Any]):
    if path in ("/health", "/health/live", "/health/ready") and method == "GET":
        return respond(200, {"status": "healthy", "service": "farmer-api", "mode": "staging"})

    if path == "/api/v1/farmer/auth/otp/request" and method == "POST":
        return request_otp(body(event))
    if path == "/api/v1/farmer/auth/otp/verify" and method == "POST":
        return verify_otp(body(event))
    if path == "/api/v1/farmer/auth/google" and method == "POST":
        return google_sign_in(body(event))
    if path == "/api/v1/farmer/auth/token/refresh" and method == "POST":
        return refresh_access_token(body(event))

    if path == "/api/v1/farmer/ask-mkulima/health" and method == "GET":
        return respond(200, provider_info())
    if path == "/api/v1/farmer/ask-mkulima/context" and method == "GET":
        farmer = require_farmer(event)
        params = event.get("queryStringParameters") or {}
        return respond(200, build_packet(farmer, str(params.get("q") or params.get("question") or "")))
    if path == "/api/v1/farmer/ask-mkulima/knowledge" and method == "GET":
        farmer = require_farmer(event)
        params = event.get("queryStringParameters") or {}
        return respond(200, {
            "msid": farmer.get("msid"),
            "hits": search_knowledge(str(params.get("q") or ""), str(params.get("sector") or "") or None),
        })

    if path.startswith("/api/v1/auth/") and CORE_API_URL:
        return proxy_core(method, path, event)

    # Weather EWS routes may be farmer-auth or ops; resolve farmer when bearer present.
    farmer = None
    if path.startswith("/api/v1/farmer/") or path.startswith("/api/v1/weather-alerts") or path.startswith("/api/v1/impact-reports") or path.startswith("/api/v1/ask/"):
        farmer = require_farmer(event)
    elif path.startswith("/api/v1/ops/weather/") or path.startswith("/api/v1/ops/ask/"):
        # Staging: ops can run with farmer token or open health/version when WEATHER_OPS_OPEN=1
        if os.environ.get("WEATHER_OPS_OPEN") == "1" and method == "GET":
            farmer = None
        else:
            try:
                farmer = require_farmer(event)
            except AuthError:
                if method == "GET" and (path.endswith("/health") or path.endswith("/version") or path.endswith("/evaluation")):
                    farmer = None
                else:
                    raise

    weather_response = handle_weather_routes(
        method=method,
        path=path,
        event=event,
        farmer=farmer,
        table=table,
        body=body(event) if method in ("POST", "PUT", "PATCH") else {},
        respond=respond,
        items=items,
    )
    if weather_response is not None:
        return weather_response

    if farmer is None and path.startswith("/api/v1/farmer/"):
        farmer = require_farmer(event)

    if path == "/api/v1/farmer/submissions" and method == "POST":
        return submit_event(farmer, event)
    if path == "/api/v1/farmer/evidence/upload-authorize" and method == "POST":
        return respond(200, presign_evidence_upload(farmer["msid"], body(event)))
    if path == "/api/v1/farmer/evidence/finalize" and method == "POST":
        return respond(200, finalize_evidence_upload(table, farmer["msid"], body(event)))

    if farmer is not None:
        view_response = handle_view_routes(
            method=method,
            path=path,
            farmer=farmer,
            table=table,
            body=body(event) if method in ("POST", "PUT", "PATCH") else {},
            respond=respond,
            items=items,
            save_profile=save_profile,
        )
        if view_response is not None:
            return view_response
    if path == "/api/v1/farmer/ask-mkulima" and method == "POST":
        return ask_mkulima(farmer, body(event))
    if path == "/api/v1/ask/sessions" and method == "POST":
        return ask_create_session(farmer, body(event))
    if path.startswith("/api/v1/ask/sessions/") and method == "GET":
        return ask_get_session(farmer, path.rsplit("/", 1)[-1])
    if path == "/api/v1/ask/messages" and method == "POST":
        return ask_mkulima(farmer, body(event))
    if path.startswith("/api/v1/ask/messages/") and path.endswith("/feedback") and method == "POST":
        return ask_feedback(farmer, path.split("/")[-2], body(event))
    if path.startswith("/api/v1/ask/actions/") and path.endswith("/confirm") and method == "POST":
        return ask_confirm_action(farmer, path.split("/")[-2], body(event))
    if path == "/api/v1/ask/escalations" and method == "POST":
        return ask_escalation(farmer, body(event))
    if path == "/api/v1/ask/attachments" and method == "POST":
        return ask_attachment(farmer, body(event))
    if path == "/api/v1/ops/ask/version" and method == "GET":
        return respond(200, prompt_version_info())
    if path == "/api/v1/ops/ask/evaluation" and method == "GET":
        return respond(200, evaluation_catalog())
    if path == "/api/v1/ops/ask/review" and method == "POST":
        return ask_ops_review(farmer, body(event))
    if path == "/api/v1/farmer/bootstrap" and method == "GET":
        return respond(200, bootstrap(farmer))
    if path == "/api/v1/farmer/passport" and method == "GET":
        return respond(200, farmer["profile"])
    if path == "/api/v1/farmer/farms" and method == "GET":
        return respond(200, {"farms": items(farmer["msid"], "FARM#")})
    # Geometry versioning endpoints
    if path.startswith("/api/v1/farmer/farms/") and path.endswith("/geometry/versions") and method == "GET":
        farm_id = path.split("/")[5]
        versions = items(farmer["msid"], f"GEO_VERSION#{farm_id}#")
        versions.sort(key=lambda v: v.get("submittedAt") or "", reverse=True)
        return respond(200, {"farmId": farm_id, "versions": versions})
    if path.startswith("/api/v1/farmer/farms/") and path.endswith("/eo-readiness") and method == "GET":
        farm_id = path.split("/")[5]
        # Return EO readiness from the most recent geometry version, or compute from farm record
        versions = items(farmer["msid"], f"GEO_VERSION#{farm_id}#")
        if versions:
            versions.sort(key=lambda v: v.get("submittedAt") or "", reverse=True)
            eo = versions[0].get("eoReadiness") or {}
            return respond(200, {"farmId": farm_id, "eoReadiness": eo, "source": "geometry_version"})
        # Fall back to farm record eoReadiness field
        farm_items = items(farmer["msid"], f"FARM#{farm_id}")
        farm_rec = farm_items[0] if farm_items else None
        eo = (farm_rec or {}).get("eoReadiness") or {}
        return respond(200, {"farmId": farm_id, "eoReadiness": eo, "source": "farm_record"})
    if path == "/api/v1/farmer/enterprises" and method == "GET":
        return respond(200, {"enterprises": items(farmer["msid"], "ENTERPRISE#")})
    if path == "/api/v1/farmer/insights" and method == "GET":
        return get_or_generate_insights(farmer)
    if path == "/api/v1/farmer/records" and method == "GET":
        return respond(200, {"records": items(farmer["msid"], "RECORD#")})
    if path == "/api/v1/farmer/requests" and method == "GET":
        return respond(200, {"requests": items(farmer["msid"], "REQUEST#")})
    if path == "/api/v1/farmer/permissions" and method == "GET":
        return respond(200, {"permissions": items(farmer["msid"], "CONSENT#")})
    if path == "/api/v1/farmer/activity" and method == "GET":
        return respond(200, {"activity": items(farmer["msid"], "ACTIVITY#")})
    if path == "/api/v1/farmer/financing" and method == "GET":
        return respond(200, {"financing": items(farmer["msid"], "FINANCING#")})
    if path == "/api/v1/farmer/market-intelligence/nearby" and method == "GET":
        return market_nearby(farmer, event)
    if path == "/api/v1/farmer/markets" and method == "GET":
        return market_nearby(farmer, event)
    if path == "/api/v1/farmer/market-registry" and method == "GET":
        return handle_market_registry(farmer, event)
    if path == "/api/v1/farmer/places/nearby" and method == "GET":
        return places_nearby(farmer, event)
    if path.startswith("/api/v1/farmer/places/") and method == "GET":
        return place_detail(path.rsplit("/", 1)[-1])

    # Agricultural intelligence events (canonical loop triggers)
    if path == "/api/v1/farmer/intelligence/context" and method == "GET":
        return handle_intelligence_context(farmer, event)
    if path == "/api/v1/farmer/intelligence/events" and method == "POST":
        return handle_intelligence_event(farmer, body(event))

    # Verification — visit request and status
    if path == "/api/v1/farmer/verification/request" and method == "POST":
        return handle_verification_request(farmer, body(event))
    if path == "/api/v1/farmer/verification/status" and method == "GET":
        return handle_verification_status(farmer)

    if path.startswith("/api/v1/farmer/"):
        return respond(404, {"detail": "Not Found"})
    return respond(404, {"detail": "Not Found"})


INSIGHT_MAX_AGE_SECS = 86400  # 24 hours — regenerate insights once per day


def get_or_generate_insights(farmer: dict[str, Any]):
    msid = farmer["msid"]
    existing = items(msid, "INSIGHT#")
    # Return cached insights if any are still fresh
    cutoff = datetime.fromtimestamp(time.time() - INSIGHT_MAX_AGE_SECS, tz=timezone.utc).isoformat()
    fresh = [i for i in existing if str(i.get("updatedAt") or "") >= cutoff]
    if fresh:
        return respond(200, {"insights": fresh})

    farms = items(msid, "FARM#")
    enterprises = items(msid, "ENTERPRISE#")
    records = items(msid, "RECORD#")
    activity = items(msid, "ACTIVITY#")
    # Weather may be stored by the weather EWS module; best-effort
    weather_rows = items(msid, "WEATHER#")
    weather = weather_rows[0] if weather_rows else None

    markets_list: list[dict[str, Any]] = []
    farm_with_coords = next((f for f in farms if f.get("latitude") is not None and f.get("longitude") is not None), None)
    if farm_with_coords:
        try:
            mkt = nearby_intelligence(
                float(farm_with_coords["latitude"]),
                float(farm_with_coords["longitude"]),
                cache_get=read_market_cache,
                cache_put=write_market_cache,
            )
            markets_list = list(mkt.get("produce") or mkt.get("nearby") or [])
        except Exception as exc:
            print(f"INSIGHT_MARKETS_ERR {type(exc).__name__} {exc}")

    generated = generate_insights(
        farmer=farmer,
        farms=farms,
        enterprises=enterprises,
        records=records,
        activity=activity,
        weather=weather,
        markets=markets_list,
    )

    if generated:
        # Remove stale insights then persist the new ones
        for old in existing:
            old_id = old.get("id") or ""
            if old_id:
                try:
                    table.delete_item(Key={"pk": f"FARMER#{msid}", "sk": f"INSIGHT#{old_id}"})
                except Exception:
                    pass
        for insight in generated:
            put_child(msid, f"INSIGHT#{insight['id']}", insight)
        return respond(200, {"insights": generated})

    # Bedrock unavailable or no model configured — return stale cache as-is
    return respond(200, {"insights": existing})


def market_nearby(farmer: dict[str, Any], event: dict[str, Any]):
    try:
        return _market_nearby(farmer, event)
    except Exception as exc:
        import traceback
        print(traceback.format_exc())
        return respond(500, {"detail": "FARMER_API_ERROR", "reason": str(exc)})


def _market_nearby(farmer: dict[str, Any], event: dict[str, Any]):
    params = event.get("queryStringParameters") or {}
    try:
        lat = float(params.get("lat") or params.get("latitude"))
        lng = float(params.get("lng") or params.get("longitude"))
    except (TypeError, ValueError):
        farms = items(farmer["msid"], "FARM#")
        farm = next((item for item in farms if item.get("latitude") is not None), None)
        if not farm:
            return respond(200, {
                "status": "unavailable",
                "sourceLabel": "Ministry of Agriculture (KAMIS)",
                "disclaimer": "Mark a farm place first. Market distance is from the farm, not the phone.",
                "nearby": [],
                "produce": [],
                "bestNearby": None,
            })
        lat = float(farm["latitude"])
        lng = float(farm["longitude"])
    commodity = params.get("commodity")
    try:
        radius = float(params.get("radiusKm") or 80)
    except ValueError:
        radius = 80
    payload = nearby_intelligence(
        lat,
        lng,
        commodity,
        radius,
        cache_get=read_market_cache,
        cache_put=write_market_cache,
    )
    payload["msid"] = farmer["msid"]
    return respond(200, payload)


def places_nearby(farmer: dict[str, Any], event: dict[str, Any]):
    params = event.get("queryStringParameters") or {}
    try:
        lat = float(params.get("lat") or params.get("latitude"))
        lng = float(params.get("lng") or params.get("longitude"))
    except (TypeError, ValueError):
        farms = items(farmer["msid"], "FARM#")
        farm = next((item for item in farms if item.get("latitude") is not None), None)
        if not farm:
            return respond(200, {
                "status": "unavailable",
                "sourceLabel": "Mkulima Places",
                "disclaimer": "Mark a farm place first. Distance is from the farm, not the phone.",
                "places": [],
                "recommended": [],
            })
        lat = float(farm["latitude"])
        lng = float(farm["longitude"])
    try:
        radius = float(params.get("radiusKm") or 25)
    except ValueError:
        radius = 25
    payload = nearby_places(
        lat,
        lng,
        params.get("commodity"),
        params.get("filter") or params.get("category"),
        radius,
        extras=list_registry_places(),
    )
    payload["msid"] = farmer["msid"]
    return respond(200, payload)


def place_detail(place_id: str):
    from places_intelligence import merge_places, seed_places, verification_label

    registry = merge_places(seed_places(), list_registry_places())
    place = next((item for item in registry if str(item.get("placeId")) == place_id), None)
    if not place:
        return respond(404, {"detail": "PLACE_NOT_FOUND"})
    place["verificationLabel"] = verification_label(str(place.get("verification") or "DISCOVERED"))
    return respond(200, {"place": place})


def list_registry_places() -> list[dict[str, Any]]:
    try:
        result = table.query(KeyConditionExpression=Key("pk").eq("SYSTEM#PLACE"))
    except Exception:
        return []
    return [unwrap(item) for item in result.get("Items") or []]


def read_market_cache():
    try:
        result = table.get_item(Key={"pk": "SYSTEM#MARKET", "sk": "KAMIS#SNAPSHOT"})
    except Exception:
        return None
    item = unwrap(result["Item"]) if result.get("Item") else None
    if not item:
        return None
    return {"rows": item.get("rows") or [], "at": item.get("at") or 0}


def write_market_cache(snapshot: dict[str, Any]):
    try:
        table.put_item(Item=to_item({
            "pk": "SYSTEM#MARKET",
            "sk": "KAMIS#SNAPSHOT",
            "rows": snapshot.get("rows") or [],
            "at": snapshot.get("at") or 0,
            "ingestedAt": snapshot.get("ingestedAt"),
            "source": "KAMIS",
        }))
    except Exception:
        return


def ask_mkulima(farmer: dict[str, Any], payload: dict[str, Any]):
    question = str(payload.get("question") or "").strip()
    if not question:
        raise ValueError("QUESTION_REQUIRED")
    context = payload.get("context") if isinstance(payload.get("context"), dict) else {}
    draft = payload.get("draft") if isinstance(payload.get("draft"), dict) else {}
    if not context.get("farms") and not context.get("passport") and not (isinstance(context.get("packet"), dict) and context["packet"].get("farms")):
        context = {
            **context,
            "passport": farmer["profile"],
            "farms": items(farmer["msid"], "FARM#"),
            "enterprises": items(farmer["msid"], "ENTERPRISE#"),
            "records": items(farmer["msid"], "RECORD#"),
            "activity": items(farmer["msid"], "ACTIVITY#"),
            "openRequests": items(farmer["msid"], "REQUEST#"),
            "consentSummaries": items(farmer["msid"], "CONSENT#"),
            "weather": context.get("weather") or [],
            "climate": context.get("climate") or [],
            "markets": context.get("markets") or [],
            "alerts": context.get("alerts") or [],
            "places": context.get("places") or [],
            "pendingOutboxCount": 0,
        }
    lowered = question.lower()
    # Only block questions about proprietary model internals. Loan/credit questions now get a constructive answer.
    if any(term in lowered for term in ("score formula", "approve my loan", "pre-approved", "preapproved")):
        return respond(200, ask_payload(
            "general",
            "I can talk about farming, your Passport, and records. I cannot show a score formula or promise credit approval.",
            [],
            ["How is the weather for my farm?", "What do I need for inputs on credit?"],
            [],
        ))

    history = payload.get("history") if isinstance(payload.get("history"), list) else []
    language = str(payload.get("language") or "en")
    has_attachment = bool(payload.get("attachmentId") or payload.get("hasAttachment") or payload.get("imageDataUrl"))
    image_data_url = payload.get("imageDataUrl") if isinstance(payload.get("imageDataUrl"), str) else None
    if image_data_url and not str(image_data_url).startswith("data:image/"):
        image_data_url = None

    # Cloud-grounded orchestrator: selective context → tools → Groq → safety.
    try:
        result = run_ask(
            farmer=farmer,
            question=question,
            client_context=context,
            history=history,
            language=language,
            draft_text=str(draft.get("text") or "") or None,
            has_attachment=has_attachment,
            image_data_url=image_data_url,
        )
        meta = result.get("metadata") if isinstance(result.get("metadata"), dict) else {}
        response_text = str(result.get("text") or "")
        # Lightweight evidence extraction — no extra LLM call
        if _HAS_EVIDENCE_EXTRACTOR and response_text and question:
            try:
                extracted = _extract_evidence(question, response_text)
                if extracted:
                    meta = {**meta, "extractedEvidence": extracted}
            except Exception as _ee:
                print(f"EVIDENCE_EXTRACT_ERR {type(_ee).__name__} {_ee}")
        return respond(200, {
            "text": response_text,
            "metadata": meta,
        })
    except Exception as exc:
        print(f"ASK_ORCH_FALLBACK {type(exc).__name__} {exc}")

    # Legacy fallback path if orchestrator fails hard
    if classify_risk(question) == "high":
        blocked = high_risk_answer(question)
        return respond(200, ask_payload(
            str(blocked.get("intent") or "general"),
            str(blocked.get("text") or ""),
            as_list(blocked.get("recommendations")),
            as_list(blocked.get("followUps")),
            as_list(blocked.get("sources")),
        ))
    packet = build_packet(farmer, question, context)
    built = draft if draft.get("text") else local_ask_draft(question, context)
    enterprise = first(context.get("enterprises")) or first(packet.get("enterprises")) or {}
    knowledge = search_knowledge(question, str(enterprise.get("sector") or enterprise.get("name") or "") or None)
    if isinstance(built.get("facts"), dict):
        built["facts"] = {**built["facts"], "packet": packet, "risk": packet.get("risk"), "knowledge": knowledge, "toolsUsed": list(packet.get("toolsUsed") or []) + (["search_agri_knowledge"] if knowledge else [])}
    else:
        built["facts"] = {"packet": packet, "risk": packet.get("risk"), "knowledge": knowledge}
    if knowledge:
        built["sources"] = as_list(built.get("sources")) + [{
            "label": f"{item.get('sourceOrganisation')} guidance",
            "freshness": f"Tier {item.get('authorityTier')}",
            "limitation": "Published guidance, not a farm visit.",
        } for item in knowledge if isinstance(item, dict)]
    text, llm = rewrite_answer(question, str(built.get("text") or ""), built, history, language)
    return respond(200, ask_payload(
        str(built.get("intent") or "general"),
        text,
        as_list(built.get("recommendations")),
        as_list(built.get("followUps")),
        as_list(built.get("sources")),
        provider=str(llm.get("provider") or "local"),
        model=str(llm.get("model") or "mkulima-farmer-reasoner-v3"),
    ))


def local_ask_draft(question: str, context: dict[str, Any]) -> dict[str, Any]:
    lowered = question.lower()
    weather = first(context.get("weather"))
    market = first(context.get("markets"))
    enterprise = first(context.get("enterprises"))
    passport = context.get("passport") if isinstance(context.get("passport"), dict) else None
    records = as_list(context.get("records"))
    farm = first(context.get("farms")) or {}
    place = str(farm.get("location") or (passport or {}).get("location") or "your farm place")
    farm_name = str(farm.get("name") or "your farm")
    if any(term in lowered for term in ("hello", "habari", "jambo", "how are you", "good morning", "mambo")):
        return {
            "intent": "chat",
            "text": f"Habari. I am looking at {farm_name} in {place}. Ask about weather, a nearby price, or what to update.",
            "recommendations": [],
            "followUps": ["How is the weather for my farm?", "What is the latest price near me?"],
            "sources": [],
            "facts": {"place": place, "farm": farm_name},
        }
    if any(term in lowered for term in ("where can i sell", "where to sell", "nearest market", "agrovet near", "where to buy", "collection centre", "veterinary", "vet near", "cooperative near")):
        places = as_list(context.get("places"))
        lines = []
        for item in places[:3]:
            if isinstance(item, dict):
                lines.append(f"{item.get('name')} {item.get('distanceLabel') or ''} {item.get('category') or ''}".strip())
        text = (
            f"Near {place}: " + "; ".join(lines) + ". Listed places are not verified shops unless said so."
            if lines
            else f"Near {place}, I do not have a listed shop or market for that yet. I will not invent one. You can add the place you use."
        )
        return {
            "intent": "places",
            "text": text,
            "recommendations": ["Add the market, agrovet or collection point you actually use."],
            "followUps": ["What is the latest price near me?"],
            "sources": [],
            "facts": {"place": place, "nearbyPlaces": lines},
        }
    if any(term in lowered for term in ("fertil", "mbolea", "dap", "urea", "agrovet", "mbegu", "input price")):
        nearby = ", ".join(
            f"{item.get('commodity')} {item.get('observedPrice')}"
            for item in as_list(context.get("markets"))[:3]
            if isinstance(item, dict)
        )
        return {
            "intent": "markets",
            "text": (
                f"Near {place}, KAMIS has crop prices, not fertilizer bags. I will not invent DAP or CAN."
                + (f" Nearby reported produce: {nearby}." if nearby else "")
                + " Save your agrovet receipt if you want me to remember it."
            ),
            "recommendations": ["Add the fertilizer receipt with amount and date."],
            "followUps": ["What is the latest price near me?"],
            "sources": [],
            "facts": {"place": place, "inputPriceNote": "No Ministry fertilizer bag price."},
        }
    if any(term in lowered for term in ("weather", "rain", "mvua", "hewa", "forecast")):
        if weather:
            farm = weather.get("farmName") or "Your farm"
            condition = weather.get("condition") or "the saved forecast"
            note = weather.get("fieldActivityNote") or "Check the field before you spray or harvest."
            return {
                "intent": "weather",
                "text": f"{farm}: {condition}. {note}",
                "recommendations": ["Look at the field before you act. A forecast can change."],
                "followUps": ["How is my production?"],
                "sources": [{"label": "Farm weather forecast", "freshness": str(weather.get("updatedAt") or "Saved"), "limitation": "Forecasts can change."}],
            }
        return {
            "intent": "weather",
            "text": "I do not have weather for this farm yet. Mark the farm place, then ask again.",
            "recommendations": ["Open My Farm and mark the farm place."],
            "followUps": ["How do I map my farm?"],
            "sources": [],
        }
    if any(term in lowered for term in ("market", "price", "bei", "soko", "sell")):
        board = []
        for item in as_list(context.get("markets"))[:8]:
            if isinstance(item, dict) and item.get("observedPrice"):
                board.append(f"{item.get('commodity') or 'Produce'} {item.get('observedPrice')} at {item.get('marketScope') or 'a nearby market'}")
        if board:
            meaning = (market or {}).get("interpretation") or "These are reported prices, not what your buyer must pay."
            return {
                "intent": "markets",
                "text": f"Near {place}: {'; '.join(board)}. {meaning}",
                "recommendations": ["Confirm the final price with your buyer."],
                "followUps": ["What sale should I add?"],
                "sources": [{"label": "Latest reported market prices", "freshness": str((market or {}).get("updatedAt") or "Saved"), "limitation": "A reported price is not a guaranteed offer."}],
            }
        return {
            "intent": "markets",
            "text": "I do not have a nearby market price yet. I will not invent one.",
            "recommendations": ["Add a sale when you are paid."],
            "followUps": ["How do I record a sale?"],
            "sources": [],
        }
    if any(term in lowered for term in ("production", "yield", "harvest", "maziwa", "mazao", "enterprise")):
        if enterprise:
            name = enterprise.get("name") or "Your enterprise"
            value = enterprise.get("productionValue") or "no amount yet"
            metric = enterprise.get("productionMetric") or ""
            summary = enterprise.get("summary") or "Add today’s figure if that date is old."
            return {
                "intent": "production",
                "text": f"{name} is recorded at {value} {metric}. {summary}".strip(),
                "recommendations": ["Record the latest amount, unit and date."],
                "followUps": ["What have I spent?"],
                "sources": [{"label": "Production on this phone", "freshness": "Saved", "limitation": "This is what you recorded, not an independent measurement."}],
            }
        return {
            "intent": "production",
            "text": "No production is saved yet. Add what you grow or keep, then today’s amount.",
            "recommendations": ["Add your main enterprise from Activity."],
            "followUps": ["How do I add production?"],
            "sources": [],
        }
    if passport and any(term in lowered for term in ("passport", "profile", "loan", "finance", "wasifu")):
        return {
            "intent": "passport",
            "text": f"{passport.get('readinessLabel') or 'Your farm profile is still building'}. Records are {passport.get('recordFreshness') or 'not yet current'}. This is not a loan decision.",
            "recommendations": ["Keep one recent production, sale or cost current."],
            "followUps": ["What should I do first?"],
            "sources": [{"label": "Mkulima Passport", "freshness": str(passport.get("lastUpdated") or "Saved"), "limitation": "This is not a credit decision."}],
        }
    pending = int(context.get("pendingOutboxCount") or 0)
    if any(term in lowered for term in ("sync", "offline", "pending", "mtandao")):
        text = f"{pending} update{'s' if pending != 1 else ''} are waiting on this phone." if pending else "Nothing is waiting to send from this phone."
        return {
            "intent": "sync",
            "text": text,
            "recommendations": ["Keep the original note until it sends."],
            "followUps": ["What should I do first?"],
            "sources": [],
        }
    next_action = "record the latest production or cost" if enterprise else "add a farm and a recent record"
    if records:
        next_action = "review your newest record and add anything missing"
    return {
        "intent": "next_actions",
        "text": f"A useful next step is to {next_action}. I will not invent weather, a price, or a loan.",
        "recommendations": ["Finish one small update with its date before starting another."],
        "followUps": ["How is the weather for my farm?"],
        "sources": [],
    }


def ask_create_session(farmer: dict[str, Any], payload: dict[str, Any]):
    session_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    item = {
        "id": session_id,
        "msid": farmer["msid"],
        "farmId": payload.get("farmId"),
        "language": payload.get("language") or "en",
        "createdAt": now,
        "status": "open",
    }
    table.put_item(Item={
        "pk": f"FARMER#{farmer['msid']}",
        "sk": f"ASKSESSION#{session_id}",
        "entity": "ask_session",
        "data": item,
        "updated_at": now,
    })
    return respond(200, {"session": item})


def ask_get_session(farmer: dict[str, Any], session_id: str):
    res = table.get_item(Key={"pk": f"FARMER#{farmer['msid']}", "sk": f"ASKSESSION#{session_id}"})
    item = res.get("Item")
    if not item:
        return respond(404, {"detail": "Session not found"})
    return respond(200, {"session": item.get("data")})


def ask_feedback(farmer: dict[str, Any], message_id: str, payload: dict[str, Any]):
    now = datetime.now(timezone.utc).isoformat()
    feedback = {
        "messageId": message_id,
        "rating": payload.get("rating"),
        "note": str(payload.get("note") or "")[:500],
        "msid": farmer["msid"],
        "createdAt": now,
        "reviewRequired": True,
    }
    table.put_item(Item={
        "pk": f"FARMER#{farmer['msid']}",
        "sk": f"ASKFEEDBACK#{uuid.uuid4()}",
        "entity": "ask_feedback",
        "data": feedback,
        "updated_at": now,
    })
    return respond(200, {"status": "ACCEPTED", "note": "Feedback is reviewed before it can change evaluation data."})


def ask_confirm_action(farmer: dict[str, Any], action_id: str, payload: dict[str, Any]):
    built = build_confirmation_records(farmer, action_id, payload)
    now = datetime.now(timezone.utc).isoformat()
    for entity in built["entity_items"]:
        table.put_item(Item={
            "pk": f"FARMER#{farmer['msid']}",
            "sk": entity["sk"],
            "entity": entity["entity"],
            "data": entity["data"],
            "updated_at": now,
        })
    for op in built["outbox_ops"]:
        outbox_id = str(uuid.uuid4())
        table.put_item(Item={
            "pk": f"FARMER#{farmer['msid']}",
            "sk": f"OUTBOX#{outbox_id}",
            "entity": "outbox",
            "data": {
                "id": outbox_id,
                "operationType": op["operation_type"],
                "payload": op["payload"],
                "state": "PENDING",
                "createdAt": now,
                "source": "ASK_MKULIMA",
            },
            "updated_at": now,
        })
    table.put_item(Item={
        "pk": f"FARMER#{farmer['msid']}",
        "sk": f"ASKACTION#{uuid.uuid4()}",
        "entity": "ask_action_confirm",
        "data": built["confirmation"],
        "updated_at": now,
    })
    return respond(200, {
        "status": "ACCEPTED",
        "confirmation": built["confirmation"],
        "provisionalRecords": len(built["entity_items"]),
        "outboxQueued": len(built["outbox_ops"]),
        "note": "Confirmed actions stay provisional until the matching farm workflow or field visit completes.",
    })


def ask_attachment(farmer: dict[str, Any], payload: dict[str, Any]):
    """Register a photo attachment metadata record. Large binaries stay client-side or S3 in production."""
    now = datetime.now(timezone.utc).isoformat()
    attachment_id = str(uuid.uuid4())
    content_type = str(payload.get("contentType") or "image/jpeg")
    if not content_type.startswith("image/"):
        return respond(400, {"detail": "Only image attachments are accepted for Ask assessment."})
    record = {
        "id": attachment_id,
        "msid": farmer["msid"],
        "farmId": payload.get("farmId"),
        "contentType": content_type,
        "byteSize": payload.get("byteSize"),
        "purpose": payload.get("purpose") or "crop_or_livestock_assessment",
        "createdAt": now,
        "status": "registered",
        "provisional": True,
        "note": "Photo assessments are provisional. A photo alone cannot confirm a diagnosis.",
    }
    table.put_item(Item={
        "pk": f"FARMER#{farmer['msid']}",
        "sk": f"ASKATT#{attachment_id}",
        "entity": "ask_attachment",
        "data": record,
        "updated_at": now,
    })
    return respond(200, {"attachment": record})


def ask_ops_review(farmer: dict[str, Any] | None, payload: dict[str, Any]):
    msid = (farmer or {}).get("msid") or str(payload.get("msid") or "SYSTEM")
    item = enqueue_review(table, msid, payload)
    return respond(200, {"status": "QUEUED", "review": item})


def ask_escalation(farmer: dict[str, Any], payload: dict[str, Any]):
    now = datetime.now(timezone.utc).isoformat()
    case = {
        "id": str(uuid.uuid4()),
        "msid": farmer["msid"],
        "farmId": payload.get("farmId"),
        "reason": str(payload.get("reason") or "farmer_requested")[:300],
        "question": str(payload.get("question") or "")[:500],
        "createdAt": now,
        "status": "open",
        "channel": "field_or_extension_officer",
    }
    table.put_item(Item={
        "pk": f"FARMER#{farmer['msid']}",
        "sk": f"ASKESC#{case['id']}",
        "entity": "ask_escalation",
        "data": case,
        "updated_at": now,
    })
    return respond(200, {"status": "ACCEPTED", "escalation": case})


def ask_payload(
    intent: str,
    answer: str,
    recommendations: list[Any],
    follow_ups: list[Any],
    sources: list[Any],
    provider: str = "local",
    model: str = "mkulima-farmer-reasoner-v3",
):
    recommendations = [str(item) for item in recommendations if item]
    follow_ups = [str(item) for item in follow_ups if item]
    clean_sources = [item for item in sources if isinstance(item, dict)]
    limitations = ["This uses farmer-safe records. It is not a farm visit, a price promise, or a loan decision."]
    return {
        "text": answer,
        "metadata": {
            "intent": intent,
            "sources": clean_sources,
            "recommendations": recommendations,
            "followUps": follow_ups,
            "limitations": limitations,
            "localOnly": provider == "local",
            "confidence": "medium" if clean_sources else "low",
            "provider": provider,
            "model": model,
        },
    }


def first(value: Any) -> dict[str, Any] | None:
    if isinstance(value, list) and value and isinstance(value[0], dict):
        return value[0]
    return value if isinstance(value, dict) else None


def as_list(value: Any) -> list[Any]:
    return value if isinstance(value, list) else []


def google_sign_in(payload: dict[str, Any]):
    id_token = str(payload.get("id_token") or "").strip()
    if not id_token:
        raise AuthError(400, "GOOGLE_TOKEN_MISSING")
    if not GOOGLE_CLIENT_ID:
        raise AuthError(503, "GOOGLE_AUTH_NOT_CONFIGURED")

    # Verify token with Google's tokeninfo endpoint (no extra deps needed)
    try:
        url = f"https://oauth2.googleapis.com/tokeninfo?id_token={id_token}"
        with urllib.request.urlopen(url, timeout=5) as resp:  # noqa: S310
            claims = json.loads(resp.read().decode())
    except urllib.error.HTTPError as exc:
        raise AuthError(401, "GOOGLE_TOKEN_INVALID") from exc
    except Exception as exc:
        print(f"GOOGLE_TOKENINFO_ERR {type(exc).__name__} {exc}")
        raise AuthError(503, "GOOGLE_AUTH_UNAVAILABLE") from exc

    if claims.get("aud") != GOOGLE_CLIENT_ID:
        raise AuthError(401, "GOOGLE_TOKEN_AUDIENCE")
    if str(claims.get("email_verified")).lower() != "true":
        raise AuthError(401, "GOOGLE_EMAIL_UNVERIFIED")

    google_sub = str(claims.get("sub") or "")
    email = str(claims.get("email") or "")
    if not google_sub:
        raise AuthError(401, "GOOGLE_TOKEN_INVALID")

    farmer, is_new = get_or_create_farmer_google(google_sub, email)
    tokens = _issue_session_tokens(farmer["msid"], email or google_sub[:16])
    return respond(200, {**tokens, "is_new_farmer": is_new})


def get_or_create_farmer_google(google_sub: str, email: str) -> tuple[dict[str, Any], bool]:
    google_pk = f"GOOGLE#{sha(google_sub)}"
    existing = table.get_item(Key={"pk": google_pk, "sk": "IDENTITY"}).get("Item")
    now = utcnow()
    if existing:
        msid = str(existing["msid"])
        profile = table.get_item(Key={"pk": f"FARMER#{msid}", "sk": "PROFILE"}).get("Item") or {}
        return {"msid": msid, "profile": unwrap(profile)}, False

    msid = f"MS-KE-{secrets.token_hex(4).upper()}"
    display = email.split("@")[0] if email else ""
    profile = {
        "msid": msid,
        "displayName": display,
        "phoneMasked": "",
        "location": "",
        "identityVerified": False,
        "profileStatus": "attention",
        "lastUpdated": now,
        "readiness": "not_ready",
        "readinessLabel": "Building your farm profile",
        "affiliations": [],
        "evidenceStatus": "Added by you",
        "recordFreshness": "Just started",
    }
    table.put_item(Item={
        "pk": google_pk,
        "sk": "IDENTITY",
        "msid": msid,
        "email": email,
        "created_at": now,
        "ttl": int(time.time()) + 60 * 60 * 24 * 365 * 5,
    })
    save_profile(msid, profile)
    return {"msid": msid, "profile": profile}, True


def request_otp(payload: dict[str, Any]):
    phone = normalize_phone(str(payload.get("phone") or ""))
    if not phone:
        raise ValueError("PHONE_INVALID")
    now = int(time.time())
    is_test_phone = ALLOW_TEST_OTP and phone in TEST_OTP_PHONES
    if not is_test_phone:
        rate_key = {"pk": f"OTPRATE#{sha(phone)}", "sk": "WINDOW"}
        rate = table.get_item(Key=rate_key).get("Item") or {}
        win_start = int(rate.get("window_start") or 0)
        count = int(rate.get("count") or 0) if now - win_start < 900 else 0
        last_sent = int(rate.get("last_sent_at") or 0)
        if now - last_sent < 20:
            raise AuthError(429, "OTP_RATE_LIMITED")
        if count >= 5:
            raise AuthError(429, "OTP_RATE_LIMITED")
        table.put_item(Item={
            **rate_key,
            "window_start": win_start if now - win_start < 900 else now,
            "count": count + 1,
            "last_sent_at": now,
            "ttl": now + 900,
        })

    challenge_id = str(uuid.uuid4())
    code = f"{secrets.randbelow(1_000_000):06d}"
    delivery = "test_allowlist" if is_test_phone else "sms"
    if not is_test_phone:
        try:
            _sns_client().publish(
                PhoneNumber=phone,
                Message=f"Your MkulimaScore verification code is {code}. Valid for 10 minutes.",
                MessageAttributes={
                    "AWS.SNS.SMS.SMSType": {"DataType": "String", "StringValue": "Transactional"},
                },
            )
        except Exception as exc:
            print(f"OTP_SMS_ERR {type(exc).__name__} {exc}")
            raise AuthError(503, "OTP_DELIVERY_FAILED") from exc

    table.put_item(
        Item={
            "pk": f"OTP#{challenge_id}",
            "sk": "CHALLENGE",
            "phone": phone,
            "code_hash": sha(code),
            "attempts": 0,
            "delivery": delivery,
            "created_at": now,
            "ttl": now + 600,
        }
    )
    return respond(200, {"challengeId": challenge_id, "delivery": delivery})


def _issue_session_tokens(msid: str, phone_masked: str) -> dict[str, Any]:
    token = sign_jwt({"sub": msid, "phone": phone_masked, "typ": "farmer"})
    refresh_raw = secrets.token_urlsafe(36)
    now = int(time.time())
    table.put_item(
        Item={
            "pk": f"REFRESH#{sha(refresh_raw)}",
            "sk": "TOKEN",
            "msid": msid,
            "phone_masked": phone_masked,
            "created_at": now,
            "ttl": now + REFRESH_TOKEN_TTL_SECS,
        }
    )
    return {
        "access_token": token,
        "refresh_token": refresh_raw,
        "expires_in": ACCESS_TOKEN_TTL_SECS,
        "token_type": "bearer",
        "msid": msid,
        "farmer_msid": msid,
    }


def verify_otp(payload: dict[str, Any]):
    challenge_id = str(payload.get("challengeId") or payload.get("challenge_id") or "")
    code = re.sub(r"\D", "", str(payload.get("code") or ""))
    if not challenge_id or len(code) < 4:
        raise AuthError(401, "OTP_INVALID")
    row = table.get_item(Key={"pk": f"OTP#{challenge_id}", "sk": "CHALLENGE"}).get("Item")
    if not row or int(row.get("ttl") or 0) < int(time.time()):
        raise AuthError(401, "OTP_EXPIRED")
    attempts = int(row.get("attempts") or 0)
    if attempts >= 5:
        raise AuthError(401, "OTP_LOCKED")
    table.update_item(
        Key={"pk": f"OTP#{challenge_id}", "sk": "CHALLENGE"},
        UpdateExpression="SET attempts = :a",
        ExpressionAttributeValues={":a": attempts + 1},
    )
    phone = str(row["phone"])
    test_allowed = bool(ALLOW_TEST_OTP and TEST_OTP and phone in TEST_OTP_PHONES and code == TEST_OTP)
    ok = sha(code) == row["code_hash"] or test_allowed
    if not ok:
        raise AuthError(401, "OTP_INVALID")
    farmer = get_or_create_farmer(phone)
    table.delete_item(Key={"pk": f"OTP#{challenge_id}", "sk": "CHALLENGE"})
    return respond(200, _issue_session_tokens(farmer["msid"], mask_phone(phone)))


def refresh_access_token(payload: dict[str, Any]):
    refresh_raw = str(payload.get("refresh_token") or payload.get("refreshToken") or "").strip()
    if not refresh_raw:
        raise AuthError(401, "REFRESH_INVALID")
    key = {"pk": f"REFRESH#{sha(refresh_raw)}", "sk": "TOKEN"}
    row = table.get_item(Key=key).get("Item")
    if not row or int(row.get("ttl") or 0) < int(time.time()):
        raise AuthError(401, "REFRESH_EXPIRED")
    msid = str(row["msid"])
    phone_masked = str(row.get("phone_masked") or "•••")
    profile = table.get_item(Key={"pk": f"FARMER#{msid}", "sk": "PROFILE"}).get("Item")
    if not profile:
        raise AuthError(401, "AUTH_REQUIRED")
    table.delete_item(Key=key)
    return respond(200, _issue_session_tokens(msid, phone_masked))


def submit_event(farmer: dict[str, Any], event: dict[str, Any]):
    envelope, uploaded_file = parse_submission_request(event)
    return submit(farmer, envelope, header(event, "idempotency-key"), uploaded_file=uploaded_file)


def submit(
    farmer: dict[str, Any],
    envelope: dict[str, Any],
    idempotency_key: str | None,
    uploaded_file: dict[str, Any] | None = None,
):
    operation_id = str(envelope.get("operation_id") or envelope.get("operationId") or uuid.uuid4())
    operation_type = str(envelope.get("operation_type") or envelope.get("event_type") or "FARMER_EVENT")
    payload = envelope.get("payload") if isinstance(envelope.get("payload"), dict) else envelope
    payload_hash = str(envelope.get("payload_hash") or sha(json.dumps(payload, sort_keys=True, default=str)))

    existing_receipt = check_idempotency(table, farmer["msid"], idempotency_key, payload_hash)
    if existing_receipt:
        return respond(200, {**existing_receipt, "deduplicated": True})

    now = utcnow()
    raw_key, attachment_key = land_raw_evidence(farmer["msid"], operation_id, envelope, uploaded_file=uploaded_file)
    if attachment_key:
        payload = {**payload, "attachmentObjectKey": attachment_key}

    consents = items(farmer["msid"], "CONSENT#")
    qc_ok, qc_code, qc_detail = validate_staging_qc(farmer["msid"], operation_type, payload, consents)
    if not qc_ok:
        quarantine_submission(table, farmer["msid"], operation_id, operation_type, qc_code or "QC_FAILED", qc_detail or "", raw_key)
        receipt = {
            "operationId": operation_id,
            "status": "NEEDS_CORRECTION",
            "serverReference": operation_id,
            "reasonCode": qc_code,
            "detail": qc_detail,
            "rawObjectKey": raw_key,
        }
        record_idempotency(table, farmer["msid"], idempotency_key, payload_hash, receipt)
        return respond(202, receipt)

    event_item = {
        "id": operation_id,
        "operation_type": operation_type,
        "source": "FARMER_APP",
        "verification": "SELF_REPORTED",
        "farmer_msid": farmer["msid"],
        "local_record_id": envelope.get("local_record_id"),
        "subject": envelope.get("subject"),
        "schema_version": envelope.get("schema_version") or "farmer-activity-v1",
        "captured_at": envelope.get("captured_at") or now,
        "reported_at": envelope.get("reported_at") or now,
        "device_id": envelope.get("device_id"),
        "consent_ref": envelope.get("consent_ref") or CONSENT_REF,
        "payload": payload,
        "payload_hash": payload_hash,
        "raw_object_key": raw_key,
        "attachment_object_key": attachment_key,
        "idempotency_key": idempotency_key,
        "status": "ACCEPTED",
    }
    put_child(farmer["msid"], f"EVENT#{operation_id}", event_item)
    apply_side_effects(farmer, operation_type, payload, now)
    put_child(
        farmer["msid"],
        f"ACTIVITY#{now}#{operation_id[:8]}",
        {
            "id": str(uuid.uuid4()),
            "type": operation_type.lower(),
            "title": title_for(operation_type),
            "detail": "Saved as added by you. Not a score or loan decision.",
            "occurredAt": now,
        },
    )

    outbox_item = enqueue_outbox(table, farmer["msid"], operation_id, operation_type, raw_key, {**envelope, "payload": payload, "payload_hash": payload_hash})
    farms = items(farmer["msid"], "FARM#")
    bridge_res = dispatch_outbox_item(table, outbox_item, farmer_profile=farmer["profile"], farms=farms)
    if "FARM" in operation_type.upper() and payload.get("latitude") is not None and payload.get("longitude") is not None:
        enrich_farm_geo(table, farmer["msid"], payload, force=True)

    receipt = {
        "operationId": operation_id,
        "status": "ACCEPTED",
        "serverReference": bridge_res.get("core_event_id") or operation_id,
        "verification_state": "SELF_REPORTED",
        "rawObjectKey": raw_key,
        "pipelineState": bridge_res.get("pipeline_state") or ("QUEUED" if not bridge_res.get("ok") else "RECEIVED"),
        "coreEventId": bridge_res.get("core_event_id"),
    }
    record_idempotency(table, farmer["msid"], idempotency_key, payload_hash, receipt)
    return respond(202, receipt)


def apply_side_effects(farmer: dict[str, Any], operation_type: str, payload: dict[str, Any], now: str):
    profile = dict(farmer["profile"])
    if "FARM" in operation_type and payload.get("id"):
        farm_id = str(payload["id"])
        boundary = payload.get("boundary") if isinstance(payload.get("boundary"), list) else None
        source = str(payload.get("boundarySource") or "")
        accuracy_m = payload.get("accuracyM")
        # Compute and attach EO readiness when a boundary exists
        eo_readiness = None
        if _HAS_GEO_VERSIONING:
            try:
                if boundary and len(boundary) >= 3:
                    eo_readiness = _compute_eo_readiness(boundary, accuracy_m, source or None)
                    _submit_geometry(
                        put_child_fn=put_child,
                        get_child_fn=lambda msid, sk: None,
                        msid=farmer["msid"],
                        farm_id=farm_id,
                        kind="polygon",
                        boundary=boundary,
                        source=source or None,
                        accuracy_m=float(accuracy_m) if accuracy_m is not None else None,
                    )
                elif payload.get("latitude") is not None:
                    eo_readiness = _compute_eo_readiness(None, accuracy_m, None)
            except Exception as _ge:
                print(f"GEO_VERSION_ERR {_ge}")
        farm = {**payload, "verification": "reported"}
        if eo_readiness:
            farm["eoReadiness"] = eo_readiness
        put_child(farmer["msid"], f"FARM#{farm_id}", farm)
        profile["location"] = payload.get("location") or profile.get("location") or ""
        profile["lastUpdated"] = now
        profile["readiness"] = "attention"
        profile["readinessLabel"] = "Good progress"
        profile["recordFreshness"] = "Updated from this phone"
    if "ENTERPRISE" in operation_type and payload.get("id"):
        put_child(farmer["msid"], f"ENTERPRISE#{payload['id']}", payload)
        profile["lastUpdated"] = now
    if "CONSENT" in operation_type:
        consent_id = str(payload.get("id") or uuid.uuid4())
        put_child(
            farmer["msid"],
            f"CONSENT#{consent_id}",
            {
                "id": consent_id,
                "institution": payload.get("institution") or "Mkulima Passport",
                "purpose": payload.get("purpose") or payload.get("version") or CONSENT_REF,
                "status": "revoked" if "REVOKE" in operation_type else "active" if "GRANTED" in operation_type else "pending",
                "grantedAt": payload.get("acceptedAt") or now,
                "expiresAt": None,
                "scopes": payload.get("scopes") or ["Farm profile"],
            },
        )
    if "PLACE" in operation_type:
        save_contributed_place(farmer, payload, now)
    if any(k in operation_type for k in ("PLANTING", "PRODUCTION", "SALE", "COST")) and payload.get("id"):
        sub_id = str(payload["id"])
        sub_type = (
            "planting" if "PLANTING" in operation_type
            else "production" if "PRODUCTION" in operation_type
            else "sale" if "SALE" in operation_type
            else "cost"
        )
        put_child(
            farmer["msid"],
            f"SUBMISSION#{sub_id}",
            {
                **payload,
                "submissionType": sub_type,
                "provenance": "FARMER_REPORTED",
                "verification": "reported",
                "savedAt": now,
            },
        )
        profile["lastUpdated"] = now
        profile["recordFreshness"] = "Updated from this phone"
    if "EVIDENCE" in operation_type and payload.get("id"):
        put_child(farmer["msid"], f"RECORD#{payload['id']}", {**payload, "verification": "reported", "status": payload.get("status") or "received"})
    if "INSTITUTION" in operation_type:
        request_id = str(payload.get("id") or uuid.uuid4())
        name = payload.get("institutionName") or payload.get("institution") or "Institution"
        put_child(
            farmer["msid"],
            f"REQUEST#{request_id}",
            {
                "id": request_id,
                "institution": name,
                "title": "Connection requested",
                "reason": payload.get("memberNumber") or "Membership connection",
                "status": "open",
                "items": ["Farm profile", "Production records"],
            },
        )
        affiliations = list(profile.get("affiliations") or [])
        if name not in affiliations:
            affiliations.append(name)
        profile["affiliations"] = affiliations
    if operation_type == "IDENTITY_CLAIM" or payload.get("attribute") == "national_id":
        save_national_id_claim(farmer, payload, now, profile)
    if "CORRECTION" in operation_type:
        case_id = str(payload.get("id") or uuid.uuid4())
        put_child(
            farmer["msid"],
            f"CORRECTION#{case_id}",
            {
                "id": case_id,
                "entityType": payload.get("entityType") or "farm",
                "entityId": payload.get("entityId"),
                "field": payload.get("field"),
                "currentValue": payload.get("currentValue"),
                "proposedValue": payload.get("proposedValue"),
                "reason": payload.get("reason"),
                "status": "DISPUTED",
                "farmerLabel": "You challenged this",
                "verification": "SELF_REPORTED",
                "createdAt": now,
            },
        )
        profile["lastUpdated"] = now
        profile["recordFreshness"] = "Correction pending review"
    save_profile(farmer["msid"], profile)


def save_national_id_claim(farmer: dict[str, Any], payload: dict[str, Any], now: str, profile: dict[str, Any]):
    """Index national ID hash for SACCO/bank matching. Never store raw ID in PROFILE analytics fields."""
    masked = str(payload.get("nationalIdMasked") or "").strip()
    raw = re.sub(r"\D", "", str(payload.get("nationalId") or ""))
    # Client usually sends only the masked claim; full ID may arrive in a secured sync later.
    if not masked and len(raw) >= 6:
        masked = f"****{raw[-4:]}"
    if not masked and not raw:
        return
    profile["hasNationalId"] = True
    profile["nationalIdMasked"] = masked or profile.get("nationalIdMasked") or "Added"
    profile["identityVerified"] = False
    profile["lastUpdated"] = now
    profile["recordFreshness"] = "National ID added by you"
    claim = {
        "msid": farmer["msid"],
        "nationalIdMasked": profile["nationalIdMasked"],
        "hasNationalId": True,
        "verification": "SELF_REPORTED",
        "source": "FARMER_APP",
        "updatedAt": now,
    }
    if raw and 6 <= len(raw) <= 12:
        claim["nationalIdHash"] = sha(raw)
        id_key = sha(raw)
    else:
        id_key = str(payload.get("nationalIdHash") or "").strip()
        if id_key:
            claim["nationalIdHash"] = id_key
    if claim.get("nationalIdHash"):
        table.put_item(
            Item={
                "pk": f"NATIONAL_ID#{claim['nationalIdHash']}",
                "sk": "IDENTITY",
                "msid": farmer["msid"],
                "nationalIdMasked": profile["nationalIdMasked"],
                "verification": "SELF_REPORTED",
                "created_at": now,
                "ttl": int(time.time()) + 60 * 60 * 24 * 365 * 10,
            }
        )
    put_child(farmer["msid"], "IDENTITY#NATIONAL_ID", claim)


def save_contributed_place(farmer: dict[str, Any], payload: dict[str, Any], now: str):
    name = str(payload.get("name") or "").strip()
    try:
        lat = float(payload.get("latitude"))
        lng = float(payload.get("longitude"))
    except (TypeError, ValueError):
        return
    if not name:
        return
    extras = list_registry_places()
    existing = find_duplicate(name, lat, lng, extras) or {}
    place_id = str(existing.get("placeId") or payload.get("placeId") or payload.get("id") or uuid.uuid4())
    sources = list(existing.get("sources") or [])
    sources.append({"kind": "FARMER_CONTRIBUTED", "sourcePlaceId": place_id, "seenAt": now})
    place = {
        **existing,
        "placeId": place_id,
        "name": name,
        "category": payload.get("category") or existing.get("category") or "inputs",
        "subcategory": payload.get("subcategory") or payload.get("category") or "inputs",
        "categories": payload.get("categories") or [payload.get("category") or "inputs"],
        "latitude": lat,
        "longitude": lng,
        "phone": payload.get("phone") or existing.get("phone"),
        "services": payload.get("services") or existing.get("services") or [],
        "commodities": payload.get("commodities") or existing.get("commodities") or [],
        "sources": sources,
        "verification": existing.get("verification") or "DISCOVERED",
        "confidence": existing.get("confidence") or "low",
        "lastSeenAt": now,
        "contributorCount": int(existing.get("contributorCount") or 0) + 1,
    }
    if place["contributorCount"] >= 3 and place["verification"] == "DISCOVERED":
        place["verification"] = "COMMUNITY_CONFIRMED"
        place["confidence"] = "medium"
    put_child(farmer["msid"], f"PLACE#{place_id}", {**place, "verification": "DISCOVERED"})
    item = to_item(place)
    item["pk"] = "SYSTEM#PLACE"
    item["sk"] = f"PLACE#{place_id}"
    table.put_item(Item=item)


def bootstrap(farmer: dict[str, Any]):
    profile = farmer["profile"]
    return {
        "msid": farmer["msid"],
        "farmer_msid": farmer["msid"],
        "passport": profile,
        "feature_flags": {"farmer_writes": "evidence_only", "scores": False},
        "supported_app_version": "1.0",
        "permissions": items(farmer["msid"], "CONSENT#"),
        "open_requests": items(farmer["msid"], "REQUEST#"),
        "data_freshness": profile.get("recordFreshness") or "Added by you",
    }


def get_or_create_farmer(phone: str) -> dict[str, Any]:
    phone_pk = f"PHONE#{sha(phone)}"
    existing = table.get_item(Key={"pk": phone_pk, "sk": "IDENTITY"}).get("Item")
    now = utcnow()
    if existing:
        msid = str(existing["msid"])
        profile = table.get_item(Key={"pk": f"FARMER#{msid}", "sk": "PROFILE"}).get("Item") or {}
        return {"msid": msid, "profile": unwrap(profile)}
    msid = f"MS-KE-{secrets.token_hex(4).upper()}"
    profile = {
        "msid": msid,
        "displayName": "",
        "phoneMasked": mask_phone(phone),
        "location": "",
        "identityVerified": False,
        "profileStatus": "attention",
        "lastUpdated": now,
        "readiness": "not_ready",
        "readinessLabel": "Building your farm profile",
        "affiliations": [],
        "evidenceStatus": "Added by you",
        "recordFreshness": "Just started",
    }
    table.put_item(Item={"pk": phone_pk, "sk": "IDENTITY", "msid": msid, "created_at": now, "ttl": int(time.time()) + 60 * 60 * 24 * 365 * 5})
    save_profile(msid, profile)
    return {"msid": msid, "profile": profile}


def require_farmer(event: dict[str, Any]) -> dict[str, Any]:
    token = bearer(event)
    if not token:
        raise AuthError(401, "AUTH_REQUIRED")
    claims = verify_jwt(token)
    if claims.get("typ") != "farmer" or not claims.get("sub"):
        raise AuthError(401, "AUTH_REQUIRED")
    msid = str(claims["sub"])
    profile = table.get_item(Key={"pk": f"FARMER#{msid}", "sk": "PROFILE"}).get("Item")
    if not profile:
        raise AuthError(401, "AUTH_REQUIRED")
    return {"msid": msid, "profile": unwrap(profile)}


def items(msid: str, prefix: str) -> list[dict[str, Any]]:
    result = table.query(
        KeyConditionExpression=Key("pk").eq(f"FARMER#{msid}") & Key("sk").begins_with(prefix)
    )
    return [unwrap(item) for item in result.get("Items") or []]


def put_child(msid: str, sk: str, data: dict[str, Any]):
    item = to_item(data)
    item["pk"] = f"FARMER#{msid}"
    item["sk"] = sk
    table.put_item(Item=item)


def save_profile(msid: str, profile: dict[str, Any]):
    item = to_item(profile)
    item["pk"] = f"FARMER#{msid}"
    item["sk"] = "PROFILE"
    table.put_item(Item=item)


def proxy_core(method: str, path: str, event: dict[str, Any]):
    url = f"{CORE_API_URL}{path}"
    if event.get("rawQueryString"):
        url = f"{url}?{event['rawQueryString']}"
    headers = {"content-type": header(event, "content-type") or "application/json"}
    auth = header(event, "authorization")
    if auth:
        headers["authorization"] = auth
    body_bytes = None
    if event.get("body"):
        raw = event["body"]
        body_bytes = raw.encode("utf-8") if isinstance(raw, str) else raw
        if event.get("isBase64Encoded"):
            import base64

            body_bytes = base64.b64decode(raw)
    request = urllib.request.Request(url, data=body_bytes, method=method, headers=headers)
    try:
        with urllib.request.urlopen(request, timeout=12) as response:
            payload = response.read()
            return {
                "statusCode": response.status,
                "headers": {**CORS, "content-type": response.headers.get("content-type") or "application/json"},
                "body": payload.decode("utf-8", "replace"),
            }
    except urllib.error.HTTPError as exc:
        return {
            "statusCode": exc.code,
            "headers": {**CORS, "content-type": "application/json"},
            "body": exc.read().decode("utf-8", "replace"),
        }
    except urllib.error.URLError:
        return respond(502, {"detail": "CORE_API_UNREACHABLE"})


def body(event: dict[str, Any]) -> dict[str, Any]:
    raw = event.get("body")
    if not raw:
        return {}
    if event.get("isBase64Encoded"):
        import base64

        raw = base64.b64decode(raw).decode("utf-8")
    if isinstance(raw, bytes):
        raw = raw.decode("utf-8")
    parsed = json.loads(raw)
    return parsed if isinstance(parsed, dict) else {}


def header(event: dict[str, Any], name: str) -> str | None:
    headers = {str(k).lower(): v for k, v in (event.get("headers") or {}).items()}
    value = headers.get(name.lower())
    return str(value) if value else None


def bearer(event: dict[str, Any]) -> str | None:
    value = header(event, "authorization") or ""
    if value.lower().startswith("bearer "):
        return value.split(" ", 1)[1].strip()
    return None


def normalize_phone(value: str) -> str | None:
    digits = re.sub(r"\D", "", value)
    if digits.startswith("254") and len(digits) == 12:
        return f"+{digits}"
    if digits.startswith("0") and len(digits) == 10:
        return f"+254{digits[1:]}"
    if len(digits) == 9 and digits.startswith("7"):
        return f"+254{digits}"
    return None


def mask_phone(phone: str) -> str:
    digits = re.sub(r"\D", "", phone)
    if len(digits) < 6:
        return "•••"
    return f"+{digits[:3]} ••• ••{digits[-2:]}"


def title_for(operation_type: str) -> str:
    mapping = {
        "FARM_CREATED": "Farm added",
        "ENTERPRISE_CREATED": "Enterprise added",
        "CONSENT_GRANTED": "Permission saved",
        "FARMER_PLANTING_SUBMITTED": "Planting saved",
        "FARMER_PRODUCTION_SUBMITTED": "Production saved",
        "FARMER_SALE_SUBMITTED": "Sale saved",
        "FARMER_COST_SUBMITTED": "Cost saved",
        "FARMER_EVIDENCE_SUBMITTED": "Record saved",
        "FARMER_CORRECTION_SUBMITTED": "Correction case opened",
        "IDENTITY_CLAIM": "National ID added",
        "INSTITUTION_LINK_REQUESTED": "Institution connection requested",
    }
    return mapping.get(operation_type, "Update saved")


def sha(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def b64url(raw: bytes) -> str:
    import base64

    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def sign_jwt(claims: dict[str, Any]) -> str:
    now = int(time.time())
    payload = {**claims, "iat": now, "exp": now + ACCESS_TOKEN_TTL_SECS}
    header = b64url(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode())
    body_part = b64url(json.dumps(payload, separators=(",", ":")).encode())
    signing = f"{header}.{body_part}".encode()
    sig = hmac.new(JWT_SECRET.encode(), signing, hashlib.sha256).digest()
    return f"{header}.{body_part}.{b64url(sig)}"


def verify_jwt(token: str) -> dict[str, Any]:
    try:
        header_part, body_part, sig_part = token.split(".")
    except ValueError as exc:
        raise AuthError(401, "AUTH_REQUIRED") from exc
    signing = f"{header_part}.{body_part}".encode()
    expected = b64url(hmac.new(JWT_SECRET.encode(), signing, hashlib.sha256).digest())
    if not hmac.compare_digest(expected, sig_part):
        raise AuthError(401, "AUTH_REQUIRED")
    import base64

    padded = body_part + "=" * (-len(body_part) % 4)
    claims = json.loads(base64.urlsafe_b64decode(padded.encode()))
    if int(claims.get("exp") or 0) < int(time.time()):
        raise AuthError(401, "AUTH_REQUIRED")
    return claims


def to_item(data: dict[str, Any]) -> dict[str, Any]:
    return json.loads(json.dumps(data), parse_float=Decimal)


def unwrap(item: dict[str, Any]) -> dict[str, Any]:
    skip = {"pk", "sk", "ttl"}
    return {key: coerce(value) for key, value in item.items() if key not in skip}


def coerce(value: Any) -> Any:
    if isinstance(value, Decimal):
        return int(value) if value % 1 == 0 else float(value)
    if isinstance(value, list):
        return [coerce(item) for item in value]
    if isinstance(value, dict):
        return {key: coerce(item) for key, item in value.items()}
    return value


def utcnow() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def respond(status: int, payload: dict[str, Any] | list[Any]):
    return {
        "statusCode": status,
        "headers": {**CORS, "content-type": "application/json"},
        "body": json.dumps(payload, default=_json_default),
    }


def _json_default(value: Any):
    if isinstance(value, Decimal):
        return int(value) if value % 1 == 0 else float(value)
    raise TypeError(f"Object of type {type(value).__name__} is not JSON serializable")


class AuthError(Exception):
    def __init__(self, status: int, detail: str):
        self.status = status
        self.detail = detail
        super().__init__(detail)


# ---------------------------------------------------------------------------
# Market registry handler
# ---------------------------------------------------------------------------

def handle_market_registry(farmer: dict[str, Any], event: dict[str, Any]):
    params = event.get("queryStringParameters") or {}
    classification = params.get("classification")
    commodity = params.get("commodity")
    radius_km = float(params.get("radius_km") or "200")
    lat = None
    lng = None
    farms = items(farmer["msid"], "FARM#")
    farm = next((f for f in farms if f.get("latitude") is not None and f.get("longitude") is not None), None)
    if farm:
        lat = float(farm["latitude"])
        lng = float(farm["longitude"])
    result = market_registry(lat=lat, lng=lng, classification=classification, commodity=commodity, radius_km=radius_km)
    return respond(200, result)


# ---------------------------------------------------------------------------
# Agricultural intelligence context handler
# ---------------------------------------------------------------------------

def handle_intelligence_context(farmer: dict[str, Any], event: dict[str, Any]):
    msid = farmer["msid"]
    farms = items(msid, "FARM#")
    enterprises = items(msid, "ENTERPRISE#")
    records = items(msid, "RECORD#")
    weather_rows = items(msid, "WEATHER#")
    weather = weather_rows[0] if weather_rows else None

    markets_list: list[dict[str, Any]] = []
    farm_with_coords = next((f for f in farms if f.get("latitude") is not None and f.get("longitude") is not None), None)
    if farm_with_coords:
        try:
            mkt = nearby_intelligence(
                float(farm_with_coords["latitude"]),
                float(farm_with_coords["longitude"]),
                cache_get=read_market_cache,
                cache_put=write_market_cache,
            )
            markets_list = list(mkt.get("produce") or mkt.get("nearby") or [])
        except Exception as exc:
            print(f"INTEL_MARKETS_ERR {type(exc).__name__} {exc}")

    try:
        context = build_intelligence_context(
            farmer=farmer,
            farms=farms,
            enterprises=enterprises,
            records=records,
            weather=weather,
            markets=markets_list,
        )
        return respond(200, context)
    except Exception as exc:
        print(f"INTEL_CONTEXT_ERR {type(exc).__name__} {exc}")
        return respond(500, {"detail": "INTELLIGENCE_CONTEXT_ERROR"})


# ---------------------------------------------------------------------------
# Intelligence event handler (canonical loop trigger)
# ---------------------------------------------------------------------------

INTELLIGENCE_EVENT_TYPES = frozenset({
    "FARM_REGISTERED",
    "FARM_GEOMETRY_ACCEPTED",
    "GEO_ENRICHMENT_COMPLETED",
    "ENTERPRISE_UPDATED",
    "INTELLIGENCE_GENERATED",
    "VERIFICATION_REQUIRED",
    "VERIFICATION_COMPLETED",
    "CANONICAL_RECORD_UPDATED",
    "ADVISORY_PUBLISHED",
})


def handle_intelligence_event(farmer: dict[str, Any], payload: dict[str, Any]):
    event_type = str(payload.get("eventType") or "").upper()
    if event_type not in INTELLIGENCE_EVENT_TYPES:
        return respond(400, {"detail": f"Unknown event type: {event_type}"})

    msid = farmer["msid"]
    event_id = str(uuid.uuid4())
    now = utcnow()

    # Persist the event for downstream consumption and audit
    event_record = {
        "id": event_id,
        "eventType": event_type,
        "msid": msid,
        "payload": payload.get("payload") or {},
        "source": payload.get("source") or "farmer-app",
        "occurredAt": now,
        "status": "RECEIVED",
    }
    put_child(msid, f"INTEL_EVENT#{event_id}", event_record)

    # Side effects per event type
    if event_type in ("FARM_REGISTERED", "FARM_GEOMETRY_ACCEPTED", "ENTERPRISE_UPDATED", "CANONICAL_RECORD_UPDATED"):
        # Invalidate cached insights so they regenerate with updated context
        existing_insights = items(msid, "INSIGHT#")
        for insight in existing_insights:
            insight_id = insight.get("id") or ""
            if insight_id:
                try:
                    table.delete_item(Key={"pk": f"FARMER#{msid}", "sk": f"INSIGHT#{insight_id}"})
                except Exception as exc:
                    print(f"INTEL_EVENT_INVALIDATE_ERR {exc}")

    if event_type == "VERIFICATION_COMPLETED":
        # Update farm verification status if evidence payload includes it
        evidence = payload.get("payload") or {}
        farm_id = evidence.get("farmId")
        if farm_id:
            try:
                table.update_item(
                    Key={"pk": f"FARMER#{msid}", "sk": f"FARM#{farm_id}"},
                    UpdateExpression="SET verification = :v, verifiedAt = :t",
                    ExpressionAttributeValues={":v": "verified", ":t": now},
                )
            except Exception as exc:
                print(f"INTEL_EVENT_VERIFY_UPDATE_ERR {exc}")

    return respond(200, {"eventId": event_id, "eventType": event_type, "status": "RECEIVED", "occurredAt": now})


# ---------------------------------------------------------------------------
# Verification visit request and status
# ---------------------------------------------------------------------------

def handle_verification_request(farmer: dict[str, Any], payload: dict[str, Any]):
    msid = farmer["msid"]
    request_id = str(uuid.uuid4())
    now = utcnow()

    farm_id = payload.get("farmId") or ""
    reason = str(payload.get("reason") or "farmer_requested")
    availability = payload.get("availability") or {}
    contact_phone = payload.get("contactPhone") or farmer.get("msisdn") or ""

    if not farm_id:
        # Default to first farm
        farms = items(msid, "FARM#")
        if farms:
            farm_id = farms[0].get("id") or ""

    request_record = {
        "id": request_id,
        "type": "VERIFICATION_REQUEST",
        "msid": msid,
        "farmId": farm_id,
        "reason": reason,
        "availability": availability,
        "contactPhone": contact_phone,
        "status": "PENDING",
        "requestedAt": now,
        "updatedAt": now,
        "notes": str(payload.get("notes") or "")[:500],
    }

    put_child(msid, f"VERIFY_REQUEST#{request_id}", request_record)

    # Also emit an intelligence event for downstream case creation
    put_child(msid, f"INTEL_EVENT#{str(uuid.uuid4())}", {
        "id": str(uuid.uuid4()),
        "eventType": "VERIFICATION_REQUIRED",
        "msid": msid,
        "payload": {"requestId": request_id, "farmId": farm_id, "reason": reason},
        "source": "farmer-app",
        "occurredAt": now,
        "status": "RECEIVED",
    })

    return respond(201, {
        "requestId": request_id,
        "status": "PENDING",
        "message": "Your visit request has been received. Our verification team will contact you.",
        "requestedAt": now,
    })


def handle_verification_status(farmer: dict[str, Any]):
    msid = farmer["msid"]
    requests = items(msid, "VERIFY_REQUEST#")
    requests.sort(key=lambda r: str(r.get("requestedAt") or ""), reverse=True)
    return respond(200, {"verificationRequests": requests})
