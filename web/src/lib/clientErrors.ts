import { call } from './callable';

/** Sends crash details to the `logClientError` callable. Never throws: reporting must not cause new errors. */
export function reportClientError(error: Error, componentStack?: string) {
  const payload = {
    message: error.message.slice(0, 500),
    stack: (error.stack ?? '').slice(0, 2000),
    componentStack: (componentStack ?? '').slice(0, 2000),
    path: typeof location === 'undefined' ? '' : location.pathname,
  };
  call('logClientError', payload).catch(() => {
    // Swallow: the user already sees the error state; nothing else to do.
  });
}
