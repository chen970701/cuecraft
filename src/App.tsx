import { useApp } from './state/store';
import { GameView } from './ui/GameView';
import { HistoryView } from './ui/HistoryView';
import { Lobby } from './ui/Lobby';
import { ResultView } from './ui/ResultView';
import { RulesView } from './ui/RulesView';
import { SettingsView } from './ui/SettingsView';

export default function App() {
  const screen = useApp((s) => s.screen);

  switch (screen) {
    case 'game':
      return <GameView />;
    case 'result':
      return <ResultView />;
    case 'history':
      return <HistoryView />;
    case 'rules':
      return <RulesView />;
    case 'settings':
      return <SettingsView />;
    default:
      return <Lobby />;
  }
}
