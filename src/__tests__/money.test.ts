import { describe, expect, it } from "vitest";
import {
  addMoney,
  fromMinorUnits,
  mulMoney,
  roundMoney,
  subMoney,
  sumMoney,
  toMinorUnits,
} from "@/src/utils/money";

describe("money utilities", () => {
  it("avoids binary floating-point drift on 0.1 + 0.2", () => {
    expect(addMoney(0.1, 0.2)).toBe(0.3);
  });

  it("subtracts accurately without precision drift", () => {
    expect(subMoney(100.1, 99.9)).toBe(0.2);
  });

  it("multiplies quantity by unit rate cleanly", () => {
    expect(mulMoney(3, 19.99)).toBe(59.97);
    expect(mulMoney(1.5, 33.333)).toBe(50);
  });

  it("rounds negative values consistently", () => {
    expect(roundMoney(-12.345)).toBe(-12.34);
    expect(roundMoney(-12.346)).toBe(-12.35);
  });

  it("sums arrays of currency values in minor units", () => {
    expect(sumMoney([0.1, 0.2, 0.3, 19.99, -0.59])).toBe(20);
  });

  it("converts minor units deterministically", () => {
    expect(toMinorUnits(123.45)).toBe(12345);
    expect(fromMinorUnits(12345)).toBe(123.45);
  });

  it("throws on non-finite inputs", () => {
    expect(() => roundMoney(Number.POSITIVE_INFINITY)).toThrow();
    expect(() => roundMoney(Number.NaN)).toThrow();
    expect(() => mulMoney(Number.NaN, 10)).toThrow();
  });
});
