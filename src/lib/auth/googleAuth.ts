/**
 * Safe wrapper around @react-native-google-signin/google-signin.
 *
 * The native module only exists in development builds (EAS Build / expo run:android).
 * Calling this from Expo Go throws GOOGLE_NOT_AVAILABLE. Everything else is handled
 * by the caller.
 *
 * Setup checklist:
 *  1. Google Cloud Console → APIs & Services → Credentials
 *     - Create OAuth 2.0 Client ID (Web application) — this is your webClientId
 *     - Create OAuth 2.0 Client ID (Android) with the app's SHA-1 fingerprint
 *  2. Set EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID in your .env / EAS secrets
 *  3. Run `eas build` (or `expo run:android`) — Google Sign-In does not work in Expo Go
 */

type GoogleSigninModule = typeof import('@react-native-google-signin/google-signin');

function loadModule(): GoogleSigninModule | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('@react-native-google-signin/google-signin') as GoogleSigninModule;
  } catch {
    return null;
  }
}

let configured = false;

function ensureConfigured(mod: GoogleSigninModule) {
  if (configured) return;
  const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
  if (!webClientId) {
    throw new Error('EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID is not set');
  }
  mod.GoogleSignin.configure({ webClientId, offlineAccess: false });
  configured = true;
}

export async function googleSignInGetToken(): Promise<string> {
  const mod = loadModule();
  if (!mod?.GoogleSignin) throw new Error('GOOGLE_NOT_AVAILABLE');

  ensureConfigured(mod);

  await mod.GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const response = await mod.GoogleSignin.signIn();

  if (response.type !== 'success') throw new Error('GOOGLE_SIGN_IN_CANCELLED');
  const idToken = response.data?.idToken;
  if (!idToken) throw new Error('GOOGLE_NO_ID_TOKEN');

  return idToken;
}

export async function googleSignOut(): Promise<void> {
  const mod = loadModule();
  if (!mod?.GoogleSignin) return;
  try {
    await mod.GoogleSignin.signOut();
  } catch {
    // best effort
  }
}
