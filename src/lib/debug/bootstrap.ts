import * as Sentry from '@sentry/react-native';

// Suppress verbose logs in production to avoid leaking data to log aggregators
if (!__DEV__) {
  // eslint-disable-next-line @typescript-eslint/no-empty-function
  const noop = () => {};
  console.log = noop;
  console.info = noop;
  console.debug = noop;
  console.warn = noop;
  // console.error is kept — Sentry and ErrorUtils rely on it
}

const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;
if (dsn) {
  Sentry.init({
    dsn,
    environment: process.env.EXPO_PUBLIC_APP_MODE ?? 'demo',
    tracesSampleRate: 0.1,
    enableNativeFramesTracking: false,
    enableNativeCrashHandling: true,
    beforeSend(event) {
      if (Array.isArray(event.breadcrumbs)) {
        return {
          ...event,
          breadcrumbs: (event.breadcrumbs as Sentry.Breadcrumb[]).map((crumb) => ({
            ...crumb,
            message: crumb.message?.replace(/\b07\d{8}\b/g, '[phone]').replace(/\bMS-KE-\S+/g, '[msid]')
          }))
        };
      }
      return event;
    }
  });
}

type GlobalErrorUtils = {
  setGlobalHandler: (handler: (error: Error, isFatal?: boolean) => void) => void;
};

const globals = globalThis as typeof globalThis & { ErrorUtils?: GlobalErrorUtils };

try {
  globals.ErrorUtils?.setGlobalHandler((error, isFatal) => {
    if (dsn) {
      Sentry.captureException(error, { level: isFatal ? 'fatal' : 'error' });
    } else {
      console.error('Mkulima unhandled error', error);
    }
  });
} catch {
  // Keep the process alive even if the host error utility is unavailable.
}
