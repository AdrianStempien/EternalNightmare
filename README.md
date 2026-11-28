# Eternal Nightmare

*A turn-based horror RPG where you are the monster — or the meat.*

You are one of **86 nightmares** given form: vengeful spirits, cosmic entities, slashers, creatures, gods, and one regular guy who wandered in where he shouldn't have. Draft a fighter, survive an endless hunt through the roster, steal power from everything you defeat, and climb until nothing left can hurt you — or until something finally does.

**Play it:** https://adrianstempien.github.io/EternalNightmare/

## How to Play

- **Draft** — pick 1 of 3 randomly offered nightmares (weak ones are common; the gods are a lottery ticket)
- **Battle** — real-time ATB combat: abilities charge over time, you pick them as they fill
- **Rewards** — after each victory choose: absorb a stat, steal the foe's passive, or learn one of their moves
- **Events** — sometimes (~10%) the hunt pauses for a creepy interlude: shrines, peddlers, radio static. Risk HP for power
- **Bosses** — every 10th battle is the strongest horror still standing. Bigger reward. Much bigger problem
- **Goal** — defeat every character in the roster. There is no final boss. There is only the next one

Controls: click abilities when their ATB bar fills. `1x/2x` toggles battle speed. `Esc` pauses.

## The Roster

Eighty-six fighters across every horror canon:

- **Japanese curses** — Sadako Yamamura, Kuchisake-onna, The Ruling Family's legacy
- **Slashers & stalkers** — Freddy Krueger, Jason's ilk, Ghostface, Leatherface, The Rake, Eyeless Jack
- **Cosmic horror** — Cthulhu, Nyarlathotep, Dagon, the Scarlet King (SCP-001), the Sarkic and Broken God deities
- **SCP anomalies** — 173, 096, 682, 939, 3999, the Scarlet King, and more
- **Gothic & occult** — Dracula, Nosferatu, Valak, The Babadook, Bathsheba Sherman, Baba Yaga, Krampus
- **Modern terrors** — Jeff the Killer, Huggy Wuggy, M3GAN, Herobrine, The Partygoers, Baldi
- **Monsters** — the five Blobs, Facehugger, Clicker, Xenomorph Queen, SCP-682, Leviathan
- **Demons** — Satan, Beelzebub, Vecna, Thanatos, Death, Yaldabaoth, Mekhane

Every fighter has a unique kit: signature abilities, a custom passive, status effects (fear, confusion, silence, sleep, corrosion, reflect, exposed…), multi-hit combos, self-sacrifice nukes, and execute bonuses. No two play the same.

## Lore

The Nightmare does not begin. It has always been there — a wound in the world where the dead accumulate, where final girls become final ghosts, where gods dream and dreams eat.

You woke inside it. Now you hunt through it.

Each fighter you defeat doesn't stay dead — their power flows into you. Their speed becomes your speed. Their curse becomes your curse. Their kit becomes yours. This is the only way out: become the thing the nightmare fears most.

Somewhere near the bottom of the Codex, a regular dude walks in. No powers. No chance. He thinks he can win anyway.

He can't. But you can play as him.

## Tech

- **Vite + React + TypeScript**
- Text-driven combat engine — every ability and passive is written in plain English and parsed into structured mechanics (`src/data/mechanics.ts`)
- 86 characters, ~340 abilities, 20+ status effects
- Autosaving runs, boss battles, random events, damage numbers, screen shake

## Dev tools

```bash
npm install
npm run dev      # local dev server
npm run build    # production build → dist/
npx tsx sim.ts   # headless balance simulation
npx tsx audit.ts # dump every kit's parsed mechanics
npx tsx deadcheck.ts # find effect lines that parse to nothing
```

## Credits

Built with Devin. All characters are used for parody/horror-fan-work purposes — they're nightmares, not endorsements.
