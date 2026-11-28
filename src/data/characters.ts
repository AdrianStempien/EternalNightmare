import raw from './characters.json';
import type { AbilityDef, CharacterDef, PassiveDef, Stats, StatKey } from '../types';

interface RawMove {
  name: string;
  type: AbilityDef['type'];
  scaling: StatKey[];
  'base-damage': number;
  description: string;
  effects?: string[];
}
interface RawPassive {
  name: string;
  description: string;
  effect?: string[];
}
interface RawChar {
  name: string;
  source: string;
  stats: Stats;
  combat_identity: string;
  moveset: RawMove[];
  passive: RawPassive;
}

function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

function normalize(c: RawChar, index: number): CharacterDef {
  const moveset: AbilityDef[] = (c.moveset || []).map((m, i) => ({
    id: `${slug(c.name)}-move-${i}`,
    name: m.name,
    ownerName: c.name,
    type: m.type,
    description: m.description || '',
    baseDamage: m['base-damage'] ?? 0,
    scaling: m.scaling || [],
    effects: m.effects || [],
  }));
  const passive: PassiveDef = {
    id: `${slug(c.name)}-passive`,
    name: c.passive?.name || 'Passive',
    ownerName: c.name,
    description: c.passive?.description || '',
    effects: c.passive?.effect || [],
  };
  return {
    id: slug(c.name),
    name: c.name,
    source: c.source || '',
    lore: c.combat_identity || '',
    stats: { ...c.stats },
    combatIdentity: c.combat_identity || '',
    moveset,
    passive,
  };
}

const data = raw as { characters: RawChar[] };
export const CHARACTERS: CharacterDef[] = data.characters.map(normalize);
export const CHARACTER_MAP: Map<string, CharacterDef> = new Map(
  CHARACTERS.map((c) => [c.id, c]),
);
