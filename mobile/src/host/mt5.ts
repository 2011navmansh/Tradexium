import { Mt5WebLink } from '../../../electron/mt5-web-link';
import type {
  Account, Bar, CheckResult, History, JournalEntry, LinkState, Order, Position, SymbolSpec,
  TerminalEvent, TerminalMethod, TerminalMethods, Tick, Timeframe, TradeRequest, TradeResult, TradeSnapshot,
} from '../../../shared/protocol';
import { Store } from '../../../src/lib/store';
import { activeAccountId, accountsStore, rememberAccount, savedPassword, setActiveAccountId, touchAccount } from './accounts';
import { brokerDirectory } from './brokers';

export interface Mt5State {
  readonly phase: 'idle' | 'connecting' | 'ready' | 'error';
  readonly error: string;
  readonly link: LinkState;
  readonly account: Account | null;
  readonly positions: readonly Position[];
  readonly orders: readonly Order[];
}

export interface LoginInput {
  readonly login: number;
  readonly password: string;
  readonly otp?: string;
  readonly webEndpoint: string;
  readonly server?: string;
  readonly label?: string;
  readonly isPasswordSaved?: boolean;
}

export type BarListener = (symbol: string, timeframe: Timeframe, bar: Bar) => void;

const JOURNAL_LIMIT = 200;
const QUOTE_LIMIT = 256;

// The phone's connection to MetaTrader 5: the same web-terminal link the desktop app drives, kept
// in the page with the broker directory and the saved accounts beside it. The UI reads the stores
// and sends terminal requests; every event the link publishes lands in one of them.
class Mt5Host {
  readonly state = new Store<Mt5State>({ phase: 'idle', error: '', link: { url: '', state: 'idle' }, account: null, positions: [], orders: [] });
  readonly ticks = new Store<{ readonly ticks: Readonly<Record<string, Tick>> }>({ ticks: {} });
  readonly symbols = new Store<{ readonly symbols: readonly SymbolSpec[]; readonly isLoading: boolean }>({ symbols: [], isLoading: false });
  readonly journal = new Store<{ readonly entries: readonly JournalEntry[] }>({ entries: [] });

  private readonly link = new Mt5WebLink();
  private readonly barListeners = new Set<BarListener>();
  private pendingTicks: Record<string, Tick> = {};
  private tickFrame = 0;
  private isBusy = false;

  constructor() {
    this.link.on('event', (event: TerminalEvent, data: unknown) => this.onEvent(event, data));
  }

  private onEvent(event: TerminalEvent, data: unknown): void {
    switch (event) {
      case 'link': {
        const link = data as LinkState;
        this.state.set((state) => ({
          link,
          // A reconnect that succeeds clears the connection error it reported while it was lost.
          ...(link.state === 'open' && state.phase === 'error' && state.account ? { phase: 'ready', error: '' } : {}),
        }));
        break;
      }
      case 'trade': {
        const snapshot = data as TradeSnapshot;
        this.state.set({ account: snapshot.account, positions: snapshot.positions, orders: snapshot.orders });
        break;
      }
      case 'tick': {
        const tick = data as Tick;
        this.pendingTicks[tick.symbol] = tick;
        if (this.tickFrame) return;
        this.tickFrame = requestAnimationFrame(() => {
          this.tickFrame = 0;
          const pending = this.pendingTicks;
          this.pendingTicks = {};
          this.ticks.set((state) => ({ ticks: { ...state.ticks, ...pending } }));
        });
        break;
      }
      case 'symbols': {
        const changed = data as SymbolSpec[];
        this.symbols.set((state) => ({ ...state, symbols: mergeSpecs(state.symbols, changed) }));
        break;
      }
      case 'bar': {
        const { symbol, timeframe, bar } = data as { symbol: string; timeframe: Timeframe; bar: Bar };
        for (const listener of this.barListeners) listener(symbol, timeframe, bar);
        break;
      }
      case 'journal': {
        const entry = data as JournalEntry;
        this.journal.set((state) => ({ entries: [...state.entries.slice(-(JOURNAL_LIMIT - 1)), entry] }));
        break;
      }
      default:
        break;
    }
  }

  onBar(listener: BarListener): () => void {
    this.barListeners.add(listener);
    return () => { this.barListeners.delete(listener); };
  }

  private clearMarket(): void {
    cancelAnimationFrame(this.tickFrame);
    this.tickFrame = 0;
    this.pendingTicks = {};
    this.ticks.set({ ticks: {} });
    this.symbols.set({ symbols: [], isLoading: false });
  }

  private setBusy(isBusy: boolean): void {
    this.isBusy = isBusy;
  }

  async login(input: LoginInput): Promise<Account> {
    if (this.isBusy) throw new Error('Wait for the current sign-in to finish.');
    this.setBusy(true);
    this.link.disconnect();
    this.clearMarket();
    this.state.set({ phase: 'connecting', error: '', link: { url: input.webEndpoint, state: 'connecting' }, account: null, positions: [], orders: [] });
    try {
      await this.link.connect(input.webEndpoint);
      const account = await this.link.request('account.login', { login: input.login, password: input.password, ...(input.otp ? { otp: input.otp } : {}) });
      await rememberAccount(account, input.webEndpoint, { password: input.password, label: input.label, isPasswordSaved: input.isPasswordSaved });
      void brokerDirectory.remember(account.server, input.webEndpoint, account.company).catch(() => undefined);
      this.state.set({ phase: 'ready', error: '', account });
      void this.refreshSymbols();
      return account;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.state.set({ phase: 'error', error: message });
      throw error;
    } finally {
      this.setBusy(false);
    }
  }

  // Signs back in to a remembered account with its saved password.
  async signInSaved(id: string): Promise<Account> {
    const profile = accountsStore.get().profiles.find((item) => item.id === id);
    if (!profile) throw new Error('Saved account no longer exists.');
    const password = await savedPassword(profile);
    if (!password) {
      setActiveAccountId(id);
      throw new Error('Enter the password for this saved account.');
    }
    const account = await this.login({ login: profile.login, password, webEndpoint: profile.webEndpoint, server: profile.server, label: profile.label });
    touchAccount(id);
    return account;
  }

  // Opens the account that was active when the app closed, if its password was saved.
  async restore(): Promise<Account | null> {
    const id = activeAccountId();
    if (!id) return null;
    const profile = accountsStore.get().profiles.find((item) => item.id === id);
    if (!profile?.encryptedPassword) return null;
    try {
      return await this.signInSaved(id);
    } catch {
      return null;
    }
  }

  disconnect(): void {
    this.link.disconnect();
    this.clearMarket();
    this.state.set({ phase: 'idle', error: '', link: { url: '', state: 'idle' }, account: null, positions: [], orders: [] });
  }

  request<M extends TerminalMethod>(method: M, params: TerminalMethods[M][0]): Promise<TerminalMethods[M][1]> {
    return this.link.request(method, params);
  }

  async refreshSymbols(): Promise<void> {
    if (this.state.get().phase !== 'ready') return;
    this.symbols.set((state) => ({ ...state, isLoading: true }));
    try {
      const list = await this.link.request('symbols.list', {});
      this.symbols.set({ symbols: list, isLoading: false });
    } catch {
      this.symbols.set((state) => ({ ...state, isLoading: false }));
    }
  }

  // Subscribes the broker's live quotes for the given symbols (the watchlist, the chart, positions).
  async watchQuotes(names: readonly string[]): Promise<void> {
    if (this.state.get().phase !== 'ready') return;
    const wanted = [...new Set(names)].filter(Boolean).slice(0, QUOTE_LIMIT);
    if (!wanted.length) return;
    try {
      const initial = await this.link.request('ticks.subscribe', { symbols: wanted });
      const seeded: Record<string, Tick> = {};
      for (const tick of initial) if (tick) seeded[tick.symbol] = tick;
      if (Object.keys(seeded).length) this.ticks.set((state) => ({ ticks: { ...state.ticks, ...seeded } }));
    } catch {
      // A reconnect subscribes everything again; the next change retries.
    }
  }

  // Places or changes an order. Errors become a failed result so every caller shows the broker's
  // or the link's message the same way.
  async order(request: TradeRequest): Promise<TradeResult> {
    try {
      return await this.link.request('order.send', request);
    } catch (error) {
      return { retcode: 0, isSuccess: false, comment: error instanceof Error ? error.message : String(error) };
    }
  }

  checkOrder(request: TradeRequest): Promise<CheckResult> {
    return this.link.request('order.check', request);
  }

  history(from: number, to: number): Promise<History> {
    return this.link.request('history.get', { from, to });
  }

  symbolSpec(name: string): SymbolSpec | undefined {
    return this.symbols.get().symbols.find((spec) => spec.name === name);
  }
}

function mergeSpecs(current: readonly SymbolSpec[], changed: readonly SymbolSpec[]): SymbolSpec[] {
  const byName = new Map(current.map((spec) => [spec.name, spec]));
  for (const spec of changed) byName.set(spec.name, spec);
  return [...byName.values()];
}

export const mt5 = new Mt5Host();
