/**
 * Contextual question engine.
 *
 * Surfaces the single most urgent timely question based on the intersection
 * of enterprise type, season stage, existing attributes, and climate signals.
 *
 * These differ from NextBestQuestion (structural profile gaps) — they are
 * event-driven: the right question at the right moment, with inline answers
 * that save directly to enterprise.attributes without leaving the screen.
 *
 * Rules:
 *  - Return at most one question (the highest-priority applicable trigger)
 *  - Never ask a question already answered in enterprise.attributes
 *  - Suppress questions when no farm location or no enterprises exist
 */

import type { ActivityItem, ClimateSignal, Enterprise, EvidenceRecord, Farm } from '@/domain/types';
import type { FarmCycle } from '@/lib/intelligence/cycle';

export type QuestionResponseType = 'inline_date' | 'inline_number' | 'yes_no' | 'cta';

export type ContextualQuestion = {
  /** Stable ID — used by callers for dismissal tracking */
  id: string;
  enterpriseId?: string;
  farmId?: string;
  /** Short context line above the question ("It's planting season for Maize") */
  context: string;
  /** The question itself ("When did you plant this season?") */
  question: string;
  responseType: QuestionResponseType;
  /** enterprise.attributes key this answer saves to */
  attributeKey?: string;
  unit?: string;
  placeholder?: string;
  priority: number;
  /** yes_no / cta fields */
  ctaLabel?: string;
  ctaRoute?: string;
  ctaParams?: Record<string, string>;
  yesLabel?: string;
  yesRoute?: string;
  yesParams?: Record<string, string>;
  noLabel?: string;
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function attr(enterprise: Enterprise, key: string): string | undefined {
  return enterprise.attributes?.[key]?.trim() || undefined;
}

function recentRecord(records: EvidenceRecord[], enterpriseId: string, withinDays: number, keywords: string[]) {
  const cutoff = Date.now() - withinDays * 86_400_000;
  return records.some((r) => {
    if (r.associatedEnterpriseId !== enterpriseId) return false;
    const at = new Date(r.documentDate).getTime();
    if (!Number.isFinite(at) || at < cutoff) return false;
    const hay = `${r.title} ${r.category}`.toLowerCase();
    return keywords.some((kw) => hay.includes(kw));
  });
}

function daysSince(isoDate: string | undefined): number {
  if (!isoDate) return 9999;
  const at = new Date(isoDate).getTime();
  if (!Number.isFinite(at)) return 9999;
  return Math.floor((Date.now() - at) / 86_400_000);
}

// ── Triggers (highest priority first) ────────────────────────────────────────

function triggerClimateImpact(
  enterprise: Enterprise,
  climate: ClimateSignal[],
  records: EvidenceRecord[],
): ContextualQuestion | null {
  const signal = climate.find((s) => s.farmId === enterprise.farmId && s.tone === 'attention');
  if (!signal) return null;
  if (recentRecord(records, enterprise.id, 14, ['impact', 'drought', 'flood', 'pest', 'loss'])) return null;
  return {
    id: `climate-impact:${enterprise.id}`,
    enterpriseId: enterprise.id,
    farmId: enterprise.farmId,
    context: `${signal.title} · ${signal.period}`,
    question: `Has your ${enterprise.sector.toLowerCase()} been affected by ${signal.title.toLowerCase()}?`,
    responseType: 'yes_no',
    priority: 92,
    yesLabel: 'Record impact',
    yesRoute: '/add',
    yesParams: { context: 'enterprise', enterpriseId: enterprise.id, farmId: enterprise.farmId },
    noLabel: 'Not affected',
  };
}

function triggerPlantingDate(enterprise: Enterprise, cycle: FarmCycle): ContextualQuestion | null {
  const cropSectors = ['Maize', 'Beans', 'Wheat', 'Rice', 'Sorghum', 'Millet', 'Green grams', 'Cowpeas', 'Pigeon peas'];
  if (!cropSectors.includes(enterprise.sector)) return null;
  if (attr(enterprise, 'planting_date')) return null;
  if (cycle.stage !== 'planting' && cycle.stage !== 'growing') return null;
  return {
    id: `planting-date:${enterprise.id}`,
    enterpriseId: enterprise.id,
    context: `${cycle.stage === 'planting' ? 'Planting season' : 'Growing season'} · ${enterprise.sector}`,
    question: `When did you plant your ${enterprise.sector.toLowerCase()} this season?`,
    responseType: 'inline_date',
    attributeKey: 'planting_date',
    placeholder: 'YYYY-MM-DD',
    priority: 82,
  };
}

function triggerExpectedHarvest(enterprise: Enterprise, cycle: FarmCycle): ContextualQuestion | null {
  const cropSectors = ['Maize', 'Beans', 'Wheat', 'Rice', 'Irish potatoes', 'Tomato', 'Green grams'];
  if (!cropSectors.includes(enterprise.sector)) return null;
  if (attr(enterprise, 'expected_harvest_date')) return null;
  if (cycle.stage !== 'growing') return null;
  if (!attr(enterprise, 'planting_date')) return null; // ask planting date first
  return {
    id: `harvest-date:${enterprise.id}`,
    enterpriseId: enterprise.id,
    context: `${enterprise.sector} is growing`,
    question: `When do you expect to harvest your ${enterprise.sector.toLowerCase()}?`,
    responseType: 'inline_date',
    attributeKey: 'expected_harvest_date',
    placeholder: 'YYYY-MM-DD',
    priority: 78,
  };
}

function triggerHarvestConfirm(
  enterprise: Enterprise,
  cycle: FarmCycle,
  records: EvidenceRecord[],
): ContextualQuestion | null {
  if (cycle.stage !== 'harvesting' && cycle.stage !== 'selling') return null;
  if (recentRecord(records, enterprise.id, 30, ['harvest', 'bags', 'yield'])) return null;
  const expected = attr(enterprise, 'expected_harvest_date');
  const daysOverdue = expected ? daysSince(expected) : 0;
  if (expected && daysOverdue < 0) return null; // not yet due
  return {
    id: `harvest-confirm:${enterprise.id}`,
    enterpriseId: enterprise.id,
    context: cycle.stage === 'harvesting' ? `Harvest time · ${enterprise.sector}` : `Post-harvest · ${enterprise.sector}`,
    question: `Have you started harvesting your ${enterprise.sector.toLowerCase()}${daysOverdue > 7 ? ' — the expected date has passed' : ''}?`,
    responseType: 'yes_no',
    priority: 76,
    yesLabel: 'Record harvest',
    yesRoute: '/add/production',
    yesParams: { enterpriseId: enterprise.id, farmId: enterprise.farmId },
    noLabel: 'Not yet',
  };
}

function triggerHerdSize(enterprise: Enterprise): ContextualQuestion | null {
  const herdSectors = ['Dairy', 'Beef', 'Goats & sheep', 'Pigs', 'Camels', 'Livestock'];
  if (!herdSectors.includes(enterprise.sector)) return null;
  if (attr(enterprise, 'herd_size')) return null;
  const isDairy = enterprise.sector === 'Dairy';
  return {
    id: `herd-size:${enterprise.id}`,
    enterpriseId: enterprise.id,
    context: `About your ${enterprise.sector.toLowerCase()} enterprise`,
    question: isDairy ? 'How many cattle do you have?' : `How large is your ${enterprise.sector.toLowerCase()} herd?`,
    responseType: 'inline_number',
    attributeKey: 'herd_size',
    unit: isDairy ? 'cattle' : 'animals',
    placeholder: isDairy ? '8' : '20',
    priority: 72,
  };
}

function triggerFlockSize(enterprise: Enterprise): ContextualQuestion | null {
  if (enterprise.sector !== 'Poultry') return null;
  if (attr(enterprise, 'flock_size')) return null;
  return {
    id: `flock-size:${enterprise.id}`,
    enterpriseId: enterprise.id,
    context: 'About your poultry enterprise',
    question: 'How many birds are in your flock?',
    responseType: 'inline_number',
    attributeKey: 'flock_size',
    unit: 'birds',
    placeholder: '100',
    priority: 72,
  };
}

function triggerTreeCount(enterprise: Enterprise): ContextualQuestion | null {
  const treeSectors = ['Tea', 'Coffee', 'Avocado', 'Mango', 'Macadamia', 'Cashew', 'Coconut'];
  if (!treeSectors.includes(enterprise.sector)) return null;
  const key = enterprise.sector === 'Tea' ? 'tree_count' : 'tree_count';
  if (attr(enterprise, key)) return null;
  const noun = enterprise.sector === 'Tea' ? 'tea bushes' : `${enterprise.sector.toLowerCase()} trees`;
  return {
    id: `tree-count:${enterprise.id}`,
    enterpriseId: enterprise.id,
    context: `About your ${enterprise.sector.toLowerCase()} enterprise`,
    question: `How many ${noun} do you have?`,
    responseType: 'inline_number',
    attributeKey: 'tree_count',
    unit: enterprise.sector === 'Tea' ? 'bushes' : 'trees',
    placeholder: enterprise.sector === 'Tea' ? '1200' : '200',
    priority: 68,
  };
}

function triggerFieldLook(farm: Farm, cycle: FarmCycle): ContextualQuestion | null {
  if (!farm.mapped) return null;
  if (cycle.stage !== 'growing' && cycle.stage !== 'planting') return null;
  const staleDays = daysSince(farm.fieldLookAt ?? undefined);
  if (staleDays < 60) return null;
  return {
    id: `field-look:${farm.id}`,
    farmId: farm.id,
    context: `${staleDays > 365 ? 'Field look not set' : `Field look ${staleDays} days ago`}`,
    question: 'Does this farm look planted right now?',
    responseType: 'cta',
    priority: 60,
    ctaLabel: 'Tell us',
    ctaRoute: `/farm/${farm.id}`,
    ctaParams: {},
  };
}

// ── Public API ────────────────────────────────────────────────────────────────

export function pickContextualQuestion(
  farm: Farm | undefined,
  enterprises: Enterprise[],
  records: EvidenceRecord[],
  climate: ClimateSignal[],
  cycle: FarmCycle,
  dismissedIds: Set<string>,
): ContextualQuestion | null {
  if (!farm || !farm.latitude) return null;

  const candidates: ContextualQuestion[] = [];

  for (const ent of enterprises) {
    if (ent.farmId !== farm.id) continue;

    const q1 = triggerClimateImpact(ent, climate, records);
    const q2 = triggerPlantingDate(ent, cycle);
    const q3 = triggerExpectedHarvest(ent, cycle);
    const q4 = triggerHarvestConfirm(ent, cycle, records);
    const q5 = triggerHerdSize(ent);
    const q6 = triggerFlockSize(ent);
    const q7 = triggerTreeCount(ent);
    for (const q of [q1, q2, q3, q4, q5, q6, q7]) {
      if (q && !dismissedIds.has(q.id)) candidates.push(q);
    }
  }

  const fieldQ = triggerFieldLook(farm, cycle);
  if (fieldQ && !dismissedIds.has(fieldQ.id)) candidates.push(fieldQ);

  if (candidates.length === 0) return null;
  return candidates.sort((a, b) => b.priority - a.priority)[0] ?? null;
}
