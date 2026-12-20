import { useEffect, useState } from 'react';
import type { BrokerServer, ResolvedServer } from '../../../shared/protocol';
import { accountsStore, removeAccount, type MobileAccount } from '../host/accounts';
import { brokerDirectory } from '../host/brokers';
import { canSavePasswords } from '../host/secure-store';
import { mt5 } from '../host/mt5';
import { useStore } from '../../../src/lib/store';
import { SwitchRow } from './Controls';
import { Icon } from './Icon';

const selectProfiles = (state: { profiles: readonly MobileAccount[] }) => state.profiles;

const modeLabel = (mode: MobileAccount['tradeMode']) => mode === 'real' ? 'Live' : mode === 'contest' ? 'Contest' : 'Demo';

// The sign-in side of the Trade sheet: the accounts this phone remembers, a broker search that
// resolves a web endpoint, and the login form. Nothing here is analysis-only: a success below is a
// live MT5 session the whole app then trades on.
export function SignInPanel() {
  const profiles = useStore(accountsStore, selectProfiles);
  const [isFormOpen, setIsFormOpen] = useState(profiles.length === 0);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<readonly BrokerServer[]>([]);
  const [resolved, setResolved] = useState<ResolvedServer | null>(null);
  const [endpoint, setEndpoint] = useState('');
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [label, setLabel] = useState('');
  const [savePassword, setSavePassword] = useState(canSavePasswords);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [passwordFor, setPasswordFor] = useState<MobileAccount | null>(null);
  const [inlinePassword, setInlinePassword] = useState('');

  // The broker search waits for the typing to settle, as the desktop's directory does.
  useEffect(() => {
    if (!query.trim()) { setResults([]); return; }
    const timer = setTimeout(() => {
      brokerDirectory.search(query.trim()).then(setResults).catch(() => setResults([]));
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  const pickServer = (server: BrokerServer) => {
    setError('');
    setResolved(null);
    setEndpoint('');
    brokerDirectory.resolve(server.server).then(setResolved).catch((cause: Error) => setError(cause.message));
  };

  const webEndpoint = resolved?.webEndpoint || endpoint.trim();

  const signIn = async () => {
    const number = Number(login);
    if (!Number.isSafeInteger(number) || number <= 0) { setError('Enter the account number the broker gave you.'); return; }
    if (!password.trim()) { setError('Enter the account password.'); return; }
    if (!webEndpoint) { setError('Pick a broker server or type its web endpoint.'); return; }
    setBusy(true);
    setError('');
    try {
      await mt5.login({
        login: number, password: password.trim(), ...(otp.trim() ? { otp: otp.trim() } : {}),
        webEndpoint, ...(resolved ? { server: resolved.server } : {}),
        ...(label.trim() ? { label: label.trim() } : {}), isPasswordSaved: canSavePasswords ? savePassword : undefined,
      });
      setIsFormOpen(false);
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  const openSaved = (profile: MobileAccount) => {
    setError('');
    setPasswordFor(null);
    if (profile.encryptedPassword) {
      setBusy(true);
      mt5.signInSaved(profile.id).catch((cause: Error) => {
        if (/password/i.test(cause.message)) { setPasswordFor(profile); setInlinePassword(''); }
        else setError(cause.message);
      }).finally(() => setBusy(false));
      return;
    }
    setQuery(profile.company);
    setEndpoint(profile.webEndpoint);
    setLogin(String(profile.login));
    setIsFormOpen(true);
  };

  return (
    <div className="account-form">
      {!isFormOpen && (
        <>
          <p className="account-lead">Sign in to your <b>MetaTrader 5</b> broker. The account opens on your last server with its saved password.</p>
          <ul className="list card">
            {profiles.map((profile) => (
              <li key={profile.id} className="account-row">
                <button className="list-row tap" disabled={busy} onClick={() => openSaved(profile)}>
                  <Icon name="person" />
                  <span className="grow">
                    <b>{profile.label}</b>
                    <small>{profile.company} · #{profile.login} · {profile.server}</small>
                  </span>
                  <span className="tag">{modeLabel(profile.tradeMode)}</span>
                  {profile.encryptedPassword && <span className="status-dot is-on" title="Password saved" />}
                </button>
                <button className="text-button tap" aria-label={`Forget ${profile.label}`} onClick={() => removeAccount(profile.id)}>Forget</button>
              </li>
            ))}
          </ul>
          {passwordFor && (
            <div className="card account-confirm">
              <label className="field-label">Password for {passwordFor.label}
                <input className="note-field" type="password" value={inlinePassword} autoComplete="current-password" onChange={(event) => setInlinePassword(event.target.value)} />
              </label>
              <button className="btn is-primary tap" disabled={busy || !inlinePassword} onClick={() => {
                const profile = passwordFor;
                setBusy(true);
                mt5.login({ login: profile.login, password: inlinePassword, webEndpoint: profile.webEndpoint, server: profile.server, label: profile.label, isPasswordSaved: canSavePasswords ? true : undefined })
                  .then(() => { setPasswordFor(null); setError(''); })
                  .catch((cause: Error) => setError(cause.message))
                  .finally(() => setBusy(false));
              }}>Sign in</button>
            </div>
          )}
          <button className="secondary-button tap" onClick={() => setIsFormOpen(true)}><Icon name="plus" size={16} /> Add another account</button>
        </>
      )}

      {isFormOpen && (
        <>
          <p className="account-lead">Search your broker, or type the web endpoint it gives you. <b>XM, Pepperstone, IC Markets</b> and most MT5 brokers are found by name.</p>
          <label className="field-label">Broker
            <input className="note-field" type="search" placeholder="Search brokers…" value={query} onChange={(event) => setQuery(event.target.value)} />
          </label>
          {results.length > 0 && !resolved && (
            <ul className="list card">
              {results.slice(0, 8).map((server) => (
                <li key={`${server.type}${server.broker}${server.server}`}>
                  <button className="list-row tap" onClick={() => pickServer(server)}>
                    <Icon name="globe" />
                    <span className="grow"><b>{server.broker}</b><small>{server.server}</small></span>
                    <span className="tag">{server.type}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {resolved && (
            <p className="notice is-quiet">Server <b>{resolved.server}</b> · {resolved.broker} · {resolved.isListed ? 'verified terminal' : 'discovered host'}</p>
          )}
          {!resolved && (
            <label className="field-label">Web endpoint
              <input className="note-field" type="url" placeholder="https://mt5webterminal…" value={endpoint} onChange={(event) => setEndpoint(event.target.value)} />
            </label>
          )}
          <label className="field-label">Account number
            <input className="note-field num" type="number" inputMode="numeric" placeholder="51067743" value={login} onChange={(event) => setLogin(event.target.value)} />
          </label>
          <label className="field-label">Password
            <input className="note-field" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} />
          </label>
          <label className="field-label">OTP (if your broker asks)
            <input className="note-field num" type="number" inputMode="numeric" value={otp} onChange={(event) => setOtp(event.target.value)} />
          </label>
          <label className="field-label">Label (optional)
            <input className="note-field" placeholder="XM demo" value={label} onChange={(event) => setLabel(event.target.value)} />
          </label>
          {canSavePasswords && (
            <SwitchRow label="Save the password on this phone" detail="Encrypted by the Android keystore; only used to sign you back in." isOn={savePassword} onChange={setSavePassword} />
          )}
          {error && <p className="account-error">{error}</p>}
          <button className="btn is-primary tap" disabled={busy} onClick={() => void signIn()}>{busy ? 'Connecting…' : 'Sign in'}</button>
          {profiles.length > 0 && <button className="secondary-button tap" onClick={() => setIsFormOpen(false)}>Back to my accounts</button>}
        </>
      )}
    </div>
  );
}
