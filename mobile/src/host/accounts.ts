import type { Account } from '../../../shared/protocol';
import { Store } from '../../../src/lib/store';
import { decryptSecret, encryptSecret } from './secure-store';

// A trading account the phone remembers. The password, when the user asked to save it, is kept
// encrypted by the phone's keystore and only ever decrypted for a sign-in.
export interface MobileAccount {
  readonly id: string;
  readonly login: number;
  readonly name: string;
  readonly server: string;
  readonly company: string;
  readonly webEndpoint: string;
  readonly tradeMode: Account['tradeMode'];
  readonly label: string;
  readonly lastUsed: number;
  readonly encryptedPassword?: string;
}

const ACCOUNTS_KEY = 'tradexium.mobile.accounts.v1';
const ACTIVE_KEY = 'tradexium.mobile.active-account.v1';

const profileEndpoint = (endpoint: string): string => {
  try {
    const url = new URL(endpoint);
    url.protocol = 'https:';
    return url.href;
  } catch {
    return endpoint;
  }
};

export const accountIdOf = (endpoint: string, login: number): string => `${profileEndpoint(endpoint)}|${login}`;

function isAccount(value: unknown): value is MobileAccount {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<MobileAccount>;
  return typeof item.id === 'string' && typeof item.login === 'number' && Number.isSafeInteger(item.login)
    && typeof item.name === 'string' && typeof item.server === 'string' && typeof item.company === 'string'
    && typeof item.webEndpoint === 'string' && typeof item.label === 'string' && typeof item.lastUsed === 'number'
    && (item.tradeMode === 'demo' || item.tradeMode === 'real' || item.tradeMode === 'contest');
}

function load(): MobileAccount[] {
  try {
    const raw = JSON.parse(localStorage.getItem(ACCOUNTS_KEY) ?? '[]') as unknown;
    return Array.isArray(raw) ? raw.filter(isAccount) : [];
  } catch {
    return [];
  }
}

const newestFirst = (profiles: readonly MobileAccount[]) => [...profiles].sort((left, right) => right.lastUsed - left.lastUsed);

export const accountsStore = new Store<{ readonly profiles: readonly MobileAccount[] }>({ profiles: newestFirst(load()) });

accountsStore.subscribe(() => {
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accountsStore.get().profiles));
  } catch {
    // Storage full or blocked: the accounts still work for this run.
  }
});

export function activeAccountId(): string | null {
  try { return localStorage.getItem(ACTIVE_KEY); } catch { return null; }
}

export function setActiveAccountId(id: string | null): void {
  try {
    if (id) localStorage.setItem(ACTIVE_KEY, id);
    else localStorage.removeItem(ACTIVE_KEY);
  } catch {
    // Nothing to do: the next launch simply asks which account to open.
  }
}

export interface RememberAccountOptions {
  readonly password?: string;
  readonly label?: string;
  // true saves the password, false removes a saved one, undefined keeps what was saved.
  readonly isPasswordSaved?: boolean;
}

export async function rememberAccount(account: Account, endpoint: string, options: RememberAccountOptions = {}): Promise<MobileAccount> {
  const webEndpoint = profileEndpoint(endpoint);
  const id = accountIdOf(webEndpoint, account.login);
  const existing = accountsStore.get().profiles.find((profile) => profile.id === id);
  let encryptedPassword = existing?.encryptedPassword;
  if (options.isPasswordSaved === true && options.password) {
    try {
      encryptedPassword = await encryptSecret(options.password);
    } catch {
      encryptedPassword = existing?.encryptedPassword;
    }
  } else if (options.isPasswordSaved === false) {
    encryptedPassword = undefined;
  }
  const profile: MobileAccount = {
    id, login: account.login, name: account.name, server: account.server, company: account.company,
    webEndpoint, tradeMode: account.tradeMode, lastUsed: Date.now(),
    label: options.label?.trim() || existing?.label || `${account.company} ${account.login}`,
    ...(encryptedPassword ? { encryptedPassword } : {}),
  };
  accountsStore.set((state) => ({ profiles: newestFirst([...state.profiles.filter((item) => item.id !== id), profile]) }));
  setActiveAccountId(id);
  return profile;
}

export function touchAccount(id: string): void {
  accountsStore.set((state) => ({ profiles: newestFirst(state.profiles.map((profile) => profile.id === id ? { ...profile, lastUsed: Date.now() } : profile)) }));
}

export function removeAccount(id: string): void {
  accountsStore.set((state) => ({ profiles: state.profiles.filter((profile) => profile.id !== id) }));
  if (activeAccountId() === id) setActiveAccountId(null);
}

export async function savedPassword(profile: MobileAccount): Promise<string | null> {
  if (!profile.encryptedPassword) return null;
  try {
    return await decryptSecret(profile.encryptedPassword);
  } catch {
    return null;
  }
}
