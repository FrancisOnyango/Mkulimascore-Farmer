"""Seed the agri_rules knowledge pack into Aurora agri_knowledge table.

These entries represent the Agricultural Knowledge Registry — structured,
source-traceable agronomic rules for deterministic intelligence generation.
They complement the conversational corpus (seed_knowledge_expanded.py).

Run with: python -I seed_knowledge_rules.py
Requires: AWS profile mkulimascore-prod with RDS Data API access.
"""
from __future__ import annotations
import boto3
import json

CLUSTER_ARN = "arn:aws:rds:us-east-1:295552411264:cluster:mkulima-ask-knowledge-v2"
SECRET_ARN = "arn:aws:secretsmanager:us-east-1:295552411264:secret:rds!cluster-43ffd547-501e-4998-a81f-7da743377e3f-2BBhFb"
DATABASE = "mkulima_knowledge"

CORPUS: list[dict] = [
    # --- Soil and pH rules ---
    {
        "id": "rule-soil-ph-maize",
        "country": "KE",
        "valueChains": ["Maize"],
        "topics": ["soil", "pH", "fertilizer", "lime"],
        "sourceOrganisation": "KALRO",
        "title": "Maize optimal soil pH 5.5–7.0",
        "authorityTier": "A",
        "license": "public-guidance",
        "sourceUrl": "https://www.kalro.org/cereals",
        "language": "en",
        "farmerLine": "Maize grows best in soil with pH 5.5 to 7.0. If your soil is more acidic (below 5.5), apply agricultural lime at 2–4 tonnes per hectare to correct it.",
        "body": "Maize requires soil pH between 5.5 and 7.0 for optimal nutrient availability. Acidic soils (pH < 5.5) limit phosphorus uptake and may cause aluminium toxicity. Apply lime (calcium carbonate) at 2–4 t/ha and incorporate into soil 3–4 months before planting. Follow soil test recommendations where available. Source: KALRO Cereals Research Programme.",
    },
    {
        "id": "rule-soil-ph-coffee",
        "country": "KE",
        "valueChains": ["Coffee"],
        "topics": ["soil", "pH", "lime", "coffee"],
        "sourceOrganisation": "Coffee Research Institute Kenya",
        "title": "Coffee optimal soil pH 5.5–6.5",
        "authorityTier": "A",
        "license": "public-guidance",
        "sourceUrl": "https://www.cri.or.ke",
        "language": "en",
        "farmerLine": "Coffee grows best in soil pH 5.5 to 6.5. Very acidic soils reduce nutrient uptake and weaken plant health. Apply lime if your soil test shows pH below 5.5.",
        "body": "Arabica coffee thrives at pH 5.5–6.5. Below pH 5.5, aluminium and manganese become toxic and phosphorus availability drops, weakening root systems and reducing yield. Lime application (calcium carbonate 1–2 t/ha) should be done 3 months before replanting or during annual soil management. Source: Coffee Research Institute (CRI) Kenya.",
    },
    {
        "id": "rule-soil-ph-potato",
        "country": "KE",
        "valueChains": ["Irish potatoes"],
        "topics": ["soil", "pH", "potato", "lime"],
        "sourceOrganisation": "KALRO",
        "title": "Irish potato optimal soil pH 4.8–6.5",
        "authorityTier": "A",
        "license": "public-guidance",
        "sourceUrl": "https://www.kalro.org/food-crops",
        "language": "en",
        "farmerLine": "Potatoes tolerate slightly acidic soil — pH 4.8 to 6.5 is ideal. Do not over-lime potato fields as very high pH increases scab disease risk.",
        "body": "Irish potato is relatively tolerant of acidic soils. Optimal pH is 4.8–6.5. Over-liming raises pH above 7, increasing the risk of common scab (Streptomyces scabies). Apply lime only where soil test pH is below 4.8. Source: KALRO Food Crops Research.",
    },
    {
        "id": "rule-soil-ph-dairy-napier",
        "country": "KE",
        "valueChains": ["Dairy"],
        "topics": ["soil", "pH", "napier", "fodder", "dairy"],
        "sourceOrganisation": "KALRO",
        "title": "Napier grass pH requirement for dairy fodder",
        "authorityTier": "A",
        "license": "public-guidance",
        "sourceUrl": "https://www.kalro.org/livestock",
        "language": "en",
        "farmerLine": "Napier grass for dairy fodder grows best in soil pH 5.5 to 7.5. Apply CAN or urea nitrogen fertilizer after each cut to maintain yield — 50 kg CAN per acre per season.",
        "body": "Napier grass (Pennisetum purpureum) is the primary fodder crop for zero-grazing dairy in Kenya. It grows best at pH 5.5–7.5 and responds strongly to nitrogen. Apply 50 kg CAN per acre after each cut, or 2–3 split applications per season. Sources: KALRO Livestock Programme; Kenya Dairy Board.",
    },
    # --- Crop nutrition rules ---
    {
        "id": "rule-dap-planting-maize",
        "country": "KE",
        "valueChains": ["Maize"],
        "topics": ["fertilizer", "DAP", "planting", "maize", "phosphorus"],
        "sourceOrganisation": "Ministry of Agriculture Kenya",
        "title": "DAP fertilizer application at maize planting",
        "authorityTier": "A",
        "license": "public-guidance",
        "sourceUrl": "https://www.kilimo.go.ke",
        "language": "en",
        "farmerLine": "Apply 1 bag of DAP (50 kg) per acre at planting time — place it in the planting furrow or hole alongside the seed. Do not let DAP touch the seed directly.",
        "body": "Di-ammonium phosphate (DAP 18:46:0) is the standard phosphorus starter fertilizer for maize in Kenya. Apply 50 kg/acre at planting, 5 cm beside and below the seed to avoid burning. Follow with CAN top-dress at knee height (4–6 weeks). Source: Ministry of Agriculture Kenya Maize Production Guide.",
    },
    {
        "id": "rule-can-topdress-maize",
        "country": "KE",
        "valueChains": ["Maize"],
        "topics": ["fertilizer", "CAN", "top-dressing", "maize", "nitrogen"],
        "sourceOrganisation": "Ministry of Agriculture Kenya",
        "title": "CAN top-dressing for maize at knee height",
        "authorityTier": "A",
        "license": "public-guidance",
        "sourceUrl": "https://www.kilimo.go.ke",
        "language": "en",
        "farmerLine": "Top-dress your maize with 1 bag of CAN (50 kg) per acre when the crop is knee-high — about 4 to 6 weeks after planting. Apply around the plant in a ring, not on the leaves.",
        "body": "Calcium ammonium nitrate (CAN 26% N) is applied as a top-dressing for maize at knee height (30–40 cm, approximately 4–6 weeks after planting). Rate: 50 kg/acre. Apply in a ring 10 cm from the stem and work into soil surface. A second top-dress may be applied at tasselling in high-potential zones (60–80 kg/ha CAN). Source: Ministry of Agriculture Kenya.",
    },
    {
        "id": "rule-coffee-cbd-fungicide",
        "country": "KE",
        "valueChains": ["Coffee"],
        "topics": ["CBD", "fungicide", "disease", "coffee", "spray"],
        "sourceOrganisation": "Coffee Research Institute Kenya",
        "title": "Coffee Berry Disease (CBD) fungicide spray programme",
        "authorityTier": "A",
        "license": "public-guidance",
        "sourceUrl": "https://www.cri.or.ke/cbd",
        "language": "en",
        "farmerLine": "Spray your coffee with copper-based fungicide (copper oxychloride or copper hydroxide) every 3 weeks from flowering to avoid Coffee Berry Disease (CBD). The first spray goes on at first flower — that is the most critical timing.",
        "body": "Coffee Berry Disease (CBD) caused by Colletotrichum kahawae is Kenya's most damaging coffee disease. Control requires a copper-based fungicide spray programme: apply copper oxychloride (50% WP) at 30 g/20 L at first flower, then every 21 days through green berry stage. In high-CBD areas, supplement with systemic fungicides (thiophanate-methyl) at peak berry development. Timing is critical — late starts fail. Source: Coffee Research Institute Kenya.",
    },
    # --- Pest and disease identification rules ---
    {
        "id": "rule-faw-identification",
        "country": "KE",
        "valueChains": ["Maize"],
        "topics": ["fall armyworm", "pest", "maize", "identification", "control"],
        "sourceOrganisation": "KALRO",
        "title": "Fall Armyworm identification and control in maize",
        "authorityTier": "A",
        "license": "public-guidance",
        "sourceUrl": "https://www.fao.org/fall-armyworm/en/",
        "language": "en",
        "farmerLine": "Fall Armyworm eats the growing tip (whorl) of young maize and leaves ragged holes and frass (brown sawdust-like droppings). Scout from emergence. Apply emamectin benzoate or spinosad as soon as you see damage — timing is everything.",
        "body": "Fall Armyworm (Spodoptera frugiperda) was first confirmed in Kenya in 2017. Larvae feed in the whorl of young maize, leaving ragged holes and characteristic brown frass. Economic threshold: >20% plants infested. Control: emamectin benzoate (1 g/L), spinosad (0.5 mL/L), or chlorpyrifos (2 mL/L). Sand + lime application into whorl is a low-cost IPM option. Scout weekly from V2–V8 growth stages. Source: KALRO; FAO; CIMMYT.",
    },
    {
        "id": "rule-late-blight-potato",
        "country": "KE",
        "valueChains": ["Irish potatoes"],
        "topics": ["late blight", "disease", "potato", "Phytophthora", "fungicide"],
        "sourceOrganisation": "KALRO",
        "title": "Late Blight management in Irish potato",
        "authorityTier": "A",
        "license": "public-guidance",
        "sourceUrl": "https://www.kalro.org/food-crops",
        "language": "en",
        "farmerLine": "Late Blight starts as dark, water-soaked patches on potato leaves, especially after cold, wet weather. Spray mancozeb (2 g/L) every 7 days from emergence. If blight appears, switch to metalaxyl + mancozeb (systemic) for 2–3 sprays.",
        "body": "Late Blight (Phytophthora infestans) is the most destructive potato disease in Kenya's highlands. Warm days (18–22°C) and cool, wet nights create ideal infection conditions. Preventive spray programme: mancozeb 80% WP at 2 g/L every 7–10 days from crop emergence. Curative: metalaxyl + mancozeb (Ridomil Gold) at first symptom. Avoid overhead irrigation at night. Destroy infected haulm promptly. Source: KALRO Food Crops.",
    },
    {
        "id": "rule-newcastle-poultry",
        "country": "KE",
        "valueChains": ["Poultry"],
        "topics": ["Newcastle disease", "vaccination", "poultry", "disease"],
        "sourceOrganisation": "Kenya Veterinary Association",
        "title": "Newcastle Disease vaccination programme for poultry",
        "authorityTier": "A",
        "license": "public-guidance",
        "sourceUrl": "https://www.dva.go.ke",
        "language": "en",
        "farmerLine": "Vaccinate chicks against Newcastle Disease at day 7 using La Sota eye-drop or drinking water method. Booster at week 4. Repeat every 3 months for layers. Newcastle kills birds fast — do not wait for signs.",
        "body": "Newcastle Disease (ND) is the most economically important poultry disease in Kenya. Caused by a paramyxovirus, it can kill 100% of unvaccinated flocks within days. DVS Kenya Standard Vaccination Schedule: Day 7 — La Sota via eye drop or water (1 dose/bird); Week 4 — La Sota booster; Week 8 — Killed ND injectable; Repeat La Sota every 3 months throughout laying life. Cold chain is critical — keep vaccines refrigerated (2–8°C). Source: DVS Kenya.",
    },
    {
        "id": "rule-mastitis-dairy",
        "country": "KE",
        "valueChains": ["Dairy"],
        "topics": ["mastitis", "dairy", "udder", "milk", "disease"],
        "sourceOrganisation": "FAO",
        "title": "Mastitis detection and control in dairy cattle",
        "authorityTier": "B",
        "license": "public-guidance",
        "sourceUrl": "https://www.fao.org/dairy/en",
        "language": "en",
        "farmerLine": "Check for mastitis using the California Mastitis Test (CMT) monthly or when milk looks clotty, watery or the quarter feels hot. Treat with intramammary antibiotics prescribed by your vet. Prevention: dip teats after every milking in iodine solution.",
        "body": "Mastitis (udder infection) is the most costly disease in Kenyan dairy herds. Clinical signs: clotted or watery milk, hot swollen quarter, reduced milk yield. Sub-clinical mastitis (no visible signs) causes greater production losses overall. Diagnosis: California Mastitis Test (CMT) — gel reaction indicates somatic cell count elevation. Treatment: consult a vet for appropriate intramammary antibiotic. Prevention: hygiene (pre-milking teat dip with 0.5% iodine, post-milking teat dip with 0.5–1% iodine), clean bedding, dry cow therapy at drying off. Source: FAO Dairy Production and Health Guidelines.",
    },
    {
        "id": "rule-ecf-cattle",
        "country": "KE",
        "valueChains": ["Dairy"],
        "topics": ["East Coast Fever", "tick", "cattle", "vaccination", "ECF"],
        "sourceOrganisation": "ILRI",
        "title": "East Coast Fever (ECF) vaccination for dairy cattle",
        "authorityTier": "A",
        "license": "public-guidance",
        "sourceUrl": "https://www.ilri.org/ecf",
        "language": "en",
        "farmerLine": "ECF is spread by brown ear ticks and kills cattle quickly. Vaccinate calves using the ITM (infection and treatment method) — a vet must do it. Also dip or spray your cattle with acaricide every 7 days to control ticks.",
        "body": "East Coast Fever (Theileria parva) is transmitted by the brown ear tick (Rhipicephalus appendiculatus) and is a leading cause of cattle mortality in East Africa. The Infection and Treatment Method (ITM) vaccine provides solid immunity — requires veterinary administration and concurrent oxytetracycline treatment. After vaccination, continue regular acaricide application (dipping or spraying every 7 days) to control tick burden. Zero-grazing dairy should stall-feed to reduce tick exposure. Source: ILRI; DVS Kenya.",
    },
    # --- Water and irrigation rules ---
    {
        "id": "rule-irrigation-tomato",
        "country": "KE",
        "valueChains": ["Tomato"],
        "topics": ["irrigation", "drip", "tomato", "water management"],
        "sourceOrganisation": "FAO",
        "title": "Tomato irrigation and water management",
        "authorityTier": "B",
        "license": "public-guidance",
        "sourceUrl": "https://www.fao.org/3/y4890e/y4890e00.htm",
        "language": "en",
        "farmerLine": "Tomatoes need consistent moisture — irregular watering causes blossom end rot and fruit cracking. Drip irrigation is best. Water every 2–3 days in dry spells, maintaining soil moisture without waterlogging.",
        "body": "Tomato requires 400–600 mm of water over the growing season, with critical demand at flowering and fruit development. Water stress during fruit set causes blossom end rot (calcium deficiency related to poor water uptake). Irregular watering causes fruit cracking. Drip irrigation at 3–5 L/plant/day reduces leaf wetness and lowers disease pressure. Avoid furrow irrigation that keeps foliage wet (promotes Late Blight). Source: FAO Crop Evapotranspiration; KALRO Horticulture.",
    },
    # --- Market access and post-harvest rules ---
    {
        "id": "rule-aflatoxin-storage",
        "country": "KE",
        "valueChains": ["Maize"],
        "topics": ["aflatoxin", "storage", "maize", "mycotoxin", "post-harvest"],
        "sourceOrganisation": "KEBS",
        "title": "Aflatoxin prevention in stored maize",
        "authorityTier": "A",
        "license": "public-guidance",
        "sourceUrl": "https://www.kebs.org",
        "language": "en",
        "farmerLine": "Aflatoxin is a deadly mould poison that grows in poorly dried or stored maize. Dry maize to below 13% moisture before storage. Use hermetic bags (Purdue Improved Cowpea Storage bags) or metal silos — they block oxygen and stop mould growth.",
        "body": "Aflatoxin (produced by Aspergillus flavus/parasiticus) contaminates maize that is harvested wet (>14% moisture) or stored in humid, poorly ventilated conditions. Kenya has strict limits (10 ppb for human food, 20 ppb for animal feed). Prevention: harvest at physiological maturity, dry to <13% moisture in 24–48 hours using raised drying racks or solar dryers, store in hermetic bags (PICS/Super Grain Bags) or metal silos. Source: KEBS; AFLATOX Kenya Programme.",
    },
    {
        "id": "rule-coffee-grading",
        "country": "KE",
        "valueChains": ["Coffee"],
        "topics": ["coffee", "grading", "wet mill", "cherry", "quality"],
        "sourceOrganisation": "Kenya Coffee Growers and Exporters Association",
        "title": "Coffee cherry quality and wet mill delivery",
        "authorityTier": "B",
        "license": "public-guidance",
        "sourceUrl": "https://www.cri.or.ke",
        "language": "en",
        "farmerLine": "Pick only fully red coffee cherries — no green, no over-ripe black. Deliver to your wet mill (factory) within 12 hours of picking. Late delivery reduces grade and your payout.",
        "body": "Kenya coffee quality and farmer payout depends on cherry grade. Only fully ripe red cherries are accepted at premium rates. Green or over-ripe cherries reduce pulping efficiency and introduce defects. Deliver to the wet mill (factory) within 12 hours of picking to prevent fermentation. The cooperative wet mill pulps, ferments (24–36 h), washes and dries to Parchment grade (AA, AB, C). Source: Coffee Research Institute Kenya; KCGEA.",
    },
    {
        "id": "rule-avocado-maturity",
        "country": "KE",
        "valueChains": ["Avocado"],
        "topics": ["avocado", "maturity", "harvest", "export", "dry matter"],
        "sourceOrganisation": "KEPHIS",
        "title": "Avocado maturity standard for harvest (Hass)",
        "authorityTier": "A",
        "license": "public-guidance",
        "sourceUrl": "https://www.kephis.org",
        "language": "en",
        "farmerLine": "Do not harvest Hass avocado before the fruit reaches 21% dry matter — this is the minimum KEPHIS standard. Harvest too early and the fruit will not ripen properly. The fruit should feel firm and have turned from bright green to slightly purplish-black.",
        "body": "Hass avocado harvest maturity in Kenya is determined by dry matter content (minimum 21% per KEPHIS export standard). Premature harvesting results in poor ripening, shrivelling and rejection at export borders. Test: cut a sample fruit — the seed coat should have turned brown, and flesh should be creamy yellow-green. For export, weight grade A = 200–350 g. Harvest from February to May for central Kenya highlands. Source: KEPHIS Avocado Export Protocols; HCDA.",
    },
    # --- Seasonal calendar rules ---
    {
        "id": "rule-kenya-long-rains",
        "country": "KE",
        "valueChains": ["Maize", "Beans", "Irish potatoes", "Tomato"],
        "topics": ["long rains", "season", "planting", "calendar", "March", "April"],
        "sourceOrganisation": "Kenya Meteorological Department",
        "title": "Kenya Long Rains planting window (March–May)",
        "authorityTier": "A",
        "license": "public-guidance",
        "sourceUrl": "https://meteo.go.ke",
        "language": "en",
        "farmerLine": "The Long Rains in Kenya run from March to May (later in some areas). Plant maize, beans and potatoes at the onset of rains in your area. Planting too early in dry soil wastes seed — wait for the first good rains.",
        "body": "Kenya's Long Rains (Masika) season runs March–May in most agricultural zones, with variability by elevation and region. Optimal planting windows: Central highlands (Nyeri, Muranga, Kiambu) — March week 3 to April week 2; Eastern highlands — April; Rift Valley — March to April; Western Kenya — March. Plant within 2 weeks of first rains for best stand establishment. Source: Kenya Meteorological Department; Ministry of Agriculture.",
    },
    {
        "id": "rule-kenya-short-rains",
        "country": "KE",
        "valueChains": ["Maize", "Beans"],
        "topics": ["short rains", "season", "planting", "October", "November"],
        "sourceOrganisation": "Kenya Meteorological Department",
        "title": "Kenya Short Rains planting window (October–November)",
        "authorityTier": "A",
        "license": "public-guidance",
        "sourceUrl": "https://meteo.go.ke",
        "language": "en",
        "farmerLine": "The Short Rains run from October to December. They are less reliable than the Long Rains — use drought-tolerant varieties for the Short Rains season. Beans and shorter-season maize (90-day) work best.",
        "body": "Kenya's Short Rains (Vuli) season typically runs October–December, peaking in November. Rainfall is less reliable and shorter than Long Rains. Best crops for Short Rains: beans, cowpeas, green grams, 90-day maize hybrids (H614D, H6213). Avoid long-season crops and large planting areas. Western Kenya gets bimodal rains and can plant both seasons reliably. Source: Kenya Meteorological Department.",
    },
    # --- Financial readiness rules (no loans, no credit promises) ---
    {
        "id": "rule-farm-records-finance",
        "country": "KE",
        "valueChains": ["Dairy", "Maize", "Coffee", "Tea"],
        "topics": ["records", "finance", "passport", "readiness", "assessment"],
        "sourceOrganisation": "MkulimaScore",
        "title": "Farm records and financial product readiness",
        "authorityTier": "B",
        "license": "public-guidance",
        "sourceUrl": "https://mkulimascore.com",
        "language": "en",
        "farmerLine": "Lenders and SACCOs need to see your farm history — your location, what you grow, your production records and your verified identity. The more records you have, the more confident an institution can be in your application.",
        "body": "Financial institutions that use MkulimaScore assess farmers based on their documented farm profile, production history, and verified identity. Key evidence fields that improve farm readiness assessment include: (1) verified farm boundary or area, (2) consistent production records (3+ months), (3) National ID, (4) registered enterprise with production metrics. MkulimaScore helps farmers build this profile — it does not offer loans or funding directly. Source: MkulimaScore Platform.",
    },
]

SQL_UPSERT = """
INSERT INTO agri_knowledge (
    id, country, value_chains, topics, source_organisation, title,
    authority_tier, license, source_url, language, farmer_line, body, search_tsv
) VALUES (
    :id, :country, string_to_array(:value_chains, '|'), string_to_array(:topics, '|'),
    :source_organisation, :title, :authority_tier, :license, :source_url, :language,
    :farmer_line, :body,
    to_tsvector('simple', coalesce(:title,'') || ' ' || coalesce(:farmer_line,'') || ' ' || coalesce(:body,'') || ' ' || coalesce(:topics,''))
)
ON CONFLICT (id) DO UPDATE SET
    country = EXCLUDED.country,
    value_chains = EXCLUDED.value_chains,
    topics = EXCLUDED.topics,
    source_organisation = EXCLUDED.source_organisation,
    title = EXCLUDED.title,
    authority_tier = EXCLUDED.authority_tier,
    license = EXCLUDED.license,
    source_url = EXCLUDED.source_url,
    language = EXCLUDED.language,
    farmer_line = EXCLUDED.farmer_line,
    body = EXCLUDED.body,
    search_tsv = EXCLUDED.search_tsv,
    updated_at = now();
"""


def main():
    session = boto3.Session(profile_name="mkulimascore-prod")
    client = session.client("rds-data", region_name="us-east-1")
    ok = 0
    for doc in CORPUS:
        params = [
            {"name": "id", "value": {"stringValue": doc["id"]}},
            {"name": "country", "value": {"stringValue": doc.get("country", "KE")}},
            {"name": "value_chains", "value": {"stringValue": "|".join(doc.get("valueChains", []))}},
            {"name": "topics", "value": {"stringValue": "|".join(doc.get("topics", []))}},
            {"name": "source_organisation", "value": {"stringValue": doc["sourceOrganisation"]}},
            {"name": "title", "value": {"stringValue": doc["title"]}},
            {"name": "authority_tier", "value": {"stringValue": doc["authorityTier"]}},
            {"name": "license", "value": {"stringValue": doc.get("license", "public-guidance")}},
            {"name": "source_url", "value": {"stringValue": doc.get("sourceUrl", "")}},
            {"name": "language", "value": {"stringValue": doc.get("language", "en")}},
            {"name": "farmer_line", "value": {"stringValue": doc["farmerLine"]}},
            {"name": "body", "value": {"stringValue": doc["body"]}},
        ]
        client.execute_statement(
            resourceArn=CLUSTER_ARN, secretArn=SECRET_ARN, database=DATABASE,
            sql=SQL_UPSERT, parameters=params,
        )
        ok += 1
        print(f"  OK {doc['id']}")
    print(f"\nSeeded {ok}/{len(CORPUS)} rules knowledge entries.")


if __name__ == "__main__":
    main()
