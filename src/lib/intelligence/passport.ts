/**
 * Farm Passport dimension scoring.
 *
 * Five orthogonal dimensions describe what partner institutions can rely on
 * when a farmer chooses to share their profile. The raw 0–100 score is
 * internal; only the tier label and note are shown to the farmer.
 *
 * Scores never promise specific outcomes or financing decisions.
 */

import type { ConsentGrant, Enterprise, EvidenceRecord, Farm, Passport } from '@/domain/types';

export type DimensionTier = 'strong' | 'partial' | 'thin';

export type PassportDimension = {
  tier: DimensionTier;
  score: number;    // 0-100 internal, not shown directly
  label: string;    // farmer-language tier label
  note: string;     // one-line explanation
};

export type PassportProfile = {
  completeness: PassportDimension;
  reliability: PassportDimension;
  geometry: PassportDimension;
  freshness: PassportDimension;
  verification: PassportDimension;
  overall: DimensionTier;
  overallNote: string;
};

function toTier(score: number): DimensionTier {
  if (score >= 65) return 'strong';
  if (score >= 35) return 'partial';
  return 'thin';
}

// ── Completeness ─────────────────────────────────────────────────────────────

function completeness(
  farm: Farm | undefined,
  enterprises: Enterprise[],
  records: EvidenceRecord[],
  passport: Passport | null,
): PassportDimension {
  if (!farm) return { tier: 'thin', score: 0, label: 'Not started', note: 'No farm added yet.' };

  let score = 0;
  if (farm.latitude != null) score += 20;
  if (farm.boundary && farm.boundary.length >= 3) score += 15;
  if (enterprises.length > 0) score += 20;
  if (records.length > 0) score += 15;
  if (farm.reportedArea > 0) score += 10;
  if (passport?.displayName) score += 10;
  if (farm.waterSource || farm.irrigation) score += 5;
  if (farm.fieldLook) score += 5;

  const t = toTier(score);
  const note =
    t === 'strong' ? 'Location, enterprises, and records are all in place.' :
    t === 'partial' ? (
      enterprises.length === 0 ? 'Add what you grow or keep to fill this out.' :
      !records.length ? 'Add a production or cost record to complete the picture.' :
      'Some details are missing but the core is here.'
    ) :
    farm.latitude == null ? 'Mark your farm place to start building the profile.' :
    'Add enterprises and records to build out the profile.';

  return { tier: t, score, label: t === 'strong' ? 'Complete' : t === 'partial' ? 'Partial' : 'Thin', note };
}

// ── Reliability ───────────────────────────────────────────────────────────────

function reliability(
  farm: Farm | undefined,
  records: EvidenceRecord[],
  consents: ConsentGrant[],
  passport: Passport | null,
): PassportDimension {
  if (!farm) return { tier: 'thin', score: 0, label: 'Self-reported', note: 'No data added yet.' };

  let score = 0;
  if (passport?.hasNationalId) score += 25;
  if (consents.length > 0 || (passport?.affiliations.length ?? 0) > 0) score += 20;
  const verifiedCount = records.filter((r) => r.verification === 'verified').length;
  if (verifiedCount >= 3) score += 30;
  else if (verifiedCount >= 1) score += 20;
  if (passport?.identityVerified) score += 15;
  if (farm.verification === 'verified' || farm.verification === 'supported') score += 10;

  const t = toTier(score);
  const note =
    t === 'strong' ? `${verifiedCount} verified record${verifiedCount !== 1 ? 's' : ''} and affiliation confirmed.` :
    consents.length === 0 ? 'Connect your cooperative to corroborate records.' :
    verifiedCount === 0 ? 'Add a national ID or get records verified by a partner.' :
    'Some records are verified — adding more improves reliability.';

  return {
    tier: t,
    score,
    label: t === 'strong' ? 'Corroborated' : 'Self-reported',
    note,
  };
}

// ── Geometry ──────────────────────────────────────────────────────────────────

function geometry(farm: Farm | undefined): PassportDimension {
  if (!farm || farm.latitude == null) {
    return { tier: 'thin', score: 0, label: 'No location', note: 'Mark the farm place to begin.' };
  }
  if (!farm.boundary || farm.boundary.length < 3) {
    return { tier: 'thin', score: 20, label: 'Point only', note: 'Walk or draw the boundary to unlock area and EO analysis.' };
  }

  const src = farm.boundarySource;
  const acc = farm.lastAccuracyM;
  const pts = farm.boundary.length;

  let score: number;
  let label: string;
  let note: string;

  if (src === 'GPS_WALK' && acc != null && acc <= 5 && pts >= 10) {
    score = 95; label = 'Excellent';
    note = `GPS walk, ${pts} points, ±${Math.round(acc)} m accuracy.`;
  } else if (src === 'GPS_WALK' && acc != null && acc <= 15) {
    score = 80; label = 'Good';
    note = `GPS walk, ${pts} points, ±${Math.round(acc)} m accuracy.`;
  } else if (src === 'GPS_WALK') {
    score = 60; label = 'Moderate';
    note = `GPS walk captured — accuracy was ±${acc != null ? Math.round(acc) : '?'} m.`;
  } else if (src === 'DRAWN') {
    score = 40; label = 'Approximate';
    note = 'Drawn boundary — walk the edge for a more accurate shape.';
  } else {
    score = 60; label = 'Moderate';
    note = 'Boundary captured from an external source.';
  }

  return { tier: toTier(score), score, label, note };
}

// ── Freshness ─────────────────────────────────────────────────────────────────

function freshness(records: EvidenceRecord[]): PassportDimension {
  if (records.length === 0) {
    return { tier: 'thin', score: 10, label: 'No records', note: 'Add a production or cost record.' };
  }

  const now = Date.now();
  const msPerDay = 86_400_000;
  const ages = records
    .map((r) => (now - new Date(r.documentDate).getTime()) / msPerDay)
    .filter((d) => Number.isFinite(d));

  if (ages.length === 0) {
    return { tier: 'thin', score: 10, label: 'No dated records', note: 'Records need a date to count toward freshness.' };
  }

  const minAge = Math.min(...ages);
  let score: number; let label: string; let note: string;

  if (minAge <= 30) {
    score = 95; label = 'Current'; note = 'At least one record added in the last 30 days.';
  } else if (minAge <= 90) {
    score = 75; label = 'Recent'; note = 'Most recent record is 1–3 months old.';
  } else if (minAge <= 365) {
    score = 45; label = 'Dated'; note = 'Most recent record is over 3 months old — add an update.';
  } else {
    score = 15; label = 'Stale'; note = 'No records added in over a year — add a current record.';
  }

  return { tier: toTier(score), score, label, note };
}

// ── Verification ──────────────────────────────────────────────────────────────

function verification(farm: Farm | undefined, records: EvidenceRecord[]): PassportDimension {
  if (!farm) return { tier: 'thin', score: 0, label: 'Not started', note: 'No farm to verify yet.' };

  const verifiedCount = records.filter((r) => r.verification === 'verified').length;
  let score: number; let label: string; let note: string;

  switch (farm.verification) {
    case 'verified':
      score = 100; label = 'Verified';
      note = 'Farm and records confirmed by a partner institution.';
      break;
    case 'supported':
      score = 70; label = 'Supported';
      note = `${verifiedCount} record${verifiedCount !== 1 ? 's' : ''} verified — farm awaiting full confirmation.`;
      break;
    case 'reported':
      score = 50; label = 'Reported';
      note = 'Submitted for review — partner institutions can see the data.';
      break;
    case 'needs_review':
      score = 20; label = 'Needs review';
      note = 'Some information needs to be re-confirmed.';
      break;
    default:
      score = 30; label = 'Self-reported';
      note = 'Added by you — not yet shared with a partner institution.';
  }

  return { tier: toTier(score), score, label, note };
}

// ── Public API ────────────────────────────────────────────────────────────────

export function buildPassportProfile(
  farm: Farm | undefined,
  enterprises: Enterprise[],
  records: EvidenceRecord[],
  consents: ConsentGrant[],
  passport: Passport | null,
): PassportProfile {
  const c = completeness(farm, enterprises, records, passport);
  const r = reliability(farm, records, consents, passport);
  const g = geometry(farm);
  const f = freshness(records);
  const v = verification(farm, records);

  const avg = (c.score + r.score + g.score + f.score + v.score) / 5;
  const overall = toTier(avg);

  const overallNote =
    overall === 'strong' ? 'This farm has a well-rounded profile that partner institutions can work with.' :
    overall === 'partial' ? 'The profile is building — a few gaps reduce what partner institutions can verify.' :
    'The profile is too thin for most partner institutions. Add location, enterprises, and records to build it.';

  return { completeness: c, reliability: r, geometry: g, freshness: f, verification: v, overall, overallNote };
}

export function dimensionTierColor(
  tier: DimensionTier,
  c: { success: string; warning: string; muted: string },
): string {
  if (tier === 'strong') return c.success;
  if (tier === 'partial') return c.warning;
  return c.muted;
}
