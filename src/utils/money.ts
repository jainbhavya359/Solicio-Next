/**
 * Deterministic monetary arithmetic helpers using integer minor units (e.g., paise)
 * to avoid IEEE 754 binary floating-point drift in financial totals.
 */

const DEFAULT_DECIMALS = 2;

export function toMinorUnits(amount: number, decimals = DEFAULT_DECIMALS): number {
  if (!Number.isFinite(amount)) {
    throw new Error(`Invalid monetary amount: ${amount}`);
  }
  const factor = Math.pow(10, decimals);
  return Math.round((amount + Number.EPSILON) * factor);
}

export function fromMinorUnits(minor: number, decimals = DEFAULT_DECIMALS): number {
  if (!Number.isFinite(minor)) {
    throw new Error(`Invalid minor unit value: ${minor}`);
  }
  const factor = Math.pow(10, decimals);
  return Math.round(minor) / factor;
}

export function roundMoney(amount: number, decimals = DEFAULT_DECIMALS): number {
  return fromMinorUnits(toMinorUnits(amount, decimals), decimals);
}

export function addMoney(a: number, b: number, decimals = DEFAULT_DECIMALS): number {
  return fromMinorUnits(toMinorUnits(a, decimals) + toMinorUnits(b, decimals), decimals);
}

export function subMoney(a: number, b: number, decimals = DEFAULT_DECIMALS): number {
  return fromMinorUnits(toMinorUnits(a, decimals) - toMinorUnits(b, decimals), decimals);
}

export function mulMoney(
  quantity: number,
  unitRate: number,
  decimals = DEFAULT_DECIMALS
): number {
  if (!Number.isFinite(quantity) || !Number.isFinite(unitRate)) {
    throw new Error("Invalid quantity or rate for monetary multiplication");
  }
  const factor = Math.pow(10, decimals);
  return Math.round((quantity * unitRate + Number.EPSILON) * factor) / factor;
}

export function sumMoney(values: number[], decimals = DEFAULT_DECIMALS): number {
  let totalMinor = 0;
  for (const v of values) {
    totalMinor += toMinorUnits(v, decimals);
  }
  return fromMinorUnits(totalMinor, decimals);
}
