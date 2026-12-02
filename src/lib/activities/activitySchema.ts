/**
 * Enterprise-adaptive activity menu schema.
 *
 * Each ActivityType defines a tile in the "What did you do?" grid.
 * The menu filters to relevant activities based on the farmer's
 * registered enterprise sectors. Universal activities always show.
 */

import type { Ionicons } from '@expo/vector-icons';

export type ActivityId =
  | 'planted'
  | 'harvested'
  | 'produced'
  | 'sold'
  | 'bought_inputs'
  | 'paid_expense'
  | 'applied_inputs'
  | 'crop_problem'
  | 'livestock_event'
  | 'photo';

export interface ActivityType {
  id: ActivityId;
  label: string;
  labelSw: string;
  icon: keyof typeof Ionicons.glyphMap;
  route: string;
  /** Pass these extra params when navigating */
  extraParams?: Record<string, string>;
  /**
   * Which sector keywords cause this activity to appear.
   * Empty array = universal (always shown).
   */
  sectorKeywords: string[];
  /** Accent color class: 'green' | 'amber' | 'blue' | 'neutral' | 'red' */
  accent: 'green' | 'amber' | 'blue' | 'neutral' | 'red';
}

// ── Sector keyword helpers ────────────────────────────────────────────────────

const CROP_KW = ['maize', 'beans', 'wheat', 'rice', 'sorghum', 'millet', 'green grams', 'cowpeas',
  'pigeon peas', 'potato', 'tomato', 'cereal', 'legume', 'avocado', 'mango', 'banana', 'macadamia',
  'sugarcane', 'tea', 'coffee', 'cashew', 'coconut', 'crop', 'horticulture', 'aquaculture'];

const LIVESTOCK_KW = ['dairy', 'beef', 'goat', 'sheep', 'pig', 'camel', 'livestock', 'poultry',
  'chicken', 'turkey', 'beekeeping', 'honey'];

// ── Activity type definitions ─────────────────────────────────────────────────

export const ACTIVITY_TYPES: ActivityType[] = [
  {
    id: 'planted',
    label: 'Planted',
    labelSw: 'Kupanda',
    icon: 'leaf-outline',
    route: '/add/planting',
    sectorKeywords: CROP_KW,
    accent: 'green',
  },
  {
    id: 'harvested',
    label: 'Harvested',
    labelSw: 'Kuvuna',
    icon: 'basket-outline',
    route: '/add/production',
    sectorKeywords: CROP_KW,
    accent: 'amber',
  },
  {
    id: 'produced',
    label: 'Produced',
    labelSw: 'Kuzalisha',
    icon: 'water-outline',
    route: '/add/production',
    sectorKeywords: LIVESTOCK_KW,
    accent: 'blue',
  },
  {
    id: 'sold',
    label: 'Made a sale',
    labelSw: 'Kuuza',
    icon: 'cash-outline',
    route: '/add/sale',
    sectorKeywords: [],
    accent: 'green',
  },
  {
    id: 'bought_inputs',
    label: 'Bought inputs',
    labelSw: 'Kununua pembejeo',
    icon: 'cart-outline',
    route: '/add/cost',
    extraParams: { prefillCategory: 'Inputs' },
    sectorKeywords: [...CROP_KW, ...LIVESTOCK_KW],
    accent: 'amber',
  },
  {
    id: 'paid_expense',
    label: 'Paid an expense',
    labelSw: 'Kulipa gharama',
    icon: 'receipt-outline',
    route: '/add/cost',
    sectorKeywords: [],
    accent: 'neutral',
  },
  {
    id: 'applied_inputs',
    label: 'Applied fertilizer',
    labelSw: 'Kutumia mbolea',
    icon: 'flask-outline',
    route: '/add/cost',
    extraParams: { prefillCategory: 'Fertilizer' },
    sectorKeywords: CROP_KW,
    accent: 'blue',
  },
  {
    id: 'crop_problem',
    label: 'Crop problem',
    labelSw: 'Tatizo la zao',
    icon: 'warning-outline',
    route: '/add/observation',
    sectorKeywords: CROP_KW,
    accent: 'red',
  },
  {
    id: 'livestock_event',
    label: 'Livestock activity',
    labelSw: 'Shughuli ya mifugo',
    icon: 'paw-outline',
    route: '/add/observation',
    extraParams: { kind: 'livestock' },
    sectorKeywords: LIVESTOCK_KW,
    accent: 'amber',
  },
  {
    id: 'photo',
    label: 'Take a photo',
    labelSw: 'Piga picha',
    icon: 'camera-outline',
    route: '/add/record',
    sectorKeywords: [],
    accent: 'neutral',
  },
];

// ── Filtering ─────────────────────────────────────────────────────────────────

/**
 * Returns the activities relevant for the farmer's enterprise sectors.
 * Universal activities (sectorKeywords=[]) always appear.
 * Sector-specific activities appear when ANY enterprise sector matches ANY keyword.
 */
export function activitiesForSectors(sectors: string[]): ActivityType[] {
  const lc = sectors.map((s) => s.toLowerCase());
  return ACTIVITY_TYPES.filter((a) => {
    if (a.sectorKeywords.length === 0) return true;
    return a.sectorKeywords.some((kw) => lc.some((s) => s.includes(kw)));
  });
}

export const ACCENT_COLORS: Record<ActivityType['accent'], { bg: string; icon: string }> = {
  green:   { bg: '#E8F5EC', icon: '#2D7A45' },
  amber:   { bg: '#FFF3E0', icon: '#B45309' },
  blue:    { bg: '#E8F0FE', icon: '#1A56DB' },
  neutral: { bg: '#F3F4F6', icon: '#4B5563' },
  red:     { bg: '#FEF2F2', icon: '#B91C1C' },
};
