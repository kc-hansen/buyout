/**
 * Share prices and shareholder bonuses. R8, R9.
 * Data-driven per coding standards — no magic numbers in logic files.
 */
import { corpTier } from './corporations.ts';
import type { CorpId } from './types.ts';

/**
 * Classic bracket table (R8.1): base price for tier 1 by corporation size;
 * tiers 2 and 3 add $100/$200.
 */
const BRACKETS: readonly { minSize: number; base: number }[] = [
  { minSize: 41, base: 1000 },
  { minSize: 31, base: 900 },
  { minSize: 21, base: 800 },
  { minSize: 11, base: 700 },
  { minSize: 6, base: 600 },
  { minSize: 5, base: 500 },
  { minSize: 4, base: 400 },
  { minSize: 3, base: 300 },
  { minSize: 2, base: 200 },
];

/** Current share price for a corporation of the given size. R8.1 */
export function sharePrice(corp: CorpId, size: number): number {
  if (size < 2) throw new Error(`No price for corporation of size ${size}`);
  const bracket = BRACKETS.find((b) => size >= b.minSize);
  if (!bracket) throw new Error(`No price bracket for size ${size}`);
  return bracket.base + (corpTier(corp) - 1) * 100;
}

/** Classic majority bonus = 10x share price. R8.2 */
export function majorityBonus(price: number): number {
  return price * 10;
}

/** Classic minority bonus = 5x share price. R8.2 */
export function minorityBonus(price: number): number {
  return price * 5;
}

/**
 * Tycoon Mode three-tier bonuses (R9.6-R9.8), verified against the current
 * publisher's rulebook chart (2026-07-02): primary = 10x price, tertiary = 5x
 * price, secondary is an irregular lookup column keyed by price.
 */
const TYCOON_SECONDARY: Readonly<Record<number, number>> = {
  200: 1500,
  300: 2200,
  400: 3000,
  500: 3700,
  600: 4200,
  700: 5000,
  800: 5700,
  900: 6200,
  1000: 7000,
  1100: 7700,
  1200: 8200,
};

export function tycoonBonuses(price: number): {
  primary: number;
  secondary: number;
  tertiary: number;
} {
  const secondary = TYCOON_SECONDARY[price];
  if (secondary === undefined) throw new Error(`No tycoon bonus row for price ${price}`);
  return { primary: price * 10, secondary, tertiary: price * 5 };
}

/** Bonus splits round UP to the nearest $100. R9.3 */
export function ceilTo100(amount: number): number {
  return Math.ceil(amount / 100) * 100;
}
