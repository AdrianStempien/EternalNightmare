import { useCallback, useEffect, useRef, useState } from 'react';
import type { CharacterDef } from '../types';
import { CHARACTERS, CHARACTER_MAP } from '../data/characters';
import { Battle, type PlayerBuild } from '../systems/engine';
import {
  applyReward,
  buildFromCharacter,
  generateRewards,
  isBossBattle,
  pickBoss,
  pickOpponent,
  pickThreeStarters,
  rollEvent,
  type GameEvent,
  type RewardOption,
} from '../systems/run';
import type { RunSummary } from '../types';
import { CONFIG } from '../systems/config';

export type Screen = 'menu' | 'select' | 'battle' | 'reward' | 'event' | 'summary';

interface Persisted {
  player: PlayerBuild;
  battleNumber: number;
  defeatedIds: string[];
  screen: 'battle' | 'reward' | 'event' | 'summary';
  enemyId?: string;
  rewardOptions?: RewardOption[];
  rewardEnemyId?: string;
  event?: GameEvent;
  summary?: RunSummary;
  hpFrac?: number;
}

const SAVE_KEY = 'eternal-nightmare-save-v1';

export interface GameState {
  screen: Screen;
  hasSave: boolean;
  candidates: CharacterDef[] | null;
  player: PlayerBuild | null;
  battle: Battle | null;
  battleNumber: number;
  defeatedIds: string[];
  rewardOptions: RewardOption[] | null;
  rewardEnemy: CharacterDef | null;
  event: GameEvent | null;
  summary: RunSummary | null;
  newGame: () => void;
  continueGame: () => void;
  resetSave: () => void;
  chooseCharacter: (def: CharacterDef) => void;
  backToMenu: () => void;
  onBattleEnd: (won: boolean) => void;
  confirmReward: (option: RewardOption, replaceAbilityIndex?: number) => void;
  resolveEvent: (optionIndex: number) => void;
  skipToSummary: () => void;
}

export function useGame(): GameState {
  const [screen, setScreen] = useState<Screen>('menu');
  const [hasSave, setHasSave] = useState(false);
  const [candidates, setCandidates] = useState<CharacterDef[] | null>(null);
  const [player, setPlayer] = useState<PlayerBuild | null>(null);
  const [battle, setBattle] = useState<Battle | null>(null);
  const [battleNumber, setBattleNumber] = useState(1);
  const [defeatedIds, setDefeatedIds] = useState<string[]>([]);
  const [rewardOptions, setRewardOptions] = useState<RewardOption[] | null>(null);
  const [rewardEnemy, setRewardEnemy] = useState<CharacterDef | null>(null);
  const [event, setEvent] = useState<GameEvent | null>(null);
  const [summary, setSummary] = useState<RunSummary | null>(null);

  const stateRef = useRef({ player, battleNumber, defeatedIds, screen, rewardOptions, rewardEnemy, event, summary });
  stateRef.current = { player, battleNumber, defeatedIds, screen, rewardOptions, rewardEnemy, event, summary };
  const hpFracRef = useRef(1);

  const persist = useCallback((patch: Partial<Persisted>) => {
    const s = stateRef.current;
    const data: Persisted = {
      player: s.player!,
      battleNumber: s.battleNumber,
      defeatedIds: s.defeatedIds,
      screen: (s.screen === 'battle' || s.screen === 'reward' || s.screen === 'event' || s.screen === 'summary'
        ? s.screen
        : 'battle') as Persisted['screen'],
      ...patch,
    };
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
      setHasSave(true);
    } catch {
      /* storage unavailable */
    }
  }, []);

  const clearSave = useCallback(() => {
    localStorage.removeItem(SAVE_KEY);
    setHasSave(false);
  }, []);

  useEffect(() => {
    setHasSave(!!localStorage.getItem(SAVE_KEY));
  }, []);

  const launchBattle = useCallback(
    (p: PlayerBuild, num: number, defeated: string[], hpFrac = hpFracRef.current) => {
      const exclude = new Set([...defeated, p.ownerId]);
      const boss = isBossBattle(num);
      const enemy = boss ? pickBoss(p.stats, exclude) : pickOpponent(p.stats, exclude, num);
      const b = new Battle(p, enemy, { playerHpFrac: hpFrac });
      b.start();
      setBattle(b);
      setScreen('battle');
      setEvent(null);
      // include full run state — stateRef may not have re-rendered yet
      persist({
        player: p,
        battleNumber: num,
        defeatedIds: defeated,
        enemyId: enemy.id,
        screen: 'battle',
        rewardOptions: undefined,
        event: undefined,
        hpFrac,
      });
    },
    [persist],
  );

  const newGame = useCallback(() => {
    clearSave();
    setCandidates(pickThreeStarters());
    setPlayer(null);
    setBattle(null);
    setBattleNumber(1);
    setDefeatedIds([]);
    setRewardOptions(null);
    setRewardEnemy(null);
    setEvent(null);
    setSummary(null);
    setScreen('select');
  }, [clearSave]);

  const chooseCharacter = useCallback(
    (def: CharacterDef) => {
      const p = buildFromCharacter(def);
      hpFracRef.current = 1;
      setPlayer(p);
      setBattleNumber(1);
      setDefeatedIds([]);
      setRewardOptions(null);
      setRewardEnemy(null);
      setEvent(null);
      setSummary(null);
      const exclude = new Set([def.id]);
      const enemy = pickOpponent(p.stats, exclude, 1);
      const b = new Battle(p, enemy);
      b.start();
      setBattle(b);
      setScreen('battle');
      persist({
        player: p,
        battleNumber: 1,
        defeatedIds: [],
        enemyId: enemy.id,
        screen: 'battle',
        hpFrac: 1,
      });
    },
    [persist],
  );

  const onBattleEnd = useCallback(
    (won: boolean) => {
      const s = stateRef.current;
      if (!s.player || !battle) return;
      if (!won) {
        const sum: RunSummary = {
          startName: CHARACTER_MAP.get(s.player.ownerId)?.name ?? s.player.name,
          victories: s.battleNumber - 1,
          defeated: [...s.defeatedIds].map((id) => CHARACTER_MAP.get(id)?.name ?? id),
          finalStats: { ...s.player.stats },
          abilities: s.player.abilities,
          passive: s.player.passive,
          completed: false,
        };
        setSummary(sum);
        setScreen('summary');
        persist({ screen: 'summary', summary: sum });
        return;
      }
      const enemyId = battle.enemy.ownerId!;
      const newDefeated = [...s.defeatedIds, enemyId];
      setDefeatedIds(newDefeated);
      // catch your breath: recover a little HP after each victory
      hpFracRef.current = Math.min(1, battle.player.hp / Math.max(1, battle.player.effectiveMaxHp()) + 0.30);
      const enemyDef = CHARACTER_MAP.get(enemyId)!;
      const totalEnemies = CHARACTERS.length - 1;
      if (newDefeated.length >= totalEnemies) {
        const sum: RunSummary = {
          startName: CHARACTER_MAP.get(s.player.ownerId)?.name ?? s.player.name,
          victories: s.battleNumber,
          defeated: newDefeated.map((id) => CHARACTER_MAP.get(id)?.name ?? id),
          finalStats: { ...s.player.stats },
          abilities: s.player.abilities,
          passive: s.player.passive,
          completed: true,
        };
        setSummary(sum);
        setScreen('summary');
        persist({ screen: 'summary', summary: sum, defeatedIds: newDefeated, hpFrac: hpFracRef.current });
        clearSave();
        return;
      }
      const opts = generateRewards(enemyDef, s.player, isBossBattle(s.battleNumber));
      setRewardOptions(opts);
      setRewardEnemy(enemyDef);
      setScreen('reward');
      setBattle(null);
      persist({ screen: 'reward', defeatedIds: newDefeated, rewardOptions: opts, rewardEnemyId: enemyId, hpFrac: hpFracRef.current });
    },
    [battle, persist, clearSave],
  );

  const confirmReward = useCallback(
    (option: RewardOption, replaceAbilityIndex?: number) => {
      const s = stateRef.current;
      if (!s.player) return;
      const next = applyReward(s.player, option, replaceAbilityIndex);
      const nextNum = s.battleNumber + 1;
      setPlayer(next);
      setBattleNumber(nextNum);
      setRewardOptions(null);
      setRewardEnemy(null);
      persist({ player: next, battleNumber: nextNum, rewardOptions: undefined });
      const ev = rollEvent(nextNum);
      if (ev) {
        setEvent(ev);
        setScreen('event');
        persist({ screen: 'event', event: ev });
      } else {
        launchBattle(next, nextNum, s.defeatedIds);
      }
    },
    [launchBattle, persist],
  );

  const resolveEvent = useCallback(
    (optionIndex: number) => {
      const s = stateRef.current;
      if (!s.player || !s.event) return;
      const opt = s.event.options[optionIndex];
      if (!opt) return;
      const nextNum = s.battleNumber;
      let next: PlayerBuild = {
        name: s.player.name,
        ownerId: s.player.ownerId,
        stats: { ...s.player.stats },
        abilities: s.player.abilities.map((a) => ({ ...a })),
        passive: { ...s.player.passive },
      };
      if (opt.statKey && opt.statGain) {
        next.stats[opt.statKey] = Math.min(CONFIG.statCap, next.stats[opt.statKey] + opt.statGain);
      }
      if (opt.healPct) hpFracRef.current = Math.min(1, hpFracRef.current + opt.healPct);
      if (opt.damagePct) hpFracRef.current = Math.max(0.15, hpFracRef.current - opt.damagePct);
      setPlayer(next);
      setEvent(null);
      persist({ player: next, screen: 'battle', event: undefined, hpFrac: hpFracRef.current });
      launchBattle(next, nextNum, s.defeatedIds);
    },
    [launchBattle, persist],
  );

  const continueGame = useCallback(() => {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw) as Persisted;
      const p = data.player;
      hpFracRef.current = data.hpFrac ?? 1;
      setPlayer(p);
      setBattleNumber(data.battleNumber);
      setDefeatedIds(data.defeatedIds);
      setSummary(data.summary ?? null);
      if (data.screen === 'summary' && data.summary) {
        setScreen('summary');
        return;
      }
      if (data.screen === 'reward' && data.rewardOptions && data.rewardEnemyId) {
        setRewardOptions(data.rewardOptions);
        setRewardEnemy(CHARACTER_MAP.get(data.rewardEnemyId) ?? null);
        setScreen('reward');
        return;
      }
      if (data.screen === 'event' && data.event) {
        setEvent(data.event);
        setScreen('event');
        return;
      }
      // battle — relaunch vs same enemy if known, else new opponent
      if (data.enemyId) {
        const enemy = CHARACTER_MAP.get(data.enemyId);
        if (enemy && p) {
          const b = new Battle(p, enemy, { playerHpFrac: hpFracRef.current });
          b.start();
          setBattle(b);
          setScreen('battle');
          return;
        }
      }
      launchBattle(p, data.battleNumber, data.defeatedIds);
    } catch {
      clearSave();
    }
  }, [launchBattle, clearSave]);

  const resetSave = useCallback(() => {
    clearSave();
    setScreen('menu');
    setBattle(null);
    setPlayer(null);
    setCandidates(null);
    setSummary(null);
    setRewardOptions(null);
    setRewardEnemy(null);
    setEvent(null);
  }, [clearSave]);

  const backToMenu = useCallback(() => {
    setScreen('menu');
    setBattle(null);
  }, []);

  const skipToSummary = useCallback(() => {
    const s = stateRef.current;
    if (!s.player) return;
    const sum: RunSummary = {
      startName: CHARACTER_MAP.get(s.player.ownerId)?.name ?? s.player.name,
      victories: s.battleNumber - 1,
      defeated: s.defeatedIds.map((id) => CHARACTER_MAP.get(id)?.name ?? id),
      finalStats: { ...s.player.stats },
      abilities: s.player.abilities,
      passive: s.player.passive,
      completed: false,
    };
    setSummary(sum);
    setScreen('summary');
    persist({ screen: 'summary', summary: sum });
  }, [persist]);

  return {
    screen,
    hasSave,
    candidates,
    player,
    battle,
    battleNumber,
    defeatedIds,
    rewardOptions,
    rewardEnemy,
    event,
    summary,
    newGame,
    continueGame,
    resetSave,
    chooseCharacter,
    backToMenu,
    onBattleEnd,
    confirmReward,
    resolveEvent,
    skipToSummary,
  };
}

const _total = CHARACTERS.length;
void _total;
