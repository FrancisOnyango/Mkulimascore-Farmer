/**
 * Client-side extraction engine for Ask Mkulima.
 * Runs a lightweight regex pass on the farmer's own message text — no network call.
 * Detects planting, harvest, sale, production, and cost events with dates and amounts.
 * The backend evidence_extractor.py handles pest/disease/symptom detection; this
 * engine fills the action-event gap the backend misses when the AI answer is advice-only.
 */
import type { ExtractedEvidence } from '@/domain/types';

const AMOUNT_RE = /(?:KSh?|KES|sh(?:illings?)?)\s*([\d,]+(?:\.\d+)?)|(\d{3,}(?:,\d{3})*(?:\.\d+)?)\s*(?:shillings?|KSh?|KES)/i;
const QUANTITY_RE = /\b(\d+(?:[.,]\d+)?)\s*(kg|kgs?|kilogram|bags?|litres?|liters?|crates?|bundles?|acres?|ha|tons?|tonnes?|units?)\b/i;

const CROP_PATTERNS: Array<[RegExp, string]> = [
  [/\b(maize|corn)\b/i, 'Maize'],
  [/\bbeans?\b/i, 'Beans'],
  [/\bcoffee\b/i, 'Coffee'],
  [/\btea\b/i, 'Tea'],
  [/\bpotatoes?\b/i, 'Potato'],
  [/\btomatoes?\b/i, 'Tomato'],
  [/\bavocados?\b/i, 'Avocado'],
  [/\b(dairy|milk|cows?)\b/i, 'Dairy'],
  [/\b(chickens?|poultry)\b/i, 'Poultry'],
  [/\bsorghum\b/i, 'Sorghum'],
  [/\bmango\b/i, 'Mango'],
  [/\bwheat\b/i, 'Wheat'],
  [/\b(kale|sukuma)\b/i, 'Kale'],
  [/\bcabbage\b/i, 'Cabbage'],
  [/\bsunflower\b/i, 'Sunflower'],
  [/\bcassava\b/i, 'Cassava'],
  [/\brice\b/i, 'Rice'],
];

type DateFn = (m: RegExpMatchArray) => string;
const DATE_PATTERNS: Array<[RegExp, DateFn]> = [
  [/\btoday\b/i, () => new Date().toISOString()],
  [/\byesterday\b/i, () => { const d = new Date(); d.setDate(d.getDate() - 1); return d.toISOString(); }],
  [/\blast\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i, (m) => {
    const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    const target = days.indexOf((m[1] ?? '').toLowerCase());
    if (target === -1) return new Date().toISOString();
    const now = new Date();
    const diff = ((now.getDay() - target + 7) % 7) || 7;
    now.setDate(now.getDate() - diff);
    return now.toISOString();
  }],
  [/\blast\s+week\b/i, () => { const d = new Date(); d.setDate(d.getDate() - 7); return d.toISOString(); }],
  [/\bthis\s+(morning|week)\b/i, () => new Date().toISOString()],
];

const PLANTING_RE = /\b(planted?|sowed?|seeded?|nikapanda|niliweka\s+mbegu)\b/i;
const HARVEST_RE = /\b(harvest(?:ed)?|nilivuna|picked\b|collected\b|reaped)\b/i;
const SALE_RE = /\b(sold|niuza|received\s+(?:KSh?|payment)|got\s+paid|fetched)\b/i;
const PRODUCTION_RE = /\b(produced?|collected|milked?|litres?\s+(?:today|this)|yields?|eggs?\s+(?:today|this))\b/i;
const COST_RE = /\b(spent|paid\s+(?:KSh?|KES)|\bbought\b|purchased|input\s+cost)\b/i;

function extractAmount(text: string): { amount: string; currency: string } | null {
  const m = AMOUNT_RE.exec(text);
  if (!m) return null;
  const raw = (m[1] ?? m[2] ?? '').replace(/,/g, '');
  if (!raw) return null;
  return { amount: raw, currency: 'KES' };
}

function extractQuantity(text: string): { quantity: string; unit: string } | null {
  const m = QUANTITY_RE.exec(text);
  if (!m || !m[1] || !m[2]) return null;
  return { quantity: m[1], unit: m[2].toLowerCase().replace(/s$/, '') };
}

function extractCrop(text: string): string | null {
  for (const [re, label] of CROP_PATTERNS) {
    if (re.test(text)) return label;
  }
  return null;
}

function extractDate(text: string): string | null {
  for (const [re, fn] of DATE_PATTERNS) {
    const m = text.match(re);
    if (m) return fn(m);
  }
  return null;
}

export function extractFromFarmerMessage(text: string): ExtractedEvidence | null {
  if (!text || text.trim().length < 5) return null;

  const isPlanting = PLANTING_RE.test(text);
  const isHarvest = HARVEST_RE.test(text);
  const isSale = SALE_RE.test(text);
  const isProduction = !isHarvest && !isSale && PRODUCTION_RE.test(text);
  const isCost = COST_RE.test(text);

  if (!isPlanting && !isHarvest && !isSale && !isProduction && !isCost) return null;

  const crop = extractCrop(text);
  const qty = extractQuantity(text);
  const amt = extractAmount(text);
  const date = extractDate(text);

  if (isPlanting) {
    if (!crop) return null;
    const ev: ExtractedEvidence = {
      category: 'planting',
      crop,
      suggestedTitle: `${crop} planting`,
      suggestedDescription: 'Planting noted from your message.',
      confidence: 'medium',
    };
    if (date) ev.date = date;
    if (qty) { ev.quantity = qty.quantity; ev.unit = qty.unit; }
    return ev;
  }

  if (isHarvest) {
    const ev: ExtractedEvidence = {
      category: 'harvest',
      crop: crop ?? undefined,
      suggestedTitle: crop ? `${crop} harvest` : 'Harvest',
      suggestedDescription: 'Harvest noted from your message.',
      confidence: crop && qty ? 'high' : 'medium',
    };
    if (date) ev.date = date;
    if (qty) { ev.quantity = qty.quantity; ev.unit = qty.unit; }
    return ev;
  }

  if (isSale) {
    if (!amt) return null;
    const ev: ExtractedEvidence = {
      category: 'sale',
      crop: crop ?? undefined,
      amount: amt.amount,
      amountCurrency: amt.currency,
      suggestedTitle: crop ? `${crop} sale` : 'Farm sale',
      suggestedDescription: `Sale of ${crop ?? 'produce'} for ${amt.currency} ${Number(amt.amount).toLocaleString()}.`,
      confidence: 'high',
    };
    if (date) ev.date = date;
    if (qty) { ev.quantity = qty.quantity; ev.unit = qty.unit; }
    return ev;
  }

  if (isCost) {
    if (!amt) return null;
    const ev: ExtractedEvidence = {
      category: 'cost',
      crop: crop ?? undefined,
      amount: amt.amount,
      amountCurrency: amt.currency,
      suggestedTitle: crop ? `${crop} input cost` : 'Farm cost',
      suggestedDescription: `Cost${crop ? ` for ${crop}` : ''} — ${amt.currency} ${Number(amt.amount).toLocaleString()}.`,
      confidence: 'high',
    };
    if (date) ev.date = date;
    return ev;
  }

  if (isProduction) {
    if (!crop && !qty) return null;
    const ev: ExtractedEvidence = {
      category: 'production',
      crop: crop ?? undefined,
      suggestedTitle: crop ? `${crop} production` : 'Production record',
      suggestedDescription: 'Production noted from your message.',
      confidence: crop && qty ? 'high' : 'medium',
    };
    if (date) ev.date = date;
    if (qty) { ev.quantity = qty.quantity; ev.unit = qty.unit; }
    return ev;
  }

  return null;
}
