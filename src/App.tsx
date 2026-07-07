import { GameServerProvider } from "@agent8/gameserver";
import GameComponent from "./components/GameComponent";
import "./App.css";

function App() {
  return (
    <GameServerProvider>
      <div className="app">
        <GameComponent />
      </div>
    </GameServerProvider>
  );
}

export default App;
