import { useGameState, type GameScene } from '../../lib/game';
import { Hero, Villain, Wizard } from './Characters';

const STAR = '★';

function Stars({ n }: { n: number }) {
  return (
    <span className="stage-stars">
      {[0, 1, 2].map((i) => (
        <span key={i} className={i < n ? 'star-on' : 'star-off'}>{STAR}</span>
      ))}
    </span>
  );
}

/** Speech bubble from the wizard; also the accessible text of the stage. */
function Bubble({ text }: { text: string }) {
  return (
    <p className="stage-bubble" role="status" aria-live="polite">
      {text}
    </p>
  );
}

function short(label: string): string {
  return label.length > 28 ? `${label.slice(0, 26)}…` : label;
}

function Scene({ scene }: { scene: GameScene }) {
  switch (scene.kind) {
    case 'idle':
      return (
        <div className="stage-row">
          <Wizard talking />
          <Hero pose="idle" />
        </div>
      );
    case 'map':
      return (
        <div className="stage-map">
          {scene.levels.map((l, i) => (
            <div key={i} className="stage-level">
              {l.current && <div className="stage-hero-on-map"><Hero pose="walk" size={44} /></div>}
              <span className={`level-coin ${l.done || l.current ? '' : 'level-locked'}`}>{i + 1}</span>
              <Stars n={l.stars} />
            </div>
          ))}
        </div>
      );
    case 'lesson':
      return (
        <div className="stage-row">
          <Wizard talking />
          <Hero pose="idle" />
          {scene.villains.map((v, i) => (
            <div key={v} className="stage-foe stage-lurking">
              <Villain variant={i} size={44} />
              <span className="foe-label">{short(v)}</span>
            </div>
          ))}
        </div>
      );
    case 'battle':
      return (
        <div className="stage-row">
          <Hero pose="attack" />
          {Array.from({ length: scene.foes }, (_, i) => (
            <Villain key={i} variant={i} size={50} defeated={i < scene.defeated} />
          ))}
        </div>
      );
    case 'victory':
      return (
        <div className="stage-row">
          <Hero pose="cheer" />
          <Wizard />
          <Stars n={scene.stars} />
        </div>
      );
    case 'defeat':
      return (
        <div className="stage-row">
          <Hero pose="hurt" />
          {scene.villains.map((v, i) => (
            <div key={v} className="stage-foe">
              <Villain variant={i} size={52} />
              <span className="foe-label">{short(v)}</span>
            </div>
          ))}
          <Wizard talking size={60} />
        </div>
      );
    case 'complete':
      return (
        <div className="stage-row">
          <Hero pose="cheer" />
          <span className="stage-trophy" aria-hidden>{'\u{1F3C6}'}</span>
          <Wizard />
        </div>
      );
  }
}

/** The bottom game strip: shown whenever the current screen declares a scene. */
export function GameStage() {
  const { scene } = useGameState();
  if (!scene) return null;
  return (
    <section className={`stage stage-${scene.kind}`} data-testid="game-stage">
      <Bubble text={scene.line} />
      <Scene scene={scene} />
    </section>
  );
}
