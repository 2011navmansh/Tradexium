import { Capacitor, registerPlugin } from '@capacitor/core';

interface SecureStorePlugin {
  encrypt(options: { value: string }): Promise<{ value: string }>;
  decrypt(options: { value: string }): Promise<{ value: string }>;
}

const secureStore = registerPlugin<SecureStorePlugin>('SecureStore');

// Android Keystore holds the key, so a saved password is encrypted under a key the app never sees
// outside the system store. A browser page has no such store and keeps no passwords.
export const canSavePasswords = Capacitor.isNativePlatform();

export async function encryptSecret(value: string): Promise<string> {
  if (!canSavePasswords) throw new Error('Secure password storage is unavailable.');
  return (await secureStore.encrypt({ value })).value;
}

export async function decryptSecret(value: string): Promise<string> {
  if (!canSavePasswords) throw new Error('Saved password cannot be decrypted here.');
  return (await secureStore.decrypt({ value })).value;
}
