import { describe, expect, it } from 'vitest';
import { computeBonusPayments, type Holder } from '@buyout/engine';

const h = (who: number | 'phantom', shares: number): Holder => ({ who, shares });

describe('classic bonuses (R9.1-R9.5)', () => {
  // price 700 -> majority 7000, minority 3500

  it('R9.1: largest gets majority, second gets minority', () => {
    const pay = computeBonusPayments([h(0, 5), h(1, 3), h(2, 1)], 700, 'classic');
    expect(pay).toEqual([
      { to: 0, amount: 7000, rank: 'primary' },
      { to: 1, amount: 3500, rank: 'secondary' },
    ]);
  });

  it('R9.2: sole shareholder collects both bonuses', () => {
    const pay = computeBonusPayments([h(2, 4)], 700, 'classic');
    expect(pay).toEqual([{ to: 2, amount: 10500, rank: 'sole' }]);
  });

  it('R9.3: majority tie splits both bonuses, rounded up to $100, minority unpaid', () => {
    // (7000 + 3500) / 2 = 5250 -> 5300 each
    const pay = computeBonusPayments([h(0, 4), h(1, 4), h(2, 2)], 700, 'classic');
    expect(pay).toEqual([
      { to: 0, amount: 5300, rank: 'tied' },
      { to: 1, amount: 5300, rank: 'tied' },
    ]);
  });

  it('R9.3: three-way majority tie', () => {
    // (7000 + 3500) / 3 = 3500 -> 3500 each
    const pay = computeBonusPayments([h(0, 4), h(1, 4), h(2, 4)], 700, 'classic');
    expect(pay).toHaveLength(3);
    for (const p of pay) expect(p.amount).toBe(3500);
  });

  it('R9.4: minority tie splits the minority bonus, rounded up', () => {
    // 3500 / 2 = 1750 -> 1800 each
    const pay = computeBonusPayments([h(0, 5), h(1, 2), h(2, 2)], 700, 'classic');
    expect(pay).toEqual([
      { to: 0, amount: 7000, rank: 'primary' },
      { to: 1, amount: 1800, rank: 'tied' },
      { to: 2, amount: 1800, rank: 'tied' },
    ]);
  });

  it('R9.5: no shareholders, no bonuses', () => {
    expect(computeBonusPayments([], 700, 'classic')).toEqual([]);
  });

  it('phantom investor can outrank players (R12)', () => {
    const pay = computeBonusPayments([h(0, 3), h('phantom', 9)], 700, 'classic');
    expect(pay).toEqual([
      { to: 'phantom', amount: 7000, rank: 'primary' },
      { to: 0, amount: 3500, rank: 'secondary' },
    ]);
  });
});

describe('tycoon bonuses (R9.6-R9.8)', () => {
  // price 700 -> primary 7000, secondary 5000, tertiary 3500 (verified chart)

  it('three distinct holders get primary/secondary/tertiary', () => {
    const pay = computeBonusPayments([h(0, 6), h(1, 4), h(2, 1)], 700, 'tycoon');
    expect(pay).toEqual([
      { to: 0, amount: 7000, rank: 'primary' },
      { to: 1, amount: 5000, rank: 'secondary' },
      { to: 2, amount: 3500, rank: 'tertiary' },
    ]);
  });

  it('R9.6: sole shareholder gets primary + tertiary (not secondary)', () => {
    const pay = computeBonusPayments([h(1, 2)], 700, 'tycoon');
    expect(pay).toEqual([{ to: 1, amount: 10500, rank: 'sole' }]);
  });

  it('exactly two holders: tertiary is ignored', () => {
    const pay = computeBonusPayments([h(0, 6), h(1, 4)], 700, 'tycoon');
    expect(pay).toEqual([
      { to: 0, amount: 7000, rank: 'primary' },
      { to: 1, amount: 5000, rank: 'secondary' },
    ]);
  });

  it('R9.7: primary tie splits primary+secondary; next holder drops to tertiary', () => {
    // (7000 + 5000) / 2 = 6000 each
    const pay = computeBonusPayments([h(0, 5), h(1, 5), h(2, 2)], 700, 'tycoon');
    expect(pay).toEqual([
      { to: 0, amount: 6000, rank: 'tied' },
      { to: 1, amount: 6000, rank: 'tied' },
      { to: 2, amount: 3500, rank: 'tertiary' },
    ]);
  });

  it('secondary tie splits secondary+tertiary; third group gets nothing', () => {
    // (5000 + 3500) / 2 = 4250 -> 4300 each
    const pay = computeBonusPayments([h(0, 6), h(1, 3), h(2, 3), h(3, 1)], 700, 'tycoon');
    expect(pay).toEqual([
      { to: 0, amount: 7000, rank: 'primary' },
      { to: 1, amount: 4300, rank: 'tied' },
      { to: 2, amount: 4300, rank: 'tied' },
    ]);
  });

  it('tertiary tie splits the tertiary bonus', () => {
    // 3500 / 2 = 1750 -> 1800 each
    const pay = computeBonusPayments([h(0, 6), h(1, 4), h(2, 2), h(3, 2)], 700, 'tycoon');
    expect(pay).toEqual([
      { to: 0, amount: 7000, rank: 'primary' },
      { to: 1, amount: 5000, rank: 'secondary' },
      { to: 2, amount: 1800, rank: 'tied' },
      { to: 3, amount: 1800, rank: 'tied' },
    ]);
  });
});
