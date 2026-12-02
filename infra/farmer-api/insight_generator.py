"""Bedrock-powered farm insight generator for MkulimaScore.

Takes a farmer's raw data and generates 3-5 personalized, grounded Insight
objects that the frontend renders on the Insights screen and home feed.
Falls back to empty list when Bedrock is unavailable — the UI shows
whatever was last cached in DynamoDB rather than failing.
"""

from __future__ import annotations

import json
import os
import uuid
from datetime import datetime, timezone
from typing import Any

try:
    from agricultural_intelligence import build_intelligence_context
    _HAS_INTEL_ENGINE = True
except ImportError:
    _HAS_INTEL_ENGINE = False


BEDROCK_REGION = os.environ.get("BEDROCK_REGION") or os.environ.get("AWS_REGION") or "us-east-1"
BEDROCK_MODEL_ID = os.environ.get("BEDROCK_MODEL_ID") or ""
# Fallback if a separate, cheaper model is configured for insights
INSIGHT_MODEL_ID = os.environ.get("INSIGHT_MODEL_ID") or BEDROCK_MODEL_ID

SYSTEM = """You are a farm intelligence analyst for MkulimaScore, a Kenyan smallholder agricultural intelligence platform.

Given a farmer's data snapshot, generate 3 to 5 actionable farm insights as a JSON array.

RULES:
- Base every insight ONLY on data provided. Never invent numbers, prices, percentages, or statistics.
- If a data field is missing or zero, do not guess — skip that insight or note the gap.
- MkulimaScore does NOT offer loans or fund farmers. It helps farmers understand their readiness to access finance from partner institutions.
- Never promise a loan, credit approval, or specific credit amount.
- If 'agriculturalIntelligence' is present in the context, USE it: reflect evidenceQuality tier, cropSuitability findings, productionStage advisory and topRecommendations where relevant.
- If 'agriculturalIntelligence.topRecommendations' contains HIGH priority items, include at least one insight reflecting that recommendation.
- If 'agriculturalIntelligence.farmHealth' shows CONCERN, include a farm health insight.
- Keep 'value' short (1-6 words). Keep 'explanation' to 1-2 plain sentences.
- Tone 'attention' = farmer should act soon. 'positive' = good news / strength. 'neutral' = informational.
- Write in plain Kenyan English. If farmer language is 'sw', write in plain Kiswahili.
- 'sourceLabel' names the data source (e.g. "Your dairy records", "KAMIS market data", "MkulimaScore farm assessment").
- 'action' is optional — only add when there is a clear, safe next step.
- Return ONLY a valid JSON array — no markdown, no preamble, no explanation outside the array.

Each insight object schema (required fields starred):
{
  "id": "*unique string",
  "kind": "*farm | enterprise | geo | financial",
  "title": "*short title (3-8 words)",
  "value": "*key metric or state (1-6 words)",
  "explanation": "*1-2 sentence plain explanation",
  "tone": "*positive | neutral | attention",
  "sourceLabel": "*data source label",
  "updatedAt": "*ISO timestamp",
  "observationPeriod": "optional e.g. Last 90 days",
  "limitation": "optional caveat",
  "action": "optional next step (1 sentence)"
}"""


def generate_insights(
    farmer: dict[str, Any],
    farms: list[dict[str, Any]],
    enterprises: list[dict[str, Any]],
    records: list[dict[str, Any]],
    activity: list[dict[str, Any]],
    weather: dict[str, Any] | None,
    markets: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """Return a list of Insight dicts. Empty list on failure or no model configured."""
    model = INSIGHT_MODEL_ID
    if not model:
        return []
    try:
        import boto3  # type: ignore[import]
    except ImportError:
        print("INSIGHT_GEN_MISSING_BOTO3")
        return []

    now = datetime.now(timezone.utc).isoformat()
    context = _build_context(farmer, farms, enterprises, records, activity, weather, markets, now)

    # Enrich context with deterministic agricultural intelligence assessments
    if _HAS_INTEL_ENGINE:
        try:
            intel = build_intelligence_context(
                farmer=farmer,
                farms=farms,
                enterprises=enterprises,
                records=records,
                weather=weather,
                markets=markets,
            )
            context["agriculturalIntelligence"] = {
                "evidenceQuality": intel.get("evidenceQuality"),
                "cropSuitability": intel.get("cropSuitability"),
                "marketOpportunity": intel.get("marketOpportunity"),
                "productionStage": intel.get("productionStage"),
                "farmHealth": intel.get("farmHealth"),
                "topRecommendations": (intel.get("recommendations") or [])[:3],
            }
        except Exception as exc:
            print(f"INSIGHT_INTEL_ENGINE_ERR {type(exc).__name__} {exc}")

    prompt = json.dumps(context, ensure_ascii=True)

    try:
        client = boto3.client("bedrock-runtime", region_name=BEDROCK_REGION)
        response = client.converse(
            modelId=model,
            system=[{"text": SYSTEM}],
            messages=[{"role": "user", "content": [{"text": prompt}]}],
            inferenceConfig={"maxTokens": 900, "temperature": 0.3},
        )
        raw = response["output"]["message"]["content"][0]["text"]
        return _parse_insights(raw, now)
    except Exception as exc:
        print(f"INSIGHT_GEN_ERR {type(exc).__name__} {exc}")
        return []


def _build_context(
    farmer: dict[str, Any],
    farms: list[dict[str, Any]],
    enterprises: list[dict[str, Any]],
    records: list[dict[str, Any]],
    activity: list[dict[str, Any]],
    weather: dict[str, Any] | None,
    markets: list[dict[str, Any]],
    now: str,
) -> dict[str, Any]:
    profile = farmer.get("profile") if isinstance(farmer.get("profile"), dict) else {}
    farm = farms[0] if farms else {}
    primary = next((e for e in enterprises if e.get("primary")), enterprises[0] if enterprises else {})
    return {
        "requestedAt": now,
        "farmer": {
            "location": str(profile.get("location") or farm.get("location") or "unknown"),
            "language": str(profile.get("language") or "en"),
            "memberSince": str(profile.get("createdAt") or "")[:10] or None,
            "affiliations": len(profile.get("affiliations") or []),
        },
        "farm": {
            "location": str(farm.get("location") or "unknown"),
            "verification": str(farm.get("verification") or "reported"),
            "hasBoundary": bool(farm.get("boundary") or farm.get("areaHa")),
            "areaHa": farm.get("areaHa"),
            "count": len(farms),
        },
        "enterprises": [
            {
                "sector": str(e.get("sector") or ""),
                "name": str(e.get("name") or ""),
                "primary": bool(e.get("primary")),
                "productionValue": e.get("productionValue"),
                "productionMetric": str(e.get("productionMetric") or ""),
                "trendLabel": str(e.get("trendLabel") or ""),
                "summary": str(e.get("summary") or ""),
            }
            for e in enterprises[:4]
        ],
        "primaryEnterprise": {
            "sector": str(primary.get("sector") or ""),
            "name": str(primary.get("name") or ""),
            "productionValue": primary.get("productionValue"),
            "productionMetric": str(primary.get("productionMetric") or ""),
        } if primary else None,
        "records": {
            "total": len(records),
            "types": list({str(r.get("category") or r.get("kind") or "") for r in records if r.get("category") or r.get("kind")}),
        },
        "recentActivity": [
            {"title": str(a.get("title") or "")[:80], "occurredAt": str(a.get("occurredAt") or "")[:10]}
            for a in activity[:3]
        ],
        "weather": {
            "condition": str(weather.get("condition") or ""),
            "rainProbabilityPct": weather.get("rainProbabilityPct"),
            "rainMm": weather.get("rainMm"),
            "fieldActivityNote": str(weather.get("fieldActivityNote") or ""),
        } if weather else None,
        "nearbyMarkets": [
            {
                "commodity": str(m.get("commodity") or ""),
                "observedPrice": m.get("observedPrice") if m.get("observedPrice") is not None else (
                    f"KES {m['canonicalPrice']}/kg" if m.get("canonicalPrice") is not None else None
                ),
                "marketScope": str(m.get("marketScope") or m.get("name") or ""),
                "movementLabel": str(m.get("movementLabel") or m.get("freshnessLabel") or ""),
            }
            for m in markets[:5]
            if m.get("commodity") and (m.get("observedPrice") is not None or m.get("canonicalPrice") is not None)
        ],
        "instruction": (
            "Generate 3-5 insights grounded ONLY in this data. "
            "Cover farm profile completeness, enterprise performance, market opportunity and weather readiness where data exists. "
            "Return a JSON array only."
        ),
    }


def _parse_insights(raw: str, now: str) -> list[dict[str, Any]]:
    if not raw:
        return []
    cleaned = raw.strip()
    if cleaned.startswith("```"):
        cleaned = cleaned.strip("`")
        if cleaned.startswith("json"):
            cleaned = cleaned[4:].strip()
    start = cleaned.find("[")
    end = cleaned.rfind("]")
    if start < 0 or end <= start:
        return []
    try:
        items = json.loads(cleaned[start: end + 1])
    except json.JSONDecodeError:
        print(f"INSIGHT_GEN_JSON_ERR raw={cleaned[:200]}")
        return []
    if not isinstance(items, list):
        return []

    result = []
    valid_kinds = {"farm", "enterprise", "geo", "financial"}
    valid_tones = {"positive", "neutral", "attention"}
    for item in items:
        if not isinstance(item, dict):
            continue
        kind = str(item.get("kind") or "farm")
        if kind not in valid_kinds:
            kind = "farm"
        tone = str(item.get("tone") or "neutral")
        if tone not in valid_tones:
            tone = "neutral"
        title = str(item.get("title") or "")[:120]
        value = str(item.get("value") or "")[:80]
        explanation = str(item.get("explanation") or "")[:400]
        if not title or not explanation:
            continue
        result.append({
            "id": str(item.get("id") or uuid.uuid4()),
            "kind": kind,
            "title": title,
            "value": value,
            "explanation": explanation,
            "tone": tone,
            "sourceLabel": str(item.get("sourceLabel") or "MkulimaScore analysis")[:120],
            "updatedAt": now,
            "observationPeriod": str(item.get("observationPeriod") or "")[:60] or None,
            "limitation": str(item.get("limitation") or "")[:200] or None,
            "action": str(item.get("action") or "")[:200] or None,
        })
    return result[:5]
