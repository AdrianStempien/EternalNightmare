import { CHARACTERS } from './src/data/characters';
import { parseMove, parsePassive } from './src/data/mechanics';

function norm(p: any) {
  return JSON.stringify(p, (k, v) => (v instanceof Set ? [...v].sort() : v));
}
const seen = new Map<string, string[]>();
for (const c of CHARACTERS) {
  const kit = c.moveset.map(m => {
    const p = parseMove(m);
    return norm({ t: m.type, b: m.baseDamage, s: m.scaling, ...p });
  }).sort().join('||') + '###' + norm(parsePassive(c.passive));
  const key = kit;
  if (!seen.has(key)) seen.set(key, []);
  seen.get(key)!.push(c.name);
}
let dupes = 0;
for (const [k, names] of seen) {
  if (names.length > 1) { dupes++; console.log('DUPLICATE KIT:', names.join(' + ')); }
}
console.log(dupes === 0 ? 'All 86 kits mechanically unique' : dupes + ' duplicate groups');
