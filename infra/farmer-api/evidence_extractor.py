"""Lightweight evidence extractor for Ask Mkulima conversations.

Runs a fast regex+heuristic pass over the question and AI response text.
No extra LLM call — designed to add <5 ms to the ask response path.

Returns a structured evidence payload when the conversation contains
attributable farm observations (pest/disease sightings, production figures,
input costs, farm activities, sales, planting, or harvest events).
Returns None when nothing extractable is found.
"""

from __future__ import annotations
import re
from datetime import date, timedelta
from typing import Any

# ── Crop vocabulary ──────────────────────────────────────────────────────────
CROP_PATTERNS: list[tuple[str, str]] = [
    (r'\b(maize|corn)\b', 'Maize'),
    (r'\bbeans?\b', 'Beans'),
    (r'\bcoffee\b', 'Coffee'),
    (r'\btea\b', 'Tea'),
    (r'\bpotatoes?\b', 'Potato'),
    (r'\btomatoes?\b', 'Tomato'),
    (r'\bavocados?\b', 'Avocado'),
    (r'\bdairy|milk\b', 'Dairy'),
    (r'\bchickens?|poultry\b', 'Poultry'),
    (r'\bsorghum\b', 'Sorghum'),
    (r'\bmango\b', 'Mango'),
    (r'\bwheat\b', 'Wheat'),
    (r'\bkale|sukuma\b', 'Kale'),
    (r'\bcabbage\b', 'Cabbage'),
    (r'\bsunflower\b', 'Sunflower'),
    (r'\bcassava\b', 'Cassava'),
    (r'\brice\b', 'Rice'),
    (r'\bnapier\b', 'Napier grass'),
    (r'\bpassion\s+fruit\b', 'Passion fruit'),
    (r'\bmacadamia\b', 'Macadamia'),
]

# ── Pest / disease vocabulary ────────────────────────────────────────────────
PEST_PATTERNS: list[tuple[str, str]] = [
    (r'\bFAW|fall army ?worm\b', 'Fall Armyworm (FAW)'),
    (r'\baphids?\b', 'Aphids'),
    (r'\bwhitefly|white fly\b', 'Whitefly'),
    (r'\bthrips?\b', 'Thrips'),
    (r'\bstem ?borer\b', 'Stem Borer'),
    (r'\bAphid\b', 'Aphids'),
    (r'\bECF|east coast fever\b', 'East Coast Fever (ECF)'),
    (r'\bnewcastle\b', 'Newcastle Disease'),
    (r'\bmites?\b', 'Mites'),
    (r'\bweevils?\b', 'Weevils'),
]

DISEASE_PATTERNS: list[tuple[str, str]] = [
    (r'\bblight\b', 'Blight'),
    (r'\brust\b', 'Rust'),
    (r'\bwilt\b', 'Wilt'),
    (r'\bmildew\b', 'Mildew'),
    (r'\bancthracnose\b', 'Anthracnose'),
    (r'\bCBD|coffee berry disease\b', 'Coffee Berry Disease (CBD)'),
    (r'\bmastitis\b', 'Mastitis'),
    (r'\bfoot.and.mouth\b', 'Foot and Mouth'),
    (r'\bmould\b', 'Mould'),
    (r'\baflatoxin\b', 'Aflatoxin'),
]

SYMPTOM_PATTERNS: list[tuple[str, str]] = [
    (r'\byellow(?:ing)? leaves?\b', 'Yellowing leaves'),
    (r'\bwilting\b', 'Wilting'),
    (r'\bstunted\b', 'Stunted growth'),
    (r'\bspots? on\b', 'Spots on leaves'),
    (r'\bleaf\s+drop\b', 'Leaf drop'),
    (r'\bdropping\s+leaves?\b', 'Leaf drop'),
    (r'\bpoor\s+germination\b', 'Poor germination'),
    (r'\bdying\b', 'Plants dying'),
    (r'\brown(?:ing)? leaves?\b', 'Browning leaves'),
    (r'\bhollow\s+stems?\b', 'Hollow stems (FAW damage)'),
]

# ── Action event signals ─────────────────────────────────────────────────────
PLANTING_SIGNALS = re.compile(
    r'\b(planted?|sowed?|seeded?|nikapanda|niliweka\s+mbegu)\b',
    re.IGNORECASE
)

HARVEST_SIGNALS = re.compile(
    r'\b(harvest(?:ed)?|nilivuna|reaped)\b',
    re.IGNORECASE
)

SALE_SIGNALS = re.compile(
    r'\b(sold|niuza|received\s+(?:KSh?|payment)|got\s+paid|fetched\s+KSh?)\b',
    re.IGNORECASE
)

# ── Monetary amount ──────────────────────────────────────────────────────────
AMOUNT_RE = re.compile(
    r'(?:KSh?|KES|sh(?:illings?)?)\s*([\d,]+(?:\.\d+)?)'
    r'|([\d,]{3,}(?:\.\d+)?)\s*(?:shillings?|KSh?|KES)',
    re.IGNORECASE
)

# ── Production / cost ────────────────────────────────────────────────────────
QUANTITY_RE = re.compile(
    r'\b(\d+(?:[.,]\d+)?)\s*'
    r'(kg|kgs|kilogram|bags?|litres?|liters?|crates?|bundles?|acres?|ha|tons?|tonnes?|units?)\b',
    re.IGNORECASE
)

PRODUCTION_SIGNALS = re.compile(
    r'\b(harvest(?:ed)?|yield|produce(?:d)?|sold|planted|picked|tonne|bag|litre)\b',
    re.IGNORECASE
)

COST_SIGNALS = re.compile(
    r'\b(cost|spent|bought|purchased|expense|paid|KES|Ksh|shilling)\b',
    re.IGNORECASE
)

SEASON_RE = re.compile(
    r'\b(long\s+rains?|short\s+rains?|season\s+[AB]|this\s+season|last\s+season'
    r'|january|february|march|april|may|june|july|august|september|october|november|december)\b',
    re.IGNORECASE
)

_DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
_LAST_DAY_RE = re.compile(r'\blast\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b', re.IGNORECASE)

FLAGS = re.IGNORECASE


def _first_match(text: str, patterns: list[tuple[str, str]]) -> str | None:
    for pattern, label in patterns:
        if re.search(pattern, text, FLAGS):
            return label
    return None


def _all_matches(text: str, patterns: list[tuple[str, str]]) -> list[str]:
    return [label for pattern, label in patterns if re.search(pattern, text, FLAGS)]


def _extract_amount(text: str) -> str | None:
    m = AMOUNT_RE.search(text)
    if not m:
        return None
    raw = (m.group(1) or m.group(2) or '').replace(',', '')
    return raw if raw else None


def _extract_date_iso(text: str) -> str | None:
    today = date.today()
    if re.search(r'\btoday\b', text, FLAGS):
        return today.isoformat()
    if re.search(r'\byesterday\b', text, FLAGS):
        return (today - timedelta(days=1)).isoformat()
    if re.search(r'\blast\s+week\b', text, FLAGS):
        return (today - timedelta(days=7)).isoformat()
    m = _LAST_DAY_RE.search(text)
    if m:
        target = _DAYS.index(m.group(1).lower())
        diff = ((today.weekday() - target) % 7) or 7
        return (today - timedelta(days=diff)).isoformat()
    return None


def extract_evidence(
    question: str,
    response_text: str,
    farm_context: dict[str, Any] | None = None,
) -> dict[str, Any] | None:
    """Return a structured evidence payload or None if nothing extractable."""
    combined = f"{question} {response_text}"

    # ── Action events take priority over observation categories ───────────────
    is_planting = bool(PLANTING_SIGNALS.search(question))
    is_harvest = bool(HARVEST_SIGNALS.search(question))
    is_sale = bool(SALE_SIGNALS.search(question))

    # ── Observation signals ───────────────────────────────────────────────────
    pests = _all_matches(combined, PEST_PATTERNS)
    diseases = _all_matches(combined, DISEASE_PATTERNS)
    symptoms = _all_matches(combined, SYMPTOM_PATTERNS)
    is_pest_disease = bool(pests or diseases or symptoms)

    is_production = bool(PRODUCTION_SIGNALS.search(combined)) and not COST_SIGNALS.search(combined) and not is_harvest and not is_planting and not is_sale
    is_cost = bool(COST_SIGNALS.search(combined)) and not is_sale

    if not any([is_planting, is_harvest, is_sale, is_pest_disease, is_production, is_cost]):
        return None

    crop = _first_match(combined, CROP_PATTERNS)
    qty_match = QUANTITY_RE.search(combined)
    quantity = qty_match.group(1) if qty_match else None
    unit = qty_match.group(2).lower().rstrip('s').capitalize() if qty_match else None
    season_match = SEASON_RE.search(combined)
    season = season_match.group(0).capitalize() if season_match else None
    amount = _extract_amount(question)
    ev_date = _extract_date_iso(question)

    result: dict[str, Any] = {}

    if is_planting and crop:
        result['category'] = 'planting'
        result['suggestedTitle'] = f"{crop} planting"
        result['suggestedDescription'] = f"Planting of {crop} noted from conversation."
        result['confidence'] = 'medium'
        if crop:
            result['crop'] = crop
        if quantity:
            result['quantity'] = quantity
        if unit:
            result['unit'] = unit
        if ev_date:
            result['date'] = ev_date
        if season:
            result['season'] = season
        return result

    if is_harvest:
        qty_str = f"{quantity} {unit}" if quantity and unit else ""
        result['category'] = 'harvest'
        result['suggestedTitle'] = f"{crop} harvest" if crop else "Harvest"
        result['suggestedDescription'] = f"Harvest{(' of ' + crop) if crop else ''}{(' — ' + qty_str) if qty_str else ''}. Noted from conversation."
        result['confidence'] = 'high' if crop and quantity else 'medium'
        if crop:
            result['crop'] = crop
        if quantity:
            result['quantity'] = quantity
        if unit:
            result['unit'] = unit
        if ev_date:
            result['date'] = ev_date
        if season:
            result['season'] = season
        return result

    if is_sale:
        if not amount:
            # Only surface a sale if we have an amount — otherwise too noisy
            pass
        else:
            qty_str = f"{quantity} {unit}" if quantity and unit else ""
            result['category'] = 'sale'
            result['suggestedTitle'] = f"{crop} sale" if crop else "Farm sale"
            result['suggestedDescription'] = f"Sale{(' of ' + crop) if crop else ''} for KES {amount}{(' — ' + qty_str) if qty_str else ''}. Noted from conversation."
            result['confidence'] = 'high'
            result['amount'] = amount
            result['amountCurrency'] = 'KES'
            if crop:
                result['crop'] = crop
            if quantity:
                result['quantity'] = quantity
            if unit:
                result['unit'] = unit
            if ev_date:
                result['date'] = ev_date
            return result

    # ── Fallback to observation categories ────────────────────────────────────
    if is_pest_disease:
        category = 'pest_disease'
    elif is_production:
        category = 'production'
    elif is_cost:
        category = 'cost'
    else:
        return None

    cost_amount = _extract_amount(combined) if category == 'cost' else None

    if category == 'pest_disease':
        problem = pests[0] if pests else diseases[0] if diseases else symptoms[0]
        title = f"{problem} on {crop}" if crop else problem
        desc = symptoms[0] if symptoms and crop else f"Reported in conversation: {question[:120]}"
        confidence: str = 'high' if (pests or diseases) and crop else 'medium'
    elif category == 'production':
        qty_str = f"{quantity} {unit}" if quantity and unit else ""
        title = f"{crop} production" if crop else "Production record"
        desc = f"{crop or 'Crop'} production{(' — ' + qty_str) if qty_str else ''}. Noted from conversation."
        confidence = 'high' if crop and quantity else 'medium'
    else:
        qty_str = f"{quantity} {unit}" if quantity and unit else ""
        title = f"{crop} input cost" if crop else "Farm cost"
        desc = f"Cost recorded{(' for ' + crop) if crop else ''}{(' — ' + qty_str) if qty_str else ''}. Noted from conversation."
        confidence = 'medium'

    result = {
        "category": category,
        "suggestedTitle": title,
        "suggestedDescription": desc,
        "confidence": confidence,
    }
    if crop:
        result["crop"] = crop
    if pests:
        result["pest"] = pests[0]
    if diseases:
        result["disease"] = diseases[0]
    if symptoms:
        result["symptom"] = symptoms[0]
    if quantity:
        result["quantity"] = quantity
    if unit:
        result["unit"] = unit
    if season:
        result["season"] = season
    if cost_amount:
        result["amount"] = cost_amount
        result["amountCurrency"] = "KES"
    if ev_date:
        result["date"] = ev_date

    return result
