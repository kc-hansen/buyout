/**
 * Shareholder bonus computation. R9 (classic + tycoon), phantom investor R12.
 * Pure: takes holder counts, returns payments. Callers apply cash and events.
 */
import { ceilTo100, majorityBonus, minorityBonus, tycoonBonuses } from './price-table.ts';
import type { BonusPayment } from './types.ts';

export interface Holder {
  who: number | 'phantom';
  shares: number;
}

/**
 * Compute bonus payments for one corporation at the given share price.
 * Holders with zero shares must not be passed in. R9.5: no holders, no bonuses.
 */
export function computeBonusPayments(
  holders: readonly Holder[],
  price: number,
  mode: 'classic' | 'tycoon',
): BonusPayment[] {
  const sorted = [...holders].sort((a, b) => b.shares - a.shares);
  if (sorted.length === 0) return [];
  return mode === 'classic' ? classicPayments(sorted, price) : tycoonPayments(sorted, price);
}

/** R9.1-R9.5 */
function classicPayments(sorted: Holder[], price: number): BonusPayment[] {
  const maj = majorityBonus(price);
  const min = minorityBonus(price);

  // R9.2: sole shareholder collects both bonuses.
  if (sorted.length === 1) {
    return [{ to: sorted[0]!.who, amount: maj + min, rank: 'sole' }];
  }

  const topShares = sorted[0]!.shares;
  const top = sorted.filter((h) => h.shares === topShares);

  // R9.3: majority tie — split (majority + minority), rounded up; no minority paid.
  if (top.length >= 2) {
    const each = ceilTo100((maj + min) / top.length);
    return top.map((h) => ({ to: h.who, amount: each, rank: 'tied' as const }));
  }

  const payments: BonusPayment[] = [{ to: sorted[0]!.who, amount: maj, rank: 'primary' }];
  const secondShares = sorted[1]!.shares;
  const seconds = sorted.filter((h) => h.shares === secondShares);

  // R9.4: minority tie — split minority, rounded up.
  if (seconds.length >= 2) {
    const each = ceilTo100(min / seconds.length);
    for (const h of seconds) payments.push({ to: h.who, amount: each, rank: 'tied' });
  } else {
    payments.push({ to: seconds[0]!.who, amount: min, rank: 'secondary' });
  }
  return payments;
}

/**
 * R9.6-R9.8, verified against the current publisher's Tycoon chart:
 * - sole holder: primary + tertiary
 * - exactly two holders (no tie): primary / secondary, tertiary ignored
 * - primary tie: split (primary + secondary) rounded up; next group gets tertiary (split if tied)
 * - secondary tie: split (secondary + tertiary) rounded up; nothing further
 * - tertiary tie: split tertiary rounded up
 */
function tycoonPayments(sorted: Holder[], price: number): BonusPayment[] {
  const { primary, secondary, tertiary } = tycoonBonuses(price);

  if (sorted.length === 1) {
    return [{ to: sorted[0]!.who, amount: primary + tertiary, rank: 'sole' }];
  }

  // Group holders by share count, descending.
  const groups: Holder[][] = [];
  for (const h of sorted) {
    const last = groups[groups.length - 1];
    if (last && last[0]!.shares === h.shares) last.push(h);
    else groups.push([h]);
  }

  const payments: BonusPayment[] = [];
  const g1 = groups[0]!;

  if (g1.length >= 2) {
    // Primary tie: split primary + secondary; next group drops to tertiary.
    const each = ceilTo100((primary + secondary) / g1.length);
    for (const h of g1) payments.push({ to: h.who, amount: each, rank: 'tied' });
    const g2 = groups[1];
    if (g2) {
      const eachT = ceilTo100(tertiary / g2.length);
      for (const h of g2) payments.push({ to: h.who, amount: eachT, rank: 'tertiary' });
    }
    return payments;
  }

  payments.push({ to: g1[0]!.who, amount: primary, rank: 'primary' });
  const g2 = groups[1]!;

  if (g2.length >= 2) {
    // Secondary tie: split secondary + tertiary; third group gets nothing.
    const each = ceilTo100((secondary + tertiary) / g2.length);
    for (const h of g2) payments.push({ to: h.who, amount: each, rank: 'tied' });
    return payments;
  }

  payments.push({ to: g2[0]!.who, amount: secondary, rank: 'secondary' });
  const g3 = groups[2];
  if (g3) {
    const eachT = ceilTo100(tertiary / g3.length);
    for (const h of g3) payments.push({ to: h.who, amount: eachT, rank: g3.length >= 2 ? 'tied' : 'tertiary' });
  }
  // With exactly two holders, the tertiary bonus is ignored.
  return payments;
}
