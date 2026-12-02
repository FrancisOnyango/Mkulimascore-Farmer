"""Farmer-safe projection views and write endpoints wired to Core MkulimaScore.

Implements:
- GET /api/v1/farmer/farms/{farm_id}
- GET /api/v1/farmer/enterprises/{enterprise_id}
- GET /api/v1/farmer/soil
- GET /api/v1/farmer/crops
- GET /api/v1/farmer/livestock
- GET /api/v1/farmer/water
- GET /api/v1/farmer/financial-products
- POST /api/v1/farmer/corrections
- POST /api/v1/farmer/permissions/{id}/grant
- POST /api/v1/farmer/permissions/{id}/revoke
- POST /api/v1/farmer/devices/push-token
"""

from __future__ import annotations

import json
import re
import urllib.request
import uuid
from datetime import datetime, timezone
from typing import Any, Callable

from pipeline_bridge import (
    _to_item,
    dispatch_outbox_item,
    enrich_farm_geo,
    enqueue_outbox,
    fetch_institution_catalog,
    land_raw_evidence,
)

LIVESTOCK_SECTORS = {"dairy", "livestock", "poultry", "goats", "sheep", "fisheries", "apiculture", "beef"}
GEO_PUBLIC_URL = "https://kupppexep9.us-east-1.awsapprunner.com"


def _utcnow() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def _parse_float(val: Any) -> float | None:
    if val is None:
        return None
    try:
        return float(val)
    except (TypeError, ValueError):
        m = re.search(r"-?\d+(?:\.\d+)?", str(val))
        return float(m.group(0)) if m else None


def handle_view_routes(
    *,
    method: str,
    path: str,
    farmer: dict[str, Any],
    table,
    body: dict[str, Any],
    respond: Callable[[int, dict | list], dict],
    items: Callable[[str, str], list[dict[str, Any]]],
    save_profile: Callable[[str, dict[str, Any]], None],
) -> dict | None:
    msid = farmer["msid"]

    # Single-entity reads
    m = re.fullmatch(r"/api/v1/farmer/farms/([^/]+)", path)
    if m and method == "GET":
        farm_id = m.group(1)
        farm = next((f for f in items(msid, "FARM#") if str(f.get("id")) == farm_id), None)
        if not farm:
            return respond(404, {"detail": "FARM_NOT_FOUND"})
        return respond(200, {"farm": farm})

    m = re.fullmatch(r"/api/v1/farmer/enterprises/([^/]+)", path)
    if m and method == "GET":
        ent_id = m.group(1)
        ent = next((e for e in items(msid, "ENTERPRISE#") if str(e.get("id")) == ent_id), None)
        if not ent:
            return respond(404, {"detail": "ENTERPRISE_NOT_FOUND"})
        return respond(200, {"enterprise": ent})

    if path == "/api/v1/farmer/soil" and method == "GET":
        return respond(200, {"soil_profiles": _build_soil_profiles(table, msid, items(msid, "FARM#"), items(msid, "RECORD#"))})

    if path == "/api/v1/farmer/crops" and method == "GET":
        return respond(200, {"crop_indicators": _build_crop_indicators(table, msid, items(msid, "FARM#"), items(msid, "ENTERPRISE#"))})

    if path == "/api/v1/farmer/livestock" and method == "GET":
        return respond(200, {"livestock_indicators": _build_livestock_indicators(msid, items(msid, "FARM#"), items(msid, "ENTERPRISE#"), items(msid, "RECORD#"))})

    if path == "/api/v1/farmer/water" and method == "GET":
        return respond(200, {"water_indicators": _build_water_indicators(table, msid, items(msid, "FARM#"), items(msid, "WEATHER#"))})

    if path == "/api/v1/farmer/financial-products" and method == "GET":
        return respond(200, {"financial_products": _build_financial_products(table, items(msid, "ENTERPRISE#"))})

    if path == "/api/v1/farmer/corrections" and method == "POST":
        return _create_correction(table, msid, farmer["profile"], body, respond, save_profile, items(msid, "FARM#"))

    m = re.fullmatch(r"/api/v1/farmer/permissions/([^/]+)/grant", path)
    if m and method == "POST":
        return _update_consent(table, msid, m.group(1), "active", body, respond, farmer["profile"], items(msid, "FARM#"))

    m = re.fullmatch(r"/api/v1/farmer/permissions/([^/]+)/revoke", path)
    if m and method == "POST":
        return _update_consent(table, msid, m.group(1), "revoked", body, respond, farmer["profile"], items(msid, "FARM#"))

    if path == "/api/v1/farmer/devices/push-token" and method == "POST":
        return _register_push_token(table, msid, body, respond)

    return None


def _build_soil_profiles(
    table,
    msid: str,
    farms: list[dict[str, Any]],
    records: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    now = _utcnow()
    profiles: list[dict[str, Any]] = []
    for farm in farms:
        farm_id = str(farm.get("id") or "")
        if not farm_id:
            continue
        geo = enrich_farm_geo(table, msid, farm) if farm.get("latitude") is not None else None
        climate = (geo or {}).get("climate_exposure") if isinstance(geo, dict) else {}
        admin = (geo or {}).get("admin_boundary") if isinstance(geo, dict) else {}
        slope_deg = _parse_float((climate or {}).get("slope_degrees"))
        soil_suit = _parse_float((climate or {}).get("soil_suitability_score"))
        slope_class = None
        if slope_deg is not None:
            slope_class = "flat" if slope_deg < 2 else "gentle" if slope_deg < 6 else "moderate" if slope_deg < 15 else "steep"

        has_lab = any(
            str(r.get("associatedFarmId") or "") == farm_id and "soil" in str(r.get("category") or r.get("title") or "").lower()
            for r in records
        )
        location_label = str(admin.get("county") or farm.get("location") or "your farm")
        limitations = [
            "Regional soil and terrain context — not a laboratory soil sample.",
            "Upload a lab soil test if available for fertilizer dosing.",
        ]
        if farm.get("latitude") is None:
            limitations.insert(0, "Mark your farm GPS coordinates to unlock spatial soil context.")

        profiles.append({
            "id": f"soil-{farm_id}",
            "farmId": farm_id,
            "source": "LABORATORY_TEST" if has_lab else "SOILGRIDS",
            "spatialResolutionM": 250 if farm.get("latitude") is not None else None,
            "estimatedPh": None,
            "phClass": None,
            "estimatedTexture": None,
            "textureClass": None,
            "estimatedOrganicCarbonPct": None,
            "estimatedNitrogenPct": None,
            "estimatedBulkDensityGcm3": None,
            "drainageClass": None,
            "depthCm": None,
            "slopeClass": slope_class,
            "erosionRisk": "moderate" if slope_class in ("moderate", "steep") else ("low" if slope_class else None),
            "limitations": limitations,
            "measurementType": "LABORATORY_TEST" if has_lab else "MODELLED_ESTIMATE",
            "confidence": "moderate" if soil_suit is not None else "low",
            "datasetVersion": (admin or {}).get("source_layer_version") or "core-geo-v1",
            "generatedAt": now,
            "advisorySummary": (
                f"Terrain context loaded for {location_label}."
                if farm.get("latitude") is not None
                else f"Mark {farm.get('name') or 'this farm'} on the map to fetch regional soil context."
            ),
            "advisoryAction": "Record any soil test or lime/manure application under Farm Records.",
        })
    return profiles


def _fetch_public_eo_for_county(county: str | None) -> dict[str, Any] | None:
    try:
        url = f"{GEO_PUBLIC_URL}/v1/public/eo/observations?limit=5"
        req = urllib.request.Request(url, headers={"Accept": "application/json"})
        with urllib.request.urlopen(req, timeout=3) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            rows = data.get("observations") or data.get("items") or []
            if county and isinstance(rows, list):
                c_low = county.lower()
                match = next((r for r in rows if c_low in str(r.get("county") or r.get("admin_name") or "").lower()), None)
                if match:
                    return match
            return rows[0] if isinstance(rows, list) and rows else None
    except Exception:
        return None


def _build_crop_indicators(
    table,
    msid: str,
    farms: list[dict[str, Any]],
    enterprises: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    now = _utcnow()
    indicators: list[dict[str, Any]] = []
    farms_by_id = {str(f.get("id")): f for f in farms if f.get("id")}
    default_farm = farms[0] if farms else None

    for ent in enterprises:
        sector = str(ent.get("sector") or "").lower()
        if sector in LIVESTOCK_SECTORS:
            continue
        ent_id = str(ent.get("id") or "")
        farm = farms_by_id.get(str(ent.get("farmId") or "")) or default_farm
        if not ent_id or not farm or not farm.get("id"):
            continue
        farm_id = str(farm["id"])
        geo = enrich_farm_geo(table, msid, farm) if farm.get("latitude") is not None else None
        climate = (geo or {}).get("climate_exposure") if isinstance(geo, dict) else {}
        ndvi = _parse_float((climate or {}).get("ndvi_mean"))
        ndvi_anom = _parse_float((climate or {}).get("ndvi_anomaly_index"))

        if ndvi is None and farm.get("location"):
            eo = _fetch_public_eo_for_county(str(farm.get("location")))
            if isinstance(eo, dict):
                ndvi = _parse_float(eo.get("ndvi") or eo.get("ndvi_mean"))

        condition_class = "unknown"
        condition_label = "Satellite check pending farm GPS"
        if ndvi is not None:
            if ndvi_anom is not None and ndvi_anom < 0.35:
                condition_class = "stress_possible"
                condition_label = "Below-normal vegetation signal"
            elif ndvi >= 0.45:
                condition_class = "stable"
                condition_label = "Healthy vegetation cover"
            else:
                condition_class = "stress_possible"
                condition_label = "Moderate or sparse canopy"
        elif farm.get("latitude") is not None:
            condition_label = "Awaiting cloud-free satellite pass"

        indicators.append({
            "id": f"crop-{ent_id}",
            "farmId": farm_id,
            "enterpriseId": ent_id,
            "cropName": ent.get("name") or sector.title() or "Crop",
            "currentStage": "active_season",
            "stageLabel": str(ent.get("trendLabel") or "Recorded enterprise"),
            "conditionLabel": condition_label,
            "conditionClass": condition_class,
            "vegetationIndex": round(ndvi, 3) if ndvi is not None else None,
            "referenceIndex": None,
            "recommendedAction": "Walk the plot and log crop stage or pest observations if leaves look stressed.",
            "watchList": ["Monitor rainfall and leaf colour weekly."],
            "source": "SENTINEL2" if ndvi is not None else "MODEL",
            "spatialResolutionM": 10 if ndvi is not None else None,
            "measurementType": "SATELLITE_DERIVED" if ndvi is not None else "MODELLED_ESTIMATE",
            "confidence": "moderate" if ndvi is not None else "low",
            "limitations": [
                "Satellite vegetation indices can be affected by cloud cover and mixed pixels.",
                "Always inspect the crop in the field before applying inputs.",
            ],
            "observationDate": now[:10],
            "updatedAt": now,
        })
    return indicators


def _build_livestock_indicators(
    msid: str,
    farms: list[dict[str, Any]],
    enterprises: list[dict[str, Any]],
    records: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    now = _utcnow()
    indicators: list[dict[str, Any]] = []
    farms_by_id = {str(f.get("id")): f for f in farms if f.get("id")}
    default_farm = farms[0] if farms else None

    for ent in enterprises:
        sector = str(ent.get("sector") or "").lower()
        if sector not in LIVESTOCK_SECTORS:
            continue
        ent_id = str(ent.get("id") or "")
        farm = farms_by_id.get(str(ent.get("farmId") or "")) or default_farm
        if not ent_id or not farm or not farm.get("id"):
            continue

        ent_records = [r for r in records if str(r.get("associatedEnterpriseId") or "") == ent_id]
        prod_num = _parse_float(ent.get("productionValue"))
        metric = str(ent.get("productionMetric") or "").lower()
        daily_yield = prod_num if ("l" in metric or "litre" in metric or "milk" in metric or sector == "dairy") else None

        health_class = "good" if ent_records or prod_num is not None else "unknown"
        health_label = (
            f"Active logs ({len(ent_records)} records)"
            if ent_records
            else ("Production logged by you" if prod_num is not None else "No recent herd logs")
        )
        trend_raw = str(ent.get("trendLabel") or "").lower()
        yield_trend = "up" if "up" in trend_raw or "grow" in trend_raw else ("down" if "down" in trend_raw or "drop" in trend_raw else ("flat" if ent.get("trendLabel") else None))

        indicators.append({
            "id": f"livestock-{ent_id}",
            "farmId": str(farm["id"]),
            "enterpriseId": ent_id,
            "species": "Dairy cattle" if sector == "dairy" else str(ent.get("name") or sector.title()),
            "herdSize": None,
            "lactatingCount": None,
            "healthClass": health_class,
            "healthLabel": health_label,
            "dailyYieldL": daily_yield,
            "yieldTrend": yield_trend,
            "recommendedAction": "Keep daily milk/egg output and vaccination or vet receipts updated.",
            "watchList": ["Check water intake and feed stock during dry spells."],
            "source": "FARMER_REPORTED",
            "measurementType": "FIELD_OBSERVATION",
            "confidence": "moderate" if ent_records else "low",
            "limitations": ["Based on your farmer-reported records, not an on-farm veterinary inspection."],
            "observedAt": now,
            "updatedAt": now,
        })
    return indicators


def _build_water_indicators(
    table,
    msid: str,
    farms: list[dict[str, Any]],
    weather_rows: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    now = _utcnow()
    indicators: list[dict[str, Any]] = []
    for farm in farms:
        farm_id = str(farm.get("id") or "")
        if not farm_id:
            continue
        geo = enrich_farm_geo(table, msid, farm) if farm.get("latitude") is not None else None
        climate = (geo or {}).get("climate_exposure") if isinstance(geo, dict) else {}
        drought_risk = _parse_float((climate or {}).get("drought_risk_index"))
        water_score = _parse_float((climate or {}).get("water_access_score"))
        annual_rain = _parse_float((climate or {}).get("annual_rainfall_mm"))

        w = next((row for row in weather_rows if str(row.get("farmId") or "") == farm_id), weather_rows[0] if weather_rows else None)
        rain_mm = _parse_float((w or {}).get("rainMm"))

        if drought_risk is not None and drought_risk >= 0.7:
            avail_class = "scarce"
            avail_label = "Elevated seasonal dry-spell risk"
            irrig_class = "required"
            irrig_label = "Water conservation or irrigation advised"
        elif water_score is not None and water_score >= 0.5:
            avail_class = "adequate"
            avail_label = "Moderate moisture & water access"
            irrig_class = "supplemental"
            irrig_label = "Supplemental watering during dry windows"
        elif farm.get("waterSource") or farm.get("irrigation"):
            avail_class = "marginal"
            avail_label = f"Source: {farm.get('waterSource') or farm.get('irrigation')}"
            irrig_class = "supplemental"
            irrig_label = "Plan storage ahead of dry weeks"
        else:
            avail_class = "unknown"
            avail_label = "Add water source or farm GPS"
            irrig_class = None
            irrig_label = None

        indicators.append({
            "id": f"water-{farm_id}",
            "farmId": farm_id,
            "availabilityClass": avail_class,
            "availabilityLabel": avail_label,
            "soilMoisturePct": None,
            "soilMoistureClass": None,
            "rainfallDeficitMm": round(max(0.0, 50.0 - rain_mm), 1) if rain_mm is not None else None,
            "rainfallDeficitPeriodDays": 7 if rain_mm is not None else None,
            "irrigationNeedClass": irrig_class,
            "irrigationNeedLabel": irrig_label,
            "primaryWaterSource": farm.get("waterSource") or farm.get("irrigation") or None,
            "sourceReliabilityClass": "seasonal" if (farm.get("waterSource") or annual_rain) else None,
            "recommendedAction": "Record your primary water source and storage capacity on the farm profile.",
            "watchList": ["Check 7-day rain outlook before planting or top-dressing."],
            "source": "ERA5" if geo else "FARMER_REPORTED",
            "spatialResolutionM": 9000 if geo else None,
            "measurementType": "MODELLED_ESTIMATE" if geo else "FIELD_OBSERVATION",
            "confidence": "moderate" if geo else "low",
            "limitations": [
                "Regional rainfall/water estimates do not measure your tank, borehole, or soil directly.",
            ],
            "observationDate": now[:10],
            "updatedAt": now,
        })
    return indicators


def _build_financial_products(table, enterprises: list[dict[str, Any]]) -> list[dict[str, Any]]:
    now = _utcnow()
    catalog = fetch_institution_catalog(table)
    sectors = sorted({str(e.get("sector") or "").lower() for e in enterprises if e.get("sector")}) or ["dairy", "maize"]

    mapped: list[dict[str, Any]] = []
    # Map relevant institution catalog offerings without promising approval
    type_map = {
        "connect_credit": ("loan", "Partner Credit Readiness Sharing", "Share verified farm & production evidence with participating SACCOs or banks when you choose."),
        "earth_lite": ("insurance", "Weather & Crop Index Protection Info", "Supports parametric weather and satellite evidence for participating agricultural insurers."),
        "bureau_enrichment": ("input_credit", "Seasonal Input Readiness Profile", "Helps participating agro-dealers and co-ops evaluate seasonal input financing requests."),
    }
    for item in catalog:
        key = str(item.get("product_key") or "")
        if key not in type_map:
            continue
        p_type, title, desc = type_map[key]
        mapped.append({
            "id": f"core-cat-{key}",
            "institution": "MkulimaScore Partner Network",
            "productName": title,
            "productType": p_type,
            "description": desc,
            "targetSectors": sectors,
            "minAmountKes": None,
            "maxAmountKes": None,
            "tenorLabel": "Set by partner institution",
            "interestRateLabel": "Set by partner institution",
            "coverageLabel": "Consent required before sharing",
            "eligibilityHighlights": [
                "Complete your farm boundary and keep 30+ days of production/sales logs.",
                "MkulimaScore does not issue loans; institutions make all final decisions.",
            ],
            "applyRoute": "/(tabs)/passport",
            "badge": "Partner network",
            "updatedAt": now,
        })
    return mapped


def _create_correction(
    table,
    msid: str,
    profile: dict[str, Any],
    body: dict[str, Any],
    respond: Callable[[int, dict | list], dict],
    save_profile: Callable[[str, dict[str, Any]], None],
    farms: list[dict[str, Any]],
) -> dict:
    now = _utcnow()
    case_id = str(body.get("id") or uuid.uuid4())
    case = {
        "id": case_id,
        "entityType": body.get("entityType") or "farm",
        "entityId": body.get("entityId"),
        "field": body.get("field"),
        "currentValue": body.get("currentValue"),
        "proposedValue": body.get("proposedValue"),
        "reason": str(body.get("reason") or "")[:500],
        "evidenceUri": body.get("evidenceUri"),
        "status": "DISPUTED",
        "farmerLabel": "You challenged this",
        "verification": "SELF_REPORTED",
        "createdAt": now,
    }
    table.put_item(Item=_to_item({**case, "pk": f"FARMER#{msid}", "sk": f"CORRECTION#{case_id}"}))
    updated_profile = dict(profile)
    updated_profile["lastUpdated"] = now
    updated_profile["recordFreshness"] = "Correction pending review"
    save_profile(msid, updated_profile)

    envelope = {
        "operation_id": case_id,
        "operation_type": "FARMER_CORRECTION_SUBMITTED",
        "source": "FARMER_APP",
        "farmer_msid": msid,
        "schema_version": "farmer-activity-v1",
        "captured_at": now,
        "reported_at": now,
        "payload": case,
    }
    raw_key, _ = land_raw_evidence(msid, case_id, envelope)
    outbox = enqueue_outbox(table, msid, case_id, "FARMER_CORRECTION_SUBMITTED", raw_key, envelope)
    dispatch_outbox_item(table, outbox, farmer_profile=updated_profile, farms=farms)
    return respond(202, {"status": "ACCEPTED", "correction": case, "outboxStatus": outbox.get("state")})


def _update_consent(
    table,
    msid: str,
    consent_id: str,
    new_status: str,
    body: dict[str, Any],
    respond: Callable[[int, dict | list], dict],
    profile: dict[str, Any],
    farms: list[dict[str, Any]],
) -> dict:
    now = _utcnow()
    existing = table.get_item(Key={"pk": f"FARMER#{msid}", "sk": f"CONSENT#{consent_id}"}).get("Item") or {}
    consent = {
        "id": consent_id,
        "institution": body.get("institution") or existing.get("institution") or "Mkulima Passport",
        "purpose": body.get("purpose") or existing.get("purpose") or "farmer-app-consent-v1",
        "status": new_status,
        "grantedAt": existing.get("grantedAt") or (now if new_status == "active" else None),
        "revokedAt": now if new_status == "revoked" else None,
        "expiresAt": body.get("expiresAt") or existing.get("expiresAt"),
        "scopes": body.get("scopes") or existing.get("scopes") or ["Farm profile"],
        "updatedAt": now,
    }
    table.put_item(Item=_to_item({**consent, "pk": f"FARMER#{msid}", "sk": f"CONSENT#{consent_id}"}))

    op_id = str(uuid.uuid4())
    op_type = "CONSENT_REVOKED" if new_status == "revoked" else "CONSENT_GRANTED"
    envelope = {
        "operation_id": op_id,
        "operation_type": op_type,
        "source": "FARMER_APP",
        "farmer_msid": msid,
        "schema_version": "farmer-consent-v1",
        "captured_at": now,
        "reported_at": now,
        "payload": consent,
    }
    raw_key, _ = land_raw_evidence(msid, op_id, envelope)
    outbox = enqueue_outbox(table, msid, op_id, op_type, raw_key, envelope)
    dispatch_outbox_item(table, outbox, farmer_profile=profile, farms=farms)
    return respond(200, {"status": "ACCEPTED", "permission": consent, "outboxStatus": outbox.get("state")})


def _register_push_token(
    table,
    msid: str,
    body: dict[str, Any],
    respond: Callable[[int, dict | list], dict],
) -> dict:
    token = str(body.get("token") or body.get("pushToken") or "").strip()
    if not token:
        return respond(400, {"detail": "PUSH_TOKEN_REQUIRED"})
    device_id = str(body.get("deviceId") or body.get("device_id") or "default")
    now = _utcnow()
    item = {
        "deviceId": device_id,
        "platform": str(body.get("platform") or "unknown")[:30],
        "pushToken": token[:400],
        "updatedAt": now,
    }
    table.put_item(Item=_to_item({**item, "pk": f"FARMER#{msid}", "sk": f"DEVICE#{device_id}"}))
    return respond(200, {"status": "ACCEPTED", "deviceId": device_id})
