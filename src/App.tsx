import { useState } from 'react';
import { useGame } from './hooks/useGame';
import { REGULAR_DUDE } from './data/regularDude';
import { MainMenu, CharacterSelect, EventScreen } from './components/Screens';
import { BattleScreen } from './components/BattleScreen';
import { RewardScreen, RunSummary } from './components/RewardScreen';
import { Guide } from './components/Guide';

export default function App() {
  const g = useGame();
  const [showGuide, setShowGuide] = useState(false);

  return (
    <div className="app">
      {g.screen === 'menu' && (
        <MainMenu hasSave={g.hasSave} onNew={g.newGame} onContinue={g.continueGame} />
      )}
      {g.screen === 'select' && g.candidates && (
        <CharacterSelect candidates={g.candidates} onPick={g.chooseCharacter} />
      )}
      {g.screen === 'battle' && g.battle && (
        <BattleScreen battle={g.battle} battleNumber={g.battleNumber} onEnd={g.onBattleEnd} />
      )}
      {g.screen === 'reward' && g.player && g.rewardEnemy && g.rewardOptions && (
        <RewardScreen
          player={g.player}
          enemy={g.rewardEnemy}
          options={g.rewardOptions}
          boss={g.battleNumber % 10 === 0}
          onConfirm={g.confirmReward}
        />
      )}
      {g.screen === 'event' && g.event && (
        <EventScreen event={g.event} onPick={g.resolveEvent} />
      )}
      {g.screen === 'summary' && g.summary && (
        <>
          <RunSummary summary={g.summary} onNewRun={g.newGame} />
          <button className="btn btn-small btn-abandon" onClick={g.resetSave}>Abandon Save</button>
        </>
      )}
      <button className="btn btn-small codex-btn" onClick={() => setShowGuide(true)}>
        Codex
      </button>
      {showGuide && (
        <Guide
          onClose={() => setShowGuide(false)}
          onDude={() => { setShowGuide(false); g.chooseCharacter(REGULAR_DUDE); }}
        />
      )}
    </div>
  );
}
