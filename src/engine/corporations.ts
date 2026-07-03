/**
 * The seven corporations of Buyout! — original names, three price tiers. R1.2
 * All display metadata lives here so the engine stays theme-agnostic.
 */
import type { CorpId, Tier } from './types.ts';

export interface CorpInfo {
  id: CorpId;
  name: string;
  /** Unique single letter shown on board tiles. */
  letter: string;
  tier: Tier;
  /** Brand color (used by the client; harmless data here). */
  color: string;
  tagline: string;
}

export const CORPORATIONS: readonly CorpInfo[] = [
  { id: 'sierra', name: 'Sierra', letter: 'S', tier: 1, color: '#e8b03a', tagline: 'Budget stays, big smiles' },
  { id: 'nomad', name: 'Nomad', letter: 'N', tier: 1, color: '#c96f2e', tagline: 'Rest for the restless' },
  { id: 'meridian', name: 'Meridian', letter: 'M', tier: 2, color: '#3aa0e8', tagline: 'Where business meets comfort' },
  { id: 'cascade', name: 'Cascade', letter: 'C', tier: 2, color: '#2ec97e', tagline: 'Refreshingly reliable' },
  { id: 'atlas', name: 'Atlas', letter: 'A', tier: 2, color: '#e84a5f', tagline: 'Carrying the world of travel' },
  { id: 'regent', name: 'Regent', letter: 'R', tier: 3, color: '#9b5fe8', tagline: 'Rule your stay' },
  { id: 'zenith', name: 'Zenith', letter: 'Z', tier: 3, color: '#30d5c8', tagline: 'The peak of prestige' },
] as const;

export const CORP_IDS: readonly CorpId[] = CORPORATIONS.map((c) => c.id);

const BY_ID = new Map(CORPORATIONS.map((c) => [c.id, c]));

export function corpInfo(id: CorpId): CorpInfo {
  const info = BY_ID.get(id);
  if (!info) throw new Error(`Unknown corporation: ${id}`);
  return info;
}

export function corpTier(id: CorpId): Tier {
  return corpInfo(id).tier;
}
