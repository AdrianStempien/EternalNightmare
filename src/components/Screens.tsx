import type { CharacterDef } from '../types';
import type { GameEvent } from '../systems/run';

const EVENT_STAT_LABELS: Record<string, string> = {
  strength: 'Strength',
  speed: 'Speed',
  endurance: 'Endurance',
  paranormal_abilities: 'Paranormal Abilities',
  intelligence: 'Intelligence',
};

export function EventScreen({ event, onPick }: { event: GameEvent; onPick: (i: number) => void }) {
  return (
    <div className="screen event-screen">
      <h2 className="screen-title">{event.title}</h2>
      <p className="screen-sub">{event.text}</p>
      <div className="event-options">
        {event.options.map((o, i) => (
          <button key={i} className="event-card" onClick={() => onPick(i)}>
            <h3>{o.label}</h3>
            <p>{o.desc}</p>
            {o.statKey && o.statGain ? (
              <p className="event-fx">
                {EVENT_STAT_LABELS[o.statKey] ?? o.statKey} <strong>+{o.statGain}</strong>
              </p>
            ) : null}
            {o.healPct ? <p className="event-fx good">Restore {Math.round(o.healPct * 100)}% HP</p> : null}
            {o.damagePct ? <p className="event-fx bad">Lose {Math.round(o.damagePct * 100)}% HP</p> : null}
          </button>
        ))}
      </div>
    </div>
  );
}

export function MainMenu({ hasSave, onNew, onContinue }: { hasSave: boolean; onNew: () => void; onContinue: () => void }) {
  return (
    <div className="screen menu-screen">
      <div className="menu-fog" />
      <h1 className="game-title">
        ETERNAL<br />NIGHTMARE
      </h1>
      <p className="tagline">Eighty-six horrors. One survivor. The roster hangs in the balance.</p>
      <div className="menu-buttons">
        <button className="btn btn-primary" onClick={onNew}>New Game</button>
        {hasSave && <button className="btn" onClick={onContinue}>Continue</button>}
      </div>
      <p className="menu-hint">Defeat the roster. Absorb what they were.</p>
    </div>
  );
}

export function CharacterSelect({ candidates, onPick }: { candidates: CharacterDef[]; onPick: (d: CharacterDef) => void }) {
  return (
    <div className="screen">
      <h2 className="screen-title">Choose Your Vessel</h2>
      <p className="screen-sub">Three candidates have answered the call. Only one will walk out.</p>
      <div className="card-row">
        {candidates.map((c) => (
          <SelectableCard key={c.id} def={c} onPick={onPick} />
        ))}
      </div>
    </div>
  );
}

import { CharacterCard } from './CharacterCard';
function SelectableCard({ def, onPick }: { def: CharacterDef; onPick: (d: CharacterDef) => void }) {
  return (
    <div className="select-card">
      <CharacterCard def={def} onClick={() => onPick(def)} />
      <div className="select-detail">
        <p><strong>Identity:</strong> {def.combatIdentity}</p>
        <p><strong>Source:</strong> {def.source}</p>
      </div>
    </div>
  );
}
