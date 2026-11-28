import type { ReactNode } from 'react';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="guide-section">
      <h3>{title}</h3>
      <div className="guide-body">{children}</div>
    </section>
  );
}

const STATUSES: [string, string][] = [
  ['Afflictions (Bleeding, Poison, Burning, Madness, etc.)', 'Damage every turn. Different sources — some creatures are immune to specific types.'],
  ['Stun / Sleep / Interrupted', 'Skips the victim\'s next action entirely.'],
  ['Immobilized', 'ATB gauge fills at 30% speed — the victim rarely acts.'],
  ['Slowed / Haste', 'ATB gauge fills slower / faster.'],
  ['Weakened (Attack Down)', 'Deals less damage.'],
  ['Defense Down / Stat Drain', 'Takes more damage / loses a core attribute temporarily.'],
  ['Accuracy Down', 'Deals reduced damage.'],
  ['Healing Blocked', 'Cannot recover HP while active.'],
  ['Buffs Disabled', 'Positive effects cannot be applied.'],
  ['Fear / Confusion', 'Confused fighters may strike themselves; Fear enables bonus damage for many hunters.'],
  ['Marked', 'Takes +15% damage from all attacks.'],
  ['Exposed', 'Armor and defenses laid bare — the victim takes bonus damage from every hit.'],
  ['Silenced', 'One of the victim\'s abilities is disabled for a duration.'],
  ['Evasion', 'Chance to dodge each incoming hit.'],
  ['Shield', 'Absorbs damage before HP.'],
  ['Reflect / Thorns', 'Bounces a % of damage taken back at the attacker.'],
  ['Regeneration', 'Restores a % of max HP each turn.'],
];

export function Guide({ onClose, onDude }: { onClose: () => void; onDude?: () => void }) {
  return (
    <div className="guide-overlay" onClick={onClose}>
      <div className="guide-panel" onClick={(e) => e.stopPropagation()}>
        <button className="guide-close" onClick={onClose}>✕</button>
        <h2 className="guide-title">CODEX OF THE NIGHTMARE</h2>
        <p className="guide-sub">What you need to survive the collision.</p>

        <Section title="The World">
          <p>
            Horror universes have torn open and collided. Eighty-six icons — slashers, ghosts,
            cosmic entities — now fight for dominance. You are one of them. Defeat the roster,
            absorb their essence, and become something none of them expected.
          </p>
          <p>
            Battles are <strong>Active Time Battles</strong>: both fighters' gauges fill in
            real time based on <strong>Speed</strong>. When your gauge hits 100%, time freezes
            and you choose an action. The enemy acts on its own.
          </p>
        </Section>

        <Section title="The Five Attributes">
          <ul className="guide-list">
            <li><strong>Strength</strong> — physical attack damage.</li>
            <li><strong>Speed</strong> — how fast your ATB gauge fills. More turns = more damage.</li>
            <li><strong>Endurance</strong> — maximum HP. <em>Max HP = 80 + Endurance × 3.2.</em></li>
            <li><strong>Paranormal Abilities</strong> — damage of supernatural attacks: curses, illusions, reality warps.</li>
            <li><strong>Intelligence</strong> — damage of traps, technology, and psychological warfare.</li>
          </ul>
          <p>Stats range 0–1000. Mortals sit near 100–400; gods brush 900+. Every point matters.</p>
        </Section>

        <Section title="Damage & Attack Types">
          <p>
            Every ability has a <strong>base damage</strong> plus scaling from one or two
            attributes. Hybrid attacks split their stat weight across both.
          </p>
          <ul className="guide-list">
            <li><strong>Physical</strong> — scales with Strength. Ignores nothing, hits everything.</li>
            <li><strong>Paranormal</strong> — scales with Paranormal Abilities.</li>
            <li><strong>Intelligence-Based</strong> — scales with Intelligence. Many are traps and control tools.</li>
            <li><strong>Hybrid</strong> — scales with two attributes at half weight each.</li>
          </ul>
          <p>
            Damage varies ±10% per hit. "Ignores defense" pierces damage-reduction effects.
            Some attacks heal you, shield you, stun, drain stats, or strip enemy buffs.
          </p>
        </Section>

        <Section title="Passives">
          <p>
            Each character has one innate passive — regeneration, damage resistance,
            immunities, cheat-death, conditional damage bonuses. It is always active.
            When you defeat a foe you may <strong>replace your passive</strong> with theirs.
          </p>
        </Section>

        <Section title="Status Effects">
          <div className="status-grid">
            {STATUSES.map(([name, desc]) => (
              <div key={name} className="status-entry">
                <strong>{name}</strong>
                <span>{desc}</span>
              </div>
            ))}
          </div>
        </Section>

        <Section title="Rewards — Choose ONE">
          <ul className="guide-list">
            <li><strong>Absorb Essence</strong> — gain 10% of one of the fallen's attributes (shown exactly).</li>
            <li><strong>Inherited Passive</strong> — replace your passive with the enemy's.</li>
            <li><strong>Stolen Ability</strong> — replace one of your four attacks with theirs. They keep their original damage type and scaling — a mortal can wield a god's power.</li>
          </ul>
          <p>You always keep exactly four attacks and one passive.</p>
          <p>
            Every tenth victory is a <strong>Boss</strong> — the strongest horror still standing.
            Boss spoils are 60% greater. Between battles, strange <strong>events</strong> may
            appear: shrines, peddlers, altars. They always exact a price — choose wisely.
          </p>
        </Section>

        <Section title="The Fog of War">
          <p>
            You never see the enemy's exact stats or damage numbers — only their name, lore,
            threat level, and what their abilities <em>claim</em> to do. Learn them by fighting.
            Your own numbers are always visible.
          </p>
        </Section>

        <Section title="Survival">
          <ul className="guide-list">
            <li>HP carries between battles — you recover ~30% of max HP per victory.</li>
            <li>Speed decides who acts first and how often. Burst threats punish slow tanks.</li>
            <li>Endurance wins wars of attrition; Regen and Shields blunt burst.</li>
            <li>Confusion, Fear and Immobilize are force multipliers — set them up, then hit hard.</li>
            <li>If a battle stalls, the nightmare itself grows violent — damage ramps up.</li>
            <li>Your progress autosaves. Refresh freely.</li>
          </ul>
        </Section>

        {onDude && (
          <button className="guide-easter" onClick={onDude} title="a regular dude">
            …a regular dude walks in
          </button>
        )}
      </div>
    </div>
  );
}
