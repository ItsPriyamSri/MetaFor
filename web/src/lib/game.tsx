import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

/**
 * The game strip is a visual mirror of the learner's journey (user brief, 2026-10-09):
 * the hero walks the level path, the wizard explains lessons, weak links appear as villains
 * the hero must defeat. Screens declare what is happening; the stage animates it.
 */
export type GameScene =
  | { kind: 'idle'; line: string }
  | { kind: 'map'; levels: Array<{ stars: number; current: boolean; done: boolean }>; line: string }
  | { kind: 'lesson'; line: string; villains: string[] }
  | { kind: 'battle'; line: string; foes: number; defeated: number }
  | { kind: 'victory'; line: string; stars: number }
  | { kind: 'defeat'; line: string; villains: string[] }
  | { kind: 'complete'; line: string; stars: number };

interface GameContextValue {
  scene: GameScene | null;
  setScene(scene: GameScene | null): void;
}

const GameContext = createContext<GameContextValue>({ scene: null, setScene: () => {} });

export function GameProvider({ children }: { children: ReactNode }) {
  const [scene, setScene] = useState<GameScene | null>(null);
  return <GameContext.Provider value={{ scene, setScene }}>{children}</GameContext.Provider>;
}

export function useGameState(): GameContextValue {
  return useContext(GameContext);
}

/**
 * A screen declares its scene; it is cleared when the screen goes away.
 * `undefined` means "leave the stage to a child screen" (e.g. the test screen drives its own battle).
 */
export function useGameScene(scene: GameScene | null | undefined) {
  const { setScene } = useContext(GameContext);
  const key = JSON.stringify(scene);
  useEffect(() => {
    if (scene === undefined) return;
    setScene(scene);
    return () => setScene(null);
    // `key` captures the scene's content; re-run only when it really changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, setScene]);
}

/** Stars for a 0–100 score: 3 at 90+, 2 at 80+, 1 at a pass, else 0. */
export function starsFor(score: number | null, passed = (score ?? 0) >= 70): number {
  if (score === null || !passed) return 0;
  return score >= 90 ? 3 : score >= 80 ? 2 : 1;
}
