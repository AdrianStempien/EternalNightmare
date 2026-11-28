import { useEffect, useReducer, useRef, useState } from 'react';
import type { Battle } from '../systems/engine';
import type { AbilityDef, StatusInst } from '../types';
import { hueFor, threatLabel } from './CharacterCard';

function StatusChips({ statuses }: { statuses: StatusInst[] }) {
  if (!statuses.length) return null;
  return (
    <div className="status-chips">
      {statuses.map((s, i) => (
        <span key={i} className={`chip chip-${s.kind}`} title={s.label}>
          {s.label}
          {s.turns > 0 ? ` ${s.turns}` : ''}
        </span>
      ))}
    </div>
  );
}

function FighterPanel({
  battle,
  side,
  label,
  fx,
}: {
  battle: Battle;
  side: 'player' | 'enemy';
  label: string;
  fx: { id: number; kind: string; amount: number }[];
}) {
  const c = side === 'player' ? battle.player : battle.enemy;
  const max = c.effectiveMaxHp();
  const hpPct = Math.max(0, (c.hp / max) * 100);
  const isEnemy = side === 'enemy';
  const hue = hueFor(c.name);
  const threat = isEnemy ? threatLabel(c.stats) : null;
  return (
    <div className={`fighter ${isEnemy ? 'fighter-enemy' : 'fighter-player'} ${c.alive ? '' : 'dead'}`}>
      <div className="fighter-fx">
        {fx.map((f) => (
          <span
            key={f.id}
            className={`dmg-num dmg-${f.kind}`}
            style={{ left: `${18 + ((f.id * 37) % 55)}%` }}
          >
            {f.kind === 'miss' ? 'MISS' : f.kind === 'heal' ? `+${f.amount}` : `-${f.amount}`}
          </span>
        ))}
      </div>
      <div className="fighter-head">
        <div
          className="fighter-avatar"
          style={{ background: `linear-gradient(140deg, hsl(${hue} 50% 16%), hsl(${(hue + 50) % 360} 65% 7%))` }}
        >
          {c.name.replace(/^The /, '').charAt(0)}
        </div>
        <div className="fighter-info">
          <div className="fighter-name">{c.name}</div>
          <div className="fighter-sub">{isEnemy ? threat!.label : label}</div>
        </div>
      </div>
      <div className="bar hp-bar">
        <div className="bar-fill hp-fill" style={{ width: `${hpPct}%` }} />
        <span className="bar-text">
          {c.hp} / {max}
        </span>
      </div>
      <div className="bar atb-bar">
        <div className={`bar-fill atb-fill ${c.atb >= 100 ? 'atb-ready' : ''}`} style={{ width: `${c.atb}%` }} />
        <span className="bar-text">{c.atb >= 100 ? 'READY' : 'ATB'}</span>
      </div>
      <StatusChips statuses={c.statuses} />
    </div>
  );
}

export function BattleScreen({
  battle,
  battleNumber,
  onEnd,
}: {
  battle: Battle;
  battleNumber: number;
  onEnd: (won: boolean) => void;
}) {
  const [, force] = useReducer((x: number) => x + 1, 0);
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState<1 | 2>(1);
  const [inspectIdx, setInspectIdx] = useState(0);
  const [fxList, setFxList] = useState<{ id: number; side: 'player' | 'enemy'; kind: string; amount: number }[]>([]);
  const [shake, setShake] = useState(false);
  const endedRef = useRef(false);
  const logRef = useRef<HTMLDivElement>(null);
  const shakeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    battle.onEvent = () => force();
    const iv = setInterval(() => {
      if (!paused && battle.phase === 'active') {
        battle.tick(100 * speed);
        force();
      }
    }, 100);
    return () => clearInterval(iv);
  }, [battle, paused, speed]);

  // drain engine FX queue into floating combat text
  useEffect(() => {
    if (!battle.fx.length) return;
    const items = battle.fx.splice(0);
    setFxList((prev) => [...prev, ...items]);
    for (const it of items) {
      setTimeout(() => setFxList((p) => p.filter((x) => x.id !== it.id)), 950);
    }
    if (items.some((i) => i.side === 'player' && i.kind !== 'heal')) {
      setShake(true);
      if (shakeTimer.current) clearTimeout(shakeTimer.current);
      shakeTimer.current = setTimeout(() => setShake(false), 380);
    }
  });

  useEffect(() => {
    if ((battle.phase === 'won' || battle.phase === 'lost') && !endedRef.current) {
      endedRef.current = true;
      const t = setTimeout(() => onEnd(battle.phase === 'won'), 1400);
      return () => clearTimeout(t);
    }
  }, [battle.phase, onEnd]);

  const lastLogId = useRef(0);
  useEffect(() => {
    const el = logRef.current;
    const last = battle.log[battle.log.length - 1];
    if (!el || !last) return;
    if (last.id !== lastLogId.current) {
      lastLogId.current = last.id;
      // only auto-scroll if the user is already near the bottom
      const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
      if (nearBottom) el.scrollTop = el.scrollHeight;
    }
  });

  const player = battle.player;
  const enemy = battle.enemy;
  const enemyThreat = threatLabel(enemy.stats);
  const lowHp = player.alive && player.hp / player.effectiveMaxHp() < 0.3;

  return (
    <div className={`screen battle-screen ${shake ? 'shaking' : ''} ${lowHp ? 'lowhp' : ''}`}>
      <div className="battle-top">
        <span className="battle-num">Encounter {battleNumber}</span>
        <div className="battle-top-btns">
          <button className="btn btn-small" onClick={() => setSpeed((s) => (s === 1 ? 2 : 1))}>
            {speed}x
          </button>
          <button className="btn btn-small" onClick={() => setPaused((p) => !p)}>
            {paused ? 'Resume' : 'Pause'}
          </button>
        </div>
      </div>

      <div className="battle-arena">
        <FighterPanel battle={battle} side="player" label="You" fx={fxList.filter((f) => f.side === 'player')} />
        <div className="vs-mark">VS</div>
        <FighterPanel battle={battle} side="enemy" label={enemyThreat.label} fx={fxList.filter((f) => f.side === 'enemy')} />
      </div>

      {/* Enemy intel — fog of war: no numbers */}
      <div className="intel-panel">
        <h4>{enemy.name}</h4>
        <p className="intel-lore">{enemy.lore || 'An entity from beyond the veil.'}</p>
        <div className="intel-abilities">
          {enemy.abilities.map((a: AbilityDef) => (
            <div key={a.id} className="intel-ability">
              <strong>{a.name}</strong>
              <span className="ability-type">{a.type}</span>
              <p>{a.description}</p>
            </div>
          ))}
        </div>
        <p className="intel-passive"><em>Passive: {enemy.passive.name}</em> — {enemy.passive.description}</p>
      </div>

      {/* Player abilities */}
      <div className="player-panel">
        <div className="player-stats">
          {(['strength', 'speed', 'endurance', 'paranormal_abilities', 'intelligence'] as const).map((k) => (
            <span key={k} className="pstat">
              {k.replace('_', ' ').slice(0, 4)} <b>{player.stats[k]}</b>
            </span>
          ))}
          <span className="pstat passive-tag">{player.passive.name}</span>
        </div>
        <div className="passive-detail">
          <strong>{player.passive.name}</strong>
          <span className="pd-desc"> — {player.passive.description}</span>
          {player.passive.effects.length > 0 && (
            <ul className="pd-effects">
              {player.passive.effects.map((e, j) => <li key={j}>{e}</li>)}
            </ul>
          )}
        </div>
        <div className="ability-row">
          {player.abilities.map((a, i) => {
            const ready = battle.playerReady() && battle.phase === 'active';
            return (
              <button
                key={a.id + i}
                className={`ability-btn ${inspectIdx === i ? 'inspecting' : ''} ${ready ? 'ready' : ''}`}
                onClick={() => {
                  setInspectIdx(i);
                  if (ready) battle.playerAct(i);
                }}
                onMouseEnter={() => setInspectIdx(i)}
                onFocus={() => setInspectIdx(i)}
              >
                <span className="ab-name">{a.name}</span>
                <span className="ab-type">
                  {a.type}
                  {a.baseDamage > 0 ? ` · base ${a.baseDamage}` : ' · no damage'}
                </span>
              </button>
            );
          })}
        </div>
        {(() => {
          const a = player.abilities[inspectIdx];
          if (!a) return null;
          return (
            <div className="ability-detail">
              <div className="ad-head">
                <strong>{a.name}</strong>
                <span className="ability-type">{a.type}</span>
                {a.baseDamage > 0 && <span className="ad-base">Base damage: {a.baseDamage}</span>}
                <span className="ad-scaling">Scales with: {a.scaling.map((s) => s.replace(/_/g, ' ')).join(' + ') || 'none'}</span>
              </div>
              <p className="ad-desc">{a.description}</p>
              {a.effects.length > 0 && (
                <ul className="ad-effects">
                  {a.effects.map((e, j) => <li key={j}>{e}</li>)}
                </ul>
              )}
            </div>
          );
        })()}
      </div>

      <div className="combat-log" ref={logRef}>
        {[...battle.log].slice(-60).map((l) => (
          <div key={l.id} className={`log-line log-${l.tone}`}>{l.text}</div>
        ))}
      </div>

      {paused && (
        <div className="pause-overlay">
          <div className="pause-box">
            <div className="pause-title">PAUSED</div>
            <div className="pause-sub">The nightmare waits for no one.</div>
            <div className="pause-actions">
              <button className="btn btn-primary" onClick={() => setPaused(false)}>Resume</button>
              <button className="btn btn-small" onClick={() => onEnd(false)}>Abandon Run</button>
            </div>
          </div>
        </div>
      )}
      {battle.phase === 'won' && <div className="end-overlay win">VICTORY</div>}
      {battle.phase === 'lost' && <div className="end-overlay lose">DEFEATED</div>}
    </div>
  );
}
