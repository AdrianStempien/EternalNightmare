import type { AbilityDef, CharacterDef, PassiveDef, StatKey, Stats } from '../types';
import { CHARACTERS } from '../data/characters';
import { CONFIG } from './config';
import type { PlayerBuild } from './engine';

export function powerRating(stats: Stats): number {
  return (
    (stats.strength + stats.speed + stats.endurance + stats.paranormal_abilities + stats.intelligence) / 5
  );
}

export function buildFromCharacter(def: CharacterDef): PlayerBuild {
  return {
    name: def.name,
    ownerId: def.id,
    stats: { ...def.stats },
    abilities: def.moveset.map((a) => ({ ...a })),
    passive: { ...def.passive },
  };
}

// ---------- Opponent generation ----------

export function pickThreeStarters(): CharacterDef[] {
  // Weighted draft — weaker characters are far more likely to answer the call.
  // Weight falls off roughly with the square of power rating, so mortlas and
  // monsters dominate the pool while gods are rare draft appearances.
  const pool = CHARACTERS.map((c) => {
    const p = powerRating(c.stats);
    const weight = Math.pow(1050 / Math.max(150, p), 2.2);
    return { c, weight };
  });
  const picks: CharacterDef[] = [];
  while (picks.length < 3 && pool.length) {
    const total = pool.reduce((a, s) => a + s.weight, 0);
    let r = Math.random() * total;
    let idx = pool.length - 1;
    for (let i = 0; i < pool.length; i++) {
      r -= pool[i].weight;
      if (r <= 0) { idx = i; break; }
    }
    picks.push(pool.splice(idx, 1)[0].c);
  }
  return picks;
}

export function pickOpponent(
  playerStats: Stats,
  defeatedIds: Set<string>,
  battleNumber: number,
): CharacterDef {
  const playerPower = powerRating(playerStats);
  const candidates = CHARACTERS.filter((c) => !defeatedIds.has(c.id));
  let pool = candidates.length ? candidates : CHARACTERS.filter((c) => c.id !== undefined);

  // Opening battles should be winnable: restrict to foes comfortably below player power
  if (battleNumber <= 3) {
    const weaker = pool.filter((c) => powerRating(c.stats) <= playerPower - 20);
    if (weaker.length >= 2) pool = weaker;
    else {
      const weaker2 = pool.filter((c) => powerRating(c.stats) <= playerPower + 30);
      if (weaker2.length) pool = weaker2;
    }
  } else if (battleNumber <= 6) {
    const weaker = pool.filter((c) => powerRating(c.stats) <= playerPower + 30);
    if (weaker.length) pool = weaker;
  }

  // Difficulty window widens as the run progresses
  const ramp = Math.min(1, battleNumber / 20);
  const window = 60 + ramp * 260; // rating window around player
  const isNightmare = battleNumber > 4 && Math.random() < 0.12; // occasional brutal encounter

  const scored = pool.map((c) => {
    const p = powerRating(c.stats);
    let weight = 1;
    if (isNightmare) {
      // bias toward much stronger foes
      weight = p > playerPower + 80 ? 4 : p > playerPower ? 2 : 0.3;
    } else {
      const diff = Math.abs(p - playerPower);
      weight = diff <= window ? (window - diff + 40) / window : Math.min(0.15, 30 / diff);
      // first few battles: heavily favor foes at or below player power
      if (battleNumber <= 5) {
        if (p <= playerPower) weight *= 2.4;
        else if (p <= playerPower + 50) weight *= 1;
        else weight *= 0.2;
      } else {
        // early run: bias toward weaker/comparable foes; late run: bias stronger
        const early = Math.max(0, 1 - battleNumber / 12);
        if (p < playerPower) weight *= 1 + early * 0.9;
        else weight *= 1 - early * 0.35;
      }
      // gentle upward drift so run escalates
      weight *= 1 + Math.min(0.8, battleNumber * 0.02) * (p > playerPower ? 1.5 : 0.6);
    }
    return { c, weight };
  });

  const total = scored.reduce((a, s) => a + s.weight, 0);
  let r = Math.random() * total;
  for (const s of scored) {
    r -= s.weight;
    if (r <= 0) return s.c;
  }
  return scored[scored.length - 1].c;
}

// ---------- Boss encounters ----------

// Every 10th battle is a boss: the strongest horror still standing.
export function isBossBattle(battleNumber: number): boolean {
  return battleNumber % 10 === 0;
}

export function pickBoss(playerStats: Stats, defeatedIds: Set<string>): CharacterDef {
  const remaining = CHARACTERS.filter((c) => !defeatedIds.has(c.id));
  const pool = remaining.length ? remaining : CHARACTERS;
  return pool.reduce((best, c) =>
    powerRating(c.stats) > powerRating(best.stats) ? c : best,
  );
}

// ---------- Random events ----------

export interface EventOption {
  label: string;
  desc: string;
  statKey?: StatKey;
  statGain?: number;
  healPct?: number; // fraction of max HP restored
  damagePct?: number; // fraction of max HP lost
}

export interface GameEvent {
  title: string;
  text: string;
  options: EventOption[];
}

const EVENTS: GameEvent[] = [
  {
    title: 'The Whispering Shrine',
    text: 'A stone shrine leans from the dark, its surface carved with a hundred screaming faces. Something inside it is listening.',
    options: [
      { label: 'Kneel and pray', desc: 'Restore 35% of your maximum HP.', healPct: 0.35 },
      { label: 'Desecrate it', desc: '+18 to a random attribute, but lose 12% of your HP.', statGain: 18, damagePct: 0.12 },
    ],
  },
  {
    title: 'The Wandering Peddler',
    text: 'A gaunt figure in a oilskin coat waves you down, grinning too widely. "Fresh essence. Fair price."',
    options: [
      { label: 'Trade your blood', desc: 'Lose 15% of your HP, gain +25 to a random attribute.', damagePct: 0.15, statGain: 25 },
      { label: 'Walk away', desc: 'Nothing happens. The grin follows you a while.', statGain: 0 },
    ],
  },
  {
    title: 'The Quiet House',
    text: 'A house stands where no house should be, windows glowing faintly amber. Inside, something has been waiting years for company.',
    options: [
      { label: 'Search the rooms', desc: 'Gain +14 to a random attribute, but lose 10% of your HP.', statGain: 14, damagePct: 0.1 },
      { label: 'Leave it be', desc: 'Nothing happens.', statGain: 0 },
    ],
  },
  {
    title: 'The Blood Fountain',
    text: 'A fountain of dark fluid burbles in the plaza, warm to the touch. It smells like copper and old pennies.',
    options: [
      { label: 'Drink deep', desc: 'Restore 30% of your maximum HP.', healPct: 0.3 },
      { label: 'Bottle some', desc: 'Restore 10% HP and gain +12 to a random attribute.', healPct: 0.1, statGain: 12 },
    ],
  },
  {
    title: 'The Forgotten Altar',
    text: 'An altar of black stone, its offerings long since stolen. The carvings depict a war between gods of flesh and metal.',
    options: [
      { label: 'Offer your strength', desc: '+20 Strength, lose 8% of your HP.', statKey: 'strength', statGain: 20, damagePct: 0.08 },
      { label: 'Offer your mind', desc: '+20 Intelligence, lose 8% of your HP.', statKey: 'intelligence', statGain: 20, damagePct: 0.08 },
    ],
  },
  {
    title: 'The Abandoned Carnival',
    text: 'Faded lights buzz over a midway of rusted rides. The ferris wheel turns slowly though there is no wind. The prizes are still out.',
    options: [
      { label: 'Play the rigged games', desc: 'Lose 10% of your HP, gain +20 to a random attribute.', damagePct: 0.1, statGain: 20 },
      { label: 'Leave before it notices you', desc: 'Nothing happens. The lights dim behind you.', statGain: 0 },
    ],
  },
  {
    title: 'The Weeping Statue',
    text: 'A stone angel kneels in the mud, and it is crying real tears. They fall upward, defying gravity, like the statue is grieving for something below.',
    options: [
      { label: 'Catch a tear', desc: 'Restore 22% of your maximum HP.', healPct: 0.22 },
      { label: 'Take the stone heart', desc: 'Gain +25 to a random attribute, lose 12% of your HP.', statGain: 25, damagePct: 0.12 },
    ],
  },
  {
    title: 'The Traveling Doctor',
    text: 'A man in a blood-spattered coat offers a steaming mug. "Bitters. Good for what ails you. Might sting going down."',
    options: [
      { label: 'Drink the bitters', desc: 'Restore 30% of your maximum HP.', healPct: 0.3 },
      { label: 'Let him "examine" you', desc: 'Restore 15% HP and gain +15 to a random attribute.', healPct: 0.15, statGain: 15 },
    ],
  },
  {
    title: 'The Radio Signal',
    text: 'A crackling voice comes through the static of an abandoned radio: "...still there? good. come closer. i can show you what you really are..."',
    options: [
      { label: 'Answer the transmission', desc: 'Gain +28 Paranormal Abilities, lose 10% of your HP.', statKey: 'paranormal_abilities', statGain: 28, damagePct: 0.1 },
      { label: 'Smash the radio', desc: 'Nothing happens. The voice says "...wrong choice..."', statGain: 0 },
    ],
  },
  {
    title: 'The Pawn Shop',
    text: 'A clerk with too many fingers counts out vials behind the counter. "Everything here was owned by someone. Everything here is for sale."',
    options: [
      { label: 'Sell a memory', desc: 'Lose 8% of your HP, gain +18 to a random attribute.', damagePct: 0.08, statGain: 18 },
      { label: 'Just browse', desc: 'Nothing happens. The vials follow you with their eyes.', statGain: 0 },
    ],
  },
  {
    title: 'The Mass Grave',
    text: 'Fresh earth covers a pit of unmarked bones. Someone has arranged them into a spiral pointing at you.',
    options: [
      { label: 'Light a candle', desc: 'Restore 18% of your maximum HP.', healPct: 0.18 },
      { label: 'Dig up a relic', desc: 'Gain +22 to a random attribute, lose 15% of your HP.', statGain: 22, damagePct: 0.15 },
    ],
  },
  {
    title: 'The Static Shrine',
    text: 'A shrine dedicated to no god you recognize, its offerings wrapped in foil and humming with low interference.',
    options: [
      { label: 'Make an offering', desc: 'Lose 6% of your HP, gain +16 to a random attribute.', damagePct: 0.06, statGain: 16 },
      { label: 'Walk past', desc: 'Nothing happens.', statGain: 0 },
    ],
  },
];

export function rollEvent(battleNumber: number): GameEvent | null {
  if (battleNumber < 2) return null;
  if (Math.random() > 0.10) return null;
  const ev = EVENTS[Math.floor(Math.random() * EVENTS.length)];
  // resolve "random attribute" placeholders into concrete stats
  const resolved: GameEvent = {
    ...ev,
    options: ev.options.map((o) => {
      if (!o.statGain || o.statKey) return o;
      const key = STAT_KEYS_FALLBACK[Math.floor(Math.random() * STAT_KEYS_FALLBACK.length)];
      return { ...o, statKey: key };
    }),
  };
  return resolved;
}

const STAT_KEYS_FALLBACK: StatKey[] = [
  'strength', 'speed', 'endurance', 'paranormal_abilities', 'intelligence',
];

// ---------- Rewards ----------

export interface StatReward {
  kind: 'stat';
  stat: StatKey;
  gain: number;
  newValue: number;
}
export interface PassiveReward {
  kind: 'passive';
  passive: PassiveDef;
}
export interface AbilityReward {
  kind: 'ability';
  ability: AbilityDef;
}
export type RewardOption = StatReward | PassiveReward | AbilityReward;

export function generateRewards(enemy: CharacterDef, player: PlayerBuild, boss = false): RewardOption[] {
  const options: RewardOption[] = [];
  const boost = boss ? 1.6 : 1;

  // Option A — pick the most "flavorful" stat: random among enemy's top-2 stats
  const statEntries = (Object.keys(enemy.stats) as StatKey[])
    .map((k) => ({ stat: k, val: enemy.stats[k] }))
    .sort((a, b) => b.val - a.val);
  const pool = statEntries.slice(0, 3);
  const pick = pool[Math.floor(Math.random() * pool.length)];
  const gain = Math.min(
    CONFIG.statCap - player.stats[pick.stat],
    Math.round(enemy.stats[pick.stat] * CONFIG.statAbsorbFraction * boost),
  );
  options.push({ kind: 'stat', stat: pick.stat, gain, newValue: player.stats[pick.stat] + gain });

  // Option B — passive transfer
  options.push({ kind: 'passive', passive: { ...enemy.passive } });

  // Option C — one random enemy active ability
  const ab = enemy.moveset[Math.floor(Math.random() * enemy.moveset.length)];
  options.push({ kind: 'ability', ability: { ...ab } });

  return options;
}

export function applyReward(player: PlayerBuild, reward: RewardOption, replaceAbilityIndex?: number): PlayerBuild {
  const next: PlayerBuild = {
    name: player.name,
    ownerId: player.ownerId,
    stats: { ...player.stats },
    abilities: player.abilities.map((a) => ({ ...a })),
    passive: { ...player.passive },
  };
  if (reward.kind === 'stat') {
    next.stats[reward.stat] = Math.min(CONFIG.statCap, next.stats[reward.stat] + reward.gain);
  } else if (reward.kind === 'passive') {
    next.passive = { ...reward.passive };
  } else if (reward.kind === 'ability') {
    const idx = replaceAbilityIndex ?? 0;
    next.abilities[idx] = { ...reward.ability };
  }
  return next;
}
