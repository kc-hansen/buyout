import { describe, expect, it } from 'vitest';
import { ceilTo100, majorityBonus, minorityBonus, sharePrice, tycoonBonuses } from '@buyout/engine';

describe('share prices (R8.1)', () => {
  it('prices tier 1 by size bracket', () => {
    expect(sharePrice('sierra', 2)).toBe(200);
    expect(sharePrice('sierra', 3)).toBe(300);
    expect(sharePrice('sierra', 4)).toBe(400);
    expect(sharePrice('sierra', 5)).toBe(500);
    expect(sharePrice('sierra', 6)).toBe(600);
    expect(sharePrice('sierra', 10)).toBe(600);
    expect(sharePrice('sierra', 11)).toBe(700);
    expect(sharePrice('sierra', 20)).toBe(700);
    expect(sharePrice('sierra', 21)).toBe(800);
    expect(sharePrice('sierra', 31)).toBe(900);
    expect(sharePrice('sierra', 41)).toBe(1000);
    expect(sharePrice('sierra', 108)).toBe(1000);
  });

  it('adds $100 per tier (standard and premium)', () => {
    expect(sharePrice('meridian', 3)).toBe(400); // tier 2
    expect(sharePrice('atlas', 6)).toBe(700); // tier 2
    expect(sharePrice('regent', 3)).toBe(500); // tier 3
    expect(sharePrice('zenith', 41)).toBe(1200); // tier 3 max
  });

  it('rejects sizes below 2', () => {
    expect(() => sharePrice('sierra', 1)).toThrow();
  });
});

describe('classic bonuses (R8.2)', () => {
  it('majority = 10x price, minority = 5x price', () => {
    expect(majorityBonus(200)).toBe(2000);
    expect(majorityBonus(1200)).toBe(12000);
    expect(minorityBonus(200)).toBe(1000);
    expect(minorityBonus(1200)).toBe(6000);
  });
});

describe('tycoon bonuses (R9.8, verified chart)', () => {
  it('primary = 10x, tertiary = 5x, secondary from lookup', () => {
    expect(tycoonBonuses(200)).toEqual({ primary: 2000, secondary: 1500, tertiary: 1000 });
    expect(tycoonBonuses(300)).toEqual({ primary: 3000, secondary: 2200, tertiary: 1500 });
    expect(tycoonBonuses(700)).toEqual({ primary: 7000, secondary: 5000, tertiary: 3500 });
    expect(tycoonBonuses(1200)).toEqual({ primary: 12000, secondary: 8200, tertiary: 6000 });
  });
});

describe('rounding (R9.3)', () => {
  it('rounds up to the nearest $100', () => {
    expect(ceilTo100(4500)).toBe(4500);
    expect(ceilTo100(4501)).toBe(4600);
    expect(ceilTo100(1)).toBe(100);
    expect(ceilTo100(0)).toBe(0);
  });
});
