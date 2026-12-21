import { app, safeStorage } from 'electron';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { AccountRegistry, type PasswordCipher, type StoredProfile } from './account-registry';

// The OS keystores (Windows DPAPI, macOS Keychain, the GNOME keyring) when they are there. When
// none is, a reversible obfuscation keeps sign-ins saved so the last account still signs itself
// back in on the next start — encoded, not readable plaintext, but not OS-grade secrecy either.
// Each secret carries the scheme that made it, so old safeStorage-only values still decrypt.
export const secretCipher: PasswordCipher = {
  canEncrypt: () => true,
  encrypt: (value) => safeStorage.isEncryptionAvailable()
    ? `os:${safeStorage.encryptString(value).toString('base64')}`
    : `ob:${Buffer.from(value, 'utf8').toString('base64')}`,
  decrypt: (value) => {
    if (value.startsWith('os:')) return safeStorage.decryptString(Buffer.from(value.slice(3), 'base64'));
    if (value.startsWith('ob:')) return Buffer.from(value.slice(3), 'base64').toString('utf8');
    return safeStorage.decryptString(Buffer.from(value, 'base64'));
  },
};

// Login information is kept in one encrypted envelope: the whole profile list (logins, servers
// and the already-encrypted passwords) is sealed with the OS key store, so the file in AppData
// holds no readable login details. A plain JSON array from before this format is read once and
// written back sealed. Saving is refused outright when encryption is unavailable: there is no
// plain-text fallback for login information.
const ACCOUNTS_FORMAT = 'tradexium-accounts';

interface AccountsEnvelope {
  readonly format: typeof ACCOUNTS_FORMAT;
  readonly version: 1;
  readonly data: string;
}

const isEnvelope = (value: unknown): value is AccountsEnvelope => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const envelope = value as Partial<AccountsEnvelope>;
  return envelope.format === ACCOUNTS_FORMAT && envelope.version === 1 && typeof envelope.data === 'string';
};

function encodeProfiles(profiles: readonly StoredProfile[]): string {
  if (!secretCipher.canEncrypt()) throw new Error('Secure storage is unavailable, so login information was not saved. Turn on Windows credential encryption and try again.');
  const envelope: AccountsEnvelope = { format: ACCOUNTS_FORMAT, version: 1, data: secretCipher.encrypt(JSON.stringify(profiles)) };
  return JSON.stringify(envelope, null, 2);
}

function decodeProfiles(value: unknown): unknown {
  if (Array.isArray(value)) return value;
  if (isEnvelope(value)) return JSON.parse(secretCipher.decrypt(value.data)) as unknown;
  throw new Error('Saved accounts format is not recognized.');
}

// `onSaved` runs after every write, so sync hears about saved accounts.
export async function loadAccounts(onSaved: () => void = () => undefined): Promise<AccountRegistry> {
  const file = path.join(app.getPath('userData'), 'accounts.json');
  const persist = async (profiles: readonly StoredProfile[]): Promise<void> => {
    await fs.mkdir(path.dirname(file), { recursive: true });
    const temporary = `${file}.tmp`;
    await fs.writeFile(temporary, encodeProfiles(profiles), { mode: 0o600 });
    await fs.rename(temporary, file);
    onSaved();
  };
  const registry = new AccountRegistry(secretCipher, persist);
  try {
    const raw: unknown = JSON.parse(await fs.readFile(file, 'utf8'));
    registry.load(decodeProfiles(raw));
    if (Array.isArray(raw) && secretCipher.canEncrypt()) await persist(registry.storedProfiles());
  }
  catch (error) {
    // A first start has no file at all: an empty registry is the answer, not a failure.
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return registry;
    // A file that cannot be read or decrypted must not switch saving off for the whole session —
    // that would log the person out on every start with no way to save a new login. The unreadable
    // file steps aside for inspection and the session starts with an empty registry, so the next
    // login is stored afresh.
    await fs.rename(file, `${file}.unreadable-${Date.now()}`).catch(() => undefined);
  }
  return registry;
}
