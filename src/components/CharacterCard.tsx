import React from 'react';
import type { CharacterDef, Stats } from '../types';
import { powerRating } from '../systems/run';

export function hueFor(name: string): number {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
  return h;
}

export function threatLabel(stats: Stats): { label: string; tier: number } {
  const r = powerRating(stats);
  if (r >= 800) return { label: 'Cosmic', tier: 5 };
  if (r >= 650) return { label: 'Apex Predator', tier: 4 };
  if (r >= 500) return { label: 'Severe Threat', tier: 3 };
  if (r >= 350) return { label: 'Dangerous', tier: 2 };
  return { label: 'Minor Threat', tier: 1 };
}

export function statDescriptor(value: number): string {
  if (value >= 850) return 'Godlike';
  if (value >= 700) return 'Legendary';
  if (value >= 550) return 'Extreme';
  if (value >= 400) return 'Supernatural';
  if (value >= 250) return 'Superhuman';
  if (value >= 120) return 'Above Average';
  if (value >= 60) return 'Average';
  return 'Weak';
}

export function overallDescriptor(def: CharacterDef): string {
  const r = powerRating(def.stats);
  if (r >= 800) return 'Cosmic Entity';
  if (r >= 650) return 'Near-Legendary Being';
  if (r >= 500) return 'Major Supernatural Threat';
  if (r >= 380) return 'Formidable Supernatural';
  if (r >= 260) return 'Enhanced Threat';
  return 'Dangerous mortal';
}

export function CharacterCard({
  def,
  onClick,
  revealStats = false,
  stats,
}: {
  def: CharacterDef;
  onClick?: () => void;
  revealStats?: boolean;
  stats?: Stats;
}) {
  const hue = hueFor(def.name);
  const threat = threatLabel(def.stats);
  return (
    <button className={`char-card tier-${threat.tier}`} onClick={onClick}>
      <div className="char-portrait" style={{ background: `linear-gradient(160deg, hsl(${hue} 45% 14%), hsl(${(hue + 40) % 360} 60% 6%))` }}>
        <span className="char-initial">{def.name.replace(/^The /, '').charAt(0)}</span>
        <span className="char-threat">{threat.label}</span>
      </div>
      <div className="char-body">
        <h3>{def.name}</h3>
        <p className="char-lore">{def.lore}</p>
        <p className="char-identity">{overallDescriptor(def)}</p>
        {revealStats && stats && (
          <div className="char-stats">
            {(['strength', 'speed', 'endurance', 'paranormal_abilities', 'intelligence'] as const).map((k) => (
              <div key={k} className="stat-row">
                <span>{k.replace('_', ' ')}</span>
                <strong>{stats[k]}</strong>
              </div>
            ))}
          </div>
        )}
      </div>
    </button>
  );
}
