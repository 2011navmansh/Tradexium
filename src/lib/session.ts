import type {
  Account,
  AccountProfile,
  AccountSignIn,
  JournalEntry,
  LinkState,
  Order,
  Position,
  SymbolSpec,
  TerminalApi,
  TerminalStatus,
  Tick,
  TradeRequest,
  TradeResult,
} from '../../shared/protocol';
import { orderType } from '../../shared/protocol';
import { isBrokerSymbol } from '../../shared/feeds';
import { Store } from './store';
import { checkPriceAlerts, priceAlerts } from './price-alerts';
import { playSound } from './sounds';

declare global {
  interface Window {
    terminal: TerminalApi;
  }
}

export const terminal = window.terminal;

const JOURNAL_LIMIT = 1000;
const SUBSCRIPTION_LIMIT = 256;
let contextVersion = 0;
let refreshWork: Promise<void> | undefined;

let tradeId = 0;

export type Direction = 'up' | 'down' | 'flat';

export interface TradeTarget {
  readonly order?: number;
  readonly position?: number;
}

export interface PendingTrade extends TradeTarget {
  readonly id: number;
  readonly label: string;
  readonly startedAt: number;
}

export interface FinishedTrade {
  readonly id: number;
  readonly label: string;
  readonly comment: string;
  readonly retcode?: number;
  readonly startedAt: number;
  readonly finishedAt: number;
  readonly elapsedMs: number;
  readonly isSuccess: boolean;
  // No answer came back: the request may or may not have gone through.
  readonly isUnknown: boolean;
}

// Every link words a request that lost its answer as "Order outcome is unknown" (or "Its outcome
// is unknown" after an MT5 web timeout); the renderer only gets that text.
export function isUnknownOutcome(comment: string): boolean {
  return /outcome is unknown/i.test(comment);
}

export interface SessionState {
  profileId: string | null;
  accounts: AccountProfile[];
  // The saved accounts have been read at least once, so an empty list means there are none.
  hasListedAccounts: boolean;
  link: LinkState;
  status: TerminalStatus | null;
  signIn: AccountSignIn | null;
  account: Account | null;
  orders: Order[];
  journal: JournalEntry[];
  positions: Position[];
  pendingTrades: PendingTrade[];
  lastTrade: FinishedTrade | null;
  ticks: Record<string, Tick>;
  symbols: Record<string, SymbolSpec>;
  directions: Record<string, Direction>;
  extraSymbols: string[];
  watchedSymbols: string[];
}

export const session = new Store<SessionState>({
  profileId: null,
  accounts: [],
  hasListedAccounts: false,
  link: { url: '', state: 'idle' },
  status: null,
  signIn: null,
  account: null,
  orders: [],
  journal: [],
  positions: [],
  pendingTrades: [],
  lastTrade: null,
  ticks: {},
  symbols: {},
  directions: {},
  extraSymbols: [],
  watchedSymbols: [],
});

export function log(message: string, source = 'Terminal'): void {
  const entry = { time: Date.now(), source, message };
  session.set((state) => ({ journal: [...state.journal.slice(-JOURNAL_LIMIT + 1), entry] }));
}

// A name this account does not list (a chart saved on another broker) fails the whole request,
// so only listed names are sent. Charts and alerts come first when the limit cuts the list.
function subscribedSymbols(): string[] {
  const { symbols, extraSymbols, watchedSymbols } = session.get();
  return [...new Set([...extraSymbols, ...watchedSymbols])].filter((name) => symbols[name]).slice(0, SUBSCRIPTION_LIMIT);
}

async function resubscribeTicks(): Promise<void> {
  const ticks = await terminal.request('ticks.subscribe', { symbols: subscribedSymbols() });
  session.set((state) => {
    const next = { ...state.ticks };
    for (const tick of ticks) {
      if (tick) {
        next[tick.symbol] = tick;
      }
    }
    return { ticks: next };
  });
}

export async function requireSymbols(names: string[]): Promise<void> {
  // Other feeds' symbols are not the broker's to quote.
  const missing = names.filter((name) => isBrokerSymbol(name) && !session.get().extraSymbols.includes(name));
  if (missing.length === 0) {
    return;
  }
  session.set((state) => ({ extraSymbols: [...state.extraSymbols, ...missing] }));
  if (session.get().link.state === 'open') {
    await resubscribeTicks();
  }
}

export function setWatchedSymbols(names: string[]): void {
  const current = session.get().watchedSymbols;
  if (names.length === current.length && names.every((name, index) => name === current[index])) return;
  session.set({ watchedSymbols: names });
  if (session.get().link.state === 'open' && Object.keys(session.get().symbols).length) {
    void resubscribeTicks().catch((error: Error) => log(`quote subscription failed: ${error.message}`, 'Network'));
  }
}

export function refreshSession(): Promise<void> {
  return refreshWork ??= loadSession().finally(() => { refreshWork = undefined; });
}

async function loadSession(): Promise<void> {
  const version = contextVersion;
  try {
    const [status, symbols, trade] = await Promise.all([
      terminal.request('terminal.status', {}),
      terminal.request('symbols.list', {}),
      terminal.request('trade.snapshot', {}),
    ]);
    if (version !== contextVersion) return;
    session.set({
      status,
      orders: trade.orders,
      account: trade.account,
      positions: trade.positions,
      symbols: Object.fromEntries(symbols.map((symbol) => [symbol.name, symbol])),
    });
    const alertSymbols = priceAlerts.get().alerts.filter((alert) => alert.isEnabled && alert.triggeredAt === null && alert.profileId === session.get().profileId).map((alert) => alert.symbol).filter((symbol) => !!session.get().symbols[symbol]);
    if (alertSymbols.length) session.set((state) => ({ extraSymbols: [...new Set([...state.extraSymbols, ...alertSymbols])] }));
    await resubscribeTicks();
    log(`connected to ${trade.account?.server ?? status.company ?? 'trade server'} (server build ${status.build})`, 'Network');
    if (trade.account) {
      log(`'${trade.account.login}': ${trade.account.server}, ${trade.account.tradeMode} account, 1:${trade.account.leverage}`, 'Network');
    }
  } catch (error) {
    log(`initial synchronisation failed: ${(error as Error).message}`, 'Network');
  }
}

// Main reports the login finished before this window has the account's symbols and quotes, so
// the sign-in is shown until the synchronisation already running for it settles.
function applySignIn(signIn: AccountSignIn | null): void {
  const current = session.get().signIn;
  const work = refreshWork;
  if (signIn || !work || current?.state !== 'signing-in') {
    session.set({ signIn });
    return;
  }
  void work.finally(() => { if (session.get().signIn === current) session.set({ signIn: null }); });
}

export function signingIn(state: SessionState): AccountSignIn | null {
  return state.signIn?.state === 'signing-in' ? state.signIn : null;
}

export function signInName(signIn: AccountSignIn): string {
  return [signIn.label || String(signIn.login), signIn.server].filter(Boolean).join(' · ');
}

export function isTradePending(state: SessionState, target: TradeTarget): boolean {
  return state.pendingTrades.some((trade) => (target.position !== undefined && trade.position === target.position) || (target.order !== undefined && trade.order === target.order));
}

export async function trackTrade<T>(label: string, target: TradeTarget, run: () => Promise<T>, isSuccess: (value: T) => boolean, comment: (value: T) => string, code?: (value: T) => number | undefined): Promise<T> {
  const trade: PendingTrade = { ...target, label, id: ++tradeId, startedAt: performance.now() };
  const sentAt = Date.now();
  session.set((state) => ({ pendingTrades: [...state.pendingTrades, trade] }));
  const finish = (isDone: boolean, text: string, retcode?: number) => session.set((state) => ({
    pendingTrades: state.pendingTrades.filter((candidate) => candidate.id !== trade.id),
    lastTrade: { label, id: trade.id, comment: text, retcode, isSuccess: isDone, isUnknown: !isDone && isUnknownOutcome(text), startedAt: sentAt, finishedAt: Date.now(), elapsedMs: performance.now() - trade.startedAt },
  }));
  try {
    const value = await run();
    finish(isSuccess(value), comment(value), code?.(value));
    return value;
  } catch (error) {
    finish(false, (error as Error).message);
    throw error;
  }
}

export function describeTrade(request: TradeRequest): string {
  const subject = [request.volume, request.symbol].filter((part) => part !== undefined && part !== '').join(' ');
  if (request.action === 'remove') return `Delete order #${request.order}`;
  if (request.action === 'modify') return `Modify order #${request.order}`;
  if (request.action === 'sltp') return `Modify #${request.position} SL/TP`;
  if (request.action === 'closeBy') return `Close #${request.position} by #${request.positionBy}`;
  if (request.position) return `Close #${request.position} ${subject}`.trim();
  return `${orderType(request.type ?? '')?.label ?? request.type ?? request.action} ${subject}`.trim();
}

export function sendOrder(request: TradeRequest, label = describeTrade(request)): Promise<TradeResult> {
  return trackTrade(label, { position: request.position, order: request.order }, async () => {
    try {
      return await terminal.request('order.send', request);
    } catch (error) {
      return { retcode: 0, comment: (error as Error).message, isSuccess: false };
    }
  }, (result) => result.isSuccess, (result) => result.comment, (result) => result.retcode || undefined);
}

export function closePosition(position: Position, volume = position.volume): Promise<TradeResult> {
  return sendOrder({
    action: 'deal',
    symbol: position.symbol,
    position: position.ticket,
    volume,
    type: position.side === 'buy' ? 'sell' : 'buy',
  });
}

// Every link normalises order states to the same numbers, and 4 is a filled order.
const ORDER_STATE_FILLED = 4;

// The filled chime sounds only when an order is filled: a pending order reaching its entry, or a
// fresh market order that is already filled (a trade the trader placed). A close this window asked
// for is tracked as a pending trade, so it stays quiet. A position the trade server closed on its
// own stop or target is an exit, so it sounds the normal click instead of the chime. An empty
// previous state is the first sync after a sign-in, which is not an event worth a sound.
function announceOrderFills(previous: SessionState, orders: Order[], positions: Position[]): void {
  if (!previous.orders.length && !previous.positions.length) return;
  const openTickets = new Set(positions.map((position) => position.ticket));
  const askedFor = new Set(previous.pendingTrades.map((trade) => trade.position));
  const filled = orders.some((order) => {
    const before = previous.orders.find((candidate) => candidate.ticket === order.ticket);
    const type = orderType(order.type);
    if (!type) return false;
    if (before) return type.isPending && before.state !== ORDER_STATE_FILLED && order.state === ORDER_STATE_FILLED;
    return !type.isPending && order.state === ORDER_STATE_FILLED;
  });
  const closed = previous.positions.some((old) => !openTickets.has(old.ticket) && !askedFor.has(old.ticket));
  if (filled) playSound('orderFilled');
  else if (closed) playSound('click');
}

// Quotes arrive many times a second, for every symbol on screen. A burst is folded into one store
// update every frame (like the data feeds' quotes), so a long watchlist or a wall of charts does
// not re-render the terminal once per tick.
const TICK_BATCH_MS = 16;
let pendingTicks = new Map<string, Tick>();
let tickTimer: ReturnType<typeof setTimeout> | undefined;

function flushTicks(): void {
  tickTimer = undefined;
  const batch = pendingTicks;
  pendingTicks = new Map();
  if (!batch.size) return;
  session.set((state) => {
    const ticks = { ...state.ticks };
    const directions = { ...state.directions };
    let isChanged = false;
    for (const tick of batch.values()) {
      const previous = ticks[tick.symbol];
      if (previous && previous.bid === tick.bid && previous.ask === tick.ask && previous.last === tick.last && previous.time === tick.time) continue;
      directions[tick.symbol] = !previous || previous.bid === tick.bid ? directions[tick.symbol] ?? 'flat' : tick.bid > previous.bid ? 'up' : 'down';
      ticks[tick.symbol] = tick;
      isChanged = true;
    }
    return isChanged ? { ticks, directions } : {};
  });
}

export function startSession(): void {
  terminal.on('accounts', (accounts) => session.set({ accounts, hasListedAccounts: true, profileId: accounts.find((profile) => profile.isActive)?.id ?? null }));
  terminal.on('accountChanged', ({ id }) => {
    if (id === null) {
      contextVersion++;
      refreshWork = undefined;
      // Quotes of the account being left must not land on the next one.
      pendingTicks = new Map();
      clearTimeout(tickTimer);
      tickTimer = undefined;
      session.set({ extraSymbols: [], profileId: null, account: null, status: null, orders: [], positions: [], symbols: {}, ticks: {}, directions: {} });
    } else session.set({ profileId: id });
  });
  terminal.on('signIn', applySignIn);
  void terminal.request('accounts.signIn', {}).then(applySignIn).catch((error: Error) => log(error.message, 'Accounts'));
  void terminal.request('accounts.list', {}).then((accounts) => session.set({ accounts, hasListedAccounts: true, profileId: accounts.find((profile) => profile.isActive)?.id ?? null })).catch((error: Error) => log(error.message, 'Accounts'));
  terminal.on('status', (status) => session.set({ status }));
  terminal.on('symbols', (symbols) => session.set((state) => ({ symbols: { ...state.symbols, ...Object.fromEntries(symbols.map((symbol) => [symbol.name, symbol])) } })));
  terminal.on('link', (link) => {
    const wasOpen = session.get().link.state === 'open';
    session.set({ link });
    if (link.state === 'open' && !wasOpen) {
      void refreshSession();
    }
    if (link.state !== 'open' && wasOpen) {
      log(`connection to trade server lost${link.error ? `: ${link.error}` : ''}`, 'Network');
    }
  });
  terminal.on('tick', (tick) => {
    checkPriceAlerts(tick, session.get().profileId);
    pendingTicks.set(tick.symbol, tick);
    tickTimer ??= setTimeout(flushTicks, TICK_BATCH_MS);
  });
  terminal.on('trade', (trade) => {
    announceOrderFills(session.get(), trade.orders, trade.positions);
    session.set({ account: trade.account, orders: trade.orders, positions: trade.positions });
  });
  terminal.on('journal', (entry) => session.set((state) => ({ journal: [...state.journal.slice(-JOURNAL_LIMIT + 1), entry] })));
  void terminal.link().then((link) => {
    session.set({ link });
    if (link.state === 'open') {
      void refreshSession();
    }
  });
}
