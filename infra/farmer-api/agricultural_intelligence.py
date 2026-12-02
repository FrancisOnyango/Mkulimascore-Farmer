"""MkulimaScore Agricultural Intelligence Engine.

Fuses farm observations, EO data, agronomic rules and market intelligence
into confidence-scored assessments and structured recommendations.

This module provides deterministic groundings that LLM-generated insight cards
must respect — soil class, crop suitability, market accessibility, evidence
quality, production stage — without hallucinating numbers or statistics.

Design principles:
  - Every claim references its source (EO, farmer record, agri rule).
  - Confidence scores reflect evidence quality, not optimism.
  - Recommendations are graded: HIGH (act now), MEDIUM (plan for it), LOW (advisory).
  - No financial commitments, loan approvals or credit amounts.
"""

from __future__ import annotations

import math
from datetime import datetime, timezone
from typing import Any


# ---------------------------------------------------------------------------
# Public entry point
# ---------------------------------------------------------------------------

def build_intelligence_context(
    farmer: dict[str, Any],
    farms: list[dict[str, Any]],
    enterprises: list[dict[str, Any]],
    records: list[dict[str, Any]],
    weather: dict[str, Any] | None,
    markets: list[dict[str, Any]],
    eo_observations: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Return enriched intelligence context for a farmer.

    This output is consumed by insight_generator.py to build a richer Bedrock
    prompt, and by ask_orchestrator as grounding context for Ask Mkulima.
    """
    now = _utcnow()
    farm = farms[0] if farms else {}
    primary = _primary_enterprise(enterprises)

    evidence = evaluate_evidence_quality(farmer, farms, enterprises, records)
    suitability = evaluate_crop_suitability(primary, farm, eo_observations or []) if primary else None
    market_opp = evaluate_market_opportunity(primary, markets) if primary else None
    production_stage = evaluate_production_stage(primary) if primary else None
    farm_health = evaluate_farm_health(farm, eo_observations or [])
    recommendations = build_recommendation_set(
        evidence=evidence,
        suitability=suitability,
        market_opp=market_opp,
        production_stage=production_stage,
        farm_health=farm_health,
        weather=weather,
    )

    return {
        "generatedAt": now,
        "evidenceQuality": evidence,
        "cropSuitability": suitability,
        "marketOpportunity": market_opp,
        "productionStage": production_stage,
        "farmHealth": farm_health,
        "recommendations": recommendations,
        "intelligenceVersion": "1.0",
    }


# ---------------------------------------------------------------------------
# Evidence quality assessment
# ---------------------------------------------------------------------------

def evaluate_evidence_quality(
    farmer: dict[str, Any],
    farms: list[dict[str, Any]],
    enterprises: list[dict[str, Any]],
    records: list[dict[str, Any]],
) -> dict[str, Any]:
    """Score evidence completeness across identity, farm, enterprise and production."""
    profile = farmer.get("profile") if isinstance(farmer.get("profile"), dict) else {}
    farm = farms[0] if farms else {}

    checks = {
        "has_name": bool(profile.get("fullName") or profile.get("name")),
        "has_phone": bool(farmer.get("msisdn") or profile.get("phone")),
        "has_national_id": bool(profile.get("nationalId")),
        "has_location": bool(farm.get("location") or farm.get("lat")),
        "has_boundary": bool(farm.get("boundary") or farm.get("areaHa")),
        "has_enterprise": len(enterprises) > 0,
        "has_production_records": len(records) > 0,
        "has_multiple_records": len(records) >= 3,
        "has_verified_farm": str(farm.get("verification") or "") in ("verified", "satellite-confirmed"),
    }

    score = sum(1 for v in checks.values() if v)
    max_score = len(checks)
    pct = round(score / max_score * 100)

    if pct >= 78:
        tier = "STRONG"
        label = "Strong evidence base"
    elif pct >= 56:
        tier = "MODERATE"
        label = "Moderate evidence — some gaps"
    elif pct >= 34:
        tier = "PARTIAL"
        label = "Partial evidence — key gaps present"
    else:
        tier = "WEAK"
        label = "Limited evidence — significant gaps"

    gaps = [k for k, v in checks.items() if not v]

    return {
        "tier": tier,
        "score": pct,
        "label": label,
        "gaps": gaps,
        "checks": checks,
    }


# ---------------------------------------------------------------------------
# Crop / livestock suitability
# ---------------------------------------------------------------------------

def evaluate_crop_suitability(
    enterprise: dict[str, Any],
    farm: dict[str, Any],
    eo_observations: list[dict[str, Any]],
) -> dict[str, Any] | None:
    from agri_rules import get_value_chain_rules  # local import to avoid circular
    sector = str(enterprise.get("sector") or "").lower()
    rules = get_value_chain_rules(sector)
    if not rules:
        return None

    altitude = _eo_value(eo_observations, "altitude_m") or farm.get("altitudeM")
    annual_rainfall = _eo_value(eo_observations, "annual_rainfall_mm") or farm.get("annualRainfallMm")
    soil_ph = _eo_value(eo_observations, "soil_ph") or farm.get("soilPh")
    temperature_mean = _eo_value(eo_observations, "temperature_mean_c")

    findings: list[dict[str, Any]] = []

    if altitude is not None and rules.get("altitude_min") and rules.get("altitude_max"):
        in_range = rules["altitude_min"] <= altitude <= rules["altitude_max"]
        findings.append({
            "parameter": "altitude",
            "value": altitude,
            "unit": "m",
            "suitable": in_range,
            "range": f"{rules['altitude_min']}–{rules['altitude_max']} m",
            "source": "EO" if _eo_value(eo_observations, "altitude_m") else "farm_profile",
        })

    if annual_rainfall is not None and rules.get("rainfall_min") and rules.get("rainfall_max"):
        in_range = rules["rainfall_min"] <= annual_rainfall <= rules["rainfall_max"]
        findings.append({
            "parameter": "rainfall",
            "value": annual_rainfall,
            "unit": "mm/yr",
            "suitable": in_range,
            "range": f"{rules['rainfall_min']}–{rules['rainfall_max']} mm/yr",
            "source": "EO" if _eo_value(eo_observations, "annual_rainfall_mm") else "farm_profile",
        })

    if soil_ph is not None and rules.get("soil_ph_min") and rules.get("soil_ph_max"):
        in_range = rules["soil_ph_min"] <= soil_ph <= rules["soil_ph_max"]
        findings.append({
            "parameter": "soil_ph",
            "value": soil_ph,
            "unit": "pH",
            "suitable": in_range,
            "range": f"{rules['soil_ph_min']}–{rules['soil_ph_max']} pH",
            "source": "EO" if _eo_value(eo_observations, "soil_ph") else "farm_profile",
        })

    if not findings:
        return {"sector": sector, "assessed": False, "reason": "insufficient_eo_data"}

    suitable_count = sum(1 for f in findings if f["suitable"])
    total = len(findings)
    overall = "SUITABLE" if suitable_count == total else ("MARGINAL" if suitable_count >= total / 2 else "UNSUITABLE")

    return {
        "sector": sector,
        "assessed": True,
        "overall": overall,
        "parameters": findings,
        "confidence": "HIGH" if len(findings) >= 3 else ("MEDIUM" if len(findings) >= 2 else "LOW"),
        "rules_source": rules.get("source", "MkulimaScore Agri Rules v1"),
    }


# ---------------------------------------------------------------------------
# Market opportunity
# ---------------------------------------------------------------------------

def evaluate_market_opportunity(
    enterprise: dict[str, Any],
    markets: list[dict[str, Any]],
) -> dict[str, Any] | None:
    sector = str(enterprise.get("sector") or "").lower()
    commodity = _sector_to_commodity(sector)
    if not commodity or not markets:
        return None

    relevant = [
        m for m in markets
        if str(m.get("commodity") or "").lower() == commodity.lower()
        and m.get("canonicalPrice") is not None
    ]
    if not relevant:
        relevant = markets[:3]

    if not relevant:
        return {"sector": sector, "assessed": False, "reason": "no_market_data"}

    prices = [float(m["canonicalPrice"]) for m in relevant if m.get("canonicalPrice") is not None]
    distances = [float(m["km"]) for m in relevant if m.get("km") is not None]
    nearest = relevant[0] if relevant else None

    return {
        "sector": sector,
        "commodity": commodity,
        "assessed": True,
        "nearestMarket": {
            "name": nearest.get("name"),
            "km": nearest.get("km"),
            "distanceLabel": nearest.get("distanceLabel"),
            "priceKesPerKg": nearest.get("canonicalPrice"),
            "freshnessLabel": nearest.get("freshnessLabel"),
        } if nearest else None,
        "priceRange": {
            "min": min(prices),
            "max": max(prices),
            "mean": round(sum(prices) / len(prices), 2),
            "currency": "KES",
            "unit": "kg",
        } if prices else None,
        "accessibilityScore": _accessibility_score(distances),
        "marketCount": len(relevant),
    }


# ---------------------------------------------------------------------------
# Production stage
# ---------------------------------------------------------------------------

def evaluate_production_stage(enterprise: dict[str, Any]) -> dict[str, Any] | None:
    from agri_rules import get_production_calendar
    sector = str(enterprise.get("sector") or "").lower()
    calendar = get_production_calendar(sector)
    if not calendar:
        return None

    month = datetime.now(timezone.utc).month
    current_stage = None
    upcoming = []
    for stage in calendar:
        months = stage.get("months", [])
        if month in months:
            current_stage = stage
        elif any(m > month for m in months):
            upcoming.append(stage)

    return {
        "sector": sector,
        "currentMonth": month,
        "currentStage": current_stage,
        "upcomingStages": upcoming[:2],
        "calendarSource": "MkulimaScore Kenya Agri Calendar v1",
    }


# ---------------------------------------------------------------------------
# Farm health from EO
# ---------------------------------------------------------------------------

def evaluate_farm_health(
    farm: dict[str, Any],
    eo_observations: list[dict[str, Any]],
) -> dict[str, Any]:
    ndvi = _eo_value(eo_observations, "ndvi")
    ndwi = _eo_value(eo_observations, "ndwi")
    soil_moisture = _eo_value(eo_observations, "soil_moisture")

    indicators: list[dict[str, Any]] = []

    if ndvi is not None:
        if ndvi >= 0.6:
            status, label = "GOOD", "Healthy vegetation cover"
        elif ndvi >= 0.3:
            status, label = "MODERATE", "Moderate vegetation — monitor crop stress"
        else:
            status, label = "CONCERN", "Low vegetation — possible stress or bare soil"
        indicators.append({"indicator": "ndvi", "value": round(ndvi, 3), "status": status, "label": label})

    if ndwi is not None:
        if ndwi >= 0.1:
            water_status, water_label = "ADEQUATE", "Adequate water content"
        elif ndwi >= -0.1:
            water_status, water_label = "MODERATE", "Moderate water stress possible"
        else:
            water_status, water_label = "STRESS", "Water stress likely — consider irrigation"
        indicators.append({"indicator": "ndwi", "value": round(ndwi, 3), "status": water_status, "label": water_label})

    if soil_moisture is not None:
        if soil_moisture >= 0.3:
            sm_status, sm_label = "GOOD", "Good soil moisture"
        elif soil_moisture >= 0.15:
            sm_status, sm_label = "MODERATE", "Moderate soil moisture"
        else:
            sm_status, sm_label = "LOW", "Low soil moisture — monitor for drought stress"
        indicators.append({"indicator": "soil_moisture", "value": round(soil_moisture, 3), "status": sm_status, "label": sm_label})

    if not indicators:
        return {"assessed": False, "reason": "no_eo_data"}

    concern_count = sum(1 for i in indicators if i["status"] in ("CONCERN", "STRESS", "LOW"))
    overall = "CONCERN" if concern_count >= 2 else ("MODERATE" if concern_count >= 1 else "GOOD")

    return {
        "assessed": True,
        "overall": overall,
        "indicators": indicators,
        "observationCount": len(eo_observations),
        "source": "EO satellite observations",
    }


# ---------------------------------------------------------------------------
# Recommendation engine
# ---------------------------------------------------------------------------

def build_recommendation_set(
    evidence: dict[str, Any],
    suitability: dict[str, Any] | None,
    market_opp: dict[str, Any] | None,
    production_stage: dict[str, Any] | None,
    farm_health: dict[str, Any],
    weather: dict[str, Any] | None,
) -> list[dict[str, Any]]:
    recs: list[dict[str, Any]] = []

    # Evidence completeness recommendation
    if evidence.get("score", 100) < 56:
        gaps = evidence.get("gaps", [])
        priority_gap = next(
            (g for g in ["has_boundary", "has_production_records", "has_national_id"] if g in gaps),
            gaps[0] if gaps else None,
        )
        if priority_gap:
            recs.append({
                "id": f"rec-evidence-{priority_gap}",
                "priority": "HIGH",
                "category": "evidence",
                "title": "Strengthen your farm profile",
                "action": _gap_action(priority_gap),
                "rationale": "A stronger profile helps institutions assess your farm accurately.",
                "source": "MkulimaScore evidence assessment",
            })

    # Crop suitability
    if suitability and suitability.get("assessed") and suitability.get("overall") == "UNSUITABLE":
        unsuitable = [p for p in suitability.get("parameters", []) if not p["suitable"]]
        if unsuitable:
            param = unsuitable[0]
            recs.append({
                "id": f"rec-suitability-{param['parameter']}",
                "priority": "MEDIUM",
                "category": "agronomy",
                "title": f"{param['parameter'].replace('_', ' ').title()} outside recommended range",
                "action": f"Consult your extension officer about {param['parameter'].replace('_', ' ')} management for your enterprise.",
                "rationale": f"Recorded value {param['value']} {param['unit']} is outside the recommended {param['range']}.",
                "source": suitability.get("rules_source"),
            })

    # Market opportunity
    if market_opp and market_opp.get("assessed"):
        nearest = market_opp.get("nearestMarket")
        if nearest and nearest.get("km") and nearest["km"] > 50:
            recs.append({
                "id": "rec-market-distance",
                "priority": "MEDIUM",
                "category": "market",
                "title": "Nearest market is far",
                "action": "Explore aggregation with nearby farmer groups to reduce transport costs.",
                "rationale": f"Nearest reported market is {nearest['km']} km away.",
                "source": "MkulimaScore market intelligence",
            })

    # Production stage
    if production_stage and production_stage.get("currentStage"):
        stage = production_stage["currentStage"]
        recs.append({
            "id": f"rec-stage-{stage.get('name', 'current')}",
            "priority": "LOW",
            "category": "calendar",
            "title": f"Production calendar: {stage.get('name', 'Current stage')}",
            "action": stage.get("advisory", "Follow recommended practices for this stage."),
            "rationale": stage.get("description", ""),
            "source": "MkulimaScore Kenya Agri Calendar v1",
        })

    # Farm health from EO
    if farm_health.get("assessed") and farm_health.get("overall") in ("CONCERN", "MODERATE"):
        concern_indicators = [i for i in farm_health.get("indicators", []) if i["status"] in ("CONCERN", "STRESS", "LOW")]
        if concern_indicators:
            ind = concern_indicators[0]
            recs.append({
                "id": f"rec-eo-{ind['indicator']}",
                "priority": "HIGH" if farm_health["overall"] == "CONCERN" else "MEDIUM",
                "category": "farm_health",
                "title": ind["label"],
                "action": "Inspect your crop and consult an extension officer if the issue persists.",
                "rationale": f"Satellite observation: {ind['indicator'].upper()} = {ind['value']}",
                "source": "EO satellite observations",
            })

    # Weather advisory
    if weather and weather.get("fieldActivityNote"):
        recs.append({
            "id": "rec-weather",
            "priority": "LOW",
            "category": "weather",
            "title": "Weather advisory",
            "action": weather["fieldActivityNote"],
            "rationale": f"Current conditions: {weather.get('condition', 'see weather details')}",
            "source": "Weather EWS",
        })

    return sorted(recs, key=lambda r: {"HIGH": 0, "MEDIUM": 1, "LOW": 2}.get(r["priority"], 3))


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _primary_enterprise(enterprises: list[dict[str, Any]]) -> dict[str, Any] | None:
    return next((e for e in enterprises if e.get("primary")), enterprises[0] if enterprises else None)


def _eo_value(observations: list[dict[str, Any]], key: str) -> float | None:
    for obs in observations:
        if key in obs and obs[key] is not None:
            try:
                return float(obs[key])
            except (TypeError, ValueError):
                pass
    return None


def _sector_to_commodity(sector: str) -> str | None:
    mapping = {
        "dairy": "Dairy",
        "maize": "Maize",
        "coffee": "Coffee",
        "tea": "Tea",
        "tomato": "Tomato",
        "tomatoes": "Tomato",
        "potato": "Irish potatoes",
        "potatoes": "Irish potatoes",
        "irish potato": "Irish potatoes",
        "beans": "Beans",
        "rice": "Rice",
        "wheat": "Wheat",
        "avocado": "Avocado",
        "mango": "Mango",
        "banana": "Banana",
        "poultry": "Poultry",
        "macadamia": "Macadamia",
        "passion fruit": "Passion fruit",
        "onion": "Onion",
        "kale": "Kale",
        "cabbage": "Cabbage",
        "groundnut": "Groundnuts",
        "sorghum": "Sorghum",
        "millet": "Millet",
        "cassava": "Cassava",
        "sugarcane": "Sugarcane",
        "sunflower": "Sunflower",
    }
    return mapping.get(sector.lower())


def _accessibility_score(distances_km: list[float]) -> str:
    if not distances_km:
        return "UNKNOWN"
    nearest = min(distances_km)
    if nearest <= 20:
        return "GOOD"
    if nearest <= 50:
        return "MODERATE"
    return "POOR"


def _gap_action(gap: str) -> str:
    actions = {
        "has_national_id": "Add your National ID number to your profile.",
        "has_boundary": "Draw your farm boundary or add the approximate area in hectares.",
        "has_production_records": "Add at least one production record — a harvest, milk volume or sale.",
        "has_multiple_records": "Add more production records to build a stronger history.",
        "has_verified_farm": "Request a farm visit to verify your farm location and details.",
        "has_enterprise": "Add your main farm enterprise — the crop, livestock or product you produce.",
        "has_location": "Add your farm location to receive local market and weather intelligence.",
    }
    return actions.get(gap, "Complete your farm profile for a stronger evidence base.")


def _utcnow() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")
