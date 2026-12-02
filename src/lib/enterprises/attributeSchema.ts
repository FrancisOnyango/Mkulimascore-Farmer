/**
 * Value chain attribute schemas.
 *
 * Per-sector typed field definitions that drive the EnterpriseAttributeForm.
 * Values are stored as strings in Enterprise.attributes; components coerce
 * on display (number fields: parseFloat, boolean fields: '1' / '0').
 *
 * Design rule: max 5–6 fields per sector — only what a farmer knows without
 * research and what partner institutions actually use for assessment.
 */

export type AttributeFieldType = 'text' | 'number' | 'select' | 'date' | 'boolean';

export type AttributeField = {
  key: string;
  label: string;
  type: AttributeFieldType;
  hint?: string;
  unit?: string;
  options?: string[];        // required when type === 'select'
  placeholder?: string;
};

const DAIRY: AttributeField[] = [
  { key: 'herd_size', label: 'Total cattle', type: 'number', unit: 'head', placeholder: '8', hint: 'All cattle, including those not in milk.' },
  { key: 'lactating_count', label: 'Lactating now', type: 'number', unit: 'head', placeholder: '5' },
  { key: 'breed', label: 'Main breed', type: 'select', options: ['Friesian', 'Ayrshire', 'Sahiwal', 'Crossbreed', 'Local'] },
  { key: 'feeding_system', label: 'Feeding system', type: 'select', options: ['Zero-grazing', 'Semi-zero grazing', 'Open grazing'] },
  { key: 'milking_sessions', label: 'Milking sessions', type: 'select', options: ['Once daily', 'Twice daily'] },
];

const MAIZE: AttributeField[] = [
  { key: 'area_planted_acres', label: 'Area planted', type: 'number', unit: 'acres', placeholder: '2' },
  { key: 'seed_variety', label: 'Seed variety', type: 'text', placeholder: 'H614D, DK8031, DUMA43…', hint: 'Name on the seed bag.' },
  { key: 'planting_date', label: 'Planting date', type: 'date', hint: 'YYYY-MM-DD' },
  { key: 'expected_harvest_date', label: 'Expected harvest', type: 'date', hint: 'YYYY-MM-DD' },
  { key: 'fertilizer_used', label: 'Applied fertilizer', type: 'boolean', hint: 'This season.' },
];

const BEANS: AttributeField[] = [
  { key: 'area_planted_acres', label: 'Area planted', type: 'number', unit: 'acres', placeholder: '0.5' },
  { key: 'variety', label: 'Variety', type: 'text', placeholder: 'Rose coco, Mwitemania, Wairimu…' },
  { key: 'planting_date', label: 'Planting date', type: 'date', hint: 'YYYY-MM-DD' },
  { key: 'expected_harvest_date', label: 'Expected harvest', type: 'date', hint: 'YYYY-MM-DD' },
];

const LEGUMES = BEANS; // Green grams, Cowpeas, Pigeon peas, Groundnuts, Soybean

const TEA: AttributeField[] = [
  { key: 'tree_count', label: 'Tea bushes', type: 'number', unit: 'bushes', placeholder: '1200' },
  { key: 'plucking_round', label: 'Plucking round', type: 'select', options: ['Weekly', 'Every 10 days', 'Twice weekly', 'On demand'] },
  { key: 'factory', label: 'Factory / buying centre', type: 'text', placeholder: 'KTDA factory name', hint: 'Where you deliver your leaf.' },
];

const COFFEE: AttributeField[] = [
  { key: 'tree_count', label: 'Coffee trees', type: 'number', unit: 'trees', placeholder: '500' },
  { key: 'variety', label: 'Variety', type: 'select', options: ['SL28', 'SL34', 'Ruiru 11', 'Batian', 'Mixed'] },
  { key: 'processing', label: 'Processing', type: 'select', options: ['Wet mill (washed)', 'Dry natural', 'Honey process'] },
];

const TOMATO: AttributeField[] = [
  { key: 'area_planted_acres', label: 'Area planted', type: 'number', unit: 'acres', placeholder: '0.5' },
  { key: 'production_system', label: 'Production system', type: 'select', options: ['Open field', 'Greenhouse', 'Both'] },
  { key: 'irrigated', label: 'Uses irrigation', type: 'boolean' },
  { key: 'variety', label: 'Variety', type: 'text', placeholder: 'Cal J, Rambo, Anna F1…' },
];

const POTATO: AttributeField[] = [
  { key: 'area_planted_acres', label: 'Area planted', type: 'number', unit: 'acres', placeholder: '1' },
  { key: 'variety', label: 'Variety', type: 'text', placeholder: 'Shangi, Markies, Dutch Robijn, Kenya Mpya…' },
  { key: 'planting_date', label: 'Planting date', type: 'date', hint: 'YYYY-MM-DD' },
  { key: 'expected_harvest_date', label: 'Expected harvest', type: 'date', hint: 'YYYY-MM-DD' },
];

const CEREAL: AttributeField[] = [
  // Rice, Wheat, Sorghum, Millet
  { key: 'area_planted_acres', label: 'Area planted', type: 'number', unit: 'acres', placeholder: '2' },
  { key: 'seed_variety', label: 'Seed variety', type: 'text', placeholder: 'Variety name' },
  { key: 'planting_date', label: 'Planting date', type: 'date', hint: 'YYYY-MM-DD' },
  { key: 'expected_harvest_date', label: 'Expected harvest', type: 'date', hint: 'YYYY-MM-DD' },
];

const POULTRY: AttributeField[] = [
  { key: 'flock_size', label: 'Flock size', type: 'number', unit: 'birds', placeholder: '100' },
  { key: 'flock_type', label: 'Flock type', type: 'select', options: ['Layers', 'Broilers', 'Indigenous (Kienyeji)', 'Mixed'] },
  { key: 'housing_system', label: 'Housing', type: 'select', options: ['Deep litter', 'Battery cage', 'Free range'] },
  { key: 'feed_source', label: 'Feed source', type: 'select', options: ['Commercial feed', 'Own mixing', 'Mixed'] },
];

const LIVESTOCK: AttributeField[] = [
  { key: 'herd_size', label: 'Herd / flock size', type: 'number', unit: 'animals', placeholder: '20' },
  { key: 'breed', label: 'Breed or type', type: 'text', placeholder: 'Boer, Galla, Ankole, Somali…' },
  { key: 'main_product', label: 'Main product', type: 'select', options: ['Meat / beef', 'Breeding stock', 'Milk', 'Both'] },
];

const AVOCADO: AttributeField[] = [
  { key: 'tree_count', label: 'Avocado trees', type: 'number', unit: 'trees', placeholder: '200' },
  { key: 'variety', label: 'Variety', type: 'select', options: ['Hass', 'Fuerte', 'Pinkerton', 'Mixed'] },
  { key: 'irrigated', label: 'Uses irrigation', type: 'boolean' },
];

const BANANA: AttributeField[] = [
  { key: 'area_planted_acres', label: 'Area planted', type: 'number', unit: 'acres', placeholder: '0.5' },
  { key: 'variety', label: 'Variety', type: 'select', options: ['Cavendish / Williams', 'Kisumu II', 'Uganda Green (Matoke)', 'Mixed'] },
  { key: 'irrigated', label: 'Uses irrigation', type: 'boolean' },
];

const MANGO: AttributeField[] = [
  { key: 'tree_count', label: 'Mango trees', type: 'number', unit: 'trees', placeholder: '50' },
  { key: 'variety', label: 'Variety', type: 'select', options: ['Apple', 'Kent', 'Tommy Atkins', 'Ngowe', 'Mixed'] },
  { key: 'irrigated', label: 'Uses irrigation', type: 'boolean' },
];

const SUGARCANE: AttributeField[] = [
  { key: 'area_planted_acres', label: 'Area planted', type: 'number', unit: 'acres', placeholder: '3' },
  { key: 'ratoons', label: 'Ratoon number', type: 'number', unit: '', placeholder: '1', hint: 'How many harvests from the current planting.' },
  { key: 'planting_date', label: 'Planting / last harvest date', type: 'date', hint: 'YYYY-MM-DD' },
];

const AQUACULTURE: AttributeField[] = [
  { key: 'pond_count', label: 'Ponds / tanks', type: 'number', unit: '', placeholder: '2' },
  { key: 'species', label: 'Fish species', type: 'select', options: ['Tilapia', 'Catfish', 'Rainbow trout', 'Other'] },
  { key: 'stocking_density', label: 'Fish per pond (approx.)', type: 'number', unit: 'fish', placeholder: '500' },
];

const BEEKEEPING: AttributeField[] = [
  { key: 'hive_count', label: 'Hive count', type: 'number', unit: 'hives', placeholder: '10' },
  { key: 'hive_type', label: 'Hive type', type: 'select', options: ['Log hive', 'Langstroth', 'Kenya top-bar (KTB)', 'Mixed'] },
];

const GENERIC_CROP: AttributeField[] = [
  { key: 'area_planted_acres', label: 'Area planted', type: 'number', unit: 'acres', placeholder: '1' },
  { key: 'planting_date', label: 'Planting date', type: 'date', hint: 'YYYY-MM-DD' },
  { key: 'expected_harvest_date', label: 'Expected harvest', type: 'date', hint: 'YYYY-MM-DD' },
];

export function getAttributeSchema(sector: string): AttributeField[] {
  switch (sector) {
    case 'Dairy': return DAIRY;
    case 'Maize': return MAIZE;
    case 'Beans': return BEANS;
    case 'Green grams':
    case 'Cowpeas':
    case 'Pigeon peas':
    case 'Groundnuts':
    case 'Soybean': return LEGUMES;
    case 'Tea': return TEA;
    case 'Coffee': return COFFEE;
    case 'Tomato': return TOMATO;
    case 'Irish potatoes': return POTATO;
    case 'Wheat':
    case 'Rice':
    case 'Sorghum':
    case 'Millet': return CEREAL;
    case 'Poultry': return POULTRY;
    case 'Beef':
    case 'Goats & sheep':
    case 'Livestock':
    case 'Pigs':
    case 'Camels': return LIVESTOCK;
    case 'Avocado': return AVOCADO;
    case 'Banana': return BANANA;
    case 'Mango': return MANGO;
    case 'Sugarcane': return SUGARCANE;
    case 'Aquaculture': return AQUACULTURE;
    case 'Beekeeping': return BEEKEEPING;
    case 'Sweet potatoes':
    case 'Cassava':
    case 'Onion':
    case 'Kale':
    case 'Cabbage':
    case 'French beans':
    case 'Capsicum':
    case 'Watermelon': return GENERIC_CROP;
    default: return GENERIC_CROP;
  }
}
