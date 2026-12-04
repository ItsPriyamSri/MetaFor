import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { dueState, useAccountRecords } from '../lib/records';

/** Progress dashboard (PRD §11.5, flow spec 4.11): totals, per-topic scores, weak concepts. */
export function Dashboard() {
  const { t } = useTranslation();
  const records = useAccountRecords();
  const [now] = useState(() => Date.now());

  if (records.length === 0) {
    return (
      <section className="flex flex-col gap-4 pt-4">
        <h1 className="text-3xl font-semibold">{t('dashboard.title')}</h1>
        <p className="text-muted">{t('mindmap.empty')}</p>
        <Link to="/" className="btn-primary">{t('mindmap.startLearning')}</Link>
      </section>
    );
  }

  const passed = records.filter((r) => r.passed).length;
  const avg = Math.round(records.reduce((s, r) => s + r.score, 0) / records.length);
  const due = records.filter((r) => dueState(r, now) !== 'fresh').length;
  const attempts = records.reduce((s, r) => s + r.reviewCount, 0);
  const topics = [...new Set(records.map((r) => r.topic))];
  const weak = records.filter((r) => !r.passed);

  const stats = [
    { label: t('dashboard.concepts'), value: records.length },
    { label: t('dashboard.mastered'), value: passed },
    { label: t('dashboard.avgScore'), value: avg },
    { label: t('dashboard.attempts'), value: attempts },
    { label: t('dashboard.due'), value: due },
  ];

  return (
    <section className="flex flex-col gap-6 pt-4">
      <h1 className="text-3xl font-semibold">{t('dashboard.title')}</h1>
      <dl className="grid grid-cols-3 gap-2">
        {stats.map((s) => (
          <div key={s.label} className="card">
            <dt className="text-sm text-muted">{s.label}</dt>
            <dd className="text-2xl font-semibold">{s.value}</dd>
          </div>
        ))}
      </dl>
      {topics.map((topic) => (
        <div key={topic} className="flex flex-col gap-2">
          <h2 className="font-semibold">{topic}</h2>
          {records.filter((r) => r.topic === topic).map((r) => (
            <div key={r.key} className="flex items-center gap-3">
              <span className="w-1/2 truncate text-sm" title={r.conceptTitle}>{r.conceptTitle}</span>
              <div className="h-3 flex-1 overflow-hidden rounded-full bg-line" role="img" aria-label={`${r.score}/100`}>
                <div className="h-full rounded-full" style={{ width: `${r.score}%`, background: r.passed ? '#2f9e5b' : '#d0492f' }} />
              </div>
              <span className="w-10 text-end text-sm tabular-nums">{r.score}</span>
            </div>
          ))}
        </div>
      ))}
      {weak.length > 0 && (
        <div className="flex flex-col gap-2">
          <h2 className="font-semibold">{t('dashboard.weak')}</h2>
          <ul className="list-disc ps-6">
            {weak.map((r) => <li key={r.key}>{r.conceptTitle} · {r.topic}</li>)}
          </ul>
        </div>
      )}
    </section>
  );
}
