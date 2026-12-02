/**
 * Client-side EO readiness computation.
 *
 * Takes a farm boundary and GPS accuracy, returns a per-variable readiness
 * matrix modelled on Sentinel-2 spatial resolution (10 m, 20 m, 60 m bands).
 *
 * Key concept: a farm may be suitable for localized weather intelligence but
 * unsuitable for reliable NDVI monitoring. Never give a single quality score.
 */

import { polygonAcres, pathMetres, type GeoPoint } from '@/lib/geo/geo';

export type EoTier = 'AVAILABLE' | 'LIMITED' | 'INSUFFICIENT' | 'NOT_VALIDATED' | 'POINT_ONLY';

export type EoVariable =
  | 'weather_local'
  | 'rainfall_historical'
  | 'soil_properties'
  | 'terrain'
  | 'ndvi_time_series'
  | 'crop_stress'
  | 'crop_classification'
  | 'yield_prediction';

export const EO_VARIABLE_LABELS: Record<EoVariable, string> = {
  weather_local: 'Local weather forecast',
  rainfall_historical: 'Historical rainfall',
  soil_properties: 'Soil properties',
  terrain: 'Terrain analysis',
  ndvi_time_series: 'Vegetation monitoring (NDVI)',
  crop_stress: 'Within-plot stress mapping',
  crop_classification: 'Crop classification',
  yield_prediction: 'Yield prediction',
};

export interface EoReadinessMatrix {
  variables: Record<EoVariable, EoTier>;
  areaM2: number | null;
  interiorAreaM2: number | null;
  pixels10m: number | null;
  pixels20m: number | null;
  bufferM: number;
  hasPolygon: boolean;
  accuracyM: number | null;
  source: 'GPS_WALK' | 'DRAWN' | 'IMPORT' | 'DEMO' | 'POINT' | null;
}

const EO_VARIABLES: EoVariable[] = [
  'weather_local',
  'rainfall_historical',
  'soil_properties',
  'terrain',
  'ndvi_time_series',
  'crop_stress',
  'crop_classification',
  'yield_prediction',
];

function inferBuffer(
  source: EoReadinessMatrix['source'],
  accuracyM: number | null,
): number {
  if (source === 'GPS_WALK') return Math.max(Math.round((accuracyM ?? 10) * 0.5), 5);
  if (source === 'DRAWN') return 15;
  if (source === 'IMPORT') return 5;
  return 10;
}

function computeInteriorArea(areaM2: number, perimeterM: number, bufferM: number): number {
  // Minkowski erosion approximation: A - P*b + π*b²
  const interior = areaM2 - perimeterM * bufferM + Math.PI * bufferM ** 2;
  return Math.max(0, interior);
}

function readinessForVariable(
  variable: EoVariable,
  hasPolygon: boolean,
  interiorAreaM2: number | null,
  pixels10m: number | null,
): EoTier {
  if (!hasPolygon) {
    // Point only — weather still works
    if (variable === 'weather_local' || variable === 'rainfall_historical') return 'POINT_ONLY';
    return 'INSUFFICIENT';
  }

  const pix = pixels10m ?? 0;
  const area = interiorAreaM2 ?? 0;

  switch (variable) {
    case 'weather_local':
      return 'AVAILABLE';
    case 'rainfall_historical':
      return 'AVAILABLE';
    case 'soil_properties':
      if (area >= 2000) return 'AVAILABLE';
      if (area >= 500) return 'LIMITED';
      return 'INSUFFICIENT';
    case 'terrain':
      if (area >= 5000) return 'AVAILABLE';
      if (area >= 1000) return 'LIMITED';
      return 'INSUFFICIENT';
    case 'ndvi_time_series':
      if (pix >= 10) return 'AVAILABLE';
      if (pix >= 4) return 'LIMITED';
      return 'INSUFFICIENT';
    case 'crop_stress':
      if (pix >= 25) return 'AVAILABLE';
      if (pix >= 10) return 'LIMITED';
      return 'INSUFFICIENT';
    case 'crop_classification':
      if (pix >= 15) return 'AVAILABLE';
      if (pix >= 6) return 'LIMITED';
      return 'INSUFFICIENT';
    case 'yield_prediction':
      return 'NOT_VALIDATED';
  }
}

export function computeEoReadiness(
  boundary: GeoPoint[] | undefined | null,
  accuracyM: number | null,
  source: EoReadinessMatrix['source'],
): EoReadinessMatrix {
  const hasPolygon = Array.isArray(boundary) && boundary.length >= 3;

  if (!hasPolygon) {
    const point: Record<EoVariable, EoTier> = {} as Record<EoVariable, EoTier>;
    for (const v of EO_VARIABLES) {
      point[v] = readinessForVariable(v, false, null, null);
    }
    return {
      variables: point,
      areaM2: null,
      interiorAreaM2: null,
      pixels10m: null,
      pixels20m: null,
      bufferM: 0,
      hasPolygon: false,
      accuracyM,
      source,
    };
  }

  const acres = polygonAcres(boundary!);
  const areaM2 = acres != null ? Math.round(acres * 4046.86) : null;
  const perimeterM = pathMetres([...boundary!, boundary![0]!]);
  const bufferM = inferBuffer(source, accuracyM);
  const interiorAreaM2 = areaM2 != null ? Math.round(computeInteriorArea(areaM2, perimeterM, bufferM)) : null;
  const pixels10m = interiorAreaM2 != null ? Math.round(interiorAreaM2 / 100 * 10) / 10 : null;
  const pixels20m = interiorAreaM2 != null ? Math.round(interiorAreaM2 / 400 * 10) / 10 : null;

  const variables: Record<EoVariable, EoTier> = {} as Record<EoVariable, EoTier>;
  for (const v of EO_VARIABLES) {
    variables[v] = readinessForVariable(v, true, interiorAreaM2, pixels10m);
  }

  return { variables, areaM2, interiorAreaM2, pixels10m, pixels20m, bufferM, hasPolygon, accuracyM, source };
}

export function summaryTier(matrix: EoReadinessMatrix): EoTier {
  const { ndvi_time_series } = matrix.variables;
  return ndvi_time_series;
}

export function tierColor(tier: EoTier, colors: { success: string; warning: string; muted: string; danger: string }): string {
  switch (tier) {
    case 'AVAILABLE': return colors.success;
    case 'LIMITED': return colors.warning;
    case 'INSUFFICIENT': return colors.danger;
    case 'POINT_ONLY': return colors.muted;
    case 'NOT_VALIDATED': return colors.muted;
  }
}

export function tierLabel(tier: EoTier, sw = false): string {
  switch (tier) {
    case 'AVAILABLE': return sw ? 'Inapatikana' : 'Available';
    case 'LIMITED': return sw ? 'Kidogo' : 'Limited';
    case 'INSUFFICIENT': return sw ? 'Haitoshi' : 'Insufficient';
    case 'POINT_ONLY': return sw ? 'Pointi tu' : 'Point only';
    case 'NOT_VALIDATED': return sw ? 'Haijathibitishwa' : 'Not validated';
  }
}
