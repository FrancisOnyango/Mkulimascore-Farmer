// Suppress verbose logs in production to avoid leaking data to log aggregators
if (!__DEV__) {
  // eslint-disable-next-line @typescript-eslint/no-empty-function
  const noop = () => {};
  console.log = noop;
  console.info = noop;
  console.debug = noop;
  console.warn = noop;
  // console.error is kept for unhandled errors
}

type GlobalErrorUtils = {
  setGlobalHandler: (handler: (error: Error, isFatal?: boolean) => void) => void;
};

const globals = globalThis as typeof globalThis & { ErrorUtils?: GlobalErrorUtils };

try {
  globals.ErrorUtils?.setGlobalHandler((error, isFatal) => {
    console.error('Mkulima unhandled error', isFatal ? '[fatal]' : '[error]', error);
  });
} catch {
  // Keep the process alive even if the host error utility is unavailable.
}
