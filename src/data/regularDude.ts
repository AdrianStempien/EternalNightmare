import type { CharacterDef } from '../types';

// "Regular Dude" — really hard mode. A mortal nobody dropped into the nightmare.
// Deliberately NOT part of the CHARACTERS roster: he can't be drafted as an
// opponent reward source, but enemies can still drop their spoils on him.
export const REGULAR_DUDE: CharacterDef = {
  id: 'regular-dude',
  name: 'Regular Dude',
  source: 'Everyday Life — just a guy who happened to be there',
  lore: 'No powers. No legend. No chance. Just a man with a pulse and a bad attitude.',
  combatIdentity:
    'A completely ordinary human. No supernatural affinity, no combat training beyond street scraps. The nightmare does not know what to do with him — which is the only advantage he has.',
  stats: {
    strength: 272,
    speed: 305,
    endurance: 285,
    paranormal_abilities: 12,
    intelligence: 278,
  },
  moveset: [
    {
      id: 'dude-pipe',
      name: 'Pipe Swing',
      ownerName: 'Regular Dude',
      type: 'Physical',
      description: 'A length of steel plumbing, swung with sincere rage.',
      baseDamage: 68,
      scaling: ['strength'],
      effects: ['Deals 25% additional damage against Immobilized enemies'],
    },
    {
      id: 'dude-secondwind',
      name: 'Second Wind',
      ownerName: 'Regular Dude',
      type: 'Physical',
      description: 'He catches his breath behind a parked car and keeps walking. So do you — for now.',
      baseDamage: 0,
      scaling: [],
      effects: [
        'Restores 28% maximum HP',
        'Grants Evasion for two turns',
      ],
    },
    {
      id: 'dude-brick',
      name: 'Brick to the Face',
      ownerName: 'Regular Dude',
      type: 'Physical',
      description: 'Foundation-grade masonry. Foundation-grade pain.',
      baseDamage: 88,
      scaling: ['strength'],
      effects: ['Ignores 15% of physical defense'],
    },
    {
      id: 'dude-scheme',
      name: 'Improvised Trap',
      ownerName: 'Regular Dude',
      type: 'Intelligence-Based',
      description: 'A tripwire, a bucket, and a bad plan. It worked on the guy who mugged him.',
      baseDamage: 74,
      scaling: ['intelligence'],
      effects: ['Has a 25% chance to Immobilize the target for one turn'],
    },
  ],
  passive: {
    id: 'dude-passive',
    name: 'Cornered Animal',
    ownerName: 'Regular Dude',
    description:
      'A normal man backed into a corner is still a dangerous thing. The closer death gets, the harder he swings.',
    effects: [
      'Deals 25% additional damage while below 50% HP',
      'Reduces incoming damage by 25%',
      'Regenerates 4% maximum HP each turn',
      'Immune to ordinary fear',
      'Cannot be immobilized',
    ],
  },
};
