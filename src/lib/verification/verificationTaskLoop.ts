/**
 * Verification task loop engine.
 *
 * Determines whether a farm needs a field officer visit, what kind, and
 * what both the farmer and officer should do to prepare/execute it.
 *
 * Returns at most one VisitTask — the highest-priority need. Returns null
 * when no visit is warranted (farm is already verified or sufficient remote
 * corroboration exists).
 */

import type { ConsentGrant, Enterprise, EvidenceRecord, Farm, InstitutionRequest, Passport } from '@/domain/types';

export type VisitTaskType =
  | 'boundary_verification'   // GPS boundary needs on-ground confirmation
  | 'site_visit'              // No boundary at all — officer maps the farm
  | 'discrepancy_review'      // Reported vs measured area mismatch
  | 'enterprise_check'        // Enterprises reported but unverified
  | 'identity_corroboration'; // Reliability thin — identity or affiliation confirmation needed

export interface VisitTask {
  type: VisitTaskType;
  priority: number;         // higher = more urgent
  title: string;
  titleSw: string;
  reason: string;
  reasonSw: string;
  officerChecks: string[];  // What the field officer will inspect
  farmerPrep: string[];     // What the farmer should have ready
}

// ── Decision rules ────────────────────────────────────────────────────────────

export function determineVerificationNeed(
  farm: Farm | undefined,
  enterprises: Enterprise[],
  _records: EvidenceRecord[],
  consents: ConsentGrant[],
  passport: Passport | null | undefined,
): VisitTask | null {
  if (!farm) return null;
  if (farm.verification === 'verified') return null; // Already done

  const tasks: VisitTask[] = [];

  // ── 1. Discrepancy review (highest priority) ───────────────────────────────
  if (farm.verification === 'needs_review') {
    const hasMismatch =
      farm.measuredArea != null &&
      farm.reportedArea > 0 &&
      Math.abs(farm.measuredArea - farm.reportedArea) >= 0.1;
    tasks.push({
      type: 'discrepancy_review',
      priority: 95,
      title: 'Farm details need review',
      titleSw: 'Maelezo ya shamba yanahitaji ukaguzi',
      reason: hasMismatch
        ? `The area you entered (${farm.reportedArea} ${farm.areaUnit}) differs from the measured area (${farm.measuredArea} ${farm.areaUnit}). A field officer can resolve this.`
        : 'There is a discrepancy in your farm record that needs to be resolved in person.',
      reasonSw: 'Kuna tofauti katika rekodi ya shamba lako inayohitaji ufafanuzi wa ana kwa ana.',
      officerChecks: [
        'Walk the farm boundary to confirm the actual area',
        'Confirm enterprises and current crop status',
        'Photograph the farm from at least two corners',
        'Review any conflicting records',
      ],
      farmerPrep: [
        'Be present on the visit day',
        'Have your national ID or any official document ready',
        'Know the size of your farm in acres or hectares',
      ],
    });
  }

  // ── 2. Boundary verification ───────────────────────────────────────────────
  if (farm.mapped && farm.boundarySource === 'DRAWN') {
    tasks.push({
      type: 'boundary_verification',
      priority: 80,
      title: 'Confirm your farm boundary',
      titleSw: 'Thibitisha mipaka ya shamba lako',
      reason: 'Your farm boundary was drawn on a map. A GPS walk by a field officer will confirm it on the ground.',
      reasonSw: 'Mipaka ya shamba lako ilichorwa kwenye ramani. Kutembea na GPS itaithibitisha ardhini.',
      officerChecks: [
        'Walk the full boundary with GPS device',
        'Confirm the farm matches the drawn polygon',
        'Measure the area using the GPS track',
        'Mark any structures or water sources',
      ],
      farmerPrep: [
        'Walk the boundary with the officer',
        'Know the names of neighbouring farms or landmarks',
        'Have any land ownership document if available',
      ],
    });
  }

  // ── 3. Site visit (no boundary) ────────────────────────────────────────────
  if (!farm.mapped) {
    tasks.push({
      type: 'site_visit',
      priority: 70,
      title: 'Map your farm in person',
      titleSw: 'Panga ramani ya shamba lako ana kwa ana',
      reason: 'Your farm does not yet have a detailed boundary. A field officer can walk and map it during a visit.',
      reasonSw: 'Shamba lako bado halijaainishwa kwa undani. Ofisa anaweza kulipanga wakati wa ziara.',
      officerChecks: [
        'Walk the full perimeter with GPS',
        'Record boundary coordinates and calculate area',
        'Note soil type, water sources, and structures',
        'Photograph the farm from at least two corners',
      ],
      farmerPrep: [
        'Be available to walk the entire farm boundary',
        'Have a national ID or registration document ready',
        'Know the names of neighbours and nearest landmark',
      ],
    });
  }

  // ── 4. Enterprise check ────────────────────────────────────────────────────
  const farmEnterprises = enterprises.filter((e) => e.farmId === farm.id);
  const hasUnverifiedEnterprises = farmEnterprises.length > 0 && farm.verification === 'reported';
  if (hasUnverifiedEnterprises && tasks.length === 0) {
    tasks.push({
      type: 'enterprise_check',
      priority: 55,
      title: 'Confirm your farm enterprises',
      titleSw: 'Thibitisha biashara za shamba lako',
      reason: `You have reported ${farmEnterprises.length} enterprise${farmEnterprises.length > 1 ? 's' : ''} on this farm. A quick field check can confirm what is growing or kept.`,
      reasonSw: 'Umesema una biashara kwenye shamba hili. Ukaguzi wa haraka unaweza kuthibitisha.',
      officerChecks: [
        'Confirm each reported enterprise is present',
        'Note approximate acreage per enterprise',
        'Photograph at least one enterprise',
        'Note any enterprises not yet recorded',
      ],
      farmerPrep: [
        'Be present to show each enterprise area',
        'Have records of any inputs purchased this season',
      ],
    });
  }

  // ── 5. Identity corroboration ──────────────────────────────────────────────
  const hasIdClaim = passport?.nationalIdMasked != null;
  const hasConsent = consents.some((c) => c.status === 'active');
  if (!hasIdClaim && !hasConsent && tasks.length === 0) {
    tasks.push({
      type: 'identity_corroboration',
      priority: 45,
      title: 'Confirm your identity',
      titleSw: 'Thibitisha utambulisho wako',
      reason: 'Adding a verified ID or cooperative affiliation strengthens your farm profile and helps unlock financial opportunities.',
      reasonSw: 'Kuthibitisha utambulisho wako husaidia kuimarisha wasifu wako na inaweza kusaidia kupata fursa za fedha.',
      officerChecks: [
        'Verify national ID or other official document',
        'Confirm cooperative or farmer group membership if any',
        'Take a consent-aware photograph for the record',
      ],
      farmerPrep: [
        'Bring your national ID (Kenyan or other national ID)',
        'Have your cooperative or farmer group membership card if any',
      ],
    });
  }

  if (tasks.length === 0) return null;
  return tasks.sort((a, b) => b.priority - a.priority)[0] ?? null;
}

// ── Visit lifecycle from InstitutionRequest ───────────────────────────────────

export type VisitLifecycle = 'not_requested' | 'requested' | 'scheduled' | 'in_progress' | 'completed';

export function getVisitLifecycle(requests: InstitutionRequest[]): VisitLifecycle {
  const visitRequest = requests.find(
    (r) => r.institution === 'Farm visit' || r.items.includes('Farm place') || r.items.includes('Boundary'),
  );
  if (!visitRequest) return 'not_requested';
  if (visitRequest.status === 'completed') return 'completed';
  if (visitRequest.status === 'open') return 'requested';
  return 'not_requested';
}
