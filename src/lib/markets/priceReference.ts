// Kenya commodity price reference data
// Compile of two sources:
//   FEWS NET (Famine Early Warning Systems Network) — Nairobi retail prices
//   World Bank RTFP (Real-Time Food Prices) — schema for price tracking commodities

// ─── FEWS NET: Nairobi retail prices ────────────────────────────────────────
// Source: FEWS NET, Kenya Price data (2005–2026, monthly)
// Market: Nairobi (lat: -1.28255, lon: 36.8317) — only market in this dataset
// All prices are retail/consumer, Kenyan Shillings (KES)
// Date coverage: 2005-01 through 2026-09
// Not farm-gate prices; use as Nairobi consumer baseline

export type FewsNetPrice = {
  product: string;
  priceKes: number;
  unit: string;
  unitType: 'Weight' | 'Volume';
  asOf: string;
};

export const NAIROBI_RETAIL_PRICES: FewsNetPrice[] = [
  { product: 'Maize Meal',                    priceKes: 162,    unit: '2_kg',   unitType: 'Weight', asOf: '2026-09-30' },
  { product: 'Bread',                          priceKes: 68,     unit: '500_g',  unitType: 'Weight', asOf: '2026-09-30' },
  { product: "Cow's Milk (Fresh, Pasteurized)", priceKes: 72,     unit: '500_ml', unitType: 'Volume', asOf: '2026-09-30' },
  { product: 'Refined Vegetable Oil',           priceKes: 600,    unit: 'L',      unitType: 'Volume', asOf: '2026-09-30' },
  { product: 'Diesel',                          priceKes: 217.86, unit: 'L',      unitType: 'Volume', asOf: '2026-09-30' },
  { product: 'Gasoline',                        priceKes: 214.03, unit: 'L',      unitType: 'Volume', asOf: '2026-09-30' },
];

// Convenience: maize meal per kg (Nairobi retail baseline)
export const NAIROBI_MAIZE_MEAL_KES_PER_KG = NAIROBI_RETAIL_PRICES[0]!.priceKes / 2;

// ─── World Bank RTFP: tracked agricultural commodities ───────────────────────
// Source: World Bank Real-Time Food Prices (KEN_2021_RTFP_v02_M)
// Schema only — actual monthly price estimates are fetched from the RTFP API
// Coverage: Spatially interpolated price surface for all of Kenya
// Update cadence: Monthly
// Key confidence variable: index_confidence_score (0–1 per market)

export type RtfpCommodity = {
  key: string;
  label: string;
  description: string;
  unit: string;
};

export const RTFP_COMMODITIES: RtfpCommodity[] = [
  {
    key: 'maize_fao',
    label: 'Maize',
    description: 'FAO-sourced maize (dry grain) farm-gate/wholesale price estimate',
    unit: 'KES/kg'
  },
  {
    key: 'beans',
    label: 'Beans',
    description: 'Dry beans (mixed variety) price estimate',
    unit: 'KES/kg'
  },
  {
    key: 'livestock_goat_s_fao',
    label: 'Goat (small)',
    description: 'Small goat live-weight price estimate',
    unit: 'KES/head'
  },
  {
    key: 'food_price_index',
    label: 'Food Price Index',
    description: 'Composite food price index for the market area',
    unit: 'index'
  }
];

// ─── WFP attribution ─────────────────────────────────────────────────────────
export const WFP_ATTRIBUTION = 'World Food Programme via HDX (CC BY 3.0 IGO). data.humdata.org/dataset/wfp-food-prices-for-kenya';
export const FEWS_NET_ATTRIBUTION = 'Famine Early Warning Systems Network (FEWS NET), Kenya Price data.';
export const WORLD_BANK_RTFP_ATTRIBUTION = 'World Bank Real-Time Food Prices (KEN_2021_RTFP_v02_M).';
