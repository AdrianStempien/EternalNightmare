export type StatKey =
  | 'strength'
  | 'speed'
  | 'endurance'
  | 'paranormal_abilities'
  | 'intelligence';

export const STAT_KEYS: StatKey[] = [
  'strength',
  'speed',
  'endurance',
  'paranormal_abilities',
  'intelligence',
];

export interface Stats {
  strength: number;
  speed: number;
  endurance: number;
  paranormal_abilities: number;
  intelligence: number;
}

export type AbilityType =
  | 'Physical'
  | 'Paranormal'
  | 'Intelligence-Based'
  | 'Hybrid';

export interface AbilityDef {
  id: string;
  name: string;
  ownerName: string;
  type: AbilityType;
  description: string;
  baseDamage: number;
  scaling: StatKey[];
  effects: string[];
}

export interface PassiveDef {
  id: string;
  name: string;
  ownerName: string;
  description: string;
  effects: string[];
}

export interface CharacterDef {
  id: string;
  name: string;
  source: string;
  lore: string;
  stats: Stats;
  combatIdentity: string;
  moveset: AbilityDef[];
  passive: PassiveDef;
}

// ---- Combat runtime types ----

export type StatusKind =
  | 'dot' // damage over time (bleed/poison/burn/madness/corrosion...)
  | 'stun'
  | 'root' // immobilized: ATB heavily slowed
  | 'slow'
  | 'haste'
  | 'atkUp'
  | 'atkDown'
  | 'nextAtkUp'
  | 'defUp'
  | 'defDown'
  | 'statDown' // reduces a specific stat contribution
  | 'healBlock'
  | 'confusion'
  | 'fear'
  | 'regen'
  | 'shield'
  | 'evasion'
  | 'mark' // takes +15% damage
  | 'silence' // one random ability is disabled
  | 'sleep' // skips turns until damaged
  | 'reflect' // reflects a % of damage taken
  | 'exposed' // takes bonus damage
  | 'buffBlock'; // prevents positive statuses on the victim

export type DotSource =
  | 'bleed'
  | 'poison'
  | 'fire'
  | 'psychic'
  | 'curse'
  | 'frost'
  | 'corrosion'
  | 'disease'
  | 'generic';

export interface StatusInst {
  kind: StatusKind;
  label: string;
  magnitude: number; // meaning depends on kind
  turns: number; // remaining owner-turns (-1 = until cleansed/permanent-ish)
  source?: DotSource;
  statKey?: StatKey | 'all' | 'defense' | 'paranormal_resistance' | 'physical_defense' | 'accuracy';
  statPct?: number; // for statDown
  vsType?: string; // ability type this status affects (defDown/atkUp)
  fresh?: boolean; // just applied this turn — don't tick down yet
}

export interface Combatant {
  key: string;
  side: 'player' | 'enemy';
  name: string;
  ownerId?: string; // character id this build derives from (player)
  lore?: string;
  stats: Stats;
  maxHp: number;
  hp: number;
  atb: number; // 0..100
  statuses: StatusInst[];
  abilities: AbilityDef[];
  passive: PassiveDef;
  actedLastTurn?: boolean;
  alive: boolean;
}

export type BattlePhase = 'intro' | 'active' | 'won' | 'lost';

export type GamePhase =
  | 'menu'
  | 'select'
  | 'battle'
  | 'reward'
  | 'summary';

export interface PendingReward {
  enemy: CharacterDef;
}

export interface RunSummary {
  startName: string;
  victories: number;
  defeated: string[];
  finalStats: Stats;
  abilities: AbilityDef[];
  passive: PassiveDef;
  completed: boolean;
}
