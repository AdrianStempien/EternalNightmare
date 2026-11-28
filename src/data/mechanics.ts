import type { AbilityDef, PassiveDef, StatKey, StatusKind } from '../types';

// ---------- Structured move plans (parsed once from ability effect text) ----------

export type Cond =
  | 'fear'
  | 'confusion'
  | 'immobilized'
  | 'marked'
  | 'lowHp40'
  | 'lowHp50'
  | 'hasEvasion'
  | 'firstAttack'
  | 'notActedLastTurn'
  | 'selfLowHp40'
  | 'selfLowHp50'
  | 'diseased'
  | 'slower'
  | 'fearless'
  | 'frightenedOrConfused';

export interface ConditionalBonus {
  cond: Cond;
  pct: number; // e.g. 0.20 = +20% damage
}

export interface StatusSpec {
  kind: StatusKind;
  label: string;
  magnitude: number;
  turns: number;
  chance: number; // 0..1
  source?: string;
  statKey?: StatKey | 'all' | 'defense' | 'paranormal_resistance' | 'physical_defense' | 'accuracy';
  vsType?: AbilityDef['type'] | 'all';
}

export interface MovePlan {
  hits: number[]; // damage multipliers per hit
  bonusHitChance: number; // chance of one extra hit at 50%
  all: boolean;
  selfDamagePct: number; // fraction of CURRENT hp sacrificed
  healSelfPct: number; // fraction of max hp
  healFromDamagePct: number; // lifesteal fraction of damage dealt
  shieldPct: number; // fraction of max hp absorbed
  cleanseSelf: 'all' | 'one' | 'none';
  buffSelf: StatusSpec[];
  debuff: StatusSpec[];
  piercePct: number; // ignore X% of enemy damage reduction
  removeBuffs: number;
  stealBuff: boolean;
  delayTargetNext: boolean; // interrupts target's next action
  ignoreEvasion: boolean;
  conditional: ConditionalBonus[];
  trapTag: boolean;
}

export interface PassiveMods {
  damageTakenMult: number;
  physDamageTakenMult: number;
  paranormalDamageTakenMult: number;
  regenPct: number; // fraction maxHp per turn
  regenWhileEnemyConfusedPct: number;
  atbRateMult: number;
  dodgeChance: number; // 0..1 passive evasion
  firstHitDamageTakenMult: number;
  immunities: Set<string>;
  bonusDamage: ConditionalBonus[];
  lifestealPct: number;
  trapBonusPct: number;
  cheatDeath: boolean;
  cheatDeathPhysOnly: boolean;
  counterMeleePct: number; // fraction of attacker stat dealt back
  healOnEnemyFearedPct: number;
  statDropDurationBonus: number; // extra turns on enemy stat drops
  repeatTypeResist: number; // damage reduction vs same attack type
  physVulnMult: number; // >1 = takes extra physical damage
  hasteOnEvadePct: number;
  atbBoostVsMarkedPct: number;
  markedNoEvade: boolean;
  dodgeVsStrongerPct: number;
  paranormalDamageDealtMult: number;
  weakVsAfflictedPct: number; // takes X% less damage from afflicted attackers
  debuffBonusPct: number; // gains X% damage per debuff applied (capped in engine)
  lowHpTakenMult?: { below: number; takenMult: number }; // takes X% more damage below Y% hp
  cannotBeHealed?: boolean;
  lowHpDamageMult?: { below: number; mult: number };
  reflectPct: number; // reflects X% of damage taken back at attackers
  rampPerTurnPct: number; // gains X% damage each turn...
  rampMaxPct: number; // ...up to this cap
  physDamageDealtMult: number;
  intDamageDealtMult: number;
  // ---- signature mechanics ----
  onHitStatus: StatusSpec[]; // procs applied on landed hits
  everyNthTurnEvery: number; // every Nth turn: +everyNthTurnPct damage (0 = off)
  everyNthTurnPct: number;
  lastStand?: { below: number; kind: StatusKind; magnitude: number; turns: number; label: string };
  killRampPct: number; // +X% damage per knockout this battle
  firstTurnDamagePct: number; // +X% damage on the first turn of combat
  healMult: number; // multiplier on all healing received
  reflectPhysOnly: boolean; // reflect only bounces physical damage
  passivePiercePct: number; // all attacks ignore X% of defense
  stealBuffOnHitChance: number;
  cleanseOnHitChance: number;
  bonusVsDotPct: number; // +X% damage vs enemies suffering damage over time
  aoeDamageDealtMult: number; // +X% damage with area attacks
  multiHitDamageDealtMult: number; // +X% damage with multi-hit attacks
}

export function emptyPlan(): MovePlan {
  return {
    hits: [1],
    bonusHitChance: 0,
    all: false,
    selfDamagePct: 0,
    healSelfPct: 0,
    healFromDamagePct: 0,
    shieldPct: 0,
    cleanseSelf: 'none',
    buffSelf: [],
    debuff: [],
    piercePct: 0,
    removeBuffs: 0,
    stealBuff: false,
    delayTargetNext: false,
    ignoreEvasion: false,
    conditional: [],
    trapTag: false,
  };
}

const TURN_RE = /(\d+)\s*turn/;
const PCT_RE = /(\d+)%/;

function pctOf(text: string, fallback = 0): number {
  const m = text.match(PCT_RE);
  return m ? parseInt(m[1], 10) / 100 : fallback;
}
const TURN_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10,
};

function turnsOf(text: string, fallback = 2): number {
  const m = text.match(TURN_RE);
  if (m) return parseInt(m[1], 10);
  const w = text.match(/(one|two|three|four|five|six|seven|eight|nine|ten)\s*turn/i);
  if (w) return TURN_WORDS[w[1].toLowerCase()];
  return fallback;
}
function chanceOf(text: string, fallback = 1): number {
  const m = text.match(/(\d+)%\s*chance/i);
  return m ? parseInt(m[1], 10) / 100 : fallback;
}

function dotSourceFor(text: string): StatusSpec['source'] {
  const t = text.toLowerCase();
  if (t.includes('bleed')) return 'bleed';
  if (t.includes('poison') || t.includes('venom') || t.includes('toxin')) return 'poison';
  if (t.includes('burn') || t.includes('fire') || t.includes('frost') || t.includes('cold'))
    return t.includes('frost') || t.includes('cold') ? 'frost' : 'fire';
  if (t.includes('corrosion') || t.includes('acid')) return 'corrosion';
  if (t.includes('disease') || t.includes('plague')) return 'disease';
  if (t.includes('curse') || t.includes('madness') || t.includes('torment') || t.includes('psychic'))
    return 'psychic';
  return 'generic';
}

const DEBUFF_KINDS: { re: RegExp; kind: StatusKind; label: string; statKey?: StatusSpec['statKey']; vsType?: StatusSpec['vsType'] }[] = [
  { re: /fear/i, kind: 'fear', label: 'Fear' },
  { re: /confus|madness|charm|psychological breakdown/i, kind: 'confusion', label: 'Confusion' },
  { re: /stun/i, kind: 'stun', label: 'Stun' },
  { re: /immobiliz|root|bind|trap the|grasp/i, kind: 'root', label: 'Immobilized', statKey: 'speed', vsType: 'all' },
  { re: /sleep/i, kind: 'sleep', label: 'Sleep' },
  { re: /expos|sunder|vulnerab|lay(?:s|ing)? bare|strips?[^.\n]*armor/i, kind: 'exposed', label: 'Exposed' },
  { re: /slow|reduces?[^.\n]*\bspeed\b/i, kind: 'statDown', label: 'Slowed', statKey: 'speed' },
  { re: /reduces? (?:enemy |target )?attack power|reduces? attack|attack power by/i, kind: 'atkDown', label: 'Weakened' },
  { re: /reduces? (?:enemy |target |the target'?s? |its |their )*(?:all )?defen[cs]e|reduces?[^.\n]*physical def|reduces?[^.\n]*paranormal res|reduces?[^.\n]*armor/i, kind: 'defDown', label: 'Defense Down' },
  { re: /reduces? (?:the )?(?:enemy'?s? |target'?s? )?(?:strength|endurance|all (?:enemy )?attributes|all defenses)|reduces?[^.\n]*attributes by|reduces?[^.\n]*defenses by/i, kind: 'statDown', label: 'Stat Drain' },
  { re: /reduces? (?:enemy )?accuracy/i, kind: 'statDown', label: 'Accuracy Down', statKey: 'accuracy' },
  { re: /prevent[s]? (?:enemy )?healing|prevents? healing|healing for/i, kind: 'healBlock', label: 'Healing Blocked' },
  { re: /disables?[^.\n]*abilit|silences?/i, kind: 'silence', label: 'Silenced' },
  { re: /prevent[s]? buff|prevents? buffs|disables? (?:all )?enemy buffs|disables? enemy targeting/i, kind: 'buffBlock', label: 'Buffs Disabled' },
  { re: /mark|targeting mark/i, kind: 'mark', label: 'Marked' },
  { re: /frostbite|burning|bleeding|poison|corrosion|disease|curse[ds]?\b|torment|dot\b|damage over|over\s+\w+\s+(?:additional\s+)?turns|after\s+\w+\s+turns|each turn|deals increasing damage|additional damage after/i, kind: 'dot', label: 'Affliction' },
];

const BUFF_KINDS: { re: RegExp; kind: StatusKind; label: string; magnitude?: number }[] = [
  { re: /evasion/i, kind: 'evasion', label: 'Evasion' },
  { re: /increases? (?:the caster'?s? |its |his |her )?speed|increases? speed|speed by|gains?\s*\d+%\s*speed/i, kind: 'haste', label: 'Haste' },
  { re: /next attack'?s? damage|next attack deals|next (?:physical |trap )?attack/i, kind: 'nextAtkUp', label: 'Empowered' },
  { re: /attack power by|increases? attack/i, kind: 'atkUp', label: 'Empowered' },
  { re: /reflect|thorns?|barbed|spiked|razor[- ]?hide/i, kind: 'reflect', label: 'Reflect' },
];

function statKeyFrom(text: string): StatusSpec['statKey'] | undefined {
  const t = text.toLowerCase();
  if (t.includes('paranormal res')) return 'paranormal_resistance';
  if (t.includes('physical def') || t.includes('armor')) return 'physical_defense';
  if (t.includes('strength')) return 'strength';
  if (t.includes('endurance')) return 'endurance';
  if (t.includes('intelligence')) return 'intelligence';
  if (t.includes('paranormal')) return 'paranormal_abilities';
  if (t.includes('speed')) return 'speed';
  if (t.includes('defense') || t.includes('defences') || t.includes('defenses')) return 'defense';
  if (t.includes('accuracy')) return 'accuracy';
  if (t.includes('all enemy attributes') || t.includes('all attributes') || t.includes('all defenses') || t.includes('enemy attributes') || t.includes('enemy defenses')) return 'all';
  return undefined;
}

export function parseMove(ability: AbilityDef): MovePlan {
  const plan = emptyPlan();
  const text = ability.effects.join(' | ');
  const low = text.toLowerCase();

  plan.trapTag = ability.type === 'Intelligence-Based' || /trap/i.test(low);

  // Multi-hit
  const extraChance = low.match(/(\d+)%\s*chance to attack twice/i);
  if (extraChance) {
    plan.bonusHitChance = parseInt(extraChance[1], 10) / 100;
  } else if (/attacks twice|attack twice|second strike|two strikes|strike two/i.test(low)) {
    const second = low.match(/second (?:strike|hit)[^.]*?(\d+)%/i);
    plan.hits = [1, second ? parseInt(second[1], 10) / 100 : 0.5];
  }

  if (/damages? all|damages? multiple|attacks? all|attacks? multiple|damages? every|strike two enemies|damages two/i.test(low))
    plan.all = true;

  // Self effects
  const sac = low.match(/sacrifices?\s*(\d+)%\s*(?:of\s*)?(?:current|its)?\s*hp/i);
  if (sac) plan.selfDamagePct = parseInt(sac[1], 10) / 100;
  const healSelf = low.match(/restores?\s*(\d+)%\s*max(?:imum)?\s*hp/i);
  if (healSelf) plan.healSelfPct = Math.max(plan.healSelfPct, parseInt(healSelf[1], 10) / 100);
  const lifesteal = low.match(/restores?\s*(?:hp\s*)?(?:equal to\s*)?(\d+)%\s*of\s*damage\s*dealt/i);
  if (lifesteal) plan.healFromDamagePct = parseInt(lifesteal[1], 10) / 100;
  const shield = low.match(/(?:shield|barrier|ward)[^.]*?(\d+)%/i);
  if (shield && /grant|gain|receives?|gains?/.test(low)) plan.shieldPct = parseInt(shield[1], 10) / 100;

  if (/removes? one negative|removes? a negative|cleans|purif/i.test(low)) plan.cleanseSelf = 'one';
  if (/removes? all negative|removes? all debuffs|dispel(?:s|ling)? all/i.test(low)) plan.cleanseSelf = 'all';

  // Defense interaction
  const pierce = low.match(/ignores?\s*(\d+)%\s*of\s*(?:all\s+)?(?:physical |paranormal |enemy )?(?:defen[cs]e|resistance)/i);
  if (pierce) plan.piercePct = Math.max(plan.piercePct, parseInt(pierce[1], 10) / 100);
  const armorPen = low.match(/armor penetration|high armor pen/i);
  if (armorPen) plan.piercePct = Math.max(plan.piercePct, 0.3);

  if (/cannot miss|ignores? evasion|ignores? all evasion/i.test(low)) plan.ignoreEvasion = true;
  if (/interrupts? (?:the )?(?:target'?s? |enemy'?s? )?(?:next )?(?:action|targeting)|interrupts? charging/i.test(low))
    plan.delayTargetNext = true;
  if (/steals? one positive buff|steals? .*buff/i.test(low)) plan.stealBuff = true;
  const rmBuff = low.match(/removes? (?:two|2|one|1) positive (?:enemy )?buffs?/i);
  if (rmBuff) plan.removeBuffs = /two|2/.test(rmBuff[0]) ? 2 : 1;
  if (/disables? all enemy buffs|disables? enemy buffs|removes? all (?:enemy |positive )?buffs?/i.test(low)) plan.removeBuffs = 99;

  // Buffs on self — evaluate per effect line so %/turns come from the right line.
  // Skip lines describing effects on the enemy.
  for (const line of ability.effects) {
    // Self damage-reduction buffs ("Reduces incoming damage by X% for N turns")
    const dr = line.match(/reduces? incoming (?:all )?damage by\s*(\d+)%/i);
    if (dr) {
      plan.buffSelf.push({
        kind: 'defUp',
        label: 'Guard',
        magnitude: parseInt(dr[1], 10) / 100,
        turns: turnsOf(line, 2),
        chance: 1,
      });
      continue;
    }
    if (/reduc|enemy|target|opponent|foe|victim|ignore/i.test(line)) continue;
    for (const b of BUFF_KINDS) {
      if (!b.re.test(line)) continue;
      const turns = turnsOf(line, 2);
      const mag = pctOf(line, b.kind === 'evasion' ? 0.5 : 0.3);
      plan.buffSelf.push({
        kind: b.kind,
        label: b.label,
        magnitude: mag,
        turns,
        chance: 1,
        vsType: b.kind === 'atkUp' ? 'all' : undefined,
      });
      break;
    }
    // "Increases all trap damage by X%" -> trapAtkUp
    const trapBuff = line.match(/increases? all trap damage by\s*(\d+)%/i);
    if (trapBuff) {
      plan.buffSelf.push({
        kind: 'atkUp',
        label: 'Trap Fury',
        magnitude: parseInt(trapBuff[1], 10) / 100,
        turns: turnsOf(line, 3),
        chance: 1,
        vsType: 'Intelligence-Based',
      });
    }
  }

  // Debuffs on target — scan each effect line
  const condDamageLine = /bonus damage|additional damage (?:to|against)|damage against|damage to (?:already )?(?:frightened|confused|marked|immobilized|diseased|enemies)|against (?:frightened|confused|marked|immobilized|diseased|slower|fearless)/i;
  for (const line of ability.effects) {
    const l = line.toLowerCase();
    // "Reduces the target's maximum HP by X%" -> endurance drain
    if (/reduces?[^.\n]*max(?:imum)?\s*hp|reduces?[^.\n]*\bhp by\s*\d+%/i.test(line) && !/current hp|sacrific/i.test(line)) {
      plan.debuff.push({
        kind: 'statDown',
        label: 'HP Drain',
        magnitude: pctOf(l, 0.05),
        turns: turnsOf(l, 2),
        chance: chanceOf(l, 1),
        statKey: 'endurance',
      });
      continue;
    }
    // damage-over-time style lines handled via 'dot'
    if (!condDamageLine.test(line)) {
      for (const d of DEBUFF_KINDS) {
        if (!d.re.test(line)) continue;
        const turns = turnsOf(l, d.kind === 'dot' ? 3 : 2);
        const chance = chanceOf(l, 1);
        const magnitude =
          d.kind === 'dot'
            ? 0 // magnitude computed at apply-time from caster stats
            : d.kind === 'defDown' || d.kind === 'statDown' || d.kind === 'atkDown'
              ? pctOf(l, 0.2)
              : d.kind === 'fear' || d.kind === 'confusion'
                ? 1
                : d.kind === 'exposed'
                  ? pctOf(l, 0.25)
                  : 0.3;
        plan.debuff.push({
          kind: d.kind,
          label: d.label,
          magnitude,
          turns,
          chance,
          source: d.kind === 'dot' ? dotSourceFor(l) : undefined,
          statKey: d.statKey ?? statKeyFrom(l),
          vsType: d.vsType ?? (d.kind === 'defDown' || d.kind === 'statDown' ? guessVsType(l) : 'all'),
        });
        break; // one debuff per line is enough
      }
    }
  }
  // Merge multiple DoT lines into a single affliction (a move shouldn't stack two dots)
  {
    const dots = plan.debuff.filter((d) => d.kind === 'dot');
    if (dots.length > 1) {
      const keep = dots[0];
      plan.debuff = plan.debuff.filter((d) => d.kind !== 'dot' || d === keep);
    }
  }

  // Conditional damage bonuses
  const condRules: { re: RegExp; cond: Cond }[] = [
    { re: /additional damage to (?:already )?frightened|frightened (?:enemies|targets?|foes)|suffering fear|enemies suffering fear/i, cond: 'fear' },
    { re: /confused (?:enemies|targets?)|suffering (?:confusion|madness|insanity)/i, cond: 'confusion' },
    { re: /immobilized enemies|immobilized targets/i, cond: 'immobilized' },
    { re: /marked (?:enemies|targets?)|marked target|subsequent attacks|attacks against (?:the|a|marked)/i, cond: 'marked' },
    { re: /unaware/i, cond: 'firstAttack' },
    { re: /while (?:it |he |she )?has evasion|when .* has evasion|has evasion/i, cond: 'hasEvasion' },
    { re: /first damaging attack|first attack/i, cond: 'firstAttack' },
    { re: /has not acted|not acted during/i, cond: 'notActedLastTurn' },
    { re: /frightened or confused|already frightened/i, cond: 'frightenedOrConfused' },
    { re: /against slower|slower (?:enemies|targets?)|slower foes/i, cond: 'slower' },
    { re: /fearless/i, cond: 'fearless' },
    { re: /diseased|poisoned|infected|afflicted/i, cond: 'diseased' },
  ];
  for (const line of ability.effects) {
    // HP thresholds are handled by foeLow/selfLow below — strip them so pctOf
    // never mistakes "below 50% HP" for the damage bonus percentage.
    const pctSource = line.replace(/below\s*\d+%\s*hp/gi, '');
    const lineConds: Cond[] = [];
    for (const c of condRules) {
      if (c.re.test(line)) lineConds.push(c.cond);
    }
    // drop the combined cond when a specific one already matched this line
    const fogIdx = lineConds.indexOf('frightenedOrConfused');
    if (fogIdx >= 0 && (lineConds.includes('fear') || lineConds.includes('confusion')))
      lineConds.splice(fogIdx, 1);
    for (const cond of lineConds) {
      let pct = pctOf(pctSource, 0.2);
      // "reduced effectiveness against X" is a penalty, not a bonus
      if (/reduc|less effective|weaker|penalt/i.test(line) && !/additional|bonus|extra|increas/i.test(line))
        pct = -pct;
      plan.conditional.push({ cond, pct });
    }
    // HP-threshold bonuses: "against enemies below X% HP" -> defender; otherwise -> self
    const foeLow = line.match(/(?:against|to)\s+(?:enemies|targets|foes)[^.]*?below\s*(\d+)%/i);
    const selfLow = !foeLow && line.match(/below\s*(\d+)%\s*hp/i);
    if (foeLow) {
      const pct = pctOf(pctSource, 0.15);
      plan.conditional.push({ cond: parseInt(foeLow[1], 10) <= 40 ? 'lowHp40' : 'lowHp50', pct });
    } else if (selfLow) {
      const pct = pctOf(pctSource, 0.2);
      plan.conditional.push({ cond: parseInt(selfLow[1], 10) <= 40 ? 'selfLowHp40' : 'selfLowHp50', pct });
    }
    // Fallback: an enemy-targeting conditional-damage line that matched no rule
    // (e.g. "Deals bonus damage to suffering enemies") gets a generic CC bonus.
    if (
      lineConds.length === 0 && !foeLow && !selfLow &&
      /bonus damage|additional damage/i.test(line) &&
      /enem|target|foe|victim/i.test(line) &&
      !/after\s+\w+\s+turns?|each turn|over time|next attack|not acted|sacrific|restores?/i.test(line)
    ) {
      const pct = pctOf(line, 0.15);
      for (const cond of ['immobilized', 'fear', 'confusion'] as Cond[]) {
        plan.conditional.push({ cond, pct });
      }
    }
  }

  return plan;
}

function guessVsType(l: string): StatusSpec['vsType'] {
  if (/physical/i.test(l)) return 'Physical';
  if (/paranormal/i.test(l)) return 'Paranormal';
  if (/intelligence|trap|accuracy/i.test(l)) return 'Intelligence-Based';
  return 'all';
}

// ---------- Passive parsing ----------

const ON_HIT_STATUSES: { re: RegExp; kind: StatusKind; label: string; magnitude: number; source?: string; statKey?: StatusSpec['statKey']; vsType?: StatusSpec['vsType'] }[] = [
  { re: /fear/, kind: 'fear', label: 'Fear', magnitude: 1 },
  { re: /confusion|madness|psychological/, kind: 'confusion', label: 'Confusion', magnitude: 1 },
  { re: /stun/, kind: 'stun', label: 'Stun', magnitude: 0 },
  { re: /sleep/, kind: 'sleep', label: 'Sleep', magnitude: 0 },
  { re: /immobiliz|root|bind|grab/, kind: 'root', label: 'Immobilized', magnitude: 0, statKey: 'speed', vsType: 'all' },
  { re: /mark|brand|scent/, kind: 'mark', label: 'Marked', magnitude: 0.3 },
  { re: /bleed/, kind: 'dot', label: 'Bleeding', magnitude: 0, source: 'bleed' },
  { re: /poison|venom|toxin/, kind: 'dot', label: 'Poisoned', magnitude: 0, source: 'poison' },
  { re: /burn|fire|scorch/, kind: 'dot', label: 'Burning', magnitude: 0, source: 'fire' },
  { re: /corrosion|acid|melting/, kind: 'dot', label: 'Corrosion', magnitude: 0, source: 'corrosion' },
  { re: /disease|plague|infection/, kind: 'dot', label: 'Diseased', magnitude: 0, source: 'disease' },
  { re: /curse|cursed|blight/, kind: 'dot', label: 'Cursed', magnitude: 0, source: 'psychic' },
  { re: /cold|frost|chill/, kind: 'dot', label: 'Frostbitten', magnitude: 0, source: 'frost' },
];

const LAST_STAND_BUFFS: Record<string, { kind: StatusKind; magnitude: number; label: string }> = {
  evasion: { kind: 'evasion', magnitude: 0.4, label: 'Cornered Evasion' },
  haste: { kind: 'haste', magnitude: 0.35, label: 'Cornered Haste' },
  'attack power': { kind: 'atkUp', magnitude: 0.3, label: 'Cornered Fury' },
};

export function parsePassive(passive: PassiveDef): PassiveMods {
  const mods: PassiveMods = {
    damageTakenMult: 1,
    physDamageTakenMult: 1,
    paranormalDamageTakenMult: 1,
    regenPct: 0,
    regenWhileEnemyConfusedPct: 0,
    atbRateMult: 1,
    dodgeChance: 0,
    firstHitDamageTakenMult: 1,
    immunities: new Set(),
    bonusDamage: [],
    lifestealPct: 0,
    trapBonusPct: 0,
    cheatDeath: false,
    cheatDeathPhysOnly: false,
    counterMeleePct: 0,
    healOnEnemyFearedPct: 0,
    statDropDurationBonus: 0,
    repeatTypeResist: 0,
    physVulnMult: 1,
    hasteOnEvadePct: 0,
    atbBoostVsMarkedPct: 0,
    markedNoEvade: false,
    dodgeVsStrongerPct: 0,
    paranormalDamageDealtMult: 1,
    weakVsAfflictedPct: 0,
    debuffBonusPct: 0,
    reflectPct: 0,
    rampPerTurnPct: 0,
    rampMaxPct: 0.5,
    physDamageDealtMult: 1,
    intDamageDealtMult: 1,
    onHitStatus: [],
    everyNthTurnEvery: 0,
    everyNthTurnPct: 0,
    killRampPct: 0,
    firstTurnDamagePct: 0,
    healMult: 1,
    reflectPhysOnly: false,
    passivePiercePct: 0,
    stealBuffOnHitChance: 0,
    cleanseOnHitChance: 0,
    bonusVsDotPct: 0,
    aoeDamageDealtMult: 0,
    multiHitDamageDealtMult: 0,
  };

  const lines = passive.effects.join(' | ');
  const low = lines.toLowerCase();

  for (const line of passive.effects) {
    const l = line.toLowerCase();

    // Damage reduction — "while not attacking" is conditional, handled in engine
    let m = l.match(/reduces? (?:all )?incoming (?:all )?damage by\s*(\d+)%/);
    if (m && !/while not attacking/i.test(l)) mods.damageTakenMult *= 1 - parseInt(m[1], 10) / 100;
    m = l.match(/reduces? incoming physical damage by\s*(\d+)%/);
    if (m) mods.physDamageTakenMult *= 1 - parseInt(m[1], 10) / 100;
    m = l.match(/reduces? incoming paranormal damage by\s*(\d+)%/);
    if (m) mods.paranormalDamageTakenMult *= 1 - parseInt(m[1], 10) / 100;
    m = l.match(/reduces? incoming damage from the first attack by\s*(\d+)%/);
    if (m) mods.firstHitDamageTakenMult *= 1 - parseInt(m[1], 10) / 100;

    // Regen
    m = l.match(/regenerates?\s*(\d+)%\s*(?:maximum\s*)?hp\s*each turn/i);
    if (m) mods.regenPct = Math.max(mods.regenPct, parseInt(m[1], 10) / 100);
    m = l.match(/regenerates?\s*(\d+)%\s*hp\s*while/i);
    if (m) mods.regenWhileEnemyConfusedPct = Math.max(mods.regenWhileEnemyConfusedPct, parseInt(m[1], 10) / 100);

    // ATB / speed — conditional speed gains are handled separately below
    if (!/evad|marked/i.test(l)) {
      m = l.match(/gains?\s*(\d+)%\s*speed/i);
      if (m) mods.atbRateMult *= 1 + parseInt(m[1], 10) / 100;
    }
    m = l.match(/gains?\s*(\d+)%\s*speed after successfully evading/i);
    if (m) mods.hasteOnEvadePct = parseInt(m[1], 10) / 100;
    m = l.match(/gains?\s*(\d+)%\s*speed while pursuing a marked/i);
    if (m) mods.atbBoostVsMarkedPct = parseInt(m[1], 10) / 100;

    // Dodge / evasion — "begins combat with evasion" is an opener, handled by the engine
    if (!/begins combat/i.test(l)) {
      m = l.match(/(\d+)%\s*chance to evade|evasion bonus of\s*(\d+)%|(\d+)%\s*evasion(?!\s*against)/i);
      if (m) mods.dodgeChance = Math.max(mods.dodgeChance, parseInt(m[1] || m[2] || m[3], 10) / 100);
    }
    m = l.match(/(\d+)%\s*evasion against enemies with significantly higher strength/i);
    if (m) mods.dodgeVsStrongerPct = Math.max(mods.dodgeVsStrongerPct, parseInt(m[1], 10) / 100);

    // Immunities
    const immRules: [RegExp, string][] = [
      [/immune to (?:ordinary )?fear/i, 'fear'],
      [/immune to (?:ordinary )?confusion|immune to ordinary psychological|psychological manipulation/i, 'confusion'],
      [/immune to (?:ordinary )?poison/i, 'dot:poison'],
      [/immune to (?:ordinary )?(?:conventional )?poison and (?:ordinary )?(?:conventional )?(?:disease|bleeding)/i, 'dot:poison'],
      [/immune to (?:ordinary )?bleeding/i, 'dot:bleed'],
      [/immune to (?:ordinary )?(?:sleep|stun)/i, 'stun'],
      [/immune to (?:ordinary )?status effects/i, 'all'],
      [/immune to (?:ordinary )?disease/i, 'dot:disease'],
      [/immune to (?:ordinary )?cold/i, 'dot:frost'],
      [/cannot be immobilized/i, 'root'],
    ];
    for (const [re, tag] of immRules) if (re.test(l)) mods.immunities.add(tag);
    // catch-all single immunities
    if (/immune to/i.test(l)) {
      if (/fear/i.test(l)) mods.immunities.add('fear');
      if (/confusion|psychological/i.test(l)) mods.immunities.add('confusion');
      if (/poison/i.test(l)) mods.immunities.add('dot:poison');
      if (/bleeding|bleed/i.test(l)) mods.immunities.add('dot:bleed');
      if (/stun|sleep/i.test(l)) mods.immunities.add('stun');
      if (/disease/i.test(l)) mods.immunities.add('dot:disease');
      if (/corrosion|acid/i.test(l)) mods.immunities.add('dot:corrosion');
      if (/cold|frost|chill/i.test(l)) mods.immunities.add('dot:frost');
      if (/curse|cursed|blight|madness/i.test(l)) mods.immunities.add('dot:psychic');
      if (/fire|burn/i.test(l)) mods.immunities.add('dot:fire');
    }

    // Cheat death
    if (/cannot be permanently defeated|cannot be defeated through|cannot permanently defeat/i.test(l)) {
      mods.cheatDeath = true;
      if (/physical|ordinary physical/i.test(l)) mods.cheatDeathPhysOnly = true;
    }

    // Misc unique passives
    m = l.match(/reduces? repeated damage from the same attack type by\s*(\d+)%/i);
    if (m) mods.repeatTypeResist = Math.max(mods.repeatTypeResist, parseInt(m[1], 10) / 100);
    if (/low resistance to direct physical/i.test(l)) mods.physVulnMult *= 1.25;
    if (/marked enemies cannot evade/i.test(l)) mods.markedNoEvade = true;
    m = l.match(/increases? paranormal damage by\s*(\d+)%/i);
    if (m) mods.paranormalDamageDealtMult *= 1 + parseInt(m[1], 10) / 100;
    m = l.match(/(?:curse|debuff|status|affliction) duration[^.]*?(?:increas|extend|additional|bonus)[^.]*?(\d+|one|two|three|four|five)\s*turn/i);
    if (m) mods.statDropDurationBonus += TURN_WORDS[m[1].toLowerCase()] ?? parseInt(m[1], 10);
    m = l.match(/effects?\s+last\s+(\d+|one|two|three|four|five)\s+additional\s+turn/i);
    if (m) mods.statDropDurationBonus += TURN_WORDS[m[1].toLowerCase()] ?? parseInt(m[1], 10);
    m = l.match(/(?:cursed|afflicted|diseased|poisoned) enemies deal\s*(\d+)%\s*less damage/i);
    if (m) mods.weakVsAfflictedPct = parseInt(m[1], 10) / 100;
    m = l.match(/gains?\s*(\d+)%\s*(?:\w+\s+)?damage\s*whenever an enemy (?:receives\s+a\s+debuff|becomes\s+\w+)/i);
    if (m) mods.debuffBonusPct = parseInt(m[1], 10) / 100;
    m = l.match(/restores?\s*hp\s*equal to\s*(\d+)%\s*of\s*damage\s*dealt|lifesteal/i);
    if (m && m[1]) mods.lifestealPct = Math.max(mods.lifestealPct, parseInt(m[1], 10) / 100);
    m = l.match(/reflects?\s*(\d+)%\s*of\s*(incoming\s+)?(physical\s+)?damage/i);
    if (m) {
      mods.reflectPct = Math.max(mods.reflectPct, parseInt(m[1], 10) / 100);
      if (m[3]) mods.reflectPhysOnly = true;
    }
    m = l.match(/takes?\s*(\d+)%\s*additional damage while below\s*(\d+)%\s*hp/i);
    if (m) mods.lowHpTakenMult = { below: parseInt(m[2], 10) / 100, takenMult: 1 + parseInt(m[1], 10) / 100 };
    m = l.match(/deals?\s*(\d+)%\s*additional damage while below\s*(\d+)%\s*hp/i);
    if (m) mods.lowHpDamageMult = { below: parseInt(m[2], 10) / 100, mult: 1 + parseInt(m[1], 10) / 100 };
    m = l.match(/gains?\s*(\d+)%\s*(?:damage|attack)(?:\s*power)?\s*each turn/i);
    if (m) {
      mods.rampPerTurnPct = Math.max(mods.rampPerTurnPct, parseInt(m[1], 10) / 100);
      const cap = l.match(/up to\s*(\d+)%/i);
      if (cap) mods.rampMaxPct = Math.max(mods.rampMaxPct, parseInt(cap[1], 10) / 100);
    }
    m = l.match(/physical (?:attacks|abilities|damage) deal\s*(\d+)%\s*additional/i);
    if (m) mods.physDamageDealtMult *= 1 + parseInt(m[1], 10) / 100;
    m = l.match(/intelligence[- ]based (?:attacks|abilities|damage) deal\s*(\d+)%\s*additional/i);
    if (m) mods.intDamageDealtMult *= 1 + parseInt(m[1], 10) / 100;
    m = l.match(/paranormal (?:attacks|abilities|damage) deal\s*(\d+)%\s*additional/i);
    if (m) mods.paranormalDamageDealtMult *= 1 + parseInt(m[1], 10) / 100;
    m = l.match(/first (?:damaging )?attack[^.]*?(\d+)%\s*additional/i);
    if (m) mods.bonusDamage.push({ cond: 'firstAttack', pct: parseInt(m[1], 10) / 100 });

    // ---- signature mechanics ----
    // "On hit: X% chance to inflict Y for N turns"
    const oh = l.match(/on hit[^.]*?(\d+)%\s*chance to inflict\s+(.+?)\s*for\s+([a-z0-9]+(?:\s+[a-z0-9]+)?)\s+turns?/i)
      || l.match(/on hit[^.]*?(\d+)%\s*chance to inflict\s+(.+?)\s*$/i);
    if (oh) {
      const statusText = oh[2];
      const ohTurns = oh[3] ? turnsOf(oh[0], 2) : turnsOf(l, 2);
      for (const os of ON_HIT_STATUSES) {
        if (!os.re.test(statusText)) continue;
        mods.onHitStatus.push({
          kind: os.kind,
          label: os.label,
          magnitude: os.magnitude,
          turns: ohTurns,
          chance: parseInt(oh[1], 10) / 100,
          source: os.source,
          statKey: os.statKey,
          vsType: os.vsType,
        });
        break;
      }
    }
    // "Every Nth turn: +X% damage"
    m = l.match(/every\s+([a-z]+|\d+)(?:st|nd|rd|th)?\s+turn[^.]*?(\d+)%/i);
    if (m) {
      const n = TURN_WORDS[m[1].toLowerCase()] ?? parseInt(m[1], 10);
      if (n > 0) {
        mods.everyNthTurnEvery = n;
        mods.everyNthTurnPct = Math.max(mods.everyNthTurnPct, parseInt(m[2], 10) / 100);
      }
    }
    // "Each knockout: +X% damage"
    m = l.match(/each\s+(?:knockout|enemy defeated|foe slain|kill)[^.]*?(\d+)%/i);
    if (m) mods.killRampPct = Math.max(mods.killRampPct, parseInt(m[1], 10) / 100);
    // "First turn of combat: +X% damage"
    m = l.match(/first turn[^.]*?(\d+)%/i);
    if (m) mods.firstTurnDamagePct = Math.max(mods.firstTurnDamagePct, parseInt(m[1], 10) / 100);
    // "While below X% HP: gains Evasion/Haste/attack power"
    const ls = l.match(/while below\s*(\d+)%\s*hp[^.]*?gains?\s+(evasion|haste|attack power)/i);
    if (ls && LAST_STAND_BUFFS[ls[2].toLowerCase()]) {
      const b = LAST_STAND_BUFFS[ls[2].toLowerCase()];
      mods.lastStand = {
        below: parseInt(ls[1], 10) / 100,
        kind: b.kind,
        magnitude: b.magnitude,
        turns: 3,
        label: b.label,
      };
    }
    // "Healing received is X% stronger"
    m = l.match(/healing (?:received|taken)[^.]*?(\d+)%\s*stronger/i);
    if (m) mods.healMult = Math.max(mods.healMult, 1 + parseInt(m[1], 10) / 100);
    // "All attacks ignore X% of defense"
    m = l.match(/all attacks ignore\s*(\d+)%\s*of\s*(?:enemy\s+|target'?s?\s+|their\s+)?defen[cs]e/i);
    if (m) mods.passivePiercePct = Math.max(mods.passivePiercePct, parseInt(m[1], 10) / 100);
    // "X% chance on hit to steal a buff"
    m = l.match(/(\d+)%\s*chance[^.]*?steal[^.]*?buff/i);
    if (m) mods.stealBuffOnHitChance = Math.max(mods.stealBuffOnHitChance, parseInt(m[1], 10) / 100);
    // "X% chance to cleanse a debuff when hit"
    m = l.match(/(\d+)%\s*chance[^.]*?cleanse[^.]*?when hit/i);
    if (m) mods.cleanseOnHitChance = Math.max(mods.cleanseOnHitChance, parseInt(m[1], 10) / 100);
    // "Deals X% additional damage to enemies suffering damage over time"
    m = l.match(/(\d+)%\s*additional damage to enemies suffering (?:damage over time|a dot|any affliction)/i);
    if (m) mods.bonusVsDotPct = Math.max(mods.bonusVsDotPct, parseInt(m[1], 10) / 100);
    // "Deals X% additional damage with area attacks"
    m = l.match(/(\d+)%\s*additional damage with (?:area|aoe) attacks/i);
    if (m) mods.aoeDamageDealtMult = Math.max(mods.aoeDamageDealtMult, parseInt(m[1], 10) / 100);
    // "Deals X% additional damage with multi-hit attacks"
    m = l.match(/(\d+)%\s*additional damage with multi-?hit/i);
    if (m) mods.multiHitDamageDealtMult = Math.max(mods.multiHitDamageDealtMult, parseInt(m[1], 10) / 100);

    // Conditional damage bonuses from passive — skip lines that are triggers/immunities, not damage bonuses
    if (!/cannot|immune|restores?|regenerat|heals?|on hit|inflict|chance to/i.test(l)) {
      const condMap: { re: RegExp; cond: Cond; needsFoe?: boolean }[] = [
        { re: /frightened (?:enem|target|foe)|enemy becomes frightened|suffering fear/i, cond: 'fear' },
        { re: /confused (?:enem|target|foe)|becomes confused|suffering confusion/i, cond: 'confusion' },
        { re: /marked (?:enemies|targets?|foes)/i, cond: 'marked' },
        { re: /below 40% hp/i, cond: 'lowHp40', needsFoe: true },
        { re: /below 50% hp|under 50% hp/i, cond: 'lowHp50', needsFoe: true },
        { re: /immobilized/i, cond: 'immobilized' },
        { re: /diseased|poisoned|infected/i, cond: 'diseased' },
        { re: /slower (?:enem|target|foe)/i, cond: 'slower' },
      ];
      const foeTargeted = /against|to\s+(?:enemies|targets|foes)/i.test(l);
      // "Gains X% damage whenever an enemy becomes/receives..." is a debuff-trigger
      // bonus, not a conditional-vs-status bonus — don't double-count it here.
      const isDebuffTrigger = /gains?\s*\d+%\s*(?:\w+\s+)?damage\s*whenever an enemy/i.test(l);
      for (const cm of isDebuffTrigger ? [] : condMap) {
        if (cm.needsFoe && !foeTargeted) continue;
        if (cm.re.test(l)) {
          const pct = pctOf(l, 0.15);
          mods.bonusDamage.push({ cond: cm.cond, pct });
        }
      }
    }

    m = l.match(/trap abilities deal\s*(\d+)%\s*additional/i);
    if (m) mods.trapBonusPct = parseInt(m[1], 10) / 100;
    m = l.match(/counterattacks?[^.]*?(\d+)%\s*of its strength/i);
    if (m) mods.counterMeleePct = parseInt(m[1], 10) / 100;
    m = l.match(/restores?\s*(\d+)%\s*max(?:imum)?\s*hp\s*when an enemy becomes frightened/i);
    if (m) mods.healOnEnemyFearedPct = parseInt(m[1], 10) / 100;
    if (/cannot use conventional healing/i.test(l)) mods.cannotBeHealed = true;
    if (/reduces? the effectiveness of enemy surprise|surprise attacks/i.test(l)) mods.firstHitDamageTakenMult *= 0.7;
  }

  // Frenzy-style: bonus damage while below X% HP — parse "Deals X% additional damage below Y% HP" appears in moves, not passives; Art the Clown passive doesn't have it. Skip.

  return mods;
}
