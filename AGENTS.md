# ETERNAL NIGHTMARE

Browser-based horror crossover RPG (React + TypeScript + Vite). Turn-based ATB combat, 30-character roster, roguelite progression.

## Commands
- `npm run dev` — dev server (http://localhost:5173)
- `npm run build` — typecheck + production build
- `npx tsx <file>` — run headless sims/tests (engine is UI-independent)

## Architecture
- `src/data/characters.json` — the 30-character dataset (stats 0–1000, 4 moves each, 1 passive). Loaded/normalized in `src/data/characters.ts`.
- `src/data/mechanics.ts` — parses free-text ability/passive effects into structured `MovePlan`/`PassiveMods` (status effects, conditional bonuses, immunities). Extend here for new mechanics.
- `src/systems/engine.ts` — `Battle` class: real-time ATB gauges, damage calc, status effects, enemy AI, combat log.
- `src/systems/config.ts` — all balance constants (HP formula, ATB rates, damage scaling).
- `src/systems/run.ts` — starter draft, opponent generation (fog-of-war safe), reward generation/application.
- `src/hooks/useGame.ts` — screen state machine + localStorage save/load (`eternal-nightmare-save-v1`). HP fraction carries between battles (+30% recovery on victory).
- `src/components/` — UI screens. Enemy stats are never rendered; only names, lore, ability descriptions.

## Notes
- Damage: `baseDamage + sum(scalingStat * 0.20 / scalingCount)` ±10%, modified by statuses/passives.
- ATB rate: `min(65, 15 + speed*0.045)` %/sec.
- Max HP: `80 + endurance*6`.
- Balance was tuned via headless sims; expect ~50% battle-1 winrate vs even foes, deep runs for strong drafts.
