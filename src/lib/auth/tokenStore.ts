import * as SecureStore from 'expo-secure-store';

const TOKEN_KEY = 'mkulima_farmer_access_token';
const REFRESH_KEY = 'mkulima_farmer_refresh_token';
const TOKEN_EXPIRY_KEY = 'mkulima_farmer_token_expiry';

const SECURE_OPTS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY
};

export async function getAccessToken() {
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function setAccessToken(token: string, expiresInSeconds?: number) {
  await SecureStore.setItemAsync(TOKEN_KEY, token, SECURE_OPTS);
  if (expiresInSeconds != null) {
    const expiry = Date.now() + expiresInSeconds * 1000;
    await SecureStore.setItemAsync(TOKEN_EXPIRY_KEY, String(expiry), SECURE_OPTS);
  }
}

export async function getRefreshToken() {
  return SecureStore.getItemAsync(REFRESH_KEY);
}

export async function setRefreshToken(token: string) {
  await SecureStore.setItemAsync(REFRESH_KEY, token, SECURE_OPTS);
}

export async function isTokenExpired(): Promise<boolean> {
  const expiry = await SecureStore.getItemAsync(TOKEN_EXPIRY_KEY);
  if (!expiry) return false;
  return Date.now() > Number(expiry) - 60_000;
}

export async function clearAccessToken() {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
  await SecureStore.deleteItemAsync(REFRESH_KEY);
  await SecureStore.deleteItemAsync(TOKEN_EXPIRY_KEY);
}
