import { createHash } from 'node:crypto';
import { isIP } from 'node:net';
import WebSocket from 'ws';

export interface DirectoryServer {
  readonly server: string;
  readonly company: string;
  readonly site: string;
  readonly access: readonly string[];
  readonly isDemo: boolean;
}

export interface DirectoryCompany {
  readonly company: string;
  readonly servers: readonly DirectoryServer[];
}

// MetaQuotes' public broker directory (the list the desktop terminal reads in "Open an Account").
// It returns each trade server together with the access points that host it. A lookup is a form
// post signed with an MD5 digest of the body and a fixed key taken from the terminal.
const directoryUrl = 'https://updates.metaquotes.net/public/mt5/network';
const terminalAgent = 'MetaTrader 5 Terminal/5.5830 (Windows NT 10.0.22621; x64)';
const directoryKey = Buffer.from([
  61, 123, 21, 22, 214, 234, 187, 52, 217, 214, 99, 227, 98, 62, 27, 215,
  251, 220, 174, 244, 87, 59, 223, 53, 127, 168, 207, 11, 190, 173, 146, 127,
]);
const accessPoint = /^(?:[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?):\d{1,5}$/i;

export function directorySignature(body: string): string {
  const digest = createHash('md5').update(body, 'utf8').digest();
  return createHash('md5').update(digest).update(directoryKey).digest('hex');
}

// The directory only accepts plain text: a space stays a space, so the value is stripped to safe
// characters but never percent-encoded.
export function directoryQuery(value: string): string {
  return value.replace(/[^\p{L}\p{N} ._+()-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 48);
}

export function parseDirectoryServers(raw: string): DirectoryCompany[] {
  const start = raw.indexOf('{');
  if (start < 0) throw new Error('Broker directory returned an unexpected answer');
  const body = JSON.parse(raw.slice(start)) as { result?: unknown };
  if (!Array.isArray(body.result)) return [];
  const companies: DirectoryCompany[] = [];
  for (const item of body.result) {
    if (!item || typeof item !== 'object') continue;
    const entry = item as { company?: unknown; results?: unknown };
    if (typeof entry.company !== 'string' || !Array.isArray(entry.results)) continue;
    const servers: DirectoryServer[] = [];
    for (const rawServer of entry.results) {
      if (!rawServer || typeof rawServer !== 'object') continue;
      const value = rawServer as { name?: unknown; site?: unknown; access?: unknown; is_demo?: unknown };
      if (typeof value.name !== 'string' || !value.name.trim()) continue;
      const access = Array.isArray(value.access) ? value.access.filter((point): point is string => typeof point === 'string' && accessPoint.test(point)) : [];
      if (!access.length) continue;
      servers.push({
        server: value.name.trim(),
        company: entry.company,
        site: typeof value.site === 'string' ? value.site : '',
        access,
        isDemo: value.is_demo === 1 || value.is_demo === true,
      });
    }
    if (servers.length) companies.push({ company: entry.company, servers });
  }
  return companies;
}

export async function searchBrokerDirectory(query: string, fetchImpl: typeof fetch = fetch): Promise<DirectoryCompany[]> {
  const company = directoryQuery(query);
  if (company.length < 2) return [];
  const body = `company=${company}&code=mt5`;
  const response = await fetchImpl(directoryUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': terminalAgent },
    body: `${body}&signature=${directorySignature(body)}&ver=2`,
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw new Error(`Broker directory returned ${response.status}`);
  return parseDirectoryServers(await response.text());
}

// Access points serve the browser terminal over a TLS WebSocket on /terminal. Brokers publish the
// host by IP address while the certificate names the broker's terminal host, so the chain is
// verified against the system CAs and only the hostname match is skipped.
export function openAddressSocket(url: string, options: WebSocket.ClientOptions): WebSocket {
  const hostname = new URL(url).hostname;
  return new WebSocket(url, isIP(hostname) ? { ...options, rejectUnauthorized: true, checkServerIdentity: () => undefined } : options);
}

export function speaksMt5WebSocket(endpoint: string, timeoutMs = 4_000): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    let socket: WebSocket;
    const finish = (answer: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket?.terminate();
      resolve(answer);
    };
    const timer = setTimeout(() => finish(false), timeoutMs);
    try {
      socket = openAddressSocket(endpoint, { handshakeTimeout: timeoutMs, origin: `https://${new URL(endpoint).host}` });
    } catch {
      finish(false);
      return;
    }
    socket.once('open', () => finish(true));
    socket.once('error', () => finish(false));
  });
}
