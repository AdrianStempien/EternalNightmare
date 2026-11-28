import { CHARACTERS } from './src/data/characters';
import { Battle, type PlayerBuild, getPlan } from './src/systems/engine';
import { pickOpponent, pickThreeStarters, buildFromCharacter } from './src/systems/run';
import type { AbilityDef } from './src/types';

function runBattle(player: PlayerBuild, enemy: any, hpFrac: number) {
  const b = new Battle(player, enemy, { playerHpFrac: hpFrac });
  b.start();
  let guard = 0, ticks = 0;
  while (b.phase === 'active' && guard++ < 60000) {
    b.tick(100); ticks++;
    if (b.playerReady()) {
      const hpFracNow = b.player.hp / b.player.effectiveMaxHp();
      // use defensive/utility when hurt
      let pick = -1;
      if (hpFracNow < 0.45) {
        for (let i = 0; i < b.player.abilities.length; i++) {
          const p = getPlan(b.player as any, b.player.abilities[i]);
          if (p.healSelfPct > 0 || p.shieldPct > 0 || p.cleanseSelf !== 'none') { pick = i; break; }
        }
      }
      if (pick < 0) {
        let bestScore = -1;
        b.player.abilities.forEach((a: AbilityDef, i: number) => {
          const score = a.baseDamage + a.scaling.reduce((s: number, k: any) => s + (b.player.stats as any)[k], 0);
          if (score > bestScore) { bestScore = score; pick = i; }
        });
      }
      b.playerAct(pick);
    }
  }
  return { b, secs: ticks / 10 };
}

let wins = 0, total = 0, totSecs = 0;
const starters = pickThreeStarters();
for (const c of starters) {
  const build = buildFromCharacter(c);
  for (let i = 0; i < 15; i++) {
    const foe = pickOpponent(build.stats, new Set([c.id]), 1);
    const { b, secs } = runBattle(build, foe, 1);
    total++; totSecs += secs;
    if (b.phase === 'won') wins++;
  }
}
console.log(`battle-1 winrate: ${wins}/${total} = ${(wins/total*100).toFixed(0)}%, avg battle ${ (totSecs/total).toFixed(0) }s`);

const keys = ['strength','speed','endurance','paranormal_abilities','intelligence'] as const;
for (let run = 0; run < 6; run++) {
  const c = CHARACTERS[Math.floor(Math.random() * CHARACTERS.length)];
  const build = buildFromCharacter(c);
  const defeated = new Set<string>([c.id]);
  let hpFrac = 1;
  for (let battleNum = 1; battleNum <= 29; battleNum++) {
    const foe = pickOpponent(build.stats, defeated, battleNum);
    const { b } = runBattle(build, foe, hpFrac);
    if (b.phase !== 'won') { console.log(`run ${run} (${c.name}): died at battle ${battleNum} vs ${foe.name}`); break; }
    defeated.add(foe.id);
    let bk = keys[0], bv = -1;
    for (const k of keys) { const v = (foe.stats as any)[k]; if (v > bv) { bv = v; bk = k; } }
    (build.stats as any)[bk] = Math.min(1000, (build.stats as any)[bk] + bv * 0.10);
    hpFrac = Math.min(1, b.player.hp / b.player.effectiveMaxHp() + 0.3);
    if (battleNum === 29) console.log(`run ${run}: COMPLETED roster as ${c.name}`);
  }
}

// action-count stats: average actions per side per battle
let actP = 0, actE = 0, nb = 0;
for (const c of CHARACTERS.slice(0, 10)) {
  const build = buildFromCharacter(c);
  for (let i = 0; i < 3; i++) {
    const foe = pickOpponent(build.stats, new Set([c.id]), 3);
    const b = new Battle(build, foe, { playerHpFrac: 1 });
    b.start();
    let guard = 0;
    const p0 = b.log.length;
    while (b.phase === 'active' && guard++ < 60000) {
      b.tick(100);
      if (b.playerReady()) {
        let best = 0, bs = -1;
        b.player.abilities.forEach((a: AbilityDef, i2: number) => {
          const s = a.baseDamage + a.scaling.reduce((x: number, k: any) => x + (b.player.stats as any)[k], 0);
          if (s > bs) { bs = s; best = i2; }
        });
        b.playerAct(best);
      }
    }
    const uses = b.log.slice(p0).filter(l => l.text.includes(' uses ')).length;
    actP += uses; // total actions both sides
    nb++;
  }
}
console.log(`avg total actions per battle: ${(actP/nb).toFixed(1)}`);
