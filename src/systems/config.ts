export const CONFIG = {
  // HP: higher Endurance -> more HP
  baseHp: 60,
  hpPerEndurance: 3.2,

  // ATB: gauge %/second = base + speed * atbRatePerSpeed, capped
  // (compressed curve so slow bruisers aren't hopeless)
  atbBaseRate: 15,
  atbRatePerSpeed: 0.045,
  atbRateCap: 65,

  // Damage: each scaling stat contributes stat * damagePerStat / scalingCount
  damagePerStat: 0.34,

  damageVariance: 0.1, // ±10%

  confusionSelfHitChance: 0.4,

  // Enemy AI
  enemyHealThreshold: 0.38,

  // Rewards
  statAbsorbFraction: 0.1,
  statCap: 1000,
};

export function maxHpFor(endurance: number): number {
  return Math.round(CONFIG.baseHp + endurance * CONFIG.hpPerEndurance);
}

export function atbRateFor(speed: number): number {
  return Math.min(CONFIG.atbRateCap, CONFIG.atbBaseRate + speed * CONFIG.atbRatePerSpeed);
}
