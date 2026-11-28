import type {
  AbilityDef,
  Combatant,
  PassiveDef,
  StatKey,
  Stats,
  StatusInst,
  StatusKind,
} from '../types';
import { CONFIG, atbRateFor, maxHpFor } from './config';
import {
  MovePlan,
  PassiveMods,
  parseMove,
  parsePassive,
  type Cond,
} from '../data/mechanics';

export interface PlayerBuild {
  name: string;
  ownerId: string;
  stats: Stats;
  abilities: AbilityDef[];
  passive: PassiveDef;
}

export interface LogEntry {
  id: number;
  text: string;
  tone: 'player' | 'enemy' | 'system' | 'good' | 'bad';
}

interface CState extends Combatant {
  passiveMods: PassiveMods;
  baseMaxHp: number;
  usedCheatDeath: boolean;
  firstAttackUsed: boolean;
  lastTurnSkipped: boolean;
  hasBeenHit: boolean;
  lastHitType: string | null;
  actionDamage: number;
  rampStacks: number;
  killStacks: number;
  planCache: Map<string, MovePlan>;
  effectiveMaxHp(): number;
}

let logId = 0;
const NEGATIVE_KINDS = new Set<StatusKind>([
  'dot',
  'stun',
  'root',
  'slow',
  'atkDown',
  'defDown',
  'statDown',
  'healBlock',
  'confusion',
  'fear',
  'mark',
  'silence',
  'sleep',
  'exposed',
  'buffBlock',
]);
const POSITIVE_KINDS = new Set<StatusKind>([
  'regen',
  'shield',
  'evasion',
  'haste',
  'atkUp',
  'nextAtkUp',
  'defUp',
  'reflect',
]);

function makeCombatant(
  side: 'player' | 'enemy',
  name: string,
  stats: Stats,
  abilities: AbilityDef[],
  passive: PassiveDef,
  ownerId?: string,
): CState {
  const maxHp = maxHpFor(stats.endurance);
  const c: CState = {
    key: `${side}-${name}-${Math.random().toString(36).slice(2, 7)}`,
    side,
    name,
    ownerId,
    stats: { ...stats },
    maxHp,
    hp: maxHp,
    atb: 0,
    statuses: [],
    abilities,
    passive,
    alive: true,
    passiveMods: parsePassive(passive),
    baseMaxHp: maxHp,
    usedCheatDeath: false,
    firstAttackUsed: false,
    lastTurnSkipped: false,
    hasBeenHit: false,
    lastHitType: null,
    actionDamage: 0,
    rampStacks: 0,
    killStacks: 0,
    planCache: new Map(),
    effectiveMaxHp: () => effectiveMaxHp(c),
  };
  return c;
}

export function getPlan(c: CState, ability: AbilityDef): MovePlan {
  let p = c.planCache.get(ability.id);
  if (!p) {
    p = parseMove(ability);
    c.planCache.set(ability.id, p);
  }
  return p;
}

function has(c: CState, kind: StatusKind): StatusInst | undefined {
  return c.statuses.find((s) => s.kind === kind);
}

function countKind(c: CState, kind: StatusKind): number {
  return c.statuses.filter((s) => s.kind === kind).length;
}

export function effectiveMaxHp(c: CState): number {
  let mult = 1;
  for (const s of c.statuses) {
    if (s.kind === 'statDown' && (s.statKey === 'endurance' || s.statKey === 'all') && s.statPct) {
      mult *= 1 - s.statPct;
    }
  }
  return Math.max(1, Math.round(c.baseMaxHp * mult));
}

function statDownFactor(c: CState, stat: StatKey): number {
  let f = 1;
  for (const s of c.statuses) {
    if (s.kind === 'statDown' && s.statPct && (s.statKey === stat || s.statKey === 'all')) {
      f *= 1 - s.statPct;
    }
  }
  return f;
}

function atbMult(c: CState, foe?: CState): number {
  let m = c.passiveMods.atbRateMult;
  if (foe && has(foe, 'mark')) m *= 1 + c.passiveMods.atbBoostVsMarkedPct;
  for (const s of c.statuses) {
    if (s.kind === 'slow') m *= 0.55;
    if (s.kind === 'root') m *= 0.3;
    if (s.kind === 'haste') m *= 1 + s.magnitude;
    if (s.kind === 'statDown' && s.statPct && (s.statKey === 'speed' || s.statKey === 'all'))
      m *= 1 - s.statPct;
  }
  return Math.max(0.05, m);
}

function effectiveSpeed(c: CState): number {
  return c.stats.speed;
}

function atkMult(c: CState, forAbility?: AbilityDef): number {
  let m = 1;
  for (const s of c.statuses) {
    if (s.kind === 'atkUp' && (!s.vsType || s.vsType === 'all' || s.vsType === forAbility?.type))
      m *= 1 + s.magnitude;
    if (s.kind === 'atkDown') m *= 1 - s.magnitude;
    if (s.kind === 'statDown' && s.statKey === 'all' && s.statPct) m *= 1 - s.statPct;
    if (s.kind === 'statDown' && s.statKey === 'accuracy' && s.statPct) m *= 1 - s.statPct * 0.5;
  }
  return m;
}

function isImmune(c: CState, spec: { kind: StatusKind; source?: string }): boolean {
  if (!NEGATIVE_KINDS.has(spec.kind)) return false; // immunities never block buffs
  const im = c.passiveMods.immunities;
  if (im.has('all')) return true;
  if (spec.kind === 'fear' && im.has('fear')) return true;
  if (spec.kind === 'confusion' && im.has('confusion')) return true;
  if (spec.kind === 'stun' && im.has('stun')) return true;
  if (spec.kind === 'sleep' && im.has('sleep')) return true;
  if (spec.kind === 'root' && im.has('root')) return true;
  if (spec.kind === 'dot' && spec.source && im.has(`dot:${spec.source}`)) return true;
  return false;
}

function applyStatus(battle: Battle, target: CState, spec: {
  kind: StatusKind; label: string; magnitude: number; turns: number; chance: number;
  source?: string; statKey?: StatusInst['statKey']; statPct?: number; vsType?: string;
}, caster: CState): boolean {
  if (spec.chance < 1 && Math.random() > spec.chance) return false;
  if (isImmune(target, spec)) {
    battle.note(`${target.name} is immune to ${spec.label}.`, target.side === 'player' ? 'good' : 'bad');
    return false;
  }
  if (POSITIVE_KINDS.has(spec.kind) && target.statuses.some((s) => s.kind === 'buffBlock')) {
    battle.note(`${target.name}'s buffs are disabled — ${spec.label} fails.`, 'system');
    return false;
  }
  const inst: StatusInst = {
    kind: spec.kind,
    label: spec.label,
    magnitude: spec.magnitude,
    turns: spec.turns,
    source: spec.source as StatusInst['source'],
    statKey: spec.statKey as StatusInst['statKey'],
    statPct: spec.statPct,
    vsType: spec.vsType as StatusInst['vsType'],
    fresh: true,
  } as StatusInst;
  const existing = target.statuses.find(
    (s) => s.kind === spec.kind && (spec.kind !== 'dot' || s.source === spec.source) &&
      (spec.kind !== 'statDown' || s.statKey === spec.statKey),
  );
  if (existing) {
    existing.turns = Math.max(existing.turns, spec.turns);
    existing.magnitude = Math.max(existing.magnitude, spec.magnitude);
  } else {
    target.statuses.push(inst);
  }
  const targetIsEnemy = target.side === 'enemy';
  battle.note(
    `${target.name} suffers ${spec.label}${spec.turns > 0 ? ` for ${spec.turns} turns` : ''}.`,
    targetIsEnemy ? 'good' : 'bad',
  );

  // Reactive passives
  if (spec.kind === 'fear') {
    const other = battle.other(target);
    if (other && other.passiveMods.healOnEnemyFearedPct > 0) {
      const heal = Math.round(other.effectiveMaxHp() * other.passiveMods.healOnEnemyFearedPct);
      battle.heal(other, heal, 'passive');
    }
  }
  // Nyarlathotep: gains damage each time it lands a debuff (up to +30%)
  if (NEGATIVE_KINDS.has(spec.kind) && caster.passiveMods.debuffBonusPct > 0) {
    const pct = caster.passiveMods.debuffBonusPct;
    const existing = caster.statuses.find((s) => s.kind === 'atkUp' && s.label === 'Dark Insight');
    const stacks = existing ? Math.round(existing.magnitude / pct) + 1 : 1;
    const mag = Math.min(0.3, stacks * pct);
    if (existing) {
      existing.magnitude = mag;
      existing.turns = 999;
    } else {
      caster.statuses.push({ kind: 'atkUp', label: 'Dark Insight', magnitude: mag, turns: 999, fresh: true });
    }
    battle.note(`${caster.name} grows bolder (+${Math.round(mag * 100)}% damage).`, caster.side === 'player' ? 'good' : 'bad');
  }
  return true;
}

function evalCond(cond: Cond, att: CState, def: CState, battle: Battle): boolean {
  switch (cond) {
    case 'fear':
      return !!has(def, 'fear');
    case 'confusion':
      return !!has(def, 'confusion');
    case 'immobilized':
      return !!has(def, 'root') || !!has(def, 'stun');
    case 'marked':
      return !!has(def, 'mark');
    case 'lowHp40':
      return def.hp / def.effectiveMaxHp() < 0.4;
    case 'lowHp50':
      return def.hp / def.effectiveMaxHp() < 0.5;
    case 'selfLowHp40':
      return att.hp / att.effectiveMaxHp() < 0.4;
    case 'selfLowHp50':
      return att.hp / att.effectiveMaxHp() < 0.5;
    case 'hasEvasion':
      return !!has(att, 'evasion');
    case 'firstAttack':
      return !att.firstAttackUsed;
    case 'notActedLastTurn':
      return att.lastTurnSkipped;
    case 'slower':
      return def.stats.speed < att.stats.speed;
    case 'fearless':
      return !has(def, 'fear');
    case 'frightenedOrConfused':
      return !!has(def, 'fear') || !!has(def, 'confusion');
    case 'diseased':
      return def.statuses.some(
        (s) => s.kind === 'dot' && (s.source === 'disease' || s.source === 'poison'),
      );
  }
}

// Pre-combat damage preview: base + stat scaling, before variance/statuses.
export function estimateDamage(stats: Stats, ability: AbilityDef): number {
  const n = Math.max(1, ability.scaling.length);
  let dmg = ability.baseDamage;
  for (const s of ability.scaling) dmg += stats[s] * (CONFIG.damagePerStat / n);
  return Math.round(dmg);
}

export interface FxEvent {
  id: number;
  side: 'player' | 'enemy';
  kind: 'damage' | 'heal' | 'miss' | 'reflect';
  amount: number;
}

export class Battle {
  player: CState;
  enemy: CState;
  phase: 'intro' | 'active' | 'won' | 'lost' = 'intro';
  log: LogEntry[] = [];
  fx: FxEvent[] = [];
  lastActorKey: string | null = null;
  private fxSeq = 0;
  private battleTimeMs = 0;
  private enrageLevel = 0;
  onEvent?: () => void;

  pushFx(e: Omit<FxEvent, 'id'>) {
    this.fx.push({ ...e, id: ++this.fxSeq });
    if (this.fx.length > 30) this.fx.splice(0, this.fx.length - 30);
    this.onEvent?.();
  }

  constructor(playerBuild: PlayerBuild, enemyDef: {
    name: string; id: string; stats: Stats; moveset: AbilityDef[]; passive: PassiveDef;
    combatIdentity?: string;
  }, opts?: { playerHpFrac?: number }) {
    this.player = makeCombatant('player', playerBuild.name, playerBuild.stats, playerBuild.abilities, playerBuild.passive, playerBuild.ownerId);
    if (opts?.playerHpFrac !== undefined && opts.playerHpFrac < 1) {
      this.player.hp = Math.max(1, Math.round(this.player.effectiveMaxHp() * opts.playerHpFrac));
    }
    this.enemy = makeCombatant('enemy', enemyDef.name, enemyDef.stats, enemyDef.moveset, enemyDef.passive, enemyDef.id);
    this.enemy.lore = enemyDef.combatIdentity ?? '';
    this.logMsg(`${enemyDef.name} appears before you...`, 'enemy');
    this.logMsg(`Battle start — ${playerBuild.name} vs ${enemyDef.name}`, 'system');
  }

  private logMsg(text: string, tone: LogEntry['tone']) {
    this.log.push({ id: ++logId, text, tone });
    if (this.log.length > 200) this.log.splice(0, this.log.length - 200);
    this.onEvent?.();
  }

  note(text: string, tone: LogEntry['tone']) {
    this.logMsg(text, tone);
  }

  other(c: CState): CState {
    return c === this.player ? this.enemy : this.player;
  }

  effectiveMaxHp(c: CState): number {
    return effectiveMaxHp(c);
  }

  start() {
    this.phase = 'active';
    this.logMsg('FIGHT!', 'system');
    this.applyPassiveOpeners(this.player);
    this.applyPassiveOpeners(this.enemy);
  }

  private applyPassiveOpeners(c: CState) {
    // "Begins combat with (a X% )?evasion (bonus)? (for one turn)?"
    const m = c.passive.effects.join(' ').match(/begins combat with (?:a\s+)?(\d+)%?\s*evasion/i);
    if (m || /begins combat with evasion/i.test(c.passive.effects.join(' '))) {
      const mag = m ? parseInt(m[1], 10) / 100 : 0.4;
      const turns = /one turn/i.test(c.passive.effects.join(' ')) ? 1 : 2;
      c.statuses.push({ kind: 'evasion', label: 'Evasion', magnitude: mag, turns, fresh: true });
      this.logMsg(`${c.name} melts into the shadows.`, c.side === 'player' ? 'good' : 'bad');
    }
  }

  playerReady(): boolean {
    return this.player.atb >= 100 && this.phase === 'active' && this.player.alive;
  }

  enemyReady(): boolean {
    return this.enemy.atb >= 100 && this.phase === 'active' && this.enemy.alive;
  }

  tick(dtMs: number) {
    if (this.phase !== 'active') return;
    // Combat freezes while the player must choose an action
    if (this.playerReady()) return;
    const dt = dtMs / 1000;
    this.battleTimeMs += dtMs;
    // Enrage: if a battle drags past ~3 minutes, damage ramps up to force resolution
    if (this.battleTimeMs > 180000 + this.enrageLevel * 60000) {
      this.enrageLevel += 1;
      this.logMsg('The nightmare itself grows violent — damage surges!', 'system');
    }
    for (const c of [this.player, this.enemy]) {
      if (!c.alive) continue;
      if (c === this.player && this.playerReady()) continue; // wait for input
      const rate = atbRateFor(effectiveSpeed(c)) * atbMult(c, this.other(c));
      c.atb = Math.min(100, c.atb + rate * dt);
      if (c.atb >= 100 && c.alive) {
        this.performTurn(c);
      }
    }
    this.checkEnd();
  }

  // Called by UI when player picks an ability
  playerAct(abilityIndex: number) {
    if (!this.playerReady() || !this.player.alive) return;
    const silenced = has(this.player, 'silence');
    if (silenced && silenced.magnitude === abilityIndex) {
      this.logMsg(`${this.player.name}'s ${this.player.abilities[abilityIndex].name} is disabled!`, 'bad');
      return; // gauge stays full — pick another ability
    }
    const ability = this.player.abilities[abilityIndex];
    if (!ability) return;
    this.player.atb = 0;
    this.performAction(this.player, ability);
    this.finishTurn(this.player);
    this.checkEnd();
    this.onEvent?.();
  }

  private performTurn(c: CState) {
    if (!c.alive || this.phase !== 'active') return;
    // start-of-turn damage-over-time & regen
    this.tickDotsAndRegen(c);

    const stun = has(c, 'stun');
    if (stun) {
      c.atb = 0;
      c.lastTurnSkipped = true;
      stun.turns -= 1;
      this.logMsg(`${c.name} is stunned and loses their turn.`, c.side === 'player' ? 'bad' : 'good');
      if (stun.turns <= 0) c.statuses = c.statuses.filter((s) => s !== stun);
      this.finishTurn(c);
      return;
    }

    const sleep = has(c, 'sleep');
    if (sleep) {
      c.atb = 0;
      c.lastTurnSkipped = true;
      sleep.turns -= 1;
      this.logMsg(`${c.name} is asleep and loses their turn.`, c.side === 'player' ? 'bad' : 'good');
      if (sleep.turns <= 0) c.statuses = c.statuses.filter((s) => s !== sleep);
      this.finishTurn(c);
      return;
    }

    if (c === this.player) {
      // wait for UI input; gauge stays at 100
      return;
    }

    // Enemy (or any non-player) acts automatically
    const ability = this.pickEnemyAbility(c);
    c.atb = 0;
    if (!ability) {
      this.logMsg(`${c.name} is silenced — no ability can be used!`, c.side === 'player' ? 'good' : 'bad');
    } else {
      this.performAction(c, ability);
    }
    this.finishTurn(c);
  }

  private tickDotsAndRegen(c: CState) {
    const dots = c.statuses.filter((s) => s.kind === 'dot');
    for (const d of dots) {
      const dmg = Math.max(1, d.magnitude);
      this.dealDamage(c, dmg, 'dot', true);
      if (!c.alive) return;
    }
    // regen (blocked by healBlock)
    const healBlock = has(c, 'healBlock');
    const regen = c.statuses.filter((s) => s.kind === 'regen');
    const confusedEnemy = this.other(c).statuses.some((s) => s.kind === 'confusion');
    if (!healBlock) {
      for (const r of regen) {
        this.heal(c, Math.round(c.effectiveMaxHp() * r.magnitude), 'regen');
      }
      if (c.passiveMods.regenPct > 0) {
        this.heal(c, Math.round(c.effectiveMaxHp() * c.passiveMods.regenPct), 'regen');
      }
      if (c.passiveMods.regenWhileEnemyConfusedPct > 0 && confusedEnemy) {
        this.heal(c, Math.round(c.effectiveMaxHp() * c.passiveMods.regenWhileEnemyConfusedPct), 'regen');
      }
    }
    // signature: cornered fighter surges while nearly dead
    const ls = c.passiveMods.lastStand;
    if (ls && c.hp / c.effectiveMaxHp() < ls.below && !has(c, ls.kind)) {
      applyStatus(this, c, {
        kind: ls.kind, label: ls.label, magnitude: ls.magnitude,
        turns: ls.turns, chance: 1,
      }, c);
      this.logMsg(`${c.name} is cornered — ${ls.label} surges!`, c.side === 'player' ? 'good' : 'bad');
    }
  }

  private pickEnemyAbility(c: CState): AbilityDef | null {
    const silenced = has(c, 'silence');
    let pool = c.abilities;
    if (silenced) {
      pool = pool.filter((_, i) => i !== silenced.magnitude);
      if (!pool.length) return null; // everything disabled — loses the turn
    }
    const hpFrac = c.hp / c.effectiveMaxHp();
    const supportive = pool.filter((a) => {
      const p = getPlan(c, a);
      return p.healSelfPct > 0 || p.shieldPct > 0 || p.cleanseSelf !== 'none';
    });
    if (hpFrac < CONFIG.enemyHealThreshold && supportive.length && Math.random() < 0.5) {
      return supportive[Math.floor(Math.random() * supportive.length)];
    }
    // weight by estimated power
    const weights = pool.map((a) => {
      const p = getPlan(c, a);
      let w = a.baseDamage + a.scaling.reduce((s, k) => s + c.stats[k], 0) * 0.2;
      if (p.healSelfPct > 0 || p.shieldPct > 0) w += 40;
      if (a.baseDamage === 0 && p.healSelfPct === 0 && p.shieldPct === 0) w *= 0.4;
      return Math.max(1, w);
    });
    const total = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * total;
    for (let i = 0; i < pool.length; i++) {
      r -= weights[i];
      if (r <= 0) return pool[i];
    }
    return pool[pool.length - 1];
  }

  private performAction(c: CState, ability: AbilityDef) {
    if (!c.alive || this.phase !== 'active') return;
    const plan = getPlan(c, ability);
    const tone = c.side === 'player' ? 'player' : 'enemy';
    c.actionDamage = 0;
    this.logMsg(`${c.name} uses ${ability.name}!`, tone);

    // Self-damage (sacrifice)
    if (plan.selfDamagePct > 0) {
      const dmg = Math.max(1, Math.round(c.hp * plan.selfDamagePct));
      this.dealDamage(c, dmg, 'self', true);
      this.logMsg(`${c.name} sacrifices ${dmg} HP.`, 'system');
      if (!c.alive) return;
    }

    // Self heal / shield / buffs / cleanse
    if (plan.healSelfPct > 0) {
      const amt = Math.round(c.effectiveMaxHp() * plan.healSelfPct);
      this.heal(c, amt, 'ability');
    }
    if (plan.shieldPct > 0) {
      const amt = Math.round(c.effectiveMaxHp() * plan.shieldPct);
      c.statuses.push({ kind: 'shield', label: 'Shield', magnitude: amt, turns: 3, fresh: true });
      this.logMsg(`${c.name} gains a shield (${amt}).`, c.side === 'player' ? 'good' : 'bad');
    }
    for (const b of plan.buffSelf) {
      applyStatus(this, c, { ...b, turns: b.turns }, c);
    }
    if (plan.cleanseSelf !== 'none') {
      const before = c.statuses.length;
      const neg = c.statuses.filter((s) => NEGATIVE_KINDS.has(s.kind));
      const removeCount = plan.cleanseSelf === 'all' ? neg.length : Math.min(1, neg.length);
      const toRemove = new Set(neg.slice(0, removeCount));
      c.statuses = c.statuses.filter((s) => !toRemove.has(s));
      if (c.statuses.length < before) this.logMsg(`${c.name} is cleansed of afflictions.`, c.side === 'player' ? 'good' : 'bad');
    }

    // Choose target(s)
    const targets: CState[] = plan.all ? [this.other(c)] : [this.pickTarget(c)];

    // Remove/steal enemy buffs
    if (plan.removeBuffs > 0 || plan.stealBuff) {
      const foe = this.other(c);
      const buffs = foe.statuses.filter((s) => POSITIVE_KINDS.has(s.kind));
      const n = plan.stealBuff ? Math.min(1, buffs.length) : Math.min(plan.removeBuffs, buffs.length);
      for (let i = 0; i < n; i++) {
        const idx = Math.floor(Math.random() * buffs.length);
        const [removed] = buffs.splice(idx, 1);
        foe.statuses = foe.statuses.filter((s) => s !== removed);
        this.logMsg(`${foe.name}'s ${removed.label} is stripped away!`, c.side === 'player' ? 'good' : 'bad');
      }
    }

    // Damage
    const isDamaging = ability.baseDamage > 0 || plan.hits.some((h) => h > 0);
    if (isDamaging) {
      const hits = [...plan.hits];
      if (plan.bonusHitChance > 0 && Math.random() < plan.bonusHitChance) hits.push(0.5);
      for (const target of targets) {
        for (const mult of hits) {
          if (!c.alive || !target.alive || this.phase !== 'active') break;
          this.executeHit(c, target, ability, plan, mult);
        }
        if (target.alive && target !== c) {
          // on-hit debuffs & effects
          this.applyOnHitEffects(c, target, ability, plan);
          this.applyPassiveOnHit(c, target, ability);
        }
      }
      c.firstAttackUsed = true;
    } else {
      // pure utility — still apply on-hit effects to target
      for (const target of targets) {
        if (target !== c) this.applyOnHitEffects(c, target, ability, plan);
      }
    }

    // Lifesteal — fraction of damage actually dealt this action
    const lifestealPct = plan.healFromDamagePct + c.passiveMods.lifestealPct;
    if (lifestealPct > 0 && c.alive && c.actionDamage > 0) {
      this.heal(c, Math.round(c.actionDamage * lifestealPct), 'lifesteal');
    }

    c.lastTurnSkipped = false;
    this.lastActorKey = c.key;
  }

  private pickTarget(c: CState): CState {
    const foe = this.other(c);
    if (has(c, 'confusion') && Math.random() < CONFIG.confusionSelfHitChance) {
      this.logMsg(`${c.name} is confused and strikes at... itself!`, 'system');
      return c;
    }
    return foe;
  }

  private executeHit(att: CState, def: CState, ability: AbilityDef, plan: MovePlan, hitMult: number) {
    // Evasion check (per hit)
    const evasionStatus = has(def, 'evasion');
    let dodgeChance = 0;
    const marked = !!has(def, 'mark');
    const markedNoEvade = marked && def.passiveMods.markedNoEvade;
    if (!plan.ignoreEvasion && !markedNoEvade) {
      if (evasionStatus) dodgeChance += Math.min(0.85, evasionStatus.magnitude);
      dodgeChance += def.passiveMods.dodgeChance;
      if (def.passiveMods.dodgeVsStrongerPct > 0 &&
          att.stats.strength > def.stats.strength * 1.3) {
        dodgeChance += def.passiveMods.dodgeVsStrongerPct;
      }
      dodgeChance = Math.min(0.85, dodgeChance);
      if (Math.random() < dodgeChance) {
        this.logMsg(`${def.name} evades the attack!`, def.side === 'player' ? 'good' : 'bad');
        this.pushFx({ side: def.side, kind: 'miss', amount: 0 });
        if (def.passiveMods.hasteOnEvadePct > 0) {
          applyStatus(this, def, {
            kind: 'haste', label: 'Adrenaline', magnitude: def.passiveMods.hasteOnEvadePct,
            turns: 2, chance: 1,
          }, def);
        }
        return;
      }
    } else if (markedNoEvade && evasionStatus) {
      this.logMsg(`${def.name} is marked — evasion fails!`, 'system');
    }

    const dmg = this.computeDamage(att, def, ability, plan, hitMult);
    const dealt = this.dealDamage(def, dmg, ability.type, false, att);
    att.actionDamage += dealt;

    // Counterattack (Xenomorph)
    if (def.alive && att.alive && ability.type === 'Physical' && def.passiveMods.counterMeleePct > 0) {
      const counter = Math.max(1, Math.round(def.stats.strength * def.passiveMods.counterMeleePct));
      this.dealDamage(att, counter, 'counter', true, def);
      this.logMsg(`${def.name} counterattacks for ${counter}!`, def.side === 'player' ? 'good' : 'bad');
    }
  }

  computeDamage(att: CState, def: CState, ability: AbilityDef, plan: MovePlan, hitMult: number): number {
    const n = Math.max(1, ability.scaling.length);
    let dmg = ability.baseDamage * hitMult;
    for (const s of ability.scaling) {
      dmg += att.stats[s] * (CONFIG.damagePerStat / n) * statDownFactor(att, s);
    }

    // conditional bonuses (move + passive), capped — negatives allowed (penalties)
    let bonus = 0;
    for (const cb of [...plan.conditional, ...att.passiveMods.bonusDamage]) {
      if (evalCond(cb.cond, att, def, this)) bonus += cb.pct;
    }
    bonus = Math.max(-0.5, Math.min(bonus, 0.6));
    if (bonus !== 0) dmg *= 1 + bonus;

    // attacker-type damage modifiers
    if (ability.type === 'Paranormal') dmg *= att.passiveMods.paranormalDamageDealtMult;

    // trap bonus
    if (plan.trapTag && att.passiveMods.trapBonusPct > 0) dmg *= 1 + att.passiveMods.trapBonusPct;

    // attacker multipliers
    dmg *= atkMult(att, ability);
    // desperation damage while nearly dead (Regular Dude etc.)
    if (att.passiveMods.lowHpDamageMult &&
        att.hp / att.effectiveMaxHp() < att.passiveMods.lowHpDamageMult.below) {
      dmg *= att.passiveMods.lowHpDamageMult.mult;
    }
    // per-turn damage ramp (escalation passives)
    if (att.passiveMods.rampPerTurnPct > 0 && att.rampStacks > 0) {
      dmg *= 1 + Math.min(att.rampStacks * att.passiveMods.rampPerTurnPct, att.passiveMods.rampMaxPct);
    }
    // every-Nth-turn burst (SCP-939's loop, Pyramid Head's judgment)
    if (att.passiveMods.everyNthTurnEvery > 0 &&
        (att.rampStacks + 1) % att.passiveMods.everyNthTurnEvery === 0) {
      dmg *= 1 + att.passiveMods.everyNthTurnPct;
    }
    // first turn of combat
    if (att.rampStacks === 0 && att.passiveMods.firstTurnDamagePct > 0) {
      dmg *= 1 + att.passiveMods.firstTurnDamagePct;
    }
    // per-knockout ramp (Wendigo's hunger, Nemesis's momentum)
    if (att.killStacks > 0 && att.passiveMods.killRampPct > 0) {
      dmg *= 1 + att.killStacks * att.passiveMods.killRampPct;
    }
    // area / multi-hit specialization
    if (plan.all && att.passiveMods.aoeDamageDealtMult > 0) dmg *= 1 + att.passiveMods.aoeDamageDealtMult;
    if (plan.hits.filter((h) => h > 0).length > 1 && att.passiveMods.multiHitDamageDealtMult > 0)
      dmg *= 1 + att.passiveMods.multiHitDamageDealtMult;
    // per-type damage bonuses
    if (ability.type === 'Physical') dmg *= att.passiveMods.physDamageDealtMult;
    if (ability.type === 'Intelligence-Based') dmg *= att.passiveMods.intDamageDealtMult;
    if (has(att, 'nextAtkUp')) {
      const s = has(att, 'nextAtkUp')!;
      dmg *= 1 + s.magnitude;
      s.turns = 0; // consumed
      att.statuses = att.statuses.filter((x) => x !== s);
    }
    // defender damage-taken modifiers
    let taken = dmg;
    const pierce = Math.max(plan.piercePct, att.passiveMods.passivePiercePct || 0);
    for (const s of def.statuses) {
      if (s.kind === 'defDown' || s.kind === 'defUp') {
        const eff = s.magnitude * (1 - pierce);
        const applies = !s.vsType || s.vsType === 'all' || s.vsType === ability.type;
        if (applies) taken *= s.kind === 'defDown' ? 1 + eff : 1 - eff;
      }
      if (s.kind === 'statDown' && s.statPct &&
          (s.statKey === 'defense' || s.statKey === 'physical_defense' || s.statKey === 'paranormal_resistance')) {
        const eff = s.statPct * (1 - pierce);
        const vs = s.statKey === 'physical_defense' ? 'Physical' : s.statKey === 'paranormal_resistance' ? 'Paranormal' : 'all';
        if (vs === 'all' || vs === ability.type) taken *= 1 + eff;
      }
      if (s.kind === 'mark') taken *= 1.15;
      if (s.kind === 'exposed') taken *= 1 + s.magnitude;
    }
    // Thing: repeated damage from the same attack type is reduced
    if (def.lastHitType === ability.type && def.passiveMods.repeatTypeResist > 0) {
      taken *= 1 - def.passiveMods.repeatTypeResist;
    }
    // first-attack damage reduction (Skinwalker etc.)
    if (!def.hasBeenHit) taken *= def.passiveMods.firstHitDamageTakenMult;
    // Jigsaw: low resistance to direct physical damage
    if (ability.type === 'Physical') taken *= def.passiveMods.physVulnMult;
    // Sadako: cursed enemies deal less damage to her
    if (def.passiveMods.weakVsAfflictedPct > 0 &&
        att.statuses.some((s) => s.kind === 'dot')) {
      taken *= 1 - def.passiveMods.weakVsAfflictedPct;
    }
    // Dracula: takes bonus damage while weakened
    if (def.passiveMods.lowHpTakenMult &&
        def.hp / def.effectiveMaxHp() < def.passiveMods.lowHpTakenMult.below) {
      taken *= def.passiveMods.lowHpTakenMult.takenMult;
    }
    // bonus vs enemies already suffering damage over time
    if (att.passiveMods.bonusVsDotPct > 0 && def.statuses.some((s) => s.kind === 'dot')) {
      taken *= 1 + att.passiveMods.bonusVsDotPct;
    }
    // pierce also cuts into the defender's innate resistances
    const pierceResist = (mult: number) => 1 - (1 - mult) * (1 - pierce);
    taken *= pierceResist(def.passiveMods.damageTakenMult);
    if (ability.type === 'Physical') taken *= pierceResist(def.passiveMods.physDamageTakenMult);
    if (ability.type === 'Paranormal') taken *= pierceResist(def.passiveMods.paranormalDamageTakenMult);

    // Pale Man: DR only while he didn't act last turn (was stunned etc.)
    if (def.lastTurnSkipped) {
      const wm = def.passive.effects.join(' ').match(/reduces incoming damage by (\d+)% while not attacking/i);
      if (wm) taken *= 1 - parseInt(wm[1], 10) / 100;
    }

    // enrage damage ramp
    taken *= 1 + this.enrageLevel * 0.35;

    // variance
    const variance = 1 + (Math.random() * 2 - 1) * CONFIG.damageVariance;
    const result = Math.max(1, Math.round(taken * variance));
    if (Number.isNaN(result)) {
      console.log('NANDBG', JSON.stringify({
        ability: ability.name, base: ability.baseDamage, scaling: ability.scaling,
        attStats: att.stats, planHits: plan.hits, attStatuses: att.statuses,
        defStatuses: def.statuses, attPassive: att.passiveMods, defPassive: def.passiveMods,
        taken, dmg, pierce,
      }));
    }
    return result;
  }

  private applyOnHitEffects(att: CState, def: CState, ability: AbilityDef, plan: MovePlan) {
    // delay target's next action
    if (plan.delayTargetNext && def.alive) {
      applyStatus(this, def, { kind: 'stun', label: 'Interrupted', magnitude: 0, turns: 1, chance: 1 }, att);
    }
    for (const spec of plan.debuff) {
      // silence disables one random ability — magnitude stores its index
      const magnitude = spec.kind === 'silence'
        ? Math.floor(Math.random() * def.abilities.length)
        : spec.kind === 'dot' ? this.dotMagnitude(att, ability) : spec.magnitude;
      applyStatus(this, def, {
        kind: spec.kind,
        label: spec.label,
        magnitude,
        turns: spec.turns + (att.passiveMods.statDropDurationBonus || 0),
        chance: spec.chance,
        source: spec.source,
        statKey: spec.statKey,
        statPct: spec.kind === 'statDown' ? spec.magnitude : undefined,
        vsType: spec.vsType,
      }, att);
    }
  }

  // Signature passive procs — fire once per damaging move use, after hit effects
  private applyPassiveOnHit(att: CState, def: CState, ability: AbilityDef) {
    for (const spec of att.passiveMods.onHitStatus) {
      if (spec.kind === 'dot') {
        applyStatus(this, def, {
          kind: 'dot',
          label: spec.label,
          magnitude: this.dotMagnitude(att, ability),
          turns: spec.turns + (att.passiveMods.statDropDurationBonus || 0),
          chance: spec.chance,
          source: spec.source as any,
        }, att);
      } else {
        applyStatus(this, def, {
          ...spec,
          turns: spec.turns + (att.passiveMods.statDropDurationBonus || 0),
        }, att);
      }
    }
    if (att.passiveMods.stealBuffOnHitChance > 0 &&
        Math.random() < att.passiveMods.stealBuffOnHitChance) {
      const buffs = def.statuses.filter((s) => POSITIVE_KINDS.has(s.kind));
      if (buffs.length) {
        const [removed] = buffs.splice(Math.floor(Math.random() * buffs.length), 1);
        def.statuses = def.statuses.filter((s) => s !== removed);
        this.logMsg(`${att.name} steals ${def.name}'s ${removed.label}!`, att.side === 'player' ? 'good' : 'bad');
      }
    }
  }

  private dotMagnitude(att: CState, ability: AbilityDef): number {
    const n = Math.max(1, ability.scaling.length);
    let s = 0;
    for (const k of ability.scaling) s += att.stats[k];
    const avg = s / n;
    return Math.round(20 + avg * 0.09 + ability.baseDamage * 0.18);
  }

  dealDamage(target: CState, raw: number, source: string, trueDamage = false, attacker?: CState): number {
    if (!target.alive) return 0;
    const ATTACK_TYPES = ['Physical', 'Paranormal', 'Intelligence-Based', 'Hybrid'];
    if (ATTACK_TYPES.includes(source)) {
      target.hasBeenHit = true;
      target.lastHitType = source;
    }
    let dmg = raw;
    if (!trueDamage) {
      // shield absorbs
      const shield = target.statuses.find((s) => s.kind === 'shield');
      if (shield && shield.magnitude > 0) {
        const absorbed = Math.min(shield.magnitude, dmg);
        shield.magnitude -= absorbed;
        dmg -= absorbed;
        if (shield.magnitude <= 0) target.statuses = target.statuses.filter((s) => s !== shield);
        if (dmg <= 0) {
          this.logMsg(`${target.name}'s shield absorbs the blow.`, target.side === 'player' ? 'good' : 'bad');
          return 0;
        }
      }
    }
    const hpBefore = target.hp;
    target.hp = Math.max(0, target.hp - dmg);
    const dealt = hpBefore - target.hp;
    const tone: LogEntry['tone'] = target.side === 'player' ? 'bad' : 'good';
    this.logMsg(`${target.name} takes ${dealt} damage.`, tone);
    if (dealt > 0) {
      this.pushFx({ side: target.side, kind: 'damage', amount: dealt });
      // damage jolts the target awake
      const sl = target.statuses.find((s) => s.kind === 'sleep');
      if (sl) {
        target.statuses = target.statuses.filter((s) => s !== sl);
        this.logMsg(`${target.name} is jolted awake!`, 'system');
      }
      // reflect / thorns — % of damage taken bounced back at the attacker
      if (!trueDamage && attacker && attacker !== target && attacker.alive) {
        let rp = target.passiveMods.reflectPct;
        for (const s of target.statuses) if (s.kind === 'reflect') rp += s.magnitude;
        const physOnly = target.passiveMods.reflectPhysOnly ||
          target.statuses.some((s) => s.kind === 'reflect' && s.label === 'Physical Reflect');
        if (rp > 0 && (!physOnly || source === 'Physical')) {
          const ref = Math.max(1, Math.round(dealt * rp));
          this.dealDamage(attacker, ref, 'reflect', true, target);
          this.logMsg(`${target.name} reflects ${ref} damage!`, target.side === 'player' ? 'good' : 'bad');
        }
      }
      // signature: chance to shake off a debuff when hit
      if (target.passiveMods.cleanseOnHitChance > 0 &&
          Math.random() < target.passiveMods.cleanseOnHitChance) {
        const negs = target.statuses.filter((s) => NEGATIVE_KINDS.has(s.kind));
        if (negs.length) {
          const rem = negs[Math.floor(Math.random() * negs.length)];
          target.statuses = target.statuses.filter((s) => s !== rem);
          this.logMsg(`${target.name} shakes off ${rem.label}!`, target.side === 'player' ? 'good' : 'bad');
        }
      }
    }

    // cheat death (physOnly passives only cheat vs physical damage)
    const cheatBlocked = target.passiveMods.cheatDeathPhysOnly && source !== 'Physical';
    if (target.hp <= 0 && target.passiveMods.cheatDeath && !target.usedCheatDeath && !cheatBlocked) {
      target.usedCheatDeath = true;
      target.hp = 1;
      this.logMsg(`${target.name} refuses to die — death itself recoils!`, target.side === 'player' ? 'good' : 'bad');
      return dealt;
    }
    if (target.hp <= 0) {
      target.alive = false;
      target.hp = 0;
      if (attacker && attacker !== target) attacker.killStacks += 1;
      this.logMsg(`${target.name} is defeated!`, target.side === 'player' ? 'good' : 'bad');
    }
    return dealt;
  }

  heal(target: CState, amount: number, _source: string) {
    if (!target.alive) return;
    if (target.statuses.some((s) => s.kind === 'healBlock')) {
      this.logMsg(`${target.name}'s healing is blocked.`, 'system');
      return;
    }
    // cannotBeHealed only blocks ability-based heals — passive regen/lifesteal still work
    if (target.passiveMods.cannotBeHealed && _source === 'ability') {
      this.logMsg(`${target.name} cannot be healed.`, 'system');
      return;
    }
    const max = target.effectiveMaxHp();
    const real = Math.min(Math.round(amount * (target.passiveMods.healMult || 1)), max - target.hp);
    if (real > 0) {
      target.hp += real;
      this.logMsg(`${target.name} recovers ${real} HP.`, target.side === 'player' ? 'good' : 'bad');
      this.pushFx({ side: target.side, kind: 'heal', amount: real });
    }
  }

  private finishTurn(c: CState) {
    // escalation passives ramp up once per turn
    if (c.alive) c.rampStacks += 1;
    // decrement durations (statuses applied this turn don't tick yet)
    for (const s of [...c.statuses]) {
      if (s.fresh) {
        s.fresh = false;
        continue;
      }
      if (s.turns > 0) {
        s.turns -= 1;
        if (s.turns <= 0) {
          c.statuses = c.statuses.filter((x) => x !== s);
          if (NEGATIVE_KINDS.has(s.kind) || POSITIVE_KINDS.has(s.kind)) {
            this.logMsg(`${c.name}'s ${s.label} wears off.`, 'system');
          }
        }
      }
    }
    // clamp hp to effective max (endurance statDown)
    const max = c.effectiveMaxHp();
    if (c.hp > max) c.hp = max;
  }

  private checkEnd() {
    if (this.phase !== 'active') return;
    if (!this.enemy.alive) {
      this.phase = 'won';
      this.logMsg(`${this.enemy.name} is destroyed. Victory is yours!`, 'good');
    } else if (!this.player.alive) {
      this.phase = 'lost';
      this.logMsg(`${this.player.name} has fallen...`, 'bad');
    }
  }
}
