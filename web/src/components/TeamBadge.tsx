import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AfterburnerLogo } from './Icons';

const TEAM = 'Afterburner';

/**
 * "Created by Team Afterburner", bottom-right of the page (outside the phone frame).
 * Uses the team's own logo file at /afterburner.png when present, otherwise the drawn team mark.
 */
export function TeamBadge() {
  const { t } = useTranslation();
  const [imgOk, setImgOk] = useState(true);
  return (
    <aside className="team-badge team-badge-corner" aria-label={t('team.createdBy', { team: TEAM })}>
      <span className="team-badge-label">{t('team.createdByShort')}</span>
      {imgOk ? (
        <img src="/afterburner.png" alt={TEAM} className="team-badge-logo" onError={() => setImgOk(false)} />
      ) : (
        <AfterburnerLogo width={170} />
      )}
    </aside>
  );
}
