import { useState } from 'react';
import type { PlayerBuild } from '../systems/engine';
import type { RewardOption } from '../systems/run';
import type { AbilityDef, CharacterDef, PassiveDef, StatKey, Stats } from '../types';
import { STAT_KEYS } from '../types';

const STAT_LABELS: Record<StatKey, string> = {
  strength: 'Strength',
  speed: 'Speed',
  endurance: 'Endurance',
  paranormal_abilities: 'Paranormal Abilities',
  intelligence: 'Intelligence',
};

function EffectsList({ items, tone }: { items: string[]; tone?: 'good' | 'bad' }) {
  if (!items.length) return <p className="fx-empty">No special effects.</p>;
  return (
    <ul className={`fx-list ${tone ?? ''}`}>
      {items.map((e, i) => (
        <li key={i}>{e}</li>
      ))}
    </ul>
  );
}

function PassivePanel({ title, passive, tone }: { title: string; passive: PassiveDef; tone?: 'good' | 'bad' }) {
  return (
    <div className={`passive-panel ${tone ?? ''}`}>
      <h5>{title}: {passive.name}</h5>
      <p className="fx-desc">{passive.description}</p>
      <EffectsList items={passive.effects} />
    </div>
  );
}

function AbilityDetail({ ability, showNumbers }: { ability: AbilityDef; showNumbers: boolean }) {
  return (
    <div className="ability-detail">
      <div className="ad-head">
        <strong>{ability.name}</strong>
        <span className="ability-type">{ability.type}</span>
        {showNumbers && <span className="ad-base">base {ability.baseDamage}</span>}
      </div>
      <p className="fx-desc">{ability.description}</p>
      {showNumbers && (
        <p className="ad-scaling">
          Scales with: {ability.scaling.map((s) => STAT_LABELS[s]).join(', ') || 'none'}
        </p>
      )}
      <EffectsList items={ability.effects} />
    </div>
  );
}

export function RewardScreen({
  player,
  enemy,
  options,
  boss,
  onConfirm,
}: {
  player: PlayerBuild;
  enemy: CharacterDef;
  options: RewardOption[];
  boss?: boolean;
  onConfirm: (opt: RewardOption, replaceIdx?: number) => void;
}) {
  const [selected, setSelected] = useState<RewardOption | null>(null);
  const [replaceIdx, setReplaceIdx] = useState(0);
  const [showAbilityPicker, setShowAbilityPicker] = useState(false);

  const statOpt = options.find((o) => o.kind === 'stat');
  const passiveOpt = options.find((o) => o.kind === 'passive');
  const abilityOpt = options.find((o) => o.kind === 'ability');

  const abilityReward = abilityOpt as { ability: AbilityDef } | undefined;
  const passiveReward = passiveOpt as { passive: PassiveDef } | undefined;

  return (
    <div className="screen reward-screen">
      <h2 className="screen-title">{boss ? 'BOSS SLAIN' : `${enemy.name} Falls`}</h2>
      <p className="screen-sub">
        {boss
          ? `${enemy.name} — a terror beyond measure — is destroyed. Its spoils are greater than any lesser horror's.`
          : 'Something of them lingers in the dark. Choose ONE inheritance.'}
      </p>
      {boss && <div className="boss-banner">APEX PREY — ENHANCED SPOILS</div>}

      <div className="spoils-stats">
        <span className="spoils-label">Your Attributes</span>
        {STAT_KEYS.map((k) => (
          <span key={k} className="spoils-stat">
            {STAT_LABELS[k]} <strong>{player.stats[k]}</strong>
          </span>
        ))}
      </div>

      <div className="reward-grid">
        {statOpt && (
          <button
            className={`reward-card ${selected === statOpt ? 'selected' : ''}`}
            onClick={() => { setSelected(statOpt); setShowAbilityPicker(false); }}
          >
            <h3>Absorb Essence</h3>
            <p className="reward-desc">Take 10% of the fallen one's {STAT_LABELS[(statOpt as { stat: StatKey }).stat]}.</p>
            <p className="reward-value">
              {(statOpt as { stat: StatKey }).stat}: {player.stats[(statOpt as { stat: StatKey }).stat]} →{' '}
              <strong>{(statOpt as { newValue: number }).newValue}</strong>
              <span className="gain"> (+{(statOpt as { gain: number }).gain})</span>
            </p>
          </button>
        )}

        {passiveOpt && (
          <button
            className={`reward-card ${selected === passiveOpt ? 'selected' : ''}`}
            onClick={() => { setSelected(passiveOpt); setShowAbilityPicker(false); }}
          >
            <h3>Inherited Passive</h3>
            <p className="reward-desc">Your passive is replaced by <strong>{passiveReward!.passive.name}</strong>.</p>
            <p className="reward-value small">{passiveReward!.passive.description}</p>
            <p className="reward-old">Current: {player.passive.name}</p>
          </button>
        )}

        {abilityOpt && (
          <button
            className={`reward-card ${selected === abilityOpt ? 'selected' : ''}`}
            onClick={() => { setSelected(abilityOpt); setShowAbilityPicker(true); }}
          >
            <h3>Stolen Ability</h3>
            <p className="reward-desc">Learn <strong>{abilityReward!.ability.name}</strong> ({abilityReward!.ability.type}).</p>
            <p className="reward-value small">{abilityReward!.ability.description}</p>
          </button>
        )}
      </div>

      {selected === passiveOpt && passiveReward && (
        <div className="picker-panel">
          <h4>Compare Passives</h4>
          <div className="passive-compare">
            <PassivePanel title="You lose" passive={player.passive} tone="bad" />
            <PassivePanel title="You gain" passive={passiveReward.passive} tone="good" />
          </div>
        </div>
      )}

      {selected?.kind === 'ability' && abilityReward && showAbilityPicker && (
        <div className="picker-panel">
          <h4>The Stolen Technique</h4>
          <AbilityDetail ability={abilityReward.ability} showNumbers={true} />
          <h4 className="picker-sub">Replace which of your abilities?</h4>
          <div className="ability-pick-list">
            {player.abilities.map((a, i) => (
              <button
                key={a.id + i}
                className={`ability-pick ${replaceIdx === i ? 'selected' : ''}`}
                onClick={() => setReplaceIdx(i)}
              >
                <AbilityDetail ability={a} showNumbers={true} />
                {replaceIdx === i && <span className="pick-mark">Replacing this</span>}
              </button>
            ))}
          </div>
          <p className="picker-preview">
            You will lose <strong>{player.abilities[replaceIdx].name}</strong> and gain{' '}
            <strong>{abilityReward.ability.name}</strong>.
          </p>
        </div>
      )}

      <button
        className="btn btn-primary btn-confirm"
        disabled={!selected}
        onClick={() => selected && onConfirm(selected, selected.kind === 'ability' ? replaceIdx : undefined)}
      >
        Claim Inheritance
      </button>
    </div>
  );
}

export function RunSummary({
  summary,
  onNewRun,
}: {
  summary: {
    startName: string;
    victories: number;
    defeated: string[];
    finalStats: Stats;
    abilities: AbilityDef[];
    passive: PassiveDef;
    completed: boolean;
  };
  onNewRun: () => void;
}) {
  return (
    <div className="screen summary-screen">
      <h2 className="screen-title">{summary.completed ? 'ETERNAL NIGHTMARE CONQUERED' : 'The Nightmare Ends'}</h2>
      <p className="screen-sub">
        {summary.completed
          ? 'Every horror has fallen. You are the last thing standing.'
          : 'Your journey through the colliding nightmares is over.'}
      </p>
      <div className="summary-grid">
        <div className="summary-card">
          <h3>Run</h3>
          <p>Started as: <strong>{summary.startName}</strong></p>
          <p>Victories: <strong>{summary.victories}</strong></p>
          <p>Foes defeated: <strong>{summary.defeated.length}</strong></p>
        </div>
        <div className="summary-card">
          <h3>Final Attributes</h3>
          {STAT_KEYS.map((k) => (
            <div key={k} className="stat-row">
              <span>{STAT_LABELS[k]}</span>
              <strong>{summary.finalStats[k]}</strong>
            </div>
          ))}
        </div>
        <div className="summary-card">
          <h3>Final Build</h3>
          <PassivePanel title="Passive" passive={summary.passive} />
          {summary.abilities.map((a, i) => (
            <AbilityDetail key={a.id + i} ability={a} showNumbers={true} />
          ))}
        </div>
      </div>
      <div className="summary-foes">
        <h4>Defeated</h4>
        <p>{summary.defeated.join(' · ') || 'None'}</p>
      </div>
      <button className="btn btn-primary" onClick={onNewRun}>New Run</button>
    </div>
  );
}
