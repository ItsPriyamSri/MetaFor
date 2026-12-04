import { useTranslation } from 'react-i18next';

export function LoadingState({ message }: { message?: string }) {
  const { t } = useTranslation();
  return (
    <div role="status" aria-live="polite" className="flex items-center gap-3 text-muted">
      <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />
      <span>{message ?? t('loading.default')}</span>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  const { t } = useTranslation();
  return (
    <div role="alert" className="flex flex-col items-start gap-3 rounded-2xl border border-line bg-surface p-5">
      <h2 className="text-lg font-semibold">{t('errors.title')}</h2>
      <p className="text-muted">{message ?? t('errors.generic')}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="rounded-full bg-accent px-4 py-2 text-on-accent">
          {t('errors.retry')}
        </button>
      )}
    </div>
  );
}
