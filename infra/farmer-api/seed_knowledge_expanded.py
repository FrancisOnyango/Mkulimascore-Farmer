"""Seed the agri_knowledge Aurora table with an expanded Kenya corpus (~60+ entries).

Usage (from infra/farmer-api/):
    python seed_knowledge_expanded.py
"""
from __future__ import annotations
import sys
import boto3

CLUSTER_ARN = "arn:aws:rds:us-east-1:295552411264:cluster:mkulima-ask-knowledge-v2"
SECRET_ARN  = "arn:aws:secretsmanager:us-east-1:295552411264:secret:rds!cluster-43ffd547-501e-4998-a81f-7da743377e3f-2BBhFb"
DATABASE    = "mkulima_knowledge"

CORPUS: list[dict] = [
  # ── MAIZE ──────────────────────────────────────────────────────────────────
  {
    "id": "ke-maize-variety-altitude",
    "country": "KE",
    "valueChains": ["Maize"],
    "topics": ["variety", "altitude", "planting"],
    "sourceOrganisation": "KALRO",
    "title": "Maize variety choice must match altitude and rainfall zone",
    "authorityTier": "B",
    "license": "public-guidance",
    "sourceUrl": "https://keep.kalro.org/",
    "language": "en",
    "farmerLine": "Plant a certified variety rated for your altitude. A highland variety grown in a lowland will under-perform. Ask your agro-dealer for KALRO-recommended varieties for your county.",
    "body": "KALRO has released altitude-specific maize varieties: H614D and H6213 for highland zones (1600–2400 m), H513 and H516 for mid-altitude, and DH02 and WEMA drought-tolerant varieties for lower zones. Buy certified seed that shows the KEPHIS green tag. Uncertified or recycled seed often yields less."
  },
  {
    "id": "ke-maize-planting-density",
    "country": "KE",
    "valueChains": ["Maize"],
    "topics": ["planting", "spacing", "agronomy"],
    "sourceOrganisation": "KALRO",
    "title": "Maize plant population affects yield more than extra fertilizer in thin stands",
    "authorityTier": "B",
    "license": "public-guidance",
    "sourceUrl": "https://keep.kalro.org/",
    "language": "en",
    "farmerLine": "Target 53,000 plants per hectare (75 cm rows × 25 cm spacing, one seed per hole). Thin to one plant per station two weeks after emergence.",
    "body": "Under-planted maize fields in Kenya commonly produce less than half the potential yield even with correct fertilizer rates. Confirm germination rate on your seed bag before spacing. KALRO recommends thinning at the 3–4 leaf stage rather than replanting, since gaps from poor germination are better gapped than replanted late."
  },
  {
    "id": "ke-maize-intercrop-beans",
    "country": "KE",
    "valueChains": ["Maize", "Beans"],
    "topics": ["intercropping", "soil-fertility", "agronomy"],
    "sourceOrganisation": "KALRO",
    "title": "Maize-bean intercropping improves nitrogen and income per hectare",
    "authorityTier": "B",
    "license": "public-guidance",
    "sourceUrl": "https://keep.kalro.org/",
    "language": "en",
    "farmerLine": "Plant one row of climbing beans every two rows of maize. Use an erect or climbing variety that suits your altitude. Beans add nitrogen and a second marketable crop.",
    "body": "Maize-bean intercrop systems are common in Western, Nyanza and Central Kenya. Climbing beans (Phaseolus vulgaris) fix atmospheric nitrogen and can add 20–40 kg N/ha equivalent. Record the bean yield separately from the maize yield so both enterprises can be tracked."
  },
  {
    "id": "ke-maize-aflatoxin-drying",
    "country": "KE",
    "valueChains": ["Maize"],
    "topics": ["aflatoxin", "storage", "food-safety"],
    "sourceOrganisation": "KEBS",
    "title": "Maize must be dried below 13.5% moisture before storage to control aflatoxin",
    "authorityTier": "A",
    "license": "public-guidance",
    "sourceUrl": "https://www.kebs.org/",
    "language": "en",
    "farmerLine": "Dry maize cobs on raised platforms, not on bare soil. Test moisture with a meter or the thumb-nail test before bagging. Do not store wet maize.",
    "body": "Aflatoxin contamination in Kenyan maize is a serious food-safety and trade problem. Aspergillus fungi produce aflatoxins when maize moisture exceeds 13.5% and temperature is above 25°C. KEBS sets the legal limit at 10 ppb total aflatoxin for human consumption. Use hermetic bags or metal silos after drying to maintain low moisture during storage."
  },
  {
    "id": "ke-maize-hermetic-storage",
    "country": "KE",
    "valueChains": ["Maize", "Beans", "Sorghum"],
    "topics": ["storage", "aflatoxin", "post-harvest"],
    "sourceOrganisation": "Ministry of Agriculture",
    "title": "Hermetic storage kills weevils and prevents aflatoxin build-up without chemicals",
    "authorityTier": "A",
    "license": "public-guidance",
    "sourceUrl": "https://kilimo.go.ke/",
    "language": "en",
    "farmerLine": "Sealed hermetic bags (PICS bags, SuperGrain, metal silos) deprive insects of oxygen and stop mould. Store only well-dried grain.",
    "body": "Hermetic storage technology available in Kenya includes triple-layer PICS bags, SuperGrain bags and affordable metal silos from local fabricators. The Kenya Warehousing and Receipt System (KWRS) accepts grain from hermetic-stored lots for warehouse receipt financing. Keep records of quantity, moisture at sealing and date to claim accurate stored volumes."
  },
  # ── BEANS ──────────────────────────────────────────────────────────────────
  {
    "id": "ke-beans-certified-seed",
    "country": "KE",
    "valueChains": ["Beans"],
    "topics": ["seed", "variety", "planting"],
    "sourceOrganisation": "KEPHIS",
    "title": "Use certified bean seed with the KEPHIS tag to avoid bean common mosaic virus",
    "authorityTier": "A",
    "license": "public-guidance",
    "sourceUrl": "https://www.kephis.org/",
    "language": "en",
    "farmerLine": "Buy bean seed that carries the green KEPHIS certification tag. Recycled seed from previous seasons accumulates BCMV and reduces yield each cycle.",
    "body": "Bean common mosaic virus (BCMV) is seed-borne and spreads with infected planting material. KEPHIS certifies bean seed lots and tests for BCMV. Recommended varieties for Kenya include Lyamungu 85, KK8, KK15, Miezi Miwili and Wairimu DM for mid-altitude. For lowland ASAL areas, GLP-24 and GLP-1004 are drought-tolerant options."
  },
  {
    "id": "ke-beans-bean-fly",
    "country": "KE",
    "valueChains": ["Beans"],
    "topics": ["pest", "bean-fly", "seedling"],
    "sourceOrganisation": "CABI",
    "title": "Bean fly damages seedlings at soil line; scouting in first two weeks prevents losses",
    "authorityTier": "C",
    "license": "public-guidance",
    "sourceUrl": "https://www.cabi.org/projects/plantwise/",
    "language": "en",
    "farmerLine": "Wilting or lodging bean seedlings in the first fortnight may be bean fly. Split the stem at soil level to look for a maggot. Consult an extension officer for a registered seed treatment or spray option.",
    "body": "Bean stem maggot (Ophiomyia spp.) is the leading cause of bean seedling death in highland Kenya. Losses of 20–80% are recorded without management. Seed dressing with a registered insecticide is the most effective control if applied before planting. Chat advice cannot name or dose a specific chemical without confirming the PCPB registration for the crop-pest combination."
  },
  # ── POTATO ─────────────────────────────────────────────────────────────────
  {
    "id": "ke-potato-late-blight",
    "country": "KE",
    "valueChains": ["Potato"],
    "topics": ["disease", "blight", "spray"],
    "sourceOrganisation": "KALRO",
    "title": "Potato late blight can destroy a crop in days under cool, wet conditions",
    "authorityTier": "B",
    "license": "public-guidance",
    "sourceUrl": "https://keep.kalro.org/",
    "language": "en",
    "farmerLine": "Scout for late blight every 5–7 days during wet cool weather. Water-soaked leaf lesions with white sporulation underneath need prompt action. Use a registered protectant fungicide before lesions appear in high-risk periods.",
    "body": "Phytophthora infestans (late blight) is the main constraint to potato production in Kenya's highlands. KALRO and CABI recommend calendar-based protectant spraying during the high-risk period (cool temperatures below 18°C, relative humidity above 80%, wet weather). Ask a PCPB-registered agrochemical distributor or extension officer for registered products and their withholding periods."
  },
  {
    "id": "ke-potato-certified-seed",
    "country": "KE",
    "valueChains": ["Potato"],
    "topics": ["seed", "certified", "planting"],
    "sourceOrganisation": "KEPHIS",
    "title": "Certified seed potato with low disease load outperforms farm-saved tubers",
    "authorityTier": "A",
    "license": "public-guidance",
    "sourceUrl": "https://www.kephis.org/",
    "language": "en",
    "farmerLine": "Buy KEPHIS-certified seed potato (Class A, B or C label) from a registered seed multiplier. Farm-saved seed accumulates bacterial wilt and viruses after two or three seasons.",
    "body": "Seed potato certification in Kenya grades material from Pre-Basic through Class A, B, and C. Each class has an allowed tolerance for bacterial ring rot, blackleg and viruses. Registered seed multipliers are listed on the KEPHIS website. For varieties: Shangi is widely grown; Markies, Unica and Kenya Fahari are newer late-blight-tolerant releases. Never plant tubers from visibly diseased sacks."
  },
  {
    "id": "ke-potato-storage",
    "country": "KE",
    "valueChains": ["Potato"],
    "topics": ["storage", "post-harvest", "quality"],
    "sourceOrganisation": "Ministry of Agriculture",
    "title": "Potatoes should be stored in cool, dark, ventilated rooms to avoid greening and rot",
    "authorityTier": "A",
    "license": "public-guidance",
    "sourceUrl": "https://kilimo.go.ke/",
    "language": "en",
    "farmerLine": "Store seed potato in diffused light at 10–14°C. Ware potato for sale should be kept dark and ventilated. Remove diseased or damaged tubers before storing.",
    "body": "Potato storage losses in Kenya are estimated at 20–40% due to rotting, greening, shrinkage and bacterial wilt spread. Diffused light storage (DLS) structures are low-cost and reduce sprouting. For ware potato, cool, ventilated traditional stores with raised slatted floors perform better than dense heap storage."
  },
  # ── TOMATO ─────────────────────────────────────────────────────────────────
  {
    "id": "ke-tomato-nursery-hygiene",
    "country": "KE",
    "valueChains": ["Tomato"],
    "topics": ["nursery", "seedling", "disease-prevention"],
    "sourceOrganisation": "CABI",
    "title": "Clean nursery soil and containers prevent damping-off and bacterial canker in tomato",
    "authorityTier": "C",
    "license": "public-guidance",
    "sourceUrl": "https://www.cabi.org/projects/plantwise/",
    "language": "en",
    "farmerLine": "Use sterilised growing media in clean trays. Avoid watering from above. Harden seedlings for 7–10 days before transplanting. Do not buy seedlings from an unknown nursery.",
    "body": "Tomato nursery management sets the disease burden for the whole season. Damping-off (Pythium, Rhizoctonia), bacterial canker (Clavibacter michiganensis) and tomato yellow leaf curl virus (TYLCV) can all be introduced through infected seedling trays. Use quality certified seed in every new nursery cycle."
  },
  {
    "id": "ke-tomato-staking-pruning",
    "country": "KE",
    "valueChains": ["Tomato"],
    "topics": ["agronomy", "staking", "canopy"],
    "sourceOrganisation": "KALRO",
    "title": "Staked and pruned tomato has better air circulation and lower disease pressure",
    "authorityTier": "B",
    "license": "public-guidance",
    "sourceUrl": "https://keep.kalro.org/",
    "language": "en",
    "farmerLine": "Stake indeterminate tomato varieties at transplanting. Remove suckers below the first truss to a single or double stem. This improves light penetration and reduces fungal disease.",
    "body": "Single-stem or double-stem training on bamboo or wooden stakes is standard for determinate and indeterminate tomato in Kenyan open-field and tunnel production. Pruning too low wastes vegetative growth; pruning too high creates a dense canopy that traps moisture. Mark the first truss on each plant and train from there."
  },
  {
    "id": "ke-tomato-tuta-absoluta",
    "country": "KE",
    "valueChains": ["Tomato"],
    "topics": ["pest", "tuta-absoluta", "scouting"],
    "sourceOrganisation": "CABI",
    "title": "Tuta absoluta mines tomato leaves and bores into fruit; early scouting is critical",
    "authorityTier": "C",
    "license": "public-guidance",
    "sourceUrl": "https://www.cabi.org/projects/plantwise/",
    "language": "en",
    "farmerLine": "Check leaf mines and fruit entry holes weekly. Use pheromone traps to detect adult moths. Consult an extension officer for a PCPB-registered insecticide. Rotate chemistry groups to manage resistance.",
    "body": "Tomato leaf miner (Tuta absoluta) arrived in Kenya around 2016 and is now a major pest in Rift Valley and Central highlands. It can cause losses above 80% without management. IPM combines yellow sticky traps, pheromone traps, manual removal of mined leaves and registered chemistry. Resistance to pyrethroids is documented; rotation of insecticide groups is essential."
  },
  # ── DAIRY ──────────────────────────────────────────────────────────────────
  {
    "id": "ke-dairy-ai-service",
    "country": "KE",
    "valueChains": ["Dairy"],
    "topics": ["breeding", "AI", "genetics"],
    "sourceOrganisation": "KALRO",
    "title": "Artificial insemination improves dairy genetics at lower cost than buying a bull",
    "authorityTier": "B",
    "license": "public-guidance",
    "sourceUrl": "https://keep.kalro.org/",
    "language": "en",
    "farmerLine": "Call a licensed AI technician when a cow is on heat (restless, red swollen vulva, mounting). Record service date and sire. AI from quality Friesian or Ayrshire semen outperforms an unknown local bull.",
    "body": "Kenya Stud Book and KALRO maintain sire records for imported and locally progeny-tested semen. County AI technicians are listed through the DVS (Directorate of Veterinary Services). Record the service date, pregnancy check date and calving date to build a breeding history. Never allow an unrecorded service if you are building a scorecard for financial access."
  },
  {
    "id": "ke-dairy-calf-colostrum",
    "country": "KE",
    "valueChains": ["Dairy"],
    "topics": ["calf", "colostrum", "neonatal"],
    "sourceOrganisation": "FAO",
    "title": "Calves must receive colostrum within the first six hours of birth",
    "authorityTier": "C",
    "license": "public-guidance",
    "sourceUrl": "https://www.fao.org/dairy-production-products/en/",
    "language": "en",
    "farmerLine": "Feed the calf at least 2–3 litres of colostrum in the first 6 hours. Passive immunity from colostrum is highest in the first 2 hours and closes by 24 hours. Record the birth date and dam milk yield.",
    "body": "Colostrum contains immunoglobulins, vitamins and energy that newborn calves cannot produce themselves. Calves that miss colostrum have far higher rates of scours and pneumonia in the first month. If the dam cannot nurse, store excess colostrum in a clean sealed container at 4°C for up to 24 hours or freeze it for future use."
  },
  {
    "id": "ke-dairy-mastitis-signs",
    "country": "KE",
    "valueChains": ["Dairy"],
    "topics": ["mastitis", "udder-health", "animal-health"],
    "sourceOrganisation": "FAO",
    "title": "Mastitis signs include clots in milk, hot or hard quarters, and reduced yield",
    "authorityTier": "C",
    "license": "public-guidance",
    "sourceUrl": "https://www.fao.org/dairy-production-products/en/",
    "language": "en",
    "farmerLine": "Strip the first three jets of milk into a strip cup before each milking. Clots, watery milk or a hot swollen quarter need a veterinary officer. Do not sell or consume milk from an infected quarter.",
    "body": "Mastitis is the most costly dairy disease in Kenya. The California Mastitis Test (CMT) is a simple field test available from most agrovet shops. Clinical mastitis (visible signs) needs antibiotic treatment under veterinary supervision; subclinical mastitis (CMT positive, no visible signs) needs records and monitoring. Withhold milk from treated quarters as per the antibiotic label."
  },
  {
    "id": "ke-dairy-milk-cooling",
    "country": "KE",
    "valueChains": ["Dairy"],
    "topics": ["milk-quality", "cooling", "marketing"],
    "sourceOrganisation": "KDPA",
    "title": "Cooling milk to below 10°C within 2 hours stops bacterial growth and protects quality",
    "authorityTier": "A",
    "license": "public-guidance",
    "sourceUrl": "https://kdpa.go.ke/",
    "language": "en",
    "farmerLine": "Deliver milk to a chilling plant or cool it in cold water within 2 hours of milking. Warm milk that sits for more than 4 hours will fail the alcohol test at collection points.",
    "body": "Kenya Dairy Board regulations require milk sold commercially to meet hygiene and temperature standards. Many cooperative collection points use the alcohol test: milk with high bacterial count will coagulate. Keep milk containers clean and covered. County DVO offices list the nearest milk cooling collection centres."
  },
  {
    "id": "ke-dairy-brucellosis-test",
    "country": "KE",
    "valueChains": ["Dairy", "Beef"],
    "topics": ["brucellosis", "zoonosis", "animal-health"],
    "sourceOrganisation": "DVS",
    "title": "Brucellosis in cattle causes abortions and is transmissible to humans through raw milk",
    "authorityTier": "A",
    "license": "public-guidance",
    "sourceUrl": "https://veterinary.go.ke/",
    "language": "en",
    "farmerLine": "Have breeding animals tested for brucellosis through the county veterinary office. Do not drink raw milk or handle aborted material with bare hands.",
    "body": "Brucella abortus (cattle) causes undulant fever in humans. The Kenya DVS provides Rose Bengal Test (RBT) screening at county level. Positive reactors must be reported; they cannot be traded without a movement permit. Pasteurising or boiling milk before consumption protects people. Vaccinating heifer calves with S19 is a legal requirement in some counties."
  },
  # ── BEEF / GOATS ───────────────────────────────────────────────────────────
  {
    "id": "ke-beef-rotational-grazing",
    "country": "KE",
    "valueChains": ["Beef"],
    "topics": ["grazing", "range-management", "soil"],
    "sourceOrganisation": "Ministry of Agriculture",
    "title": "Rotational grazing lets pasture recover and reduces land degradation",
    "authorityTier": "A",
    "license": "public-guidance",
    "sourceUrl": "https://kilimo.go.ke/",
    "language": "en",
    "farmerLine": "Divide grazing land into at least 3 paddocks. Move cattle to the next paddock when grass is grazed to 10 cm and rest the last paddock for 4–6 weeks. This prevents overgrazing.",
    "body": "Continuous grazing in Kenyan rangelands and smallholder systems causes soil compaction, selective grazing of palatable species and eventual bush encroachment. Rotational grazing (even simple two-paddock systems) improves forage quality and carrying capacity within one season. Record paddock rotation dates and animal numbers."
  },
  {
    "id": "ke-beef-weight-records",
    "country": "KE",
    "valueChains": ["Beef", "Goats & sheep"],
    "topics": ["records", "weight", "marketing"],
    "sourceOrganisation": "Ministry of Agriculture",
    "title": "Recording animal weights and ages improves selling price negotiations",
    "authorityTier": "A",
    "license": "public-guidance",
    "sourceUrl": "https://kilimo.go.ke/",
    "language": "en",
    "farmerLine": "Weigh animals at weaning, every 3 months, and before sale. Use a weigh tape (measuring around the chest) if a scale is unavailable. A buyer will estimate weight; your record is your counter-offer.",
    "body": "In livestock markets in Kenya, buyers estimate live weight by eye and low-ball the price. Farmers with recorded weights achieve 10–20% better prices in documented cases. Ear tags and birth records linked to weight progression are foundational data for financial-product eligibility."
  },
  {
    "id": "ke-goat-browse-management",
    "country": "KE",
    "valueChains": ["Goats & sheep"],
    "topics": ["feed", "browse", "nutrition"],
    "sourceOrganisation": "KALRO",
    "title": "Goats browse shrubs and need less concentrate than dairy cattle but require worm management",
    "authorityTier": "B",
    "license": "public-guidance",
    "sourceUrl": "https://keep.kalro.org/",
    "language": "en",
    "farmerLine": "Provide browse (leucaena, calliandra, napier) plus mineral licks. Worm load increases in wet seasons; consult a vet or animal health technician for a FAMACHA score or faecal egg count before deworming.",
    "body": "Goat productivity in Kenya is often limited by worm burden (Haemonchus spp.) and poor nutrition rather than disease. The FAMACHA method assesses anaemia from eye-mucous colour and helps target treatment only to animals that need it, reducing anthelmintic resistance. Never deworm all animals on a fixed calendar without testing for worm burden."
  },
  # ── POULTRY ────────────────────────────────────────────────────────────────
  {
    "id": "ke-poultry-newcastle-vaccination",
    "country": "KE",
    "valueChains": ["Poultry"],
    "topics": ["vaccination", "newcastle", "flock-health"],
    "sourceOrganisation": "DVS",
    "title": "Newcastle disease kills village chickens fast; oral or eye-drop vaccination is free at some county vets",
    "authorityTier": "A",
    "license": "public-guidance",
    "sourceUrl": "https://veterinary.go.ke/",
    "language": "en",
    "farmerLine": "Vaccinate village chickens against Newcastle disease at 3 weeks and repeat every 3–4 months. I-2 or V4 thermostable vaccines can be given in drinking water and are available through county DVS offices.",
    "body": "Newcastle disease (ND) is the leading killer of indigenous village chickens in Kenya, causing near 100% mortality in unvaccinated flocks. Thermostable I-2 vaccine remains effective without a cold chain for up to 2 hours after mixing. County extension and DVS offices run vaccination campaigns; individual farmers can also purchase La Sota or Hitchner B1 vaccines from registered agrovet shops."
  },
  {
    "id": "ke-poultry-layer-feed-stages",
    "country": "KE",
    "valueChains": ["Poultry"],
    "topics": ["feed", "layer", "production"],
    "sourceOrganisation": "Ministry of Agriculture",
    "title": "Layers need chick, grower and layer mash at different stages; mixing up feed reduces production",
    "authorityTier": "A",
    "license": "public-guidance",
    "sourceUrl": "https://kilimo.go.ke/",
    "language": "en",
    "farmerLine": "Feed chick mash 0–8 weeks, grower mash 9–18 weeks, then layer mash from first egg. Layer mash has higher calcium for strong shells. Never give layer mash to growing chicks.",
    "body": "Commercial layer production in Kenya uses a three-phase feed system. Incorrect feed at the wrong stage is a common cause of reduced laying, delayed onset of lay and weak eggs. Inspect bags at the agrovet; bag stamps should show the phase and crude protein percentage (chick ≥20%, grower ≥16%, layer ≥16% with ≥3.5% calcium)."
  },
  {
    "id": "ke-poultry-broiler-weight",
    "country": "KE",
    "valueChains": ["Poultry"],
    "topics": ["broiler", "market-weight", "records"],
    "sourceOrganisation": "Ministry of Agriculture",
    "title": "Broiler market weight of 1.8–2.2 kg live at 6–7 weeks requires consistent feed and biosecurity",
    "authorityTier": "A",
    "license": "public-guidance",
    "sourceUrl": "https://kilimo.go.ke/",
    "language": "en",
    "farmerLine": "Weigh a sample of 10 broilers weekly. If weight is 15% below target, review feed supply, drinker access and litter quality. Record feed consumed and birds sold.",
    "body": "Broiler performance benchmarks for Kenya (Cobb 500, Ross 308): Day 7 target 180–200 g, Day 21 800–900 g, Day 42 2.0–2.2 kg. Feed conversion ratio should be below 1.9 kg feed per 1 kg gain. Keep mortality records per batch; more than 5% mortality triggers a veterinary review."
  },
  # ── COFFEE ─────────────────────────────────────────────────────────────────
  {
    "id": "ke-coffee-cbd-management",
    "country": "KE",
    "valueChains": ["Coffee"],
    "topics": ["disease", "CBD", "spray"],
    "sourceOrganisation": "KALRO",
    "title": "Coffee berry disease (CBD) can be controlled by copper fungicide sprays at critical periods",
    "authorityTier": "B",
    "license": "public-guidance",
    "sourceUrl": "https://keep.kalro.org/",
    "language": "en",
    "farmerLine": "Start CBD sprays 6–8 weeks after main flowering and repeat every 2–3 weeks through berry development. Use a copper-based product registered for coffee. Confirm timing with your cooperative or extension officer.",
    "body": "Coffee berry disease (Colletotrichum kahawae) is the most destructive coffee disease in Kenya, causing up to 80% crop losses in susceptible varieties without control. The critical spray windows are aligned with berry expansion stages. Ruiru 11 and Batian are CBD-resistant varieties released by KALRO. Where susceptible varieties like SL28, SL34 are grown, copper spray programmes are essential."
  },
  {
    "id": "ke-coffee-pruning",
    "country": "KE",
    "valueChains": ["Coffee"],
    "topics": ["pruning", "agronomy", "rejuvenation"],
    "sourceOrganisation": "KALRO",
    "title": "Coffee stumping and selective pruning renews old unproductive trees",
    "authorityTier": "B",
    "license": "public-guidance",
    "sourceUrl": "https://keep.kalro.org/",
    "language": "en",
    "farmerLine": "Stump old trees (>7 years, low yield) at 30 cm and select the best new shoot to train as a single stem. Prune dead wood every year after harvest season. Cooperatives may have a pruning calendar.",
    "body": "Coffee trees in Kenya are productive for 20–30 years with proper pruning. Single-stem system is most common. Remove dead and crossing branches after every main harvest. After stumping, a tree takes 2 full seasons to return to production; plan cash-flow accordingly. Keep records of which plots were stumped and in which year."
  },
  {
    "id": "ke-coffee-cooperative-levy",
    "country": "KE",
    "valueChains": ["Coffee"],
    "topics": ["cooperative", "deductions", "income"],
    "sourceOrganisation": "Ministry of Agriculture",
    "title": "Coffee cooperatives deduct service charges from gross returns before paying the farmer",
    "authorityTier": "A",
    "license": "public-guidance",
    "sourceUrl": "https://kilimo.go.ke/",
    "language": "en",
    "farmerLine": "Ask for a written breakdown of your deductions: society levy, pulping charges, transport, marketing levy and 1st and 2nd payment split. Net payment per kilo of cherry depends on deductions.",
    "body": "Kenya coffee cooperatives under the Coffee Act 2021 must provide farmers with a payment breakdown. Gross auction price is not what a smallholder receives: society administrative costs, stabilisation fund contributions, agri-input loans and other deductions apply. Recording deliveries in kilograms of cherry and comparing to the net payment received is the starting point for financial analysis."
  },
  # ── TEA ────────────────────────────────────────────────────────────────────
  {
    "id": "ke-tea-plucking-standard",
    "country": "KE",
    "valueChains": ["Tea"],
    "topics": ["quality", "plucking", "harvest"],
    "sourceOrganisation": "KTDA",
    "title": "Tea quality and factory payment are based on plucking standard: two leaves and a bud",
    "authorityTier": "A",
    "license": "public-guidance",
    "sourceUrl": "https://www.ktdateas.com/",
    "language": "en",
    "farmerLine": "Pluck two leaves and a bud only. Coarse leaf (more than two leaves per shoot) reduces made-tea quality and can lead to deductions. Pluck every 7–10 days during flush periods.",
    "body": "KTDA and other Kenyan tea factories pay a standard kilogram price that is adjusted by quality. Coarse leaf, stalks and damaged leaf reduce the out-turn percentage (made tea per kg of green leaf). Keep delivery slips for every weigh-in. KTDA members receive two payments: the green-leaf payment and the bonus at year end based on factory performance."
  },
  {
    "id": "ke-tea-green-leaf-condition",
    "country": "KE",
    "valueChains": ["Tea"],
    "topics": ["post-harvest", "transport", "quality"],
    "sourceOrganisation": "KTDA",
    "title": "Green tea leaf must be delivered loose in ventilated bags, not compressed",
    "authorityTier": "A",
    "license": "public-guidance",
    "sourceUrl": "https://www.ktdateas.com/",
    "language": "en",
    "farmerLine": "Carry green leaf in open-weave sisal or jute bags. Do not compress or leave in the sun. Deliver within 6 hours of plucking. Fermented leaf is rejected.",
    "body": "Green leaf quality begins at harvest. Compression during transport raises leaf temperature and starts fermentation. KTDA and private factories test leaf at intake using the fermentation test. Farmers with consistently poor leaf quality are flagged and may face delivery restrictions. Keep your weighing slip as proof of delivery condition."
  },
  # ── AVOCADO ────────────────────────────────────────────────────────────────
  {
    "id": "ke-avocado-canopy-management",
    "country": "KE",
    "valueChains": ["Avocado"],
    "topics": ["pruning", "canopy", "agronomy"],
    "sourceOrganisation": "KALRO",
    "title": "Avocado trees need periodic canopy thinning to prevent alternate bearing",
    "authorityTier": "B",
    "license": "public-guidance",
    "sourceUrl": "https://keep.kalro.org/",
    "language": "en",
    "farmerLine": "Prune crossing and dead branches after harvest. Open the canopy to allow 30–40% light penetration. This reduces alternate-year bearing and improves fruit size.",
    "body": "Avocado trees in Kenya (Hass, Fuerte, Pinkerton) commonly exhibit alternate bearing when canopy is too dense. KALRO recommends removing ≤25% of canopy per pruning cycle. Apply pruning paste on cuts >5 cm diameter to prevent Phytophthora infection. Fruit thinning after fruit set also improves average fruit size for export grades."
  },
  {
    "id": "ke-avocado-export-grade",
    "country": "KE",
    "valueChains": ["Avocado"],
    "topics": ["export", "grade", "quality"],
    "sourceOrganisation": "HCDA",
    "title": "Export avocado must meet HCDA grade requirements on size, skin and maturity",
    "authorityTier": "A",
    "license": "public-guidance",
    "sourceUrl": "https://www.hcda.or.ke/",
    "language": "en",
    "farmerLine": "Hass avocado for export must weigh 150–400 g, have no surface blemishes and pass the dry matter test (dry matter ≥21% for Hass). Confirm buyer specification before harvest.",
    "body": "Horticultural Crops Development Authority (HCDA) grades fresh produce exports from Kenya. Grade 1 avocado earns significantly more per kg than domestic grade. Farmers selling through cooperatives or exporters must understand size (count per box) and quality tolerance levels in their contract. Rejections at packhouse are charged back to the farmer in many contracts."
  },
  # ── MANGO ──────────────────────────────────────────────────────────────────
  {
    "id": "ke-mango-anthracnose",
    "country": "KE",
    "valueChains": ["Mango"],
    "topics": ["disease", "post-harvest", "anthracnose"],
    "sourceOrganisation": "CABI",
    "title": "Mango anthracnose appears as black spots during storage and is managed before harvest",
    "authorityTier": "C",
    "license": "public-guidance",
    "sourceUrl": "https://www.cabi.org/projects/plantwise/",
    "language": "en",
    "farmerLine": "Anthracnose infection is invisible at harvest but appears after ripening. Copper-based sprays during flowering and early fruit development reduce infection. Hot water treatment (52°C for 5 minutes) before storage is used in export chains.",
    "body": "Colletotrichum gloeosporioides (anthracnose) is the main post-harvest mango disease in Kenya. It can render an entire harvest unsaleable. Field hygiene (removal of mummified fruit), canopy management for air flow and registered fungicide sprays at flowering reduce inoculum. Hot water treatment requires accurate temperature control and is not practical without equipment."
  },
  # ── HORTICULTURE ───────────────────────────────────────────────────────────
  {
    "id": "ke-kale-harvesting-regrowth",
    "country": "KE",
    "valueChains": ["Kale"],
    "topics": ["harvest", "regrowth", "urban-peri"],
    "sourceOrganisation": "Ministry of Agriculture",
    "title": "Kale (sukuma wiki) regrows after cutting if the growing tip is left at 15–20 cm",
    "authorityTier": "A",
    "license": "public-guidance",
    "sourceUrl": "https://kilimo.go.ke/",
    "language": "en",
    "farmerLine": "Cut outer leaves only, leaving the growing tip. Plants produce for 6–12 months. Add nitrogen fertilizer (CAN) after each cutting to maintain leaf size and colour.",
    "body": "Sukuma wiki (kale, Brassica oleracea) is the most widely grown and consumed leafy vegetable in Kenya. Smallholder and peri-urban growers cut every 7–14 days. Yellowing, small leaves and slow regrowth usually indicate nitrogen deficiency. Apply CAN at 2–3 g per plant after each cut or as directed on the product bag."
  },
  {
    "id": "ke-onion-curing",
    "country": "KE",
    "valueChains": ["Onion"],
    "topics": ["post-harvest", "curing", "storage"],
    "sourceOrganisation": "Ministry of Agriculture",
    "title": "Cure onions for 2–3 weeks in shade with good airflow before sale or storage",
    "authorityTier": "A",
    "license": "public-guidance",
    "sourceUrl": "https://kilimo.go.ke/",
    "language": "en",
    "farmerLine": "After harvesting, spread onions in a single layer on raised platforms in a dry shaded area with good airflow for 14–21 days. Necks should dry and tighten before sale. Uncured onions rot within weeks.",
    "body": "Onion post-harvest losses in Kenya are 20–50% largely due to poor curing and storage. High temperatures and humidity encourage neck rot (Botrytis allii) and bacterial soft rot. Well-cured onions store for 3–4 months in ambient conditions in dry areas. Keep records of harvest date, quantity cured and quantity sold to track losses."
  },
  # ── SOIL HEALTH ────────────────────────────────────────────────────────────
  {
    "id": "ke-soil-ph-lime",
    "country": "KE",
    "valueChains": ["Maize", "Beans", "Potato", "Wheat", "Tea"],
    "topics": ["soil", "pH", "liming"],
    "sourceOrganisation": "KALRO",
    "title": "Many Kenyan highland soils are too acidic; liming improves fertilizer response",
    "authorityTier": "B",
    "license": "public-guidance",
    "sourceUrl": "https://keep.kalro.org/",
    "language": "en",
    "farmerLine": "If maize leaves are pale green and fertilizer seems to have little effect, the soil pH may be below 5.5. Take a soil sample to your county KALRO station or agrovet. Agricultural lime (CaCO3) corrects acidity.",
    "body": "Soil acidity (pH below 5.5) is widespread in central and western Kenya. Acidic soils fix phosphorus so it is not plant-available, reduce molybdenum and reduce fertilizer efficiency. KALRO recommends taking a composite soil sample (10–20 cores per 1 ha), drying and sending to a certified soil laboratory. Lime rate depends on soil texture and target pH. Apply lime at least 3 months before planting."
  },
  {
    "id": "ke-soil-erosion-cover",
    "country": "KE",
    "valueChains": ["Maize", "Potato", "Coffee", "Tea"],
    "topics": ["soil", "erosion", "conservation"],
    "sourceOrganisation": "Ministry of Agriculture",
    "title": "Bare soil erodes and loses topsoil; cover crops and mulch protect fertility",
    "authorityTier": "A",
    "license": "public-guidance",
    "sourceUrl": "https://kilimo.go.ke/",
    "language": "en",
    "farmerLine": "Plant a cover crop (Mucuna, Desmodium, Lablab) on resting land. Mulch coffee and avocado rows with crop residue. Leave maize stover on the field if erosion risk is high.",
    "body": "Soil erosion rates in Kenyan highlands are among the highest in sub-Saharan Africa. Studies show 50–200 tonnes/ha/year on steep slopes without cover. Cover crops add nitrogen, suppress weeds and prevent surface sealing. Desmodium (push-pull companion crop) also suppresses Striga weed in maize."
  },
  {
    "id": "ke-soil-terracing",
    "country": "KE",
    "valueChains": ["Maize", "Potato", "Coffee"],
    "topics": ["soil", "terracing", "conservation"],
    "sourceOrganisation": "Ministry of Agriculture",
    "title": "Bench terraces and fanya juu bunds on slopes above 10% reduce runoff and store water",
    "authorityTier": "A",
    "license": "public-guidance",
    "sourceUrl": "https://kilimo.go.ke/",
    "language": "en",
    "farmerLine": "On slopes steeper than 10%, build fanya juu bunds (soil dug upslope and placed downslope) spaced by the vertical interval recommended for your area. Plant Napier grass on the bund to stabilise it.",
    "body": "Fanya juu terraces are the most widely promoted soil conservation structures in Kenya highlands. They are constructed during the dry season using labour. The vertical interval between terraces depends on rainfall intensity: typically 0.5–1.0 m vertical drop. County Land and Natural Resources offices provide design guidance."
  },
  # ── WATER ──────────────────────────────────────────────────────────────────
  {
    "id": "ke-water-rainwater-harvesting",
    "country": "KE",
    "valueChains": ["Maize", "Horticulture", "Dairy"],
    "topics": ["water", "harvesting", "storage"],
    "sourceOrganisation": "Ministry of Agriculture",
    "title": "Rainwater harvesting from rooftops and roads can provide reliable dry-season irrigation water",
    "authorityTier": "A",
    "license": "public-guidance",
    "sourceUrl": "https://kilimo.go.ke/",
    "language": "en",
    "farmerLine": "A 100 m2 roof catching 800 mm rainfall yields 80,000 litres per year. Install guttering and a covered tank. Even 5,000-litre tanks support kitchen gardens through short dry spells.",
    "body": "Roof water harvesting in Kenya is promoted by the Ministry of Water through the Kenya Rainwater Association. Zai pits (planting holes that trap runoff) and half-moon catchments are promoted in ASAL areas. Calculations: annual water harvest = catchment area (m2) × rainfall (m) × runoff coefficient (0.7–0.8 for metal roofs)."
  },
  {
    "id": "ke-water-drip-vs-furrow",
    "country": "KE",
    "valueChains": ["Tomato", "Onion", "Avocado", "Mango"],
    "topics": ["irrigation", "water-use", "efficiency"],
    "sourceOrganisation": "Ministry of Agriculture",
    "title": "Drip irrigation uses 30–50% less water than furrow irrigation for vegetables",
    "authorityTier": "A",
    "license": "public-guidance",
    "sourceUrl": "https://kilimo.go.ke/",
    "language": "en",
    "farmerLine": "If water is scarce, switch from furrow to drip. Low-cost gravity drip kits with a 200-litre drum work for plots up to 1,000 m2. Drip also reduces fungal disease by keeping foliage dry.",
    "body": "Water-use efficiency in Kenyan smallholder irrigation is typically 30–40% with furrow irrigation but rises to 70–80% with drip. Ministry of Water & Irrigation supports a subsidy for small gravity drip kits through county programmes. Keep track of irrigation water applied (hours per week from a known flow rate) to build an irrigation record."
  },
  {
    "id": "ke-water-abstraction-permit",
    "country": "KE",
    "valueChains": ["Horticulture", "Dairy", "Tomato"],
    "topics": ["water", "permit", "legal"],
    "sourceOrganisation": "Water Resources Authority",
    "title": "Taking water from a river or borehole for irrigation requires a Water Resources Authority permit",
    "authorityTier": "A",
    "license": "public-guidance",
    "sourceUrl": "https://wra.go.ke/",
    "language": "en",
    "farmerLine": "If you pump water from a stream or borehole for irrigation, apply for a water permit from the Water Resources Authority (WRA) county office. Unpermitted abstraction is an offence.",
    "body": "Kenya's Water Act 2016 requires anyone abstracting more than 25,000 litres per day to hold a permit. Smallholders extracting less may still need a registration under new WRA amendments. Permits are granted by the WRA sub-regional office covering the river basin. Keep the permit document on record."
  },
  # ── CLIMATE & WEATHER ──────────────────────────────────────────────────────
  {
    "id": "ke-climate-drought-management",
    "country": "KE",
    "valueChains": ["Maize", "Beef", "Goats & sheep", "Sorghum"],
    "topics": ["drought", "risk", "adaptation"],
    "sourceOrganisation": "Kenya Meteorological Department",
    "title": "In a forecast drought season, switch to shorter-duration drought-tolerant crops",
    "authorityTier": "A",
    "license": "public-guidance",
    "sourceUrl": "https://meteo.go.ke/",
    "language": "en",
    "farmerLine": "If KMD issues a below-normal rainfall seasonal forecast, consider short-cycle maize (90 days), sorghum or drought-tolerant beans instead of a full-season crop. Destock livestock early to avoid forced sales at low prices.",
    "body": "Kenya Meteorological Department issues seasonal forecasts three to four times per year covering rainfall probabilities by county. IGAD Climate Prediction and Applications Centre (ICPAC) provides regional outlooks. Using these forecasts for planting decisions is a key climate-smart practice. ASAL farmers who destock early in a predicted drought avoid selling animals at distress prices when markets are flooded."
  },
  {
    "id": "ke-climate-crop-insurance",
    "country": "KE",
    "valueChains": ["Maize", "Wheat", "Dairy", "Poultry"],
    "topics": ["insurance", "risk", "finance"],
    "sourceOrganisation": "Ministry of Agriculture",
    "title": "Kenya has index-based crop and livestock insurance products for smallholders",
    "authorityTier": "A",
    "license": "public-guidance",
    "sourceUrl": "https://kilimo.go.ke/",
    "language": "en",
    "farmerLine": "Kenya Livestock Insurance Programme (KLIP) and crop insurance through AFCFTA-linked products exist. Ask your cooperative or Huduma Centre about index-based insurance that pays out when NDVI or rainfall falls below a trigger level.",
    "body": "Index-based agriculture insurance pays based on a measured trigger (satellite rainfall, NDVI, temperature) rather than individual farm loss adjustment. Products available in Kenya include the Kenya Livestock Insurance Programme (KLIP) for ASAL pastoralists and maize index-based products through APA Insurance and UAP Insurance. MkulimaScore does not sell insurance but can connect farmers with partner institutions that do."
  },
  {
    "id": "ke-climate-enso-long-rains",
    "country": "KE",
    "valueChains": ["Maize", "Beans", "Potato", "Tea"],
    "topics": ["climate", "ENSO", "forecast"],
    "sourceOrganisation": "Kenya Meteorological Department",
    "title": "El Niño years often bring above-normal long rains in Kenya; La Niña brings below-normal",
    "authorityTier": "A",
    "license": "public-guidance",
    "sourceUrl": "https://meteo.go.ke/",
    "language": "en",
    "farmerLine": "Subscribe to KMD county forecasts at the start of each season. In an El Niño year expect wetter-than-normal conditions in many parts of Kenya and prepare for flooding, disease and logistics challenges.",
    "body": "ENSO (El Niño-Southern Oscillation) modulates Kenyan rainfall primarily during the short rains (Oct–Dec) and to a lesser extent the long rains (Mar–May). An El Niño event increases the probability of above-normal short rains. KMD publishes monthly and seasonal bulletins and county-level advisories. Farmers can register for SMS alerts through the county agriculture office."
  },
  # ── FINANCE & MARKETS ──────────────────────────────────────────────────────
  {
    "id": "ke-finance-input-credit",
    "country": "KE",
    "valueChains": ["Maize", "Potato", "Coffee", "Tea"],
    "topics": ["finance", "inputs", "credit"],
    "sourceOrganisation": "Ministry of Agriculture",
    "title": "Input credit from a cooperative or agri-finance institution requires a delivery record",
    "authorityTier": "A",
    "license": "public-guidance",
    "sourceUrl": "https://kilimo.go.ke/",
    "language": "en",
    "farmerLine": "To access subsidised fertilizer or input credit, cooperatives typically require active membership and a delivery history of at least one season. Keep all delivery receipts.",
    "body": "Kenya's National Accelerated Agricultural Input Access Programme (NAAIAP) and commercial input credit schemes (OAF, Twiga, cooperative cess programmes) all use delivery history as creditworthiness evidence. Farmers with no records are excluded from most programmes. MkulimaScore helps farmers build a verifiable record so they can be matched with appropriate products."
  },
  {
    "id": "ke-markets-weight-verification",
    "country": "KE",
    "valueChains": ["Maize", "Potato", "Beans", "Tomato", "Onion"],
    "topics": ["markets", "weight", "trading"],
    "sourceOrganisation": "Kenya Bureau of Standards",
    "title": "Commodity sale weights should be verified with a certified scale; gunia bags vary in net weight",
    "authorityTier": "A",
    "license": "public-guidance",
    "sourceUrl": "https://www.kebs.org/",
    "language": "en",
    "farmerLine": "A 90 kg standard maize bag in Kenya commonly contains 70–105 kg. Always weigh on a certified scale before agreeing a price. Confirm the net weight on your receipt.",
    "body": "KEBS certifies weighing equipment including platform scales at markets. The standard 90-kg gunia bag is frequently under-filled or over-filled. Losses from non-verified weights are estimated at 5–15% of smallholder trade value. Traders are legally required to sell by certified weight; insisting on this protects the farmer."
  },
  {
    "id": "ke-markets-contract-farming-basics",
    "country": "KE",
    "valueChains": ["Tomato", "Avocado", "Beans", "Potato", "French Beans"],
    "topics": ["contract", "markets", "offtake"],
    "sourceOrganisation": "Ministry of Agriculture",
    "title": "Contract farming agreements should state price, grade, quantity and payment terms in writing",
    "authorityTier": "A",
    "license": "public-guidance",
    "sourceUrl": "https://kilimo.go.ke/",
    "language": "en",
    "farmerLine": "Before accepting an oral contract, ask for the written specification: crop variety, grade, quantity, price or pricing method and payment timing. Never plant a whole field for one buyer with no written agreement.",
    "body": "Contract farming in Kenya involves exporters (French beans, avocado), processors and supermarket supply chains. The 2019 Agriculture (Contract Farming) Regulations require written contracts. Without a written agreement, price disputes are very common. Keep a copy of every contract, delivery note and payment receipt."
  },
  {
    "id": "ke-cooperative-joining",
    "country": "KE",
    "valueChains": ["Coffee", "Dairy", "Tea", "Maize", "Avocado"],
    "topics": ["cooperative", "membership", "marketing"],
    "sourceOrganisation": "Ministry of Agriculture",
    "title": "Joining a registered cooperative provides collective bargaining, shared infrastructure and access to credit",
    "authorityTier": "A",
    "license": "public-guidance",
    "sourceUrl": "https://kilimo.go.ke/",
    "language": "en",
    "farmerLine": "To join a cooperative, attend a recruitment meeting, pay the share capital (usually KES 500–5000) and contribute to any entry levy. Ask for the most recent annual report before joining.",
    "body": "Kenya has over 20,000 registered cooperatives. Active cooperative membership is a key gateway to farmer finance in Kenya: dairy cooperative members access dairy input loans; coffee cooperative members access cherry advance payments. Cooperatives must file annual audited accounts with the Commissioner for Cooperatives. Farmers should review a cooperative's financial health before joining."
  },
  # ── SEED SYSTEM ────────────────────────────────────────────────────────────
  {
    "id": "ke-kephis-seed-tag",
    "country": "KE",
    "valueChains": ["Maize", "Beans", "Wheat", "Potato", "Sunflower"],
    "topics": ["seed", "certification", "KEPHIS"],
    "sourceOrganisation": "KEPHIS",
    "title": "Only buy seed bags carrying the KEPHIS green certification tag and a printed lot number",
    "authorityTier": "A",
    "license": "public-guidance",
    "sourceUrl": "https://www.kephis.org/",
    "language": "en",
    "farmerLine": "Counterfeit seed is widespread in Kenya. The KEPHIS green tag with a lot number on the outer bag is the only guarantee of certified germination and purity. Keep the tag for any complaints.",
    "body": "KEPHIS (Kenya Plant Health Inspectorate Service) certifies seed lots through field inspections and laboratory tests. Fake KEPHIS tags have been found in markets; buy from registered agro-dealers listed on the KEPHIS portal. Record the seed lot number, purchase date and retailer for every bag planted. If germination fails, report to the county KEPHIS inspector."
  },
  # ── FOOD SAFETY ────────────────────────────────────────────────────────────
  {
    "id": "ke-dairy-afm1-milk",
    "country": "KE",
    "valueChains": ["Dairy"],
    "topics": ["aflatoxin", "food-safety", "milk"],
    "sourceOrganisation": "KEBS",
    "title": "Aflatoxin M1 in milk comes from feeding contaminated silage or concentrate; legal limit is 0.05 ppb",
    "authorityTier": "A",
    "license": "public-guidance",
    "sourceUrl": "https://www.kebs.org/",
    "language": "en",
    "farmerLine": "If you feed dairy cows maize silage or concentrates, buy from reputable suppliers and check that grain is dry before ensiling. Aflatoxin B1 in feed passes into milk as M1.",
    "body": "Kenya Bureau of Standards sets the AFM1 limit for liquid milk at 0.05 µg/litre (ppb). Contaminated milk exported to the EU can be rejected. Outbreaks of high AFM1 in Kenyan market milk are linked to drought periods when farmers feed mouldy grain. Source silage and concentrates from suppliers who test incoming grain for aflatoxins."
  },
  # ── ASAL / LIVESTOCK SPECIAL ───────────────────────────────────────────────
  {
    "id": "ke-livestock-asal-pastoralist",
    "country": "KE",
    "valueChains": ["Beef", "Goats & sheep", "Camel"],
    "topics": ["ASAL", "pastoralism", "drought"],
    "sourceOrganisation": "Ministry of Agriculture",
    "title": "Pastoralist livestock records enable drought insurance and financial product access",
    "authorityTier": "A",
    "license": "public-guidance",
    "sourceUrl": "https://kilimo.go.ke/",
    "language": "en",
    "farmerLine": "Record the number, sex and age class of your herd or flock each month. Photos with GPS and date build the evidence for KLIP drought insurance trigger pay-outs.",
    "body": "Kenya Livestock Insurance Programme (KLIP) uses NDVI satellite data to trigger pay-outs. Pastoralists who have registered herd records with their county livestock officer are enrolled. MkulimaScore's herd recording features are designed to generate KLIP-compatible evidence. Without records, pastoralists cannot prove herd size for pay-out calculation."
  },
  # ── MECHANIZATION ──────────────────────────────────────────────────────────
  {
    "id": "ke-mechanization-tractor-hire",
    "country": "KE",
    "valueChains": ["Maize", "Wheat", "Potato", "Sunflower"],
    "topics": ["mechanization", "tractor", "land-preparation"],
    "sourceOrganisation": "Ministry of Agriculture",
    "title": "Hiring a tractor for land preparation requires booking early and confirming rates per acre",
    "authorityTier": "A",
    "license": "public-guidance",
    "sourceUrl": "https://kilimo.go.ke/",
    "language": "en",
    "farmerLine": "Book tractor services at least 4 weeks before you need them. Confirm the rate per acre, number of passes, and whether transport to the field is included. Get a receipt.",
    "body": "Mechanisation service providers in Kenya include NCPB contractors, county government tractors, private hire operators and cooperatives. Rates vary from KES 2,000 to 6,000 per acre for ploughing. Using a tractor at the right time (when soils are moist, not wet or bone-dry) gives better seedbed quality. Record the service date and cost as a farm expense."
  },
  # ── OTHER CROPS ────────────────────────────────────────────────────────────
  {
    "id": "ke-sorghum-drought-tolerance",
    "country": "KE",
    "valueChains": ["Sorghum"],
    "topics": ["drought", "ASALs", "food-security"],
    "sourceOrganisation": "KALRO",
    "title": "Sorghum is more drought-tolerant than maize and suited to Kenya's dryland counties",
    "authorityTier": "B",
    "license": "public-guidance",
    "sourceUrl": "https://keep.kalro.org/",
    "language": "en",
    "farmerLine": "In counties with less than 600 mm annual rainfall, sorghum (Gadam, E6518) is a safer crop than maize. It can recover from drought stress better than maize if it rains after a dry spell.",
    "body": "KALRO has released improved sorghum varieties for Kenya dryland areas including Gadam (sweet stover for feed), E6518 and Seredo (food type). Sorghum matures in 3–5 months. It has tannin-rich varieties that birds avoid and low-tannin varieties for human food. Staggered planting with both types reduces bird-damage risk on small farms."
  },
  {
    "id": "ke-cassava-mosaic-virus",
    "country": "KE",
    "valueChains": ["Cassava"],
    "topics": ["disease", "virus", "planting-material"],
    "sourceOrganisation": "KALRO",
    "title": "Cassava mosaic virus is spread by whiteflies and infected cuttings; use certified clean planting material",
    "authorityTier": "B",
    "license": "public-guidance",
    "sourceUrl": "https://keep.kalro.org/",
    "language": "en",
    "farmerLine": "Plant certified or visibly clean cassava stems from the top third of the stem. Reject planting material with mosaic symptoms (mottled pale leaves). KALRO releases mosaic-tolerant varieties.",
    "body": "East African Cassava Mosaic Virus (EACMV) and Uganda Variant cause 20–80% yield losses in susceptible cassava varieties. Mosaic-tolerant KALRO varieties include KME 1, KME 61, Tajirika and Kibandameno. Avoid planting cuttings from areas with high whitefly populations during early rains."
  },
  {
    "id": "ke-sunflower-agronomy",
    "country": "KE",
    "valueChains": ["Sunflower"],
    "topics": ["agronomy", "oilseed", "income"],
    "sourceOrganisation": "KALRO",
    "title": "Sunflower is a drought-tolerant oilseed crop with stable market demand from processors",
    "authorityTier": "B",
    "license": "public-guidance",
    "sourceUrl": "https://keep.kalro.org/",
    "language": "en",
    "farmerLine": "Plant sunflower at 60 cm × 30 cm spacing, one seed per hole. Sunflower has an assured buyer (cooking oil processors); confirm the nearest buying centre before planting.",
    "body": "Sunflower is promoted in Rift Valley, Eastern and Nyanza Kenya as a rotation crop after maize. KALRO releases include Kenya Fedha and Crescent. Crude oil content of well-dried sunflower is 38–42%. Processors (Bidco, Pwani Oil) buy through aggregation centres. Oil content test at buying centre determines quality payment. Confirm the buying price and moisture standard before drying."
  },
  {
    "id": "ke-aquaculture-pond-management",
    "country": "KE",
    "valueChains": ["Fish"],
    "topics": ["aquaculture", "fish", "water-quality"],
    "sourceOrganisation": "State Department for Fisheries",
    "title": "Tilapia ponds need clean inflow water and correct stocking density for good growth",
    "authorityTier": "A",
    "license": "public-guidance",
    "sourceUrl": "https://fisheries.go.ke/",
    "language": "en",
    "farmerLine": "Stock tilapia at 2–4 fish per m2 in earth ponds with flowing water. Fingerlings should be from a certified hatchery. Add 30–40 kg fresh manure per week per 300 m2 pond to stimulate natural food.",
    "body": "Smallholder aquaculture in Kenya focuses on Nile tilapia and African catfish. The National Aquaculture Development Policy recommends certified fingerlings from licensed hatcheries to avoid inbreeding and disease introduction. Water quality indicators: pH 6.5–9.0, dissolved oxygen >4 mg/litre, temperature 25–32°C for tilapia. Keep records of stocking date, feed used and harvest weight."
  },
  {
    "id": "ke-beekeeping-honey-seasons",
    "country": "KE",
    "valueChains": ["Honey"],
    "topics": ["beekeeping", "harvest", "season"],
    "sourceOrganisation": "Ministry of Agriculture",
    "title": "Honey harvest in Kenya aligns with flowering seasons; never harvest from an empty hive",
    "authorityTier": "A",
    "license": "public-guidance",
    "sourceUrl": "https://kilimo.go.ke/",
    "language": "en",
    "farmerLine": "Harvest when combs are at least 70% capped. Leave at least one-third of the honey for the bees. Main seasons in many areas are after long rains (June–July) and short rains (Jan–Feb).",
    "body": "Kenya is the third-largest honey producer in Africa. The Kenya Bureau of Standards KS 1-23 specifies moisture (max 20%) and adulteration standards for honey sold commercially. Modern Langstroth hives and Kenya top-bar hives are both used. Pest management (small hive beetle, greater wax moth) uses routine inspection; chemicals must not be applied inside hives. Record honey yield per hive per harvest."
  },
  # ── DIGITAL / EVIDENCE ─────────────────────────────────────────────────────
  {
    "id": "ke-evidence-photo-guidance",
    "country": "KE",
    "valueChains": ["Maize", "Dairy", "Coffee", "Tomato", "Avocado"],
    "topics": ["evidence", "photo", "verification"],
    "sourceOrganisation": "Ministry of Agriculture",
    "title": "Photos taken at the farm with GPS metadata are stronger evidence than photos without location",
    "authorityTier": "A",
    "license": "public-guidance",
    "sourceUrl": "https://kilimo.go.ke/",
    "language": "en",
    "farmerLine": "Allow your phone to record location when taking farm photos. A timestamped, geotagged photo is stronger proof of a farm activity than a plain image.",
    "body": "Farm evidence submitted through digital tools is stronger when it carries GPS coordinates, a timestamp and clear crop or animal identification. MkulimaScore's verification workflow uses geotagged images and satellite polygon matching to confirm farm existence and activity. Farmers who consistently submit timestamped evidence build a more trustworthy digital profile for financial product access."
  },
  {
    "id": "ke-mkulimascore-no-direct-loan",
    "country": "KE",
    "valueChains": ["Maize", "Dairy", "Coffee", "Tea", "Avocado", "Poultry"],
    "topics": ["finance", "credit", "product-access"],
    "sourceOrganisation": "Ministry of Agriculture",
    "title": "MkulimaScore is an intelligence platform; it does not give loans or direct funding to farmers",
    "authorityTier": "A",
    "license": "public-guidance",
    "sourceUrl": "https://kilimo.go.ke/",
    "language": "en",
    "farmerLine": "MkulimaScore helps build your verified farm profile and matches you with suitable financial products from partner institutions. Any loan is provided by a licensed bank, MFI or input company—not by MkulimaScore.",
    "body": "MkulimaScore aggregates verified farm data (land, production, records, assets) and matches it against eligibility criteria set by financial institutions and input companies. The platform does not hold deposits, make lending decisions or disburse funds. Farmers who want to access financing contact the matched institution directly. This distinction matters because a farmer should never pay MkulimaScore for a loan approval."
  },
  {
    "id": "ke-extension-county-contact",
    "country": "KE",
    "valueChains": ["Maize", "Dairy", "Tomato", "Coffee", "Poultry"],
    "topics": ["extension", "county", "help"],
    "sourceOrganisation": "Ministry of Agriculture",
    "title": "Every county in Kenya has a County Director of Agriculture who can connect farmers with extension officers",
    "authorityTier": "A",
    "license": "public-guidance",
    "sourceUrl": "https://kilimo.go.ke/",
    "language": "en",
    "farmerLine": "Call or visit your sub-county agriculture office to get the number of your ward extension officer. Ward officers can visit the farm, provide soil-test referrals and check for PCPB-registered products.",
    "body": "Kenya has 47 county governments each with a Department of Agriculture. At sub-county and ward level, extension officers (AEOs) provide free advisory services to farmers. Services include: crop and livestock problem diagnosis, soil test referral, demonstration plot visits, subsidy programme registration and cooperative linkage. Most ward offices are reachable by phone through the sub-county office."
  },
  # ── WHEAT & GRAINS ─────────────────────────────────────────────────────────
  {
    "id": "ke-wheat-stem-rust-ug99",
    "country": "KE",
    "valueChains": ["Wheat"],
    "topics": ["disease", "stem-rust", "variety"],
    "sourceOrganisation": "KALRO",
    "title": "Wheat stem rust (Ug99) can destroy a crop rapidly; plant KALRO-released rust-resistant varieties",
    "authorityTier": "B",
    "license": "public-guidance",
    "sourceUrl": "https://keep.kalro.org/",
    "language": "en",
    "farmerLine": "Plant KALRO-released wheat varieties such as Fahari, Duma 43, Paka or Chozi that carry Ug99 resistance. Scout for orange-red pustules on stems from tillering onwards.",
    "body": "Wheat stem rust race Ug99 (TTKSK) originating in Uganda spread through Kenya's main wheat belt from 2007 onwards. KALRO and CIMMYT collaborated to develop resistant varieties now available through registered seed companies. Susceptible older varieties like Fahari 1 and Eagle 10 should not be planted. No fungicide provides reliable control once an epidemic starts; resistant varieties are the main tool."
  },
  # ── FINANCIAL RECORDS ──────────────────────────────────────────────────────
  {
    "id": "ke-farm-records-income-expenses",
    "country": "KE",
    "valueChains": ["Maize", "Dairy", "Coffee", "Tea", "Tomato", "Poultry"],
    "topics": ["records", "income", "expenses"],
    "sourceOrganisation": "Ministry of Agriculture",
    "title": "Farm income and expense records are the foundation of creditworthiness and insurance eligibility",
    "authorityTier": "A",
    "license": "public-guidance",
    "sourceUrl": "https://kilimo.go.ke/",
    "language": "en",
    "farmerLine": "Record every sale with the date, quantity, price and buyer. Record every expense with the date, item and amount. Even a simple exercise book record is valuable.",
    "body": "A farm business that cannot show income and expense history is effectively invisible to financial institutions. Banks, MFIs and cooperatives require at least six months of records before approving input loans or asset financing. MkulimaScore digitises farmer-reported records and cross-checks them with cooperative delivery records and market data. Consistency between self-reported and third-party records strengthens a farmer's MkulimaScore profile."
  },
]


def _params(doc: dict) -> list[dict]:
    return [
        {"name": "id",                  "value": {"stringValue": doc["id"]}},
        {"name": "country",             "value": {"stringValue": doc.get("country") or "KE"}},
        {"name": "value_chains",        "value": {"stringValue": "|".join(doc.get("valueChains") or [])}},
        {"name": "topics",              "value": {"stringValue": "|".join(doc.get("topics") or [])}},
        {"name": "source_organisation", "value": {"stringValue": doc["sourceOrganisation"]}},
        {"name": "title",               "value": {"stringValue": doc["title"]}},
        {"name": "authority_tier",      "value": {"stringValue": doc["authorityTier"]}},
        {"name": "license",             "value": {"stringValue": doc.get("license") or "public-guidance"}},
        {"name": "source_url",          "value": {"stringValue": doc.get("sourceUrl") or ""}},
        {"name": "language",            "value": {"stringValue": doc.get("language") or "en"}},
        {"name": "farmer_line",         "value": {"stringValue": doc["farmerLine"]}},
        {"name": "body",                "value": {"stringValue": doc["body"]}},
    ]


UPSERT_SQL = """
INSERT INTO agri_knowledge (
    id, country, value_chains, topics, source_organisation, title,
    authority_tier, license, source_url, language, farmer_line, body, search_tsv
) VALUES (
    :id, :country,
    string_to_array(:value_chains, '|'),
    string_to_array(:topics, '|'),
    :source_organisation, :title, :authority_tier, :license, :source_url, :language,
    :farmer_line, :body,
    to_tsvector('simple',
        coalesce(:title,'') || ' ' || coalesce(:farmer_line,'') || ' ' ||
        coalesce(:body,'') || ' ' || coalesce(:topics,''))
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
    session = boto3.Session(profile_name="mkulimascore-prod", region_name="us-east-1")
    rds = session.client("rds-data")

    ok = 0
    errors = 0
    for doc in CORPUS:
        try:
            rds.execute_statement(
                resourceArn=CLUSTER_ARN,
                secretArn=SECRET_ARN,
                database=DATABASE,
                sql=UPSERT_SQL,
                parameters=_params(doc),
            )
            ok += 1
            print(f"  OK  {doc['id']}")
        except Exception as exc:
            errors += 1
            print(f"  ERR {doc['id']}: {exc}", file=sys.stderr)

    # Count total rows
    result = rds.execute_statement(
        resourceArn=CLUSTER_ARN, secretArn=SECRET_ARN, database=DATABASE,
        sql="SELECT COUNT(*) FROM agri_knowledge",
    )
    total = result["records"][0][0]["longValue"]
    print(f"\nDone: {ok} upserted, {errors} errors. Total rows in agri_knowledge: {total}")


if __name__ == "__main__":
    main()
