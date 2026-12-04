import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAccount } from '../lib/account';
import { useGameScene } from '../lib/game';
import { daysSince, dueState, useAccountRecords, type ConceptRecord } from '../lib/records';
import { Villain } from '../components/game/Characters';

const DAY_MS = 86_400_000;
const FLAG = '\u{1F6A9}';
const CROWN = '\u{1F451}';

type Territory = 'conquered' | 'weak' | 'returning';

function territoryOf(r: ConceptRecord, now: number): Territory {
  if (dueState(r, now) !== 'fresh') return 'returning';
  return r.passed ? 'conquered' : 'weak';
}

/**
 * Mind map as a conquest world (user brief): every topic is an island, every concept a territory.
 * Conquered = flag; weak = a villain holds it; 7+ days without revision = the villain returns (blinks).
 * Tap any territory to fight for it again (revision).
 */
export function MindMap() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { profile } = useAccount();
  const [params] = useSearchParams();
  // Demo control: ?days=N previews the map as if N days had passed.
  const [loadedAt] = useState(() => Date.now());
  const now = loadedAt + Number(params.get('days') ?? 0) * DAY_MS;
  const records = useAccountRecords();

  const islands = new Map<string, ConceptRecord[]>();
  for (const r of records) islands.set(r.topic, [...(islands.get(r.topic) ?? []), r]);
  const conquered = records.filter((r) => territoryOf(r, now) === 'conquered').length;
  const returning = records.filter((r) => territoryOf(r, now) === 'returning').length;
  const pct = records.length ? Math.round((100 * conquered) / records.length) : 0;

  useGameScene({
    kind: 'idle',
    line: records.length === 0 ? t('game.mapEmpty') : returning > 0 ? t('game.homeDue', { count: returning }) : t('game.mapConquered', { pct }),
  });

  if (records.length === 0) {
    return (
      <section className="flex flex-col gap-4">
        <h1 className="text-3xl">{t('mindmap.worldTitle')}</h1>
        <p className="muted">{t('mindmap.empty')}</p>
        <Link to="/topic" className="btn-primary btn-wide">{t('menu.newTopic')}</Link>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-3xl">{t('mindmap.worldTitle')}</h1>
      <div className="card flex flex-col gap-2">
        {profile?.goal && <span className="text-sm">{t('mindmap.goal', { goal: t(`profile.goals.${profile.goal}`) })}</span>}
        <span className="text-xl">{t('mindmap.conquered', { pct })}</span>
        <span className="xp"><span style={{ width: `${pct}%` }} /></span>
        <span className="muted text-sm">{t('mindmap.legend')}</span>
      </div>
      {[...islands.entries()].map(([topic, concepts]) => {
        const all = concepts.every((c) => territoryOf(c, now) === 'conquered');
        return (
          <article key={topic} className="island">
            <h2 className="island-name">{all ? `${CROWN} ` : ''}{topic}</h2>
            <div className="island-land">
              {concepts.map((c, i) => {
                const terr = territoryOf(c, now);
                const days = daysSince(c, now);
                return (
                  <button
                    key={c.key}
                    type="button"
                    className={`territory territory-${terr}`}
                    title={terr === 'returning' ? t('mindmap.why', { days, due: 7 }) : t('mindmap.fresh', { days })}
                    onClick={() => navigate('/topic', { state: { revise: { topic: c.topic } } })}
                  >
                    {terr === 'conquered' ? <span className="territory-flag" aria-hidden>{FLAG}</span> : <Villain variant={i} size={34} />}
                    <span className="territory-name">{c.conceptTitle}</span>
                    <span className="territory-meta">
                      {terr === 'conquered' ? t('mindmap.held', { score: c.score }) : terr === 'weak' ? t('mindmap.weakHeld') : t('mindmap.returning', { days })}
                    </span>
                  </button>
                );
              })}
            </div>
          </article>
        );
      })}
    </section>
  );
}
