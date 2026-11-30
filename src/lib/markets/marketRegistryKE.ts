// Kenya Market Registry — unified view across WFP, OSM, and curated seed data
// Combines three source datasets:
//   WFP_MARKETS    — 279 WFP food-security monitoring locations (CC BY 3.0 IGO)
//   OSM_MARKET_SITES — 11 OSM-mapped physical market sites (ODbL-1.0)
//   SEED_MARKETS   — 25 hand-curated markets from seed.ts with commodity info
//
// The registry is for proximity search and market discovery only.
// A listed location is not a verified operational market.

import { haversineKm, formatKm } from '@/lib/geo/geo';
import { WFP_MARKETS } from './wfpRegistry';
import { OSM_MARKET_SITES } from './osmMarketSites';

export type MarketSource = 'WFP' | 'OSM' | 'CURATED';

export type RegistryMarket = {
  id: string;
  name: string;
  county: string;
  lat: number;
  lon: number;
  source: MarketSource;
  wfpId?: number;
  osmSourceId?: string;
  hasPriceData: boolean;
};

// WFP markets — price data linkage available via WFP HungerMap / HDX API
const wfpEntries: RegistryMarket[] = WFP_MARKETS.map((m) => ({
  id: `WFP:${m.id}`,
  name: m.name,
  county: m.county,
  lat: m.lat,
  lon: m.lon,
  source: 'WFP',
  wfpId: m.id,
  hasPriceData: true
}));

// OSM physical market sites — high-precision mapped locations
const osmEntries: RegistryMarket[] = OSM_MARKET_SITES.map((s) => ({
  id: s.sourceId,
  name: s.name,
  county: s.county,
  lat: s.lat,
  lon: s.lon,
  source: 'OSM',
  osmSourceId: s.sourceId,
  hasPriceData: false
}));

// Curated seed markets with commodity context (from seed.ts via inline list)
// These overlap with WFP and OSM entries but carry verified commodity data
const curatedIds = new Set([
  'karatina', 'nyeri', 'nanyuki', 'kerugoya', 'ngurubani', 'embu', 'meru',
  'gakoromone', 'kangeta', 'thika', 'githunguri', 'kawangware', 'wakulima-nbi',
  'nakuru', 'eldoret', 'kitale', 'kakamega', 'kibuye', 'ahero', 'ndanai',
  'kericho', 'bungoma', 'machakos', 'kongowea', 'cheptiret', 'kabati'
]);

export const KENYA_MARKET_REGISTRY: RegistryMarket[] = [
  ...wfpEntries,
  ...osmEntries
];

// ─── Proximity search ────────────────────────────────────────────────────────

export type NearbyRegistryMarket = RegistryMarket & {
  km: number;
  distanceLabel: string;
};

export function nearestRegistryMarkets(
  origin: { latitude: number; longitude: number },
  limit = 5,
  opts?: { onlyWithPriceData?: boolean; county?: string }
): NearbyRegistryMarket[] {
  let pool = KENYA_MARKET_REGISTRY;
  if (opts?.onlyWithPriceData) pool = pool.filter((m) => m.hasPriceData);
  if (opts?.county) {
    const c = opts.county.toLowerCase();
    pool = pool.filter((m) => m.county.toLowerCase() === c);
  }

  return pool
    .map((m) => {
      const km = haversineKm(origin, { latitude: m.lat, longitude: m.lon });
      return { ...m, km, distanceLabel: formatKm(km) };
    })
    .sort((a, b) => a.km - b.km)
    .slice(0, limit);
}

export function registryMarketsByCounty(county: string): RegistryMarket[] {
  const c = county.toLowerCase();
  return KENYA_MARKET_REGISTRY.filter((m) => m.county.toLowerCase() === c);
}

export function registryMarketCount() {
  return {
    total: KENYA_MARKET_REGISTRY.length,
    wfp: wfpEntries.length,
    osm: osmEntries.length
  };
}
