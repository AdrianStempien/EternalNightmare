import { CHARACTERS } from './src/data/characters';
import { parseMove, parsePassive } from './src/data/mechanics';

function normPlan(p: any) {
  return JSON.stringify(p, (k, v) => (v instanceof Set ? [...v].sort() : v));
}

let dead = 0;
for (const c of CHARACTERS) {
  const basePassive = normPlan(parsePassive(c.passive));
  for (let i = 0; i < c.passive.effects.length; i++) {
    const p2 = { ...c.passive, effects: c.passive.effects.filter((_, j) => j !== i) };
    if (normPlan(parsePassive(p2)) === basePassive) {
      console.log(`PASSIVE-DEAD ${c.name}: ${c.passive.effects[i]}`);
      dead++;
    }
  }
  for (const m of c.moveset) {
    const baseMove = normPlan(parseMove(m));
    for (let i = 0; i < m.effects.length; i++) {
      const m2 = { ...m, effects: m.effects.filter((_, j) => j !== i) };
      if (normPlan(parseMove(m2)) === baseMove) {
        console.log(`MOVE-DEAD ${c.name} / ${m.name}: ${m.effects[i]}`);
        dead++;
      }
    }
  }
}
console.log(`\n${dead} dead effect lines`);
