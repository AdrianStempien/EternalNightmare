import { CHARACTERS } from './src/data/characters';
import { parseMove, parsePassive } from './src/data/mechanics';

for (const c of CHARACTERS) {
  console.log(`\n===== ${c.name} =====`);
  for (const m of c.moveset) {
    const p = parseMove(m);
    const parts: string[] = [];
    if (p.hits.length > 1 || p.bonusHitChance) parts.push(`hits=${JSON.stringify(p.hits)}+${p.bonusHitChance}`);
    if (p.all) parts.push('AOE');
    if (p.selfDamagePct) parts.push(`selfDmg=${p.selfDamagePct}`);
    if (p.healSelfPct) parts.push(`heal=${p.healSelfPct}`);
    if (p.healFromDamagePct) parts.push(`ls=${p.healFromDamagePct}`);
    if (p.shieldPct) parts.push(`shield=${p.shieldPct}`);
    if (p.cleanseSelf !== 'none') parts.push(`cleanse=${p.cleanseSelf}`);
    if (p.buffSelf.length) parts.push(`buffs=[${p.buffSelf.map(b=>`${b.kind}:${b.magnitude}x${b.turns}`).join(',')}]`);
    if (p.debuff.length) parts.push(`debuffs=[${p.debuff.map(d=>`${d.kind}${d.statKey?':'+d.statKey:''}${d.source?':'+d.source:''} m=${d.magnitude} t=${d.turns} c=${d.chance}`).join(',')}]`);
    if (p.piercePct) parts.push(`pierce=${p.piercePct}`);
    if (p.removeBuffs) parts.push(`rmBuffs=${p.removeBuffs}`);
    if (p.stealBuff) parts.push('stealBuff');
    if (p.delayTargetNext) parts.push('interrupt');
    if (p.ignoreEvasion) parts.push('noEvade');
    if (p.conditional.length) parts.push(`cond=[${p.conditional.map(x=>`${x.cond}+${x.pct}`).join(',')}]`);
    if (p.trapTag) parts.push('trap');
    console.log(`  ${m.name} [${m.type} base=${m.baseDamage}] ${parts.join(' ')}`);
    for (const e of m.effects) console.log(`      - ${e}`);
  }
  const pm = parsePassive(c.passive);
  console.log(`  PASSIVE ${c.passive.name}: taken=${pm.damageTakenMult} phys=${pm.physDamageTakenMult} par=${pm.paranormalDamageTakenMult} regen=${pm.regenPct} dodge=${pm.dodgeChance} atb=${pm.atbRateMult} immun=${[...pm.immunities].join(',')} bonus=[${pm.bonusDamage.map(b=>b.cond+'+'+b.pct)}] cheat=${pm.cheatDeath} counter=${pm.counterMeleePct} trap=${pm.trapBonusPct} healFear=${pm.healOnEnemyFearedPct} regenConf=${pm.regenWhileEnemyConfusedPct} lifesteal=${pm.lifestealPct}`);
  for (const e of c.passive.effects) console.log(`      * ${e}`);
}
