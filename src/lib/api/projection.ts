import {
  FARM_SECTORS,
  type ActivityItem,
  type ConsentGrant,
  type CropIndicator,
  type Enterprise,
  type EvidenceRecord,
  type Farm,
  type FarmSector,
  type FinancialProduct,
  type FinancingFacility,
  type Insight,
  type InstitutionRequest,
  type LivestockIndicator,
  type Passport,
  type SoilProfile,
  type WaterIndicator
} from '@/domain/types';

export interface FarmerProjection {
  msid?: string;
  passport?: Passport;
  farms: Farm[];
  enterprises: Enterprise[];
  insights: Insight[];
  records: EvidenceRecord[];
  requests: InstitutionRequest[];
  consents: ConsentGrant[];
  financing: FinancingFacility[];
  activity: ActivityItem[];
  soilProfiles: SoilProfile[];
  cropIndicators: CropIndicator[];
  livestockIndicators: LivestockIndicator[];
  waterIndicators: WaterIndicator[];
  financialProducts: FinancialProduct[];
  available: boolean;
}

export function emptyProjection(): FarmerProjection {
  return {
    farms: [],
    enterprises: [],
    insights: [],
    records: [],
    requests: [],
    consents: [],
    financing: [],
    activity: [],
    soilProfiles: [],
    cropIndicators: [],
    livestockIndicators: [],
    waterIndicators: [],
    financialProducts: [],
    available: false
  };
}

export function readObject(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

export function readArray(value: unknown, keys: string[] = []): unknown[] {
  if (Array.isArray(value)) return value;
  const object = readObject(value);
  if (!object) return [];
  for (const key of keys) {
    const inner = object[key];
    if (Array.isArray(inner)) return inner;
  }
  return [];
}

export function mapPassport(raw: unknown, fallbackMsid?: string): Passport | undefined {
  const row = readObject(raw);
  if (!row) return undefined;
  const nested = readObject(row.passport) ?? row;
  return {
    msid: str(nested.msid ?? nested.farmer_msid ?? fallbackMsid) ?? '',
    displayName: str(nested.displayName ?? nested.display_name ?? nested.name) ?? '',
    phoneMasked: str(nested.phoneMasked ?? nested.phone_masked ?? nested.phone) ?? '',
    location: str(nested.location) ?? '',
    identityVerified: bool(nested.identityVerified ?? nested.identity_verified),
    profileStatus: nested.profileStatus === 'good' || nested.profile_status === 'good' ? 'good' : 'attention',
    lastUpdated: str(nested.lastUpdated ?? nested.last_updated) ?? new Date().toISOString(),
    readiness: readiness(nested.readiness),
    readinessLabel: str(nested.readinessLabel ?? nested.readiness_label) ?? 'Building your farm profile',
    affiliations: stringList(nested.affiliations),
    evidenceStatus: str(nested.evidenceStatus ?? nested.evidence_status) ?? 'Added by you',
    recordFreshness: str(nested.recordFreshness ?? nested.record_freshness) ?? 'Updated from Mkulima'
  };
}

export function mapFarm(raw: unknown): Farm | null {
  const row = readObject(raw);
  if (!row) return null;
  const id = str(row.id ?? row.farm_id);
  if (!id) return null;
  const reported = num(row.reportedArea ?? row.reported_area) ?? 0;
  const measured = num(row.measuredArea ?? row.measured_area);
  return {
    id,
    name: str(row.name) ?? 'Farm',
    location: str(row.location) ?? '',
    latitude: num(row.latitude),
    longitude: num(row.longitude),
    reportedArea: reported,
    measuredArea: measured ?? null,
    areaUnit: row.areaUnit === 'hectares' || row.area_unit === 'hectares' ? 'hectares' : 'acres',
    mapped: bool(row.mapped),
    verification: verification(row.verification ?? row.verification_state),
    enterprises: stringList(row.enterprises),
    waterSource: str(row.waterSource ?? row.water_source) ?? undefined,
    irrigation: str(row.irrigation) ?? undefined
  };
}

export function mapEnterprise(raw: unknown): Enterprise | null {
  const row = readObject(raw);
  if (!row) return null;
  const id = str(row.id ?? row.enterprise_id);
  if (!id) return null;
  return {
    id,
    farmId: str(row.farmId ?? row.farm_id) ?? '',
    sector: sector(row.sector),
    name: str(row.name) ?? 'Enterprise',
    primary: bool(row.primary),
    summary: str(row.summary) ?? '',
    productionMetric: str(row.productionMetric ?? row.production_metric) ?? 'Current status',
    productionValue: str(row.productionValue ?? row.production_value) ?? 'Added by you',
    trendLabel: str(row.trendLabel ?? row.trend_label) ?? undefined,
    trendPct: num(row.trendPct ?? row.trend_pct),
    buyer: str(row.buyer) ?? undefined
  };
}

export function mapInsight(raw: unknown): Insight | null {
  const row = readObject(raw);
  if (!row) return null;
  const id = str(row.id);
  if (!id) return null;
  const kind = row.kind;
  return {
    id,
    kind: kind === 'enterprise' || kind === 'geo' || kind === 'financial' ? kind : 'farm',
    title: str(row.title) ?? 'Insight',
    value: str(row.value) ?? '',
    explanation: str(row.explanation) ?? '',
    tone: row.tone === 'positive' || row.tone === 'attention' ? row.tone : 'neutral',
    sourceLabel: str(row.sourceLabel ?? row.source_label) ?? 'Mkulima',
    updatedAt: str(row.updatedAt ?? row.updated_at) ?? new Date().toISOString(),
    observationPeriod: str(row.observationPeriod ?? row.observation_period) ?? undefined,
    limitation: str(row.limitation) ?? undefined,
    action: str(row.action) ?? undefined
  };
}

export function mapRecord(raw: unknown): EvidenceRecord | null {
  const row = readObject(raw);
  if (!row) return null;
  const id = str(row.id);
  if (!id) return null;
  return {
    id,
    category: str(row.category) ?? 'Farm',
    title: str(row.title) ?? 'Record',
    source: str(row.source) ?? 'Mkulima',
    documentDate: str(row.documentDate ?? row.document_date) ?? new Date().toISOString(),
    status: recordStatus(row.status),
    localUri: str(row.localUri ?? row.local_uri),
    serverId: str(row.serverId ?? row.server_id),
    verification: verification(row.verification),
    associatedFarmId: str(row.associatedFarmId ?? row.associated_farm_id),
    associatedEnterpriseId: str(row.associatedEnterpriseId ?? row.associated_enterprise_id)
  };
}

export function mapRequest(raw: unknown): InstitutionRequest | null {
  const row = readObject(raw);
  if (!row) return null;
  const id = str(row.id);
  if (!id) return null;
  return {
    id,
    institution: str(row.institution) ?? 'Institution',
    title: str(row.title) ?? 'Request',
    reason: str(row.reason) ?? '',
    dueDate: str(row.dueDate ?? row.due_date),
    status: row.status === 'completed' || row.status === 'expired' || row.status === 'withdrawn' ? row.status : 'open',
    items: stringList(row.items)
  };
}

export function mapConsent(raw: unknown): ConsentGrant | null {
  const row = readObject(raw);
  if (!row) return null;
  const id = str(row.id);
  if (!id) return null;
  return {
    id,
    institution: str(row.institution) ?? 'Institution',
    purpose: str(row.purpose) ?? '',
    status: row.status === 'expired' || row.status === 'revoked' || row.status === 'pending' ? row.status : 'active',
    grantedAt: str(row.grantedAt ?? row.granted_at),
    expiresAt: str(row.expiresAt ?? row.expires_at),
    scopes: stringList(row.scopes)
  };
}

export function mapFinancing(raw: unknown): FinancingFacility | null {
  const row = readObject(raw);
  if (!row) return null;
  const id = str(row.id);
  if (!id) return null;
  return {
    id,
    institution: str(row.institution) ?? 'Institution',
    status: financingStatus(row.status),
    amount: num(row.amount),
    tenorMonths: num(row.tenorMonths ?? row.tenor_months),
    nextPaymentDate: str(row.nextPaymentDate ?? row.next_payment_date),
    balance: num(row.balance),
    purpose: str(row.purpose) ?? '',
    updatedAt: str(row.updatedAt ?? row.updated_at) ?? new Date().toISOString()
  };
}

export function mapActivity(raw: unknown): ActivityItem | null {
  const row = readObject(raw);
  if (!row) return null;
  const id = str(row.id);
  if (!id) return null;
  return {
    id,
    type: str(row.type) ?? 'update',
    title: str(row.title) ?? 'Update',
    detail: str(row.detail) ?? '',
    occurredAt: str(row.occurredAt ?? row.occurred_at) ?? new Date().toISOString()
  };
}

function str(value: unknown) {
  return typeof value === 'string' && value.length ? value : null;
}

function num(value: unknown) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

function bool(value: unknown) {
  return value === true || value === 'true' || value === 1;
}

function stringList(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string');
}

function verification(value: unknown) {
  if (value === 'verified' || value === 'supported' || value === 'needs_review') return value;
  return 'reported' as const;
}

function readiness(value: unknown) {
  if (value === 'ready' || value === 'attention' || value === 'not_ready') return value;
  return 'attention' as const;
}

function sector(value: unknown): FarmSector {
  const allowed = FARM_SECTORS as readonly string[];
  return typeof value === 'string' && (allowed as string[]).includes(value) ? value as FarmSector : 'Other';
}

function recordStatus(value: unknown): EvidenceRecord['status'] {
  const allowed: EvidenceRecord['status'][] = ['draft', 'queued', 'uploading', 'received', 'processing', 'verified', 'needs_review', 'rejected', 'failed', 'replacement_requested'];
  return typeof value === 'string' && (allowed as string[]).includes(value) ? value as EvidenceRecord['status'] : 'received';
}

function financingStatus(value: unknown): FinancingFacility['status'] {
  const allowed: FinancingFacility['status'][] = ['submitted', 'institution_review', 'approved', 'declined', 'disbursed', 'active', 'repaid', 'restructured'];
  return typeof value === 'string' && (allowed as string[]).includes(value) ? value as FinancingFacility['status'] : 'submitted';
}

export function mapSoilProfile(raw: unknown): SoilProfile | null {
  const row = readObject(raw);
  if (!row) return null;
  const id = str(row.id);
  if (!id) return null;
  const farmId = str(row.farmId ?? row.farm_id);
  if (!farmId) return null;
  return {
    id,
    farmId,
    source: str(row.source) as SoilProfile['source'] ?? 'SOILGRIDS',
    spatialResolutionM: num(row.spatialResolutionM ?? row.spatial_resolution_m) ?? null,
    estimatedPh: num(row.estimatedPh ?? row.estimated_ph) ?? null,
    estimatedTexture: str(row.estimatedTexture ?? row.estimated_texture) ?? null,
    estimatedOrganicCarbonPct: num(row.estimatedOrganicCarbonPct ?? row.estimated_organic_carbon_pct) ?? null,
    estimatedCecMeq: num(row.estimatedCecMeq ?? row.estimated_cec_meq) ?? null,
    estimatedBulkDensity: num(row.estimatedBulkDensity ?? row.estimated_bulk_density) ?? null,
    depthCm: num(row.depthCm ?? row.depth_cm) ?? null,
    profileClass: str(row.profileClass ?? row.profile_class) ?? null,
    limitations: stringList(row.limitations),
    recommendedAmendments: stringList(row.recommendedAmendments ?? row.recommended_amendments),
    suitableCrops: stringList(row.suitableCrops ?? row.suitable_crops),
    measurementType: (str(row.measurementType ?? row.measurement_type) ?? 'MODELLED_ESTIMATE') as SoilProfile['measurementType'],
    confidence: (str(row.confidence) ?? 'moderate') as SoilProfile['confidence'],
    observationDate: str(row.observationDate ?? row.observation_date) ?? null,
    updatedAt: str(row.updatedAt ?? row.updated_at) ?? new Date().toISOString(),
    validUntil: str(row.validUntil ?? row.valid_until) ?? null
  };
}

export function mapCropIndicator(raw: unknown): CropIndicator | null {
  const row = readObject(raw);
  if (!row) return null;
  const id = str(row.id);
  if (!id) return null;
  const farmId = str(row.farmId ?? row.farm_id);
  if (!farmId) return null;
  return {
    id,
    farmId,
    enterpriseId: str(row.enterpriseId ?? row.enterprise_id) ?? null,
    cropName: str(row.cropName ?? row.crop_name) ?? '',
    growthStage: str(row.growthStage ?? row.growth_stage) ?? null,
    growthStageLabel: str(row.growthStageLabel ?? row.growth_stage_label) ?? null,
    healthClass: (str(row.healthClass ?? row.health_class) ?? 'unknown') as CropIndicator['healthClass'],
    healthLabel: str(row.healthLabel ?? row.health_label) ?? '',
    ndviValue: num(row.ndviValue ?? row.ndvi_value) ?? null,
    ndviClass: str(row.ndviClass ?? row.ndvi_class) as CropIndicator['ndviClass'] ?? null,
    ndviTrend: str(row.ndviTrend ?? row.ndvi_trend) as CropIndicator['ndviTrend'] ?? null,
    estimatedYieldPct: num(row.estimatedYieldPct ?? row.estimated_yield_pct) ?? null,
    stressFlags: stringList(row.stressFlags ?? row.stress_flags),
    recommendedAction: str(row.recommendedAction ?? row.recommended_action) ?? '',
    watchList: stringList(row.watchList ?? row.watch_list),
    source: (str(row.source) ?? 'SENTINEL2') as CropIndicator['source'],
    spatialResolutionM: num(row.spatialResolutionM ?? row.spatial_resolution_m) ?? null,
    measurementType: (str(row.measurementType ?? row.measurement_type) ?? 'SATELLITE_DERIVED') as CropIndicator['measurementType'],
    confidence: (str(row.confidence) ?? 'moderate') as CropIndicator['confidence'],
    limitations: stringList(row.limitations),
    observationDate: str(row.observationDate ?? row.observation_date) ?? null,
    updatedAt: str(row.updatedAt ?? row.updated_at) ?? new Date().toISOString(),
    validUntil: str(row.validUntil ?? row.valid_until) ?? null
  };
}

export function mapLivestockIndicator(raw: unknown): LivestockIndicator | null {
  const row = readObject(raw);
  if (!row) return null;
  const id = str(row.id);
  if (!id) return null;
  const farmId = str(row.farmId ?? row.farm_id);
  if (!farmId) return null;
  return {
    id,
    farmId,
    enterpriseId: str(row.enterpriseId ?? row.enterprise_id) ?? null,
    species: str(row.species) ?? 'Cattle',
    herdSize: num(row.herdSize ?? row.herd_size) ?? null,
    lactatingCount: num(row.lactatingCount ?? row.lactating_count) ?? null,
    healthClass: (str(row.healthClass ?? row.health_class) ?? 'unknown') as LivestockIndicator['healthClass'],
    healthLabel: str(row.healthLabel ?? row.health_label) ?? '',
    dailyYieldL: num(row.dailyYieldL ?? row.daily_yield_l) ?? null,
    yieldTrend: str(row.yieldTrend ?? row.yield_trend) as LivestockIndicator['yieldTrend'] ?? null,
    bodyConditionScore: num(row.bodyConditionScore ?? row.body_condition_score) ?? null,
    bodyConditionClass: str(row.bodyConditionClass ?? row.body_condition_class) as LivestockIndicator['bodyConditionClass'] ?? null,
    lastWeighDate: str(row.lastWeighDate ?? row.last_weigh_date) ?? null,
    diseaseRiskClass: str(row.diseaseRiskClass ?? row.disease_risk_class) as LivestockIndicator['diseaseRiskClass'] ?? null,
    diseaseRiskNotes: stringList(row.diseaseRiskNotes ?? row.disease_risk_notes),
    reproductionStatus: str(row.reproductionStatus ?? row.reproduction_status) ?? null,
    nextEventLabel: str(row.nextEventLabel ?? row.next_event_label) ?? null,
    nextEventDate: str(row.nextEventDate ?? row.next_event_date) ?? null,
    feedAdequacy: str(row.feedAdequacy ?? row.feed_adequacy) as LivestockIndicator['feedAdequacy'] ?? null,
    recommendedAction: str(row.recommendedAction ?? row.recommended_action) ?? '',
    watchList: stringList(row.watchList ?? row.watch_list),
    source: (str(row.source) ?? 'FARMER_REPORTED') as LivestockIndicator['source'],
    measurementType: (str(row.measurementType ?? row.measurement_type) ?? 'FIELD_OBSERVATION') as LivestockIndicator['measurementType'],
    confidence: (str(row.confidence) ?? 'moderate') as LivestockIndicator['confidence'],
    limitations: stringList(row.limitations),
    observedAt: str(row.observedAt ?? row.observed_at) ?? null,
    updatedAt: str(row.updatedAt ?? row.updated_at) ?? new Date().toISOString(),
    validUntil: str(row.validUntil ?? row.valid_until) ?? null
  };
}

export function mapWaterIndicator(raw: unknown): WaterIndicator | null {
  const row = readObject(raw);
  if (!row) return null;
  const id = str(row.id);
  if (!id) return null;
  const farmId = str(row.farmId ?? row.farm_id);
  if (!farmId) return null;
  return {
    id,
    farmId,
    availabilityClass: (str(row.availabilityClass ?? row.availability_class) ?? 'unknown') as WaterIndicator['availabilityClass'],
    availabilityLabel: str(row.availabilityLabel ?? row.availability_label) ?? '',
    soilMoisturePct: num(row.soilMoisturePct ?? row.soil_moisture_pct) ?? null,
    soilMoistureClass: str(row.soilMoistureClass ?? row.soil_moisture_class) as WaterIndicator['soilMoistureClass'] ?? null,
    rainfallDeficitMm: num(row.rainfallDeficitMm ?? row.rainfall_deficit_mm) ?? null,
    rainfallDeficitPeriodDays: num(row.rainfallDeficitPeriodDays ?? row.rainfall_deficit_period_days) ?? null,
    irrigationNeedClass: str(row.irrigationNeedClass ?? row.irrigation_need_class) as WaterIndicator['irrigationNeedClass'] ?? null,
    irrigationNeedLabel: str(row.irrigationNeedLabel ?? row.irrigation_need_label) ?? null,
    primaryWaterSource: str(row.primaryWaterSource ?? row.primary_water_source) ?? null,
    sourceReliabilityClass: str(row.sourceReliabilityClass ?? row.source_reliability_class) as WaterIndicator['sourceReliabilityClass'] ?? null,
    recommendedAction: str(row.recommendedAction ?? row.recommended_action) ?? '',
    watchList: stringList(row.watchList ?? row.watch_list),
    source: (str(row.source) ?? 'ERA5') as WaterIndicator['source'],
    spatialResolutionM: num(row.spatialResolutionM ?? row.spatial_resolution_m) ?? null,
    measurementType: (str(row.measurementType ?? row.measurement_type) ?? 'MODELLED_ESTIMATE') as WaterIndicator['measurementType'],
    confidence: (str(row.confidence) ?? 'moderate') as WaterIndicator['confidence'],
    limitations: stringList(row.limitations),
    observationDate: str(row.observationDate ?? row.observation_date) ?? null,
    updatedAt: str(row.updatedAt ?? row.updated_at) ?? new Date().toISOString(),
    validUntil: str(row.validUntil ?? row.valid_until) ?? null
  };
}

export function mapFinancialProduct(raw: unknown): FinancialProduct | null {
  const row = readObject(raw);
  if (!row) return null;
  const id = str(row.id);
  if (!id) return null;
  return {
    id,
    institution: str(row.institution) ?? '',
    productName: str(row.productName ?? row.product_name) ?? '',
    productType: (str(row.productType ?? row.product_type) ?? 'loan') as FinancialProduct['productType'],
    description: str(row.description) ?? '',
    targetSectors: stringList(row.targetSectors ?? row.target_sectors),
    minAmountKes: num(row.minAmountKes ?? row.min_amount_kes) ?? null,
    maxAmountKes: num(row.maxAmountKes ?? row.max_amount_kes) ?? null,
    tenorLabel: str(row.tenorLabel ?? row.tenor_label) ?? null,
    interestRateLabel: str(row.interestRateLabel ?? row.interest_rate_label) ?? null,
    coverageLabel: str(row.coverageLabel ?? row.coverage_label) ?? null,
    eligibilityHighlights: stringList(row.eligibilityHighlights ?? row.eligibility_highlights),
    applyRoute: str(row.applyRoute ?? row.apply_route) ?? null,
    externalUrl: str(row.externalUrl ?? row.external_url) ?? null,
    badge: str(row.badge) ?? null,
    updatedAt: str(row.updatedAt ?? row.updated_at) ?? new Date().toISOString()
  };
}
