export const colors = {
  // Brand
  brand: '#505DC3',
  brandDark: '#2E3561',
  brandSoft: '#EEE8F8',
  brandMist: '#F6F2FD',
  accent: '#9277D1',
  accentSoft: '#EAE4F9',

  // Text
  ink: '#1A1D35',
  text: '#32375A',
  muted: '#636889',
  faint: '#8F97B2',

  // Structure
  line: '#E0D8EE',
  surface: '#FFFFFF',
  surfaceAlt: '#F4EFF8',
  surfaceGlass: 'rgba(255,255,255,0.80)',
  surfaceWarm: '#FDFAF6',
  canvas: '#F5F0EA',   // warm sand — grounded, agricultural

  // Agricultural
  earth: '#1A3A2B',       // deep forest for crop/farm elements
  earthMid: '#2C6B4A',
  earthSoft: '#E5F2EA',
  harvest: '#AE5209',     // rich amber for money/financial
  harvestSoft: '#FEF0E3',

  // Status
  warm: '#FFF0D7',
  warmInk: '#8C5300',
  success: '#1B6E46',
  successSoft: '#E3F3EB',
  warning: '#C96C00',
  warningSoft: '#FEF3E2',
  danger: '#AD3324',
  dangerSoft: '#FDEAE7',
  info: '#2D6FBB',
  infoSoft: '#E5EFFC',
  water: '#2D6FBB',
  waterSoft: '#E5EFFC',
  clay: '#9C4F38',
  claySoft: '#F5E8E3',

  // Deep
  dark: '#171B34',
  midnight: '#0E1224',
  midnightGlow: '#1C2345',  // slightly lighter for layering in hero
} as const;

export const radius = {
  sm: 12,
  md: 16,
  lg: 22,
  xl: 28,
  pill: 999
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
  xxxl: 40
} as const;

/** Mobile chrome — keep screens, tab bar and FAB aligned. */
export const layout = {
  screenPadCompact: 12,
  /** Horizontal inset for phone content (narrower than tablet). */
  screenPad: 16,
  screenPadWide: 20,
  contentMaxWidth: 820,
  formMaxWidth: 560,
  compactWidth: 360,
  narrowWidth: 390,
  tabletWidth: 768,
  shortHeight: 700,
  /** Tab bar content row (icons + labels), excluding home-indicator inset. */
  tabBarContent: 52,
  tabBarIcon: 22,
  tabBarLabel: 10,
  /** Floating Ask control clearance above the tab bar. */
  fabClearance: 64,
  /** Extra scroll room under tab content when FAB is present. */
  scrollFabExtra: 72,
  /** Minimum scroll padding under tab screens without FAB. */
  scrollTabExtra: 24
} as const;

export const shadow = {
  card: {
    shadowColor: '#2E3561',
    shadowOpacity: 0.11,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 12 },
    elevation: 4
  },
  lift: {
    shadowColor: '#2E3561',
    shadowOpacity: 0.18,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 18 },
    elevation: 7
  }
};

export const touch = {
  min: 44,
  comfortable: 48
} as const;
