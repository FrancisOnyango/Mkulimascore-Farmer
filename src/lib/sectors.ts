// Sector metadata: color accent, icon, and curated Unsplash hero photo per value chain.
// Photo IDs are stable Unsplash CDN references — rendered with expo Image (network, cached).

export type SectorMeta = {
  color: string;
  bg: string;
  icon: string;
  imageUri: string;
};

const CDN = 'https://images.unsplash.com';
const OPT = '?auto=format&fit=crop&w=800&q=72';

function img(photoId: string): string {
  return `${CDN}/${photoId}${OPT}`;
}

export const SECTOR_META: Record<string, SectorMeta> = {
  'Maize':          { color: '#E8C842', bg: 'rgba(232,200,66,0.12)',  icon: 'leaf-outline',    imageUri: img('photo-1500382017468-9049fed747ef') },
  'Dairy':          { color: '#5BC4E8', bg: 'rgba(91,196,232,0.12)',  icon: 'water-outline',   imageUri: img('photo-1570042225831-d98fa7577f1e') },
  'Coffee':         { color: '#C09060', bg: 'rgba(192,144,96,0.12)',  icon: 'cafe-outline',    imageUri: img('photo-1447933601403-0c6688de566e') },
  'Tea':            { color: '#A3D94A', bg: 'rgba(163,217,74,0.12)',  icon: 'leaf-outline',    imageUri: img('photo-1558618666-fcd25c85cd64') },
  'Tomatoes':       { color: '#E85535', bg: 'rgba(232,85,53,0.12)',   icon: 'nutrition-outline', imageUri: img('photo-1592838064575-70ed626d3a0e') },
  'Avocado':        { color: '#6AAA30', bg: 'rgba(106,170,48,0.12)',  icon: 'leaf-outline',    imageUri: img('photo-1523049673857-eb18f1d7b578') },
  'Beans':          { color: '#A07840', bg: 'rgba(160,120,64,0.12)',  icon: 'leaf-outline',    imageUri: img('photo-1515543904379-3d757abe528c') },
  'Bananas':        { color: '#F0C040', bg: 'rgba(240,192,64,0.12)',  icon: 'leaf-outline',    imageUri: img('photo-1528825871115-3581a5387919') },
  'Poultry':        { color: '#E07B30', bg: 'rgba(224,123,48,0.12)',  icon: 'egg-outline',     imageUri: img('photo-1548550023-2bdb3c5beed7') },
  'Chicken':        { color: '#E07B30', bg: 'rgba(224,123,48,0.12)',  icon: 'egg-outline',     imageUri: img('photo-1548550023-2bdb3c5beed7') },
  'Wheat':          { color: '#D4A850', bg: 'rgba(212,168,80,0.12)',  icon: 'leaf-outline',    imageUri: img('photo-1467156946066-c4e5ef26b6e4') },
  'Rice':           { color: '#A3D94A', bg: 'rgba(163,217,74,0.12)',  icon: 'leaf-outline',    imageUri: img('photo-1536054974778-7a30e77b88a4') },
  'Sugarcane':      { color: '#78C850', bg: 'rgba(120,200,80,0.12)',  icon: 'leaf-outline',    imageUri: img('photo-1511996522680-a70e84bbbf9d') },
  'Horticulture':   { color: '#C060A0', bg: 'rgba(192,96,160,0.12)',  icon: 'flower-outline',  imageUri: img('photo-1416879595882-3373a0480b5b') },
  'Cassava':        { color: '#C8A060', bg: 'rgba(200,160,96,0.12)',  icon: 'leaf-outline',    imageUri: img('photo-1543257580-7269da773bf5') },
  'Pigs':           { color: '#E0A0A0', bg: 'rgba(224,160,160,0.12)', icon: 'paw-outline',     imageUri: img('photo-1548767797-d8c844163c4a') },
  'Goats & sheep':  { color: '#D0C090', bg: 'rgba(208,192,144,0.12)', icon: 'paw-outline',     imageUri: img('photo-1516467508483-a7212febe31a') },
  'Goats':          { color: '#D0C090', bg: 'rgba(208,192,144,0.12)', icon: 'paw-outline',     imageUri: img('photo-1516467508483-a7212febe31a') },
  'Beef':           { color: '#B06040', bg: 'rgba(176,96,64,0.12)',   icon: 'paw-outline',     imageUri: img('photo-1546445317-29f4545e9d53') },
  'Livestock':      { color: '#B08040', bg: 'rgba(176,128,64,0.12)',  icon: 'paw-outline',     imageUri: img('photo-1546445317-29f4545e9d53') },
  'Camels':         { color: '#D09050', bg: 'rgba(208,144,80,0.12)',  icon: 'paw-outline',     imageUri: img('photo-1500595046743-cd271d694d30') },
  'Rabbits':        { color: '#D0C0A0', bg: 'rgba(208,192,160,0.12)', icon: 'paw-outline',     imageUri: img('photo-1585110396000-c9ffd4e4b308') },
  'Beekeeping':     { color: '#F0C030', bg: 'rgba(240,192,48,0.12)',  icon: 'earth-outline',   imageUri: img('photo-1587049352851-8d4e89133924') },
  'Fish':           { color: '#40A0C0', bg: 'rgba(64,160,192,0.12)',  icon: 'water-outline',   imageUri: img('photo-1559827291-72304a2f5d35') },
  'Sunflower':      { color: '#F0C030', bg: 'rgba(240,192,48,0.12)',  icon: 'sunny-outline',   imageUri: img('photo-1416339134316-0e91dc9ded92') },
  'Sorghum':        { color: '#D4883A', bg: 'rgba(212,136,58,0.12)',  icon: 'leaf-outline',    imageUri: img('photo-1500382017468-9049fed747ef') },
  'Pyrethrum':      { color: '#FFFFFF', bg: 'rgba(255,255,255,0.08)', icon: 'flower-outline',  imageUri: img('photo-1416879595882-3373a0480b5b') },
  'Macadamia':      { color: '#A07840', bg: 'rgba(160,120,64,0.12)',  icon: 'leaf-outline',    imageUri: img('photo-1523049673857-eb18f1d7b578') },
  'Mango':          { color: '#F07830', bg: 'rgba(240,120,48,0.12)',  icon: 'leaf-outline',    imageUri: img('photo-1528825871115-3581a5387919') },
};

const DEFAULT_META: SectorMeta = {
  color: '#A3D94A',
  bg: 'rgba(163,217,74,0.10)',
  icon: 'leaf-outline',
  imageUri: img('photo-1500595046743-cd271d694d30'),
};

export function getSectorMeta(sector: string): SectorMeta {
  if (!sector) return DEFAULT_META;
  if (SECTOR_META[sector]) return SECTOR_META[sector];
  // Fuzzy match — covers "Smallholder Dairy", "Mixed Dairy-Beef", etc.
  const lc = sector.toLowerCase();
  const key = Object.keys(SECTOR_META).find(
    (k) => lc.includes(k.toLowerCase()) || k.toLowerCase().includes(lc)
  );
  return (key !== undefined ? SECTOR_META[key] : undefined) ?? DEFAULT_META;
}
