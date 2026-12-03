// TerraTech-inspired dark earth palette — deep olive canvas, lime-green brand, orange alerts

export const colors = {
  // ── Brand — bright lime chartreuse (growth signal) ────────────────────────
  brand: '#A3D94A',           // active states, CTAs, progress bars
  brandDark: '#7CB730',       // pressed / deeper brand
  brandSoft: 'rgba(163,217,74,0.14)',  // soft lime tint for card backgrounds
  brandMist: 'rgba(163,217,74,0.07)',
  accent: '#A3D94A',
  accentSoft: 'rgba(163,217,74,0.14)',

  // ── Text hierarchy — light on dark ───────────────────────────────────────
  ink: '#FFFFFF',                       // primary display text
  text: 'rgba(255,255,255,0.84)',       // body paragraphs
  muted: 'rgba(255,255,255,0.50)',      // secondary / supporting
  faint: 'rgba(255,255,255,0.28)',      // captions, hints, placeholders

  // ── Structural surfaces — glassmorphism on dark olive ────────────────────
  line: 'rgba(255,255,255,0.12)',
  surface: 'rgba(255,255,255,0.08)',
  surfaceAlt: 'rgba(255,255,255,0.05)',
  surfaceGlass: 'rgba(255,255,255,0.09)',
  surfaceWarm: 'rgba(255,255,255,0.06)',
  canvas: '#141508',                   // main screen background — dark olive-black

  // ── Agricultural domain ───────────────────────────────────────────────────
  earth: '#1E220E',
  earthMid: '#A3D94A',                 // = brand
  earthSoft: 'rgba(163,217,74,0.12)',
  harvest: '#E07B30',                  // amber orange — money, financial
  harvestSoft: 'rgba(224,123,48,0.18)',

  // ── Status ───────────────────────────────────────────────────────────────
  warm: 'rgba(224,123,48,0.18)',
  warmInk: '#F0A050',
  success: '#A3D94A',
  successSoft: 'rgba(163,217,74,0.15)',
  warning: '#E07B30',
  warningSoft: 'rgba(224,123,48,0.20)',
  danger: '#E05535',
  dangerSoft: 'rgba(224,85,53,0.20)',
  info: '#5BC4E8',
  infoSoft: 'rgba(91,196,232,0.15)',
  water: '#5BC4E8',
  waterSoft: 'rgba(91,196,232,0.15)',
  clay: '#C07840',
  claySoft: 'rgba(192,120,64,0.18)',

  // ── Deep / hero surfaces ─────────────────────────────────────────────────
  dark: '#0E1007',
  midnight: '#0D1007',
  midnightGlow: '#1A1E0D',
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
    shadowColor: '#000000',
    shadowOpacity: 0.35,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 5
  },
  lift: {
    shadowColor: '#000000',
    shadowOpacity: 0.55,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 16 },
    elevation: 10
  }
};

export const touch = {
  min: 44,
  comfortable: 52
} as const;
