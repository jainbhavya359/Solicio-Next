export interface GstStateOption {
  code: string;
  name: string;
}

/** Official GST State / UT 2-digit codes (including 96 Foreign Country & 97 Other Territory). */
export const GST_STATES: readonly GstStateOption[] = [
  { code: "01", name: "Jammu and Kashmir" },
  { code: "02", name: "Himachal Pradesh" },
  { code: "03", name: "Punjab" },
  { code: "04", name: "Chandigarh" },
  { code: "05", name: "Uttarakhand" },
  { code: "06", name: "Haryana" },
  { code: "07", name: "Delhi" },
  { code: "08", name: "Rajasthan" },
  { code: "09", name: "Uttar Pradesh" },
  { code: "10", name: "Bihar" },
  { code: "11", name: "Sikkim" },
  { code: "12", name: "Arunachal Pradesh" },
  { code: "13", name: "Nagaland" },
  { code: "14", name: "Manipur" },
  { code: "15", name: "Mizoram" },
  { code: "16", name: "Tripura" },
  { code: "17", name: "Meghalaya" },
  { code: "18", name: "Assam" },
  { code: "19", name: "West Bengal" },
  { code: "20", name: "Jharkhand" },
  { code: "21", name: "Odisha" },
  { code: "22", name: "Chhattisgarh" },
  { code: "23", name: "Madhya Pradesh" },
  { code: "24", name: "Gujarat" },
  { code: "26", name: "Dadra and Nagar Haveli and Daman and Diu" },
  { code: "27", name: "Maharashtra" },
  { code: "28", name: "Andhra Pradesh (Old)" },
  { code: "29", name: "Karnataka" },
  { code: "30", name: "Goa" },
  { code: "31", name: "Lakshadweep" },
  { code: "32", name: "Kerala" },
  { code: "33", name: "Tamil Nadu" },
  { code: "34", name: "Puducherry" },
  { code: "35", name: "Andaman and Nicobar Islands" },
  { code: "36", name: "Telangana" },
  { code: "37", name: "Andhra Pradesh" },
  { code: "38", name: "Ladakh" },
  { code: "96", name: "Other Country (Export)" },
  { code: "97", name: "Other Territory" },
];

const STATE_BY_CODE = new Map(GST_STATES.map((s) => [s.code, s]));

const STATE_ALIAS_MAP: Record<string, string> = {
  "jammu & kashmir": "01",
  "j&k": "01",
  "himachal": "02",
  "uk": "05",
  "uttaranchal": "05",
  "nct of delhi": "07",
  "new delhi": "07",
  "up": "09",
  "wb": "19",
  "orissa": "21",
  "mp": "23",
  "daman and diu": "26",
  "dadra and nagar haveli": "26",
  "mh": "27",
  "ka": "29",
  "tn": "33",
  "pondicherry": "34",
  "ts": "36",
  "ap": "37",
  "andhra pradesh": "37",
  "export": "96",
  "foreign country": "96",
};

export function resolveStateByCode(code?: string | null): GstStateOption | null {
  if (!code) return null;
  const padded = String(code).trim().padStart(2, "0");
  return STATE_BY_CODE.get(padded) ?? null;
}

export function resolveStateByName(name?: string | null): GstStateOption | null {
  if (!name) return null;
  const normalized = name.trim().toLowerCase();
  if (!normalized) return null;

  const exact = GST_STATES.find((s) => s.name.toLowerCase() === normalized);
  if (exact) return exact;

  const aliasCode = STATE_ALIAS_MAP[normalized];
  if (aliasCode) return STATE_BY_CODE.get(aliasCode) ?? null;

  // Handle inputs like "27 - Maharashtra" or "27-Maharashtra"
  const prefixMatch = normalized.match(/^(\d{2})\b/);
  if (prefixMatch) {
    return STATE_BY_CODE.get(prefixMatch[1]) ?? null;
  }

  return null;
}

export function resolveStateFromGSTIN(gstin?: string | null): GstStateOption | null {
  if (!gstin) return null;
  const clean = gstin.trim().toUpperCase();
  if (clean.length < 2) return null;
  return resolveStateByCode(clean.slice(0, 2));
}

/**
 * Resolves a 2-digit GST state code using priority:
 * 1) explicit `stateCode`  2) first 2 digits of `gstin`  3) free-text `stateName`
 */
export function resolveStateCode({
  stateCode,
  gstin,
  stateName,
}: {
  stateCode?: string | null;
  gstin?: string | null;
  stateName?: string | null;
}): string | null {
  const byCode = resolveStateByCode(stateCode);
  if (byCode) return byCode.code;

  const byGstin = resolveStateFromGSTIN(gstin);
  if (byGstin) return byGstin.code;

  const byName = resolveStateByName(stateName);
  if (byName) return byName.code;

  return null;
}

/** Official NIC e-Invoice Unit Quantity Codes (UQC). */
export const UQC_CODES: readonly { code: string; label: string }[] = [
  { code: "PCS", label: "PCS — Pieces" },
  { code: "NOS", label: "NOS — Numbers" },
  { code: "KGS", label: "KGS — Kilograms" },
  { code: "GMS", label: "GMS — Grams" },
  { code: "QTL", label: "QTL — Quintal" },
  { code: "TON", label: "TON — Metric Ton" },
  { code: "LTR", label: "LTR — Litres" },
  { code: "MLT", label: "MLT — Millilitres" },
  { code: "MTR", label: "MTR — Metres" },
  { code: "CMS", label: "CMS — Centimetres" },
  { code: "SQM", label: "SQM — Square Metres" },
  { code: "SQF", label: "SQF — Square Feet" },
  { code: "BOX", label: "BOX — Box" },
  { code: "PAC", label: "PAC — Packs" },
  { code: "BAG", label: "BAG — Bags" },
  { code: "BTL", label: "BTL — Bottles" },
  { code: "CAN", label: "CAN — Cans" },
  { code: "SET", label: "SET — Sets" },
  { code: "PRS", label: "PRS — Pairs" },
  { code: "DOZ", label: "DOZ — Dozens" },
  { code: "ROL", label: "ROL — Rolls" },
  { code: "BUN", label: "BUN — Bunches" },
  { code: "TBS", label: "TBS — Tablets" },
  { code: "OTH", label: "OTH — Others" },
];

const UNIT_TO_UQC: Record<string, string> = {
  pc: "PCS",
  pcs: "PCS",
  piece: "PCS",
  pieces: "PCS",
  no: "NOS",
  nos: "NOS",
  number: "NOS",
  numbers: "NOS",
  unit: "NOS",
  units: "NOS",
  kg: "KGS",
  kgs: "KGS",
  kilogram: "KGS",
  kilograms: "KGS",
  g: "GMS",
  gm: "GMS",
  gms: "GMS",
  gram: "GMS",
  grams: "GMS",
  qtl: "QTL",
  quintal: "QTL",
  ton: "TON",
  tonne: "TON",
  l: "LTR",
  ltr: "LTR",
  litre: "LTR",
  liter: "LTR",
  litres: "LTR",
  liters: "LTR",
  ml: "MLT",
  mlt: "MLT",
  m: "MTR",
  mtr: "MTR",
  meter: "MTR",
  metre: "MTR",
  cm: "CMS",
  cms: "CMS",
  sqm: "SQM",
  sqf: "SQF",
  sqft: "SQF",
  box: "BOX",
  boxes: "BOX",
  pack: "PAC",
  packet: "PAC",
  packs: "PAC",
  pac: "PAC",
  bag: "BAG",
  bags: "BAG",
  bottle: "BTL",
  bottles: "BTL",
  btl: "BTL",
  can: "CAN",
  set: "SET",
  sets: "SET",
  pair: "PRS",
  pairs: "PRS",
  prs: "PRS",
  dozen: "DOZ",
  doz: "DOZ",
  roll: "ROL",
  rol: "ROL",
  bunch: "BUN",
  bun: "BUN",
  tablet: "TBS",
  tab: "TBS",
  tbs: "TBS",
};

export function normalizeUQC(unit?: string | null): string {
  if (!unit) return "OTH";
  const clean = unit.trim().toLowerCase();
  if (UNIT_TO_UQC[clean]) return UNIT_TO_UQC[clean];
  const upper = clean.toUpperCase();
  if (UQC_CODES.some((u) => u.code === upper)) return upper;
  return "OTH";
}

export const SUPPLY_TYPES = [
  { value: "B2B", label: "B2B — Registered buyer" },
  { value: "B2C", label: "B2C — Unregistered / consumer" },
  { value: "SEZWP", label: "SEZWP — SEZ with payment" },
  { value: "SEZWOP", label: "SEZWOP — SEZ without payment" },
  { value: "EXPWP", label: "EXPWP — Export with payment" },
  { value: "EXPWOP", label: "EXPWOP — Export without payment" },
] as const;

export type SupplyType = (typeof SUPPLY_TYPES)[number]["value"];

export const GST_RATES = [
  { label: "0% (Exempt / Nil)", value: 0 },
  { label: "5%", value: 5 },
  { label: "12%", value: 12 },
  { label: "18%", value: 18 },
  { label: "28%", value: 28 },
] as const;

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const GSTIN_CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** Validates Indian GSTIN format (15 chars) and checksum digit. */
export function isValidGSTIN(gstin?: string | null): boolean {
  if (!gstin) return false;
  const clean = gstin.trim().toUpperCase();
  if (!GSTIN_REGEX.test(clean)) return false;

  // Allow valid state code check
  if (!STATE_BY_CODE.has(clean.slice(0, 2))) return false;

  // Mod-36 checksum verification
  let factor = 2;
  let sum = 0;
  for (let i = 13; i >= 0; i--) {
    const codePoint = GSTIN_CHARS.indexOf(clean[i]);
    if (codePoint < 0) return false;
    let addend = factor * codePoint;
    factor = factor === 2 ? 1 : 2;
    addend = Math.floor(addend / 36) + (addend % 36);
    sum += addend;
  }
  const checkCodePoint = (36 - (sum % 36)) % 36;
  return clean[14] === GSTIN_CHARS[checkCodePoint];
}

export function isValidPincode(pin?: string | null): boolean {
  if (!pin) return false;
  return /^[1-9][0-9]{5}$/.test(pin.trim());
}

export function isValidHSN(code?: string | null): boolean {
  if (!code) return false;
  return /^([0-9]{4}|[0-9]{6}|[0-9]{8})$/.test(code.trim());
}

const ONES = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
  "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
  "Seventeen", "Eighteen", "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function twoDigitsToWords(n: number): string {
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return `${TENS[t]}${o ? ` ${ONES[o]}` : ""}`;
}

function threeDigitsToWords(n: number): string {
  const h = Math.floor(n / 100);
  const rem = n % 100;
  if (h === 0) return twoDigitsToWords(rem);
  return `${ONES[h]} Hundred${rem ? ` ${twoDigitsToWords(rem)}` : ""}`;
}

function integerToIndianWords(num: number): string {
  if (num === 0) return "Zero";
  let n = Math.floor(Math.abs(num));
  const parts: string[] = [];

  const crore = Math.floor(n / 10_000_000);
  if (crore > 0) {
    parts.push(`${integerToIndianWords(crore)} Crore`);
    n %= 10_000_000;
  }
  const lakh = Math.floor(n / 100_000);
  if (lakh > 0) {
    parts.push(`${twoDigitsToWords(lakh)} Lakh`);
    n %= 100_000;
  }
  const thousand = Math.floor(n / 1000);
  if (thousand > 0) {
    parts.push(`${twoDigitsToWords(thousand)} Thousand`);
    n %= 1000;
  }
  if (n > 0) {
    parts.push(threeDigitsToWords(n));
  }
  return parts.join(" ").trim();
}

/** Converts INR amount into Rule-46 invoice wording (Indian numbering system). */
export function numberToIndianWords(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  const totalPaise = Math.round(safe * 100);
  const rupees = Math.floor(totalPaise / 100);
  const paise = totalPaise % 100;

  if (paise === 0) {
    return `INR ${integerToIndianWords(rupees)} Only`;
  }
  return `INR ${integerToIndianWords(rupees)} and ${twoDigitsToWords(paise)} Paise Only`;
}
