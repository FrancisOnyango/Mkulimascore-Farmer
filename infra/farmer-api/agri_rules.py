"""MkulimaScore Agricultural Knowledge Registry.

Structured, source-traceable agronomic rules for Kenya's major value chains.
Used by agricultural_intelligence.py for deterministic suitability and
calendar assessments, and by Ask Mkulima as grounding context.

Rule quality principles:
  - Every rule references its source (KALRO, FAO, KEPHIS, Ministry of Agriculture).
  - Ranges are Kenya-specific where possible; fallback to East Africa.
  - Rules are conservative — when uncertain, reflect uncertainty in confidence.
  - This is NOT a clinical database; always recommend consulting extension officers.
"""

from __future__ import annotations
from typing import Any


# ---------------------------------------------------------------------------
# Value chain rules: agronomic requirements
# Each entry covers: altitude_m, rainfall_mm/yr, soil_pH, temperature_°C,
# common pests/diseases, approved input classes, harvest window indicators.
# ---------------------------------------------------------------------------

VALUE_CHAIN_RULES: dict[str, dict[str, Any]] = {
    "dairy": {
        "sector": "dairy",
        "display_name": "Dairy Cattle",
        "altitude_min": 1200,
        "altitude_max": 2800,
        "rainfall_min": 700,
        "rainfall_max": 2500,
        "soil_ph_min": 5.5,
        "soil_ph_max": 7.5,
        "temperature_min_c": 10,
        "temperature_max_c": 27,
        "common_threats": [
            "East Coast Fever (theileriosis)",
            "Mastitis",
            "Foot and Mouth Disease",
            "Lumpy Skin Disease",
            "Trypanosomiasis (nagana)",
            "Tick infestation",
        ],
        "key_inputs": ["Napier grass seed", "Dairy meal", "Dip/spray acaricides", "ECF vaccines", "FMD vaccine"],
        "production_indicator": "litres_per_day",
        "source": "KALRO Livestock Programme; Kenya Dairy Board standards",
    },
    "maize": {
        "sector": "maize",
        "display_name": "Maize (Hybrid)",
        "altitude_min": 0,
        "altitude_max": 2400,
        "rainfall_min": 500,
        "rainfall_max": 1800,
        "soil_ph_min": 5.5,
        "soil_ph_max": 7.0,
        "temperature_min_c": 18,
        "temperature_max_c": 32,
        "common_threats": [
            "Fall Armyworm (Spodoptera frugiperda)",
            "Maize Stem Borer",
            "Maize Lethal Necrosis (MLN)",
            "Grey Leaf Spot",
            "Aflatoxin (Aspergillus flavus)",
            "Striga weed",
        ],
        "key_inputs": ["Hybrid seed (H614D, H6213, PH3253)", "CAN/DAP fertilizer", "Herbicides (atrazine)", "Pyrethroid insecticides"],
        "production_indicator": "bags_per_acre",
        "source": "KEPHIS; KALRO Cereals Research; Ministry of Agriculture Maize Guide",
    },
    "coffee": {
        "sector": "coffee",
        "display_name": "Arabica Coffee",
        "altitude_min": 1400,
        "altitude_max": 2200,
        "rainfall_min": 1200,
        "rainfall_max": 2000,
        "soil_ph_min": 5.5,
        "soil_ph_max": 6.5,
        "temperature_min_c": 15,
        "temperature_max_c": 25,
        "common_threats": [
            "Coffee Berry Disease (CBD) — Colletotrichum kahawae",
            "Coffee Leaf Rust — Hemileia vastatrix",
            "Antestia bug (Antestiopsis spp.)",
            "Coffee Berry Borer",
            "Root-knot nematode",
        ],
        "key_inputs": ["CW2317 / Ruiru 11 / Batian varieties", "Copper-based fungicides (CBD)", "Trichoderma", "NPK fertilizer"],
        "production_indicator": "kg_cherry_per_tree",
        "source": "Coffee Research Institute (CRI) Kenya; Kenya Coffee Growers and Exporters Association",
    },
    "tea": {
        "sector": "tea",
        "display_name": "Tea",
        "altitude_min": 1500,
        "altitude_max": 2700,
        "rainfall_min": 1200,
        "rainfall_max": 2000,
        "soil_ph_min": 4.5,
        "soil_ph_max": 5.6,
        "temperature_min_c": 13,
        "temperature_max_c": 28,
        "common_threats": [
            "Blister Blight (Exobasidium vexans)",
            "Tea Mosquito Bug (Helopeltis)",
            "Red Spider Mite",
            "Purple root disease",
            "Tea Stem Canker",
        ],
        "key_inputs": ["Nitrogenous fertilizer (ammonium sulphate)", "Copper fungicides", "Plucking rounds (7-day cycle)"],
        "production_indicator": "kg_made_tea_per_ha",
        "source": "Tea Research Foundation of Kenya (TRFK)",
    },
    "potato": {
        "sector": "potato",
        "display_name": "Irish Potato",
        "altitude_min": 1500,
        "altitude_max": 3000,
        "rainfall_min": 500,
        "rainfall_max": 1300,
        "soil_ph_min": 4.8,
        "soil_ph_max": 6.5,
        "temperature_min_c": 10,
        "temperature_max_c": 25,
        "common_threats": [
            "Late Blight (Phytophthora infestans)",
            "Early Blight (Alternaria solani)",
            "Potato Mosaic Virus",
            "Bacterial Wilt (Ralstonia solanacearum)",
            "Potato Cyst Nematode",
            "Aphids (virus vector)",
        ],
        "key_inputs": ["Certified seed (Shangi, Kenya Mpya, Tigoni)", "Fungicides (metalaxyl, mancozeb)", "NPK 23:23:0", "CAN top-dressing"],
        "production_indicator": "bags_per_acre",
        "source": "KALRO Food Crops; KEPHIS Seed Potato Program",
    },
    "tomato": {
        "sector": "tomato",
        "display_name": "Tomato",
        "altitude_min": 0,
        "altitude_max": 2100,
        "rainfall_min": 400,
        "rainfall_max": 1300,
        "soil_ph_min": 6.0,
        "soil_ph_max": 7.0,
        "temperature_min_c": 18,
        "temperature_max_c": 32,
        "common_threats": [
            "Tomato Late Blight",
            "Bacterial Wilt",
            "Tomato Yellow Leaf Curl Virus (TYLCV)",
            "Tuta absoluta (Tomato Leafminer)",
            "Spider Mites",
            "Fusarium Wilt",
        ],
        "key_inputs": ["Hybrid seed (Anna F1, Rambo, Tylka)", "Drip irrigation", "Fungicides (chlorothalonil)", "Staking"],
        "production_indicator": "crates_per_acre",
        "source": "KALRO Horticulture; KEPHIS",
    },
    "beans": {
        "sector": "beans",
        "display_name": "Common Beans",
        "altitude_min": 0,
        "altitude_max": 2000,
        "rainfall_min": 350,
        "rainfall_max": 1200,
        "soil_ph_min": 5.5,
        "soil_ph_max": 7.0,
        "temperature_min_c": 15,
        "temperature_max_c": 30,
        "common_threats": [
            "Bean Common Mosaic Virus (BCMV)",
            "Angular Leaf Spot",
            "Root Rot (Pythium, Fusarium)",
            "Bean Fly (Ophiomyia)",
            "Aphids",
            "Bruchid (storage pest)",
        ],
        "key_inputs": ["Rhizobium inoculant", "DAP at planting", "Foliar fungicides"],
        "production_indicator": "bags_per_acre",
        "source": "KALRO Food Crops Research",
    },
    "avocado": {
        "sector": "avocado",
        "display_name": "Avocado (Hass/Fuerte)",
        "altitude_min": 1000,
        "altitude_max": 2200,
        "rainfall_min": 1000,
        "rainfall_max": 2000,
        "soil_ph_min": 5.0,
        "soil_ph_max": 7.0,
        "temperature_min_c": 15,
        "temperature_max_c": 30,
        "common_threats": [
            "Avocado Root Rot (Phytophthora cinnamomi)",
            "Avocado Sunblotch Viroid",
            "Avocado Lace Bug",
            "Thrips",
            "Post-harvest anthracnose",
        ],
        "key_inputs": ["Grafted Hass/Fuerte seedlings (KEPHIS certified)", "Phosphorous acid (Phytophthora)", "Zinc foliar spray", "Mulching"],
        "production_indicator": "kg_per_tree",
        "source": "KEPHIS; Horticultural Crops Directorate Kenya",
    },
    "poultry": {
        "sector": "poultry",
        "display_name": "Poultry (Layers/Broilers)",
        "altitude_min": 0,
        "altitude_max": 2500,
        "rainfall_min": None,
        "rainfall_max": None,
        "soil_ph_min": None,
        "soil_ph_max": None,
        "temperature_min_c": 18,
        "temperature_max_c": 30,
        "common_threats": [
            "Newcastle Disease",
            "Infectious Bursal Disease (Gumboro)",
            "Marek's Disease",
            "Fowl Pox",
            "Coccidiosis",
            "Salmonellosis",
        ],
        "key_inputs": ["Newcastle (La Sota) vaccine", "Gumboro vaccine", "Coccidiostat", "Layers/Broiler mash", "Vitamins A, D3, E"],
        "production_indicator": "eggs_per_day",
        "source": "Kenya Veterinary Association; DVS Kenya Standard Vaccination Programme",
    },
    "rice": {
        "sector": "rice",
        "display_name": "Rice (Irrigated / Rainfed)",
        "altitude_min": 0,
        "altitude_max": 1500,
        "rainfall_min": 1000,
        "rainfall_max": 2500,
        "soil_ph_min": 5.0,
        "soil_ph_max": 6.5,
        "temperature_min_c": 20,
        "temperature_max_c": 35,
        "common_threats": [
            "Rice Blast (Pyricularia oryzae)",
            "Brown Planthopper",
            "Stem Borer",
            "Bacterial Leaf Blight",
            "Stinkbugs",
        ],
        "key_inputs": ["BW196 / IR2793 varieties", "CAN/Urea top-dressing", "Trichoderma", "Flood irrigation management"],
        "production_indicator": "bags_per_acre",
        "source": "KALRO Mwea/Ahero Research Stations; WARDA/AfricaRice",
    },
    "sorghum": {
        "sector": "sorghum",
        "display_name": "Sorghum",
        "altitude_min": 0,
        "altitude_max": 1800,
        "rainfall_min": 400,
        "rainfall_max": 1000,
        "soil_ph_min": 5.0,
        "soil_ph_max": 8.0,
        "temperature_min_c": 20,
        "temperature_max_c": 38,
        "common_threats": [
            "Sorghum Downy Mildew",
            "Striga (witch weed)",
            "Shoot Fly (Atherigona soccata)",
            "Grain Mould",
            "Head Bug",
        ],
        "key_inputs": ["KARI Mtama varieties", "DAP at planting", "Striga-tolerant varieties"],
        "production_indicator": "bags_per_acre",
        "source": "KALRO Dryland Farming Programme",
    },
    "mango": {
        "sector": "mango",
        "display_name": "Mango",
        "altitude_min": 0,
        "altitude_max": 1200,
        "rainfall_min": 750,
        "rainfall_max": 1500,
        "soil_ph_min": 5.5,
        "soil_ph_max": 7.5,
        "temperature_min_c": 24,
        "temperature_max_c": 38,
        "common_threats": [
            "Mango Anthracnose",
            "Powdery Mildew",
            "Mango Seed Weevil",
            "Mango Scale",
            "Fruit Fly",
        ],
        "key_inputs": ["Apple, Tommy Atkins, Kent (export varieties)", "Copper fungicide (anthracnose)", "Potassium nitrate (flowering induction)"],
        "production_indicator": "kg_per_tree",
        "source": "KEPHIS; HCDA Kenya",
    },
    "sugarcane": {
        "sector": "sugarcane",
        "display_name": "Sugarcane",
        "altitude_min": 1100,
        "altitude_max": 1800,
        "rainfall_min": 1200,
        "rainfall_max": 2000,
        "soil_ph_min": 5.5,
        "soil_ph_max": 7.5,
        "temperature_min_c": 20,
        "temperature_max_c": 35,
        "common_threats": [
            "Sugarcane Smut",
            "Ratoon Stunting Disease (RSD)",
            "Stem Borer (Eldana)",
            "Termites",
            "Sugarcane Aphid",
        ],
        "key_inputs": ["KESREF recommended varieties", "CAN/Urea", "Trash mulching", "Herbicides (atrazine/ametryn)"],
        "production_indicator": "tonnes_per_acre",
        "source": "Kenya Sugar Research and Training Institute (KESREF)",
    },
    "wheat": {
        "sector": "wheat",
        "display_name": "Wheat",
        "altitude_min": 1800,
        "altitude_max": 3000,
        "rainfall_min": 500,
        "rainfall_max": 1100,
        "soil_ph_min": 5.5,
        "soil_ph_max": 7.5,
        "temperature_min_c": 10,
        "temperature_max_c": 25,
        "common_threats": [
            "Stem Rust (Ug99)",
            "Yellow Rust",
            "Septoria Leaf Blotch",
            "Hessian Fly",
            "Take-all root rot",
        ],
        "key_inputs": ["Eagle10, Fahari, Robin varieties", "CAN/DAP fertilizer", "Fungicides (tebuconazole)"],
        "production_indicator": "bags_per_acre",
        "source": "KALRO Njoro Wheat Research; Kenya Wheat Research Programme",
    },
    "macadamia": {
        "sector": "macadamia",
        "display_name": "Macadamia",
        "altitude_min": 1000,
        "altitude_max": 2200,
        "rainfall_min": 1000,
        "rainfall_max": 2000,
        "soil_ph_min": 5.0,
        "soil_ph_max": 6.5,
        "temperature_min_c": 15,
        "temperature_max_c": 32,
        "common_threats": [
            "Macadamia Nut Borer (Ecdysanthrus oenias)",
            "Stem Canker (Phytophthora)",
            "Husk Spot",
            "Felted Coccid scale",
        ],
        "key_inputs": ["KEPHIS-certified Beaumont/816 rootstock", "Phosphoric acid (Phytophthora)", "Potassium foliar spray"],
        "production_indicator": "kg_nut_in_shell_per_tree",
        "source": "Kenya Agricultural and Livestock Research Organization (KALRO)",
    },
    "cassava": {
        "sector": "cassava",
        "display_name": "Cassava",
        "altitude_min": 0,
        "altitude_max": 1500,
        "rainfall_min": 600,
        "rainfall_max": 1800,
        "soil_ph_min": 5.0,
        "soil_ph_max": 7.5,
        "temperature_min_c": 20,
        "temperature_max_c": 35,
        "common_threats": [
            "Cassava Mosaic Disease (CMD)",
            "Cassava Brown Streak Disease (CBSD)",
            "Cassava Green Mite",
            "Cassava Mealybug",
        ],
        "key_inputs": ["CMD-resistant varieties (KALRO)", "Certified stem cuttings", "Ridging for root expansion"],
        "production_indicator": "tonnes_per_acre",
        "source": "KALRO Coast Lowland Research Station; IITA",
    },
    "sunflower": {
        "sector": "sunflower",
        "display_name": "Sunflower",
        "altitude_min": 0,
        "altitude_max": 2000,
        "rainfall_min": 400,
        "rainfall_max": 1000,
        "soil_ph_min": 6.0,
        "soil_ph_max": 7.5,
        "temperature_min_c": 18,
        "temperature_max_c": 35,
        "common_threats": [
            "Alternaria Leaf Spot",
            "Phoma Black Stem",
            "Broomrape (Orobanche)",
            "Head Moth (Heliothis armigera)",
        ],
        "key_inputs": ["Hybrid seed (Rimaru, Pan 7351)", "DAP at planting", "Basal fertilizer"],
        "production_indicator": "bags_per_acre",
        "source": "KALRO Industrial Crops Research",
    },
    "passion fruit": {
        "sector": "passion fruit",
        "display_name": "Passion Fruit",
        "altitude_min": 1000,
        "altitude_max": 2500,
        "rainfall_min": 900,
        "rainfall_max": 1800,
        "soil_ph_min": 5.5,
        "soil_ph_max": 7.0,
        "temperature_min_c": 18,
        "temperature_max_c": 28,
        "common_threats": [
            "Passion Fruit Woodiness Virus (PWV)",
            "Brown Spot (Alternaria)",
            "Collar Rot (Fusarium)",
            "Mites and aphids (virus vectors)",
        ],
        "key_inputs": ["Purple/Yellow varieties", "Trellis system", "Copper fungicide (collar rot)", "Aphid control (imidacloprid)"],
        "production_indicator": "kg_per_vine",
        "source": "KALRO Horticulture Research",
    },
    "kale": {
        "sector": "kale",
        "display_name": "Kale (Sukuma Wiki)",
        "altitude_min": 0,
        "altitude_max": 2500,
        "rainfall_min": 500,
        "rainfall_max": 1500,
        "soil_ph_min": 6.0,
        "soil_ph_max": 7.5,
        "temperature_min_c": 15,
        "temperature_max_c": 30,
        "common_threats": [
            "Downy Mildew (Peronospora)",
            "Black Rot (Xanthomonas campestris)",
            "Diamondback Moth (Plutella xylostella)",
            "Cabbage Aphid",
        ],
        "key_inputs": ["CAN top-dress every 3–4 weeks", "Dimethoate/Pyrethrin for Diamondback", "Copper oxychloride (black rot)"],
        "production_indicator": "bunches_per_week",
        "source": "Ministry of Agriculture Kenya; FAO",
    },
    "cabbage": {
        "sector": "cabbage",
        "display_name": "Cabbage",
        "altitude_min": 0,
        "altitude_max": 2500,
        "rainfall_min": 500,
        "rainfall_max": 1500,
        "soil_ph_min": 6.5,
        "soil_ph_max": 7.5,
        "temperature_min_c": 15,
        "temperature_max_c": 25,
        "common_threats": [
            "Downy Mildew",
            "Clubroot (Plasmodiophora brassicae)",
            "Diamondback Moth",
            "Cabbage Looper",
            "Black Rot",
        ],
        "key_inputs": ["Hybrid seed (Gloria F1, Copenhagen Market)", "DAP/CAN", "Foliar insecticides"],
        "production_indicator": "heads_per_acre",
        "source": "Ministry of Agriculture Kenya",
    },
}

# ---------------------------------------------------------------------------
# Production calendar: Kenya seasonal guidance
# month lists (1-12); 'advisory' is a 1-line action for the farmer
# ---------------------------------------------------------------------------

PRODUCTION_CALENDARS: dict[str, list[dict[str, Any]]] = {
    "maize": [
        {"name": "Land preparation", "months": [1, 2, 9, 10], "description": "Clear land, plough and prepare seedbed.", "advisory": "Prepare seedbed and apply basal fertilizer (DAP) before planting."},
        {"name": "Planting (Long Rains)", "months": [3, 4], "description": "Long rains planting window (March–April).", "advisory": "Plant certified hybrid seed at onset of rains. Apply DAP at 1 bag/acre."},
        {"name": "Planting (Short Rains)", "months": [10, 11], "description": "Short rains planting window (Oct–Nov).", "advisory": "Plant certified seed. Short rains are less reliable — use drought-tolerant varieties."},
        {"name": "Crop establishment", "months": [4, 5, 11, 12], "description": "Germination and early growth stage.", "advisory": "Scout for Fall Armyworm. Apply CAN top-dressing at knee height."},
        {"name": "Vegetative growth", "months": [5, 6], "description": "Active vegetative growth. High water demand.", "advisory": "Weed control. Watch for Striga. Second top-dress if rainfall is adequate."},
        {"name": "Tasselling and silking", "months": [6, 7], "description": "Flowering and pollination. Critical stage.", "advisory": "Do not stress crop at tasselling. Scout for stem borer."},
        {"name": "Grain fill and drying", "months": [7, 8], "description": "Grain filling and field drying.", "advisory": "Withhold irrigation. Harvest when husks are dry and kernels hard."},
        {"name": "Harvest and storage", "months": [8, 9], "description": "Long rains harvest (Aug–Sep).", "advisory": "Harvest promptly. Dry to <13% moisture. Apply hermetic storage to prevent aflatoxin."},
    ],
    "dairy": [
        {"name": "Flush season (Long Rains)", "months": [3, 4, 5, 6], "description": "Peak grass availability — highest milk production period.", "advisory": "Conserve excess grass as silage or hay for the dry season."},
        {"name": "Transition to dry season", "months": [7, 8], "description": "Pasture starts declining. Supplement feed early.", "advisory": "Start feeding conserved fodder. Monitor body condition score."},
        {"name": "Dry season management", "months": [8, 9, 10], "description": "Low pasture, potential milk drop.", "advisory": "Feed dairy meal, Napier silage. Maintain 2–3 kg dairy meal/litre above 10 litres."},
        {"name": "Flush season (Short Rains)", "months": [11, 12], "description": "Short rains flush — temporary production increase.", "advisory": "Conserve short rains surplus. Vaccinate against ECF and FMD."},
        {"name": "Breeding season", "months": [1, 2], "description": "Optimal breeding window for most highland herds.", "advisory": "Synchronise calving with flush season for peak milk at peak feed."},
    ],
    "coffee": [
        {"name": "Pruning and soil preparation", "months": [1, 2, 3], "description": "Post-harvest pruning to manage canopy and reduce CBD pressure.", "advisory": "Prune dead wood and thin suckers. Apply lime if soil pH < 5.5."},
        {"name": "Blossom and fruit set", "months": [3, 4, 5], "description": "Flowering after first rains. Critical for yield.", "advisory": "Ensure adequate soil moisture at flowering. Apply copper fungicide (CBD) at first flower."},
        {"name": "Green berry development", "months": [6, 7, 8], "description": "Berry swelling and green stage. High fungicide demand.", "advisory": "Apply copper-based CBD fungicide every 3 weeks. Scout for Berry Borer."},
        {"name": "Berry ripening", "months": [9, 10, 11], "description": "Red cherry stage. Harvest window opens.", "advisory": "Pick only red cherries. Avoid over-ripe berries that increase CBD infection."},
        {"name": "Main harvest", "months": [10, 11, 12], "description": "Peak harvest. Deliver to wet mill within 24 hours.", "advisory": "Selective picking. Deliver fresh cherries to nearest wet mill within 24 hours for premium grade."},
    ],
    "potato": [
        {"name": "Land preparation", "months": [1, 2, 9, 10], "description": "Plough and ridge. Apply FYM.", "advisory": "Deep plough and ridge. Incorporate well-decomposed FYM."},
        {"name": "Planting", "months": [3, 4, 10, 11], "description": "Plant certified seed tubers at onset of rains.", "advisory": "Use KEPHIS-certified seed. Plant 100 kg/acre at 75cm × 30cm. Apply DAP at planting."},
        {"name": "Crop establishment", "months": [4, 5, 11, 12], "description": "Emergence and early growth. First Late Blight risk.", "advisory": "Scout for Late Blight from emergence. Apply mancozeb at first sign or preventively."},
        {"name": "Haulm growth and tuber initiation", "months": [5, 6], "description": "Active haulm growth. Hill up at 30 cm height.", "advisory": "Hill up around stems. Continue Late Blight programme every 7–10 days."},
        {"name": "Bulking", "months": [6, 7], "description": "Rapid tuber growth. High Late Blight pressure.", "advisory": "Maintain fungicide programme. Irrigate to field capacity if dry spell occurs."},
        {"name": "Maturation and harvest", "months": [7, 8], "description": "Haulm die-back indicates maturity.", "advisory": "Allow tubers to skin-set for 2–3 weeks after vine kill. Harvest carefully to avoid bruising."},
    ],
    "tea": [
        {"name": "Plucking round (year-round)", "months": list(range(1, 13)), "description": "Tea is harvested year-round on 7-day plucking rounds.", "advisory": "Pluck two leaves and a bud. Maintain plucking table. Deliver green leaf within 12 hours."},
        {"name": "Fertilizer application (Long Rains)", "months": [3, 4, 5], "description": "Main fertilizer application with onset of long rains.", "advisory": "Apply ammonium sulphate at 50 kg/ha. Split: 25 kg at onset, 25 kg at peak."},
        {"name": "Skiffing/Pruning", "months": [1, 2, 8, 9], "description": "Light pruning to rejuvenate plucking table.", "advisory": "Light skiff at 50–55 cm. Heavy prune every 4–5 years to restore vigour."},
    ],
    "avocado": [
        {"name": "Flowering", "months": [7, 8, 9], "description": "Flower initiation and bloom. Critical pollination period.", "advisory": "Do not irrigate excessively at flowering. Bee hives near orchards improve pollination."},
        {"name": "Fruit set and development", "months": [9, 10, 11], "description": "Young fruit development. High Phytophthora risk in wet conditions.", "advisory": "Apply phosphoric acid spray if Phytophthora root rot is a farm risk."},
        {"name": "Fruit maturation", "months": [1, 2, 3], "description": "Hass maturity: dry matter > 21%.", "advisory": "Harvest Hass when dry matter > 21% (KEPHIS standard). Do not over-ripen on tree."},
        {"name": "Harvest window (Hass)", "months": [2, 3, 4, 5], "description": "Main Hass harvest season for central Kenya.", "advisory": "Pick at correct maturity. Grade A fruit (200–350 g) for export channels."},
    ],
    "poultry": [
        {"name": "Brooding (Chicks 0–4 weeks)", "months": list(range(1, 13)), "description": "Critical temperature management period for chicks.", "advisory": "Maintain 35°C at day 1, reduce by 3°C/week. Vaccinate against Newcastle at day 7."},
        {"name": "Grower phase (4–8 weeks, broilers)", "months": list(range(1, 13)), "description": "Rapid weight gain phase.", "advisory": "Switch to grower mash at week 3. Target 2.5 kg live weight at 6 weeks."},
        {"name": "Layer onset (18–20 weeks)", "months": list(range(1, 13)), "description": "First egg production phase.", "advisory": "Switch to layer mash at week 18. Provide 16 hours light/day for peak lay."},
    ],
}


# ---------------------------------------------------------------------------
# Public accessors
# ---------------------------------------------------------------------------

def get_value_chain_rules(sector: str) -> dict[str, Any] | None:
    """Return agronomic rules for a sector key (case-insensitive)."""
    key = str(sector or "").lower().strip()
    if key in VALUE_CHAIN_RULES:
        return VALUE_CHAIN_RULES[key]
    for rule_key, rule in VALUE_CHAIN_RULES.items():
        if rule_key in key or key in rule_key:
            return rule
    return None


def get_production_calendar(sector: str) -> list[dict[str, Any]] | None:
    """Return seasonal production stages for a sector key."""
    key = str(sector or "").lower().strip()
    if key in PRODUCTION_CALENDARS:
        return PRODUCTION_CALENDARS[key]
    for cal_key in PRODUCTION_CALENDARS:
        if cal_key in key or key in cal_key:
            return PRODUCTION_CALENDARS[cal_key]
    return None


def list_known_sectors() -> list[str]:
    return sorted(VALUE_CHAIN_RULES.keys())


def list_known_threats(sector: str) -> list[str]:
    rules = get_value_chain_rules(sector)
    return rules.get("common_threats", []) if rules else []


def list_key_inputs(sector: str) -> list[str]:
    rules = get_value_chain_rules(sector)
    return rules.get("key_inputs", []) if rules else []
