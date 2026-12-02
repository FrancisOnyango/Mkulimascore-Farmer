export const colors = {
  // ── Brand — from MkulimaScore logo identity (deep forest + growth green) ──
  brand: '#1A6B40',           // primary forest green  — links, icons, active states
  brandDark: '#0E3B22',       // deep forest           — primary buttons, dark headers
  brandSoft: '#E6F4EC',       // pale green tint       — chip backgrounds, banners
  brandMist: '#F2FAF6',       // near-white green      — subtle surface tints
  accent: '#1A6B40',
  accentSoft: '#E6F4EC',

  // ── Text hierarchy ───────────────────────────────────────────────────────
  ink: '#0A2316',             // near-black forest     — primary display text
  text: '#1A3D2F',            // dark body             — paragraphs, descriptions
  muted: '#3D6B53',           // mid-forest            — secondary / supporting text
  faint: '#7DAD8E',           // soft mint             — captions, hints, placeholders

  // ── Structural surfaces ──────────────────────────────────────────────────
  line: '#C8E2D4',            // soft green border     — dividers, card outlines
  surface: '#FFFFFF',
  surfaceAlt: '#F2FAF6',      // = brandMist
  surfaceGlass: 'rgba(255,255,255,0.86)',
  surfaceWarm: '#FAFDF8',     // warm near-white
  canvas: '#F4F9F5',          // fresh light green     — screen background

  // ── Agricultural domain ──────────────────────────────────────────────────
  earth: '#0E3B22',           // deep forest (= brandDark)
  earthMid: '#1A6B40',        // forest green (= brand)
  earthSoft: '#E6F4EC',       // soft green (= brandSoft)
  harvest: '#B05E00',         // rich amber            — money, financial highlight
  harvestSoft: '#FEF0E3',     // pale amber

  // ── Status ───────────────────────────────────────────────────────────────
  warm: '#FFF4E0',
  warmInk: '#7A4600',
  success: '#19804A',         // slightly brighter than brand for positive feedback
  successSoft: '#E3F5EC',
  warning: '#C96C00',
  warningSoft: '#FEF3E2',
  danger: '#AD3324',
  dangerSoft: '#FDEAE7',
  info: '#1A6B70',            // teal for informational
  infoSoft: '#E5F3F5',
  water: '#1A6B70',           // teal — water/irrigation screens
  waterSoft: '#E5F3F5',
  clay: '#9C4F38',
  claySoft: '#F5E8E3',

  // ── Deep / hero surfaces ─────────────────────────────────────────────────
  dark: '#0E3B22',
  midnight: '#051A0C',
  midnightGlow: '#0C2E17',    // slightly lighter deep for layering
} as const;

export const radius = {
  sm: 10,
  md: 14,
  lg: 20,
  xl: 26,
  pill: 999
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
  xxxl: 44
} as const;

/** Mobile chrome — keep screens, tab bar and FAB aligned. */
export const layout = {
  screenPadCompact: 12,
  screenPad: 16,
  screenPadWide: 20,
  contentMaxWidth: 820,
  formMaxWidth: 560,
  compactWidth: 360,
  narrowWidth: 390,
  tabletWidth: 768,
  shortHeight: 700,
  tabBarContent: 52,
  tabBarIcon: 22,
  tabBarLabel: 10,
  fabClearance: 64,
  scrollFabExtra: 72,
  scrollTabExtra: 24
} as const;

export const shadow = {
  card: {
    shadowColor: '#0E3B22',
    shadowOpacity: 0.08,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3
  },
  lift: {
    shadowColor: '#0E3B22',
    shadowOpacity: 0.14,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 16 },
    elevation: 6
  }
};

export const touch = {
  min: 44,
  comfortable: 52
} as const;
