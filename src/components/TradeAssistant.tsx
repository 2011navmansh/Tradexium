import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { plannerRiskModes, type BulkKind, type RiskOrderOutcome, type RiskOrderRequest } from '../../shared/automation';
import { orderType, type Position } from '../../shared/protocol';
import { distanceUnits } from '../../shared/risk';
import { defaultSymbol } from '../lib/broker-symbols';
import { formatMoney, formatPrice, formatVolume } from '../lib/format';
import { replayTradingHint, useIsReplayingChart } from '../lib/replay-session';
import { canTradeSymbol, dataOnlyHint } from '../../shared/feeds';
import { useRiskPreview, type RiskPreviewer } from '../lib/risk-preview';
import { riskPreferences, setRiskPreferences } from '../lib/risk-preferences';
import { session } from '../lib/session';
import { useIsBacktestingChart } from '../lib/backtest/runtime';
import { useVenue, type Venue } from '../lib/trading-venue';
import { useStore } from '../lib/store';
import {
  assistantEntry, assistantPlan, assistantPreferences, assistantRequest, assistantTabs, chartSides, closeScopes, entryKinds,
  parseTargets, partialVolume, pendingProblem, targetProblem,
  type AssistantPlan, type AssistantPreferences, type ChartSide, type EntryKind,
} from '../lib/trade-assistant';
import { activeChart, workspace } from '../lib/workspace';
import { Panel } from './Panel';
import { confirmAction } from '../lib/confirm';
import { confirmBulk } from '../lib/trade-confirm';
import { SymbolName } from './SymbolName';
import { FieldFrame, FieldRow, Segmented, SelectField, Switch, TextField } from './ui/Controls';

interface Outcome {
  text: string;
  isGood: boolean | null;
}

const setPreferences = (patch: Partial<AssistantPreferences>) => assistantPreferences.set(patch);
const clampNumber = (value: number, min: number, max: number | undefined) => Math.min(max ?? Number.POSITIVE_INFINITY, Math.max(min, value));

interface DraftNumberOptions {
  value: number;
  step: number;
  min?: number;
  max?: number;
  onChange: (value: number) => void;
}

// A number box that keeps what is typed and commits only valid numbers: decimals such as 2.5 can
// be typed one character at a time (a plain number input drops the dot and turns 2.5 into 25),
// clearing it does not commit 0, and Arrow Up/Down step it. When the value changes from outside
// (a dragged chart line, a saved setting) the box shows the new value.
function useDraftNumber({ value, step, min = 0, max, onChange }: DraftNumberOptions) {
  const [draft, setDraft] = useState<string | null>(null);
  const lastValue = useRef(value);
  if (lastValue.current !== value) {
    lastValue.current = value;
    if (draft !== null && Number(draft) !== value) setDraft(null);
  }
  const limit = (input: number) => Number(clampNumber(input, min, max).toFixed(8));
  const change = (raw: string) => {
    let cleaned = raw.replace(/,/g, '.').replace(/[^0-9.\-]/g, '');
    const dot = cleaned.indexOf('.');
    if (dot !== -1) cleaned = `${cleaned.slice(0, dot + 1)}${cleaned.slice(dot + 1).replace(/\./g, '')}`;
    setDraft(cleaned);
    if (cleaned === '' || cleaned === '-' || cleaned === '.' || cleaned === '-.') return;
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed)) onChange(limit(parsed));
  };
  const nudge = (direction: 1 | -1) => {
    const next = limit((Number.isFinite(value) ? value : 0) + direction * step);
    setDraft(null);
    lastValue.current = next;
    onChange(next);
  };
  return {
    value: draft ?? (Number.isFinite(value) ? String(value) : ''),
    onChange: (event: ChangeEvent<HTMLInputElement>) => change(event.target.value),
    onBlur: () => setDraft(null),
    onKeyDown: (event: ReactKeyboardEvent<HTMLInputElement>) => {
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
      event.preventDefault();
      nudge(event.key === 'ArrowUp' ? 1 : -1);
    },
  };
}

interface NumberInputProps {
  label: string;
  value: number;
  hint?: string;
  step?: number;
  min?: number;
  max?: number;
  suffix?: string;
  onChange: (value: number) => void;
}

function NumberInput({ label, value, hint, step = 1, min = 0, max, suffix, onChange }: NumberInputProps) {
  const input = useDraftNumber({ value, step, min, max, onChange });
  return (
    <FieldFrame label={label} hint={hint}>
      <span className="frow-box">
        <input className="plain fbox is-number" type="text" inputMode="decimal" autoComplete="off" spellCheck={false} {...input} />
        {suffix && <span className="frow-unit">{suffix}</span>}
      </span>
    </FieldFrame>
  );
}

// The table keeps the last priced numbers while a new price is on its way, so figures do not blink
// on every keystroke or tick. `isFresh` is false until the result matches the settings on screen,
// and the Sell and Buy buttons wait for it instead of sending an order on stale figures.
interface SidePreview {
  preview: RiskOrderOutcome | null;
  problem: string | null;
  isFresh: boolean;
}

function useSidePreview(request: RiskOrderRequest | null, refreshKey: unknown, previewer: RiskPreviewer): SidePreview {
  const current = useRiskPreview(request, refreshKey, previewer);
  const key = request ? JSON.stringify(request) : '';
  const last = useRef<{ key: string; preview: RiskOrderOutcome | null; problem: string | null } | null>(null);
  const isFresh = !!request && (current.preview !== null || current.problem !== null);
  if (isFresh) last.current = { key, preview: current.preview, problem: current.problem };
  if (!request) return { preview: null, problem: null, isFresh: false };
  if (isFresh) return { preview: current.preview, problem: current.problem, isFresh: true };
  if (last.current?.key === key) return { preview: last.current.preview, problem: last.current.problem, isFresh: false };
  return { preview: null, problem: null, isFresh: false };
}

// Live quotes change many times a second; the risk preview only needs them a few times a second,
// so it follows the price without flooding the trade manager with dry-run requests.
function useThrottled<T>(value: T, milliseconds: number): T {
  const [held, setHeld] = useState(value);
  const lastAt = useRef(0);
  useEffect(() => {
    if (Object.is(value, held)) return;
    const wait = Math.max(0, milliseconds - (Date.now() - lastAt.current));
    const timer = setTimeout(() => {
      lastAt.current = Date.now();
      setHeld(value);
    }, wait);
    return () => clearTimeout(timer);
  }, [value, held, milliseconds]);
  return held;
}

interface SummaryProps {
  symbol: string;
  venue: Venue;
}

function Summary({ symbol, venue }: SummaryProps) {
  const tick = venue.quotes[symbol];
  const point = useStore(session, (state) => state.symbols[symbol]?.point);
  const account = venue.account;
  const positions = venue.positions.filter((position) => position.symbol === symbol);
  const spread = tick && point ? Math.round((tick.ask - tick.bid) / point) : null;
  const profit = positions.reduce((sum, position) => sum + position.profit + position.swap, 0);
  const lots = positions.reduce((sum, position) => sum + (position.side === 'buy' ? position.volume : -position.volume), 0);
  return (
    <div className="assistant-summary">
      <div className="assistant-symbol">
        <strong><SymbolName symbol={symbol} /></strong>
        <span>Spread {spread ?? '-'}</span>
        <span>{positions.length} open{positions.length ? `, net ${formatVolume(Math.abs(lots))} ${lots > 0 ? 'buy' : lots < 0 ? 'sell' : ''}`.trimEnd() : ''}</span>
        {positions.length > 0 && <span className={profit > 0 ? 'is-profit' : profit < 0 ? 'is-loss' : ''}>{formatMoney(profit)}</span>}
      </div>
      {account && (
        <div className="assistant-account">
          <span>Balance <b>{formatMoney(account.balance)}</b></span>
          <span>Equity <b>{formatMoney(account.equity)}</b> {account.currency}</span>
        </div>
      )}
    </div>
  );
}

interface SideButtonProps {
  side: 'buy' | 'sell';
  label: string;
  price: number | undefined;
  digits: number;
  lots: number | undefined;
  isBusy: boolean;
  isDisabled: boolean;
  reason: string | null;
  onPlace: () => void;
}

function SideButton({ side, label, price, digits, lots, isBusy, isDisabled, reason, onPlace }: SideButtonProps) {
  return (
    <button
      type="button"
      className={`assistant-side is-${side}`}
      disabled={isDisabled || isBusy}
      title={reason ?? `${label} at ${formatPrice(price, digits)}`}
      aria-busy={isBusy}
      onClick={onPlace}
    >
      <span>{isBusy && <span className="spinner" aria-hidden />}{label}{lots !== undefined ? ` ${formatVolume(lots)}` : ''}</span>
      <strong>{formatPrice(price, digits) || '—'}</strong>
    </button>
  );
}

interface PreviewTableProps {
  digits: number;
  currency: string;
  buy: SidePreview;
  sell: SidePreview;
  buyProblem: string | null;
  sellProblem: string | null;
}

function PreviewTable({ digits, currency, buy, sell, buyProblem, sellProblem }: PreviewTableProps) {
  const isPricing = !buy.isFresh || !sell.isFresh;
  const cell = (state: SidePreview, problem: string | null, read: (value: RiskOrderOutcome) => string) =>
    problem ? '—' : state.preview ? read(state.preview) : '…';
  const rows: [string, (value: RiskOrderOutcome) => string][] = [
    ['Lots', (value) => formatVolume(value.lots)],
    ['Entry', (value) => formatPrice(value.entry, digits)],
    ['Stop', (value) => value.stopLoss ? formatPrice(value.stopLoss, digits) : 'none'],
    ['Targets', (value) => value.takeProfits.some(Boolean) ? value.takeProfits.filter(Boolean).map((price) => formatPrice(price, digits)).join('\n') : 'none'],
    ['Risk', (value) => Number.isFinite(value.riskMoney) ? `${formatMoney(value.riskMoney)}\u00a0${currency}` : 'unlimited'],
  ];
  const problems = [...new Set([sellProblem, buyProblem].filter((problem): problem is string => !!problem))];
  const warnings = [...new Set([...(sell.isFresh && !sellProblem ? sell.preview?.warnings ?? [] : []), ...(buy.isFresh && !buyProblem ? buy.preview?.warnings ?? [] : [])])];
  return (
    <div className={`assistant-preview${isPricing ? ' is-pricing' : ''}`} aria-live="polite" aria-busy={isPricing}>
      <table className="grid details">
        <thead>
          <tr><th /><th className="side-sell">Sell</th><th className="side-buy">Buy</th></tr>
        </thead>
        <tbody>
          {rows.map(([label, read]) => (
            <tr key={label}>
              <th>{label}</th>
              <td className="num">{cell(sell, sellProblem, read)}</td>
              <td className="num">{cell(buy, buyProblem, read)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {problems.map((problem) => <small key={problem} className="is-bad" role="alert">{problem}</small>)}
      {warnings.map((warning) => <small key={warning}>{warning}</small>)}
    </div>
  );
}

interface SectionProps {
  symbol: string;
  venue: Venue;
  canTrade: boolean;
  onOutcome: (outcome: Outcome) => void;
}

function TradeSection({ symbol, venue, canTrade, onOutcome }: SectionProps) {
  const preferences = useStore(assistantPreferences, (state) => state);
  const risk = useStore(riskPreferences, (state) => state);
  const tick = venue.quotes[symbol];
  const digits = useStore(session, (state) => state.symbols[symbol]?.digits ?? 5);
  const currency = venue.account?.currency ?? '';
  const entryState = useStore(assistantEntry, (state) => state);
  const price = entryState.symbol === symbol ? entryState.price : 0;
  const [busySide, setBusySide] = useState<'buy' | 'sell' | null>(null);
  const isPending = preferences.entry !== 'market';
  const mode = plannerRiskModes.find((item) => item.key === risk.mode) ?? plannerRiskModes[0];
  const priceStep = 10 ** -digits;
  const setPrice = (value: number) => assistantEntry.set({ price: value, symbol });

  // A pending entry starts at the middle of the spread; the price belongs to its symbol, so
  // switching charts never carries one symbol's entry price onto another.
  useEffect(() => {
    if (isPending && price === 0 && tick) assistantEntry.set({ price: Number(((tick.bid + tick.ask) / 2).toFixed(digits)), symbol });
  }, [isPending, price, tick, digits, symbol]);

  const liveKey = useThrottled(tick ? `${tick.bid}:${tick.ask}` : '', 350);
  const accountKey = `${venue.account?.balance ?? 0}:${venue.account?.equity ?? 0}`;
  const refresh = isPending ? accountKey : liveKey;

  const buyBlock = pendingProblem('buy', preferences.entry, price, tick, digits);
  const sellBlock = pendingProblem('sell', preferences.entry, price, tick, digits);
  const targetsBlock = targetProblem(preferences.targets);
  const targetsWithoutStop = preferences.stop <= 0 && parseTargets(preferences.targets).length > 0;

  const hasPrice = !isPending || price > 0;
  const buyRequest = hasPrice ? assistantRequest({ side: 'buy', symbol, risk, preferences, price }) : null;
  const sellRequest = hasPrice ? assistantRequest({ side: 'sell', symbol, risk, preferences, price }) : null;
  const buy = useSidePreview(buyRequest, refresh, venue.previewRisk);
  const sell = useSidePreview(sellRequest, refresh, venue.previewRisk);

  const tableBuyProblem = buyBlock ?? (buy.isFresh ? buy.problem : null);
  const tableSellProblem = sellBlock ?? (sell.isFresh ? sell.problem : null);

  // The chart plan only draws a priced side whose settings are valid, so the lines always match
  // what a click on that side would send.
  const chartedSide: ChartSide | null = preferences.chartSide === 'off' ? null : preferences.chartSide;
  const charted = chartedSide === 'buy' ? buy : chartedSide === 'sell' ? sell : null;
  const chartedBlock = chartedSide === 'buy' ? buyBlock : sellBlock;
  const plan: AssistantPlan | null = charted && chartedSide && charted.isFresh && charted.preview && !charted.problem && !chartedBlock && !targetsBlock ? {
    side: chartedSide,
    symbol,
    lots: charted.preview.lots,
    entry: charted.preview.entry,
    stopLoss: charted.preview.stopLoss,
    riskMoney: charted.preview.riskMoney,
    takeProfits: charted.preview.takeProfits,
    isPending,
  } : null;
  const planKey = JSON.stringify(plan);
  useEffect(() => assistantPlan.set({ plan }), [planKey]);
  useEffect(() => () => assistantPlan.set({ plan: null }), []);

  const place = async (side: 'buy' | 'sell') => {
    const request = side === 'buy' ? buyRequest : sellRequest;
    const preview = side === 'buy' ? buy.preview : sell.preview;
    if (!request || !preview) return;
    const typeLabel = orderType(request.type)?.label ?? request.type;
    const label = `Assistant ${typeLabel} ${formatVolume(preview.lots)} ${symbol}`;
    setBusySide(side);
    onOutcome({ text: `${label}…`, isGood: null });
    try {
      const outcome = await venue.placeRiskOrder(label, request);
      const failed = outcome.results.length ? outcome.results.find((result) => !result.isSuccess) : { comment: 'no order was sent' };
      onOutcome(failed
        ? { text: `${label} failed: ${failed.comment}`, isGood: false }
        : { text: `${typeLabel} ${formatVolume(outcome.lots)} ${symbol} placed, risk ${formatMoney(outcome.riskMoney)} ${currency}`.trim(), isGood: true });
    } catch (error) {
      onOutcome({ text: `${label} failed: ${(error as Error).message}`, isGood: false });
    } finally {
      setBusySide(null);
    }
  };

  const reasonFor = (side: 'buy' | 'sell'): string | null => {
    if (!canTrade) return 'Trading is off for this chart.';
    const state = side === 'buy' ? buy : sell;
    const block = side === 'buy' ? buyBlock : sellBlock;
    if (block) return block;
    if (targetsBlock) return targetsBlock;
    if (state.problem) return state.problem;
    if (busySide) return 'Another order is being sent.';
    if (!state.isFresh || !state.preview) return 'Working out the size and risk…';
    return null;
  };

  const sellReason = reasonFor('sell');
  const buyReason = reasonFor('buy');
  const entrySuffix = entryKinds.find((kind) => kind.key === preferences.entry)?.suffix ?? '';
  const sellLabel = orderType(`sell${entrySuffix}`)?.label ?? 'Sell';
  const buyLabel = orderType(`buy${entrySuffix}`)?.label ?? 'Buy';
  const sellPrice = isPending ? (price > 0 ? price : undefined) : tick?.bid;
  const buyPrice = isPending ? (price > 0 ? price : undefined) : tick?.ask;
  const sellLots = sell.isFresh && !tableSellProblem ? sell.preview?.lots : undefined;
  const buyLots = buy.isFresh && !tableBuyProblem ? buy.preview?.lots : undefined;
  const isPricing = !buy.isFresh || !sell.isFresh;

  const entryInput = useDraftNumber({ value: price, step: priceStep, min: 0, onChange: (value) => setPrice(value) });
  const bid = tick ? Number(tick.bid.toFixed(digits)) : 0;
  const ask = tick ? Number(tick.ask.toFixed(digits)) : 0;
  const mid = tick ? Number(((tick.bid + tick.ask) / 2).toFixed(digits)) : 0;
  const entryHint: Record<EntryKind, string> = {
    market: '',
    limit: 'A buy limit sits below the ask; a sell limit above the bid.',
    stop: 'A buy stop sits above the ask; a sell stop below the bid.',
  };

  const notes = [
    ...(targetsBlock ? [targetsBlock] : []),
    ...(targetsWithoutStop ? ['Targets need a stop loss (set Stop loss above 0).'] : []),
  ];

  return (
    <div className="assistant-section">
      <div className="fgroup assistant-fields">
        <SelectField label="Risk" value={risk.mode} options={plannerRiskModes} onChange={(value) => setRiskPreferences({ mode: value })} />
        <NumberInput label="Amount" value={risk.value} step={risk.mode === 'money' ? 10 : 0.1} min={0} suffix={risk.mode === 'money' ? currency : mode.unit} onChange={(value) => setRiskPreferences({ value })} />
        <SelectField label="Stop in" value={preferences.unit} options={distanceUnits} onChange={(unit) => setPreferences({ unit })} />
        <NumberInput label="Stop loss" value={preferences.stop} step={preferences.unit === 'price' ? priceStep : 1} hint="0 places no stop." onChange={(stop) => setPreferences({ stop })} />
        <TextField label="Targets (R)" value={preferences.targets} placeholder="2" hint="1, 2, 3 takes profit in parts." onChange={(targets) => setPreferences({ targets })} />
        <TextField label="Comment" value={preferences.comment} placeholder="None" onChange={(comment) => setPreferences({ comment })} />
      </div>

      <Segmented label="Order type" value={preferences.entry} options={entryKinds} onChange={(entry) => setPreferences({ entry })} />

      {isPending && (
        <div className="fgroup assistant-fields">
          <FieldRow label="Entry price" hint={entryHint[preferences.entry]}>
            <div className="assistant-price">
              <span className="frow-box">
                <input className="plain fbox is-number" type="text" inputMode="decimal" autoComplete="off" spellCheck={false} aria-label="Entry price" {...entryInput} />
              </span>
              <div className="assistant-snaps">
                <button type="button" className="plain tap assistant-snap" disabled={!tick} onClick={() => setPrice(bid)}>Bid</button>
                <button type="button" className="plain tap assistant-snap" disabled={!tick} onClick={() => setPrice(mid)}>Mid</button>
                <button type="button" className="plain tap assistant-snap" disabled={!tick} onClick={() => setPrice(ask)}>Ask</button>
              </div>
            </div>
          </FieldRow>
        </div>
      )}

      <div className="assistant-lines">
        <span>Lines on chart</span>
        <Segmented label="Lines on chart" value={preferences.chartSide} options={chartSides} onChange={(chartSide) => setPreferences({ chartSide })} />
      </div>

      <PreviewTable
        digits={digits}
        currency={currency}
        buy={buy}
        sell={sell}
        buyProblem={tableBuyProblem}
        sellProblem={tableSellProblem}
      />
      {notes.map((note) => <small key={note} className="assistant-note is-bad" role="alert">{note}</small>)}

      <div className="assistant-actions">
        <SideButton side="sell" label={sellLabel} price={sellPrice} digits={digits} lots={sellLots} isBusy={busySide === 'sell'} isDisabled={!!sellReason || busySide !== null} reason={sellReason} onPlace={() => void place('sell')} />
        <SideButton side="buy" label={buyLabel} price={buyPrice} digits={digits} lots={buyLots} isBusy={busySide === 'buy'} isDisabled={!!buyReason || busySide !== null} reason={buyReason} onPlace={() => void place('buy')} />
      </div>
      {isPricing && <p className="assistant-pricing" role="status">Updating…</p>}
      <button type="button" className="plain tap assistant-plan" disabled={!canTrade} title="Place the entry, stop and target by dragging lines on the chart" onClick={() => workspace.set({ tool: 'riskOrder' })}>
        Plan on chart…
      </button>
    </div>
  );
}

const closeActions: { kind: BulkKind; label: string; isConfirmed?: boolean }[] = [
  { kind: 'closeAll', label: 'Close all', isConfirmed: true },
  { kind: 'closeProfitable', label: 'Profitable' },
  { kind: 'closeLosing', label: 'Losing', isConfirmed: true },
  { kind: 'closeBuys', label: 'Buys' },
  { kind: 'closeSells', label: 'Sells' },
  { kind: 'deletePending', label: 'Pending orders', isConfirmed: true },
  { kind: 'breakEvenAll', label: 'Break-even' },
];

function CloseSection({ symbol, venue, canTrade, onOutcome }: SectionProps) {
  const preferences = useStore(assistantPreferences, (state) => state);
  const scope = preferences.scope === 'symbol' ? symbol : undefined;
  const positions = venue.positions.filter((position) => !scope || position.symbol === scope);
  const orders = venue.orders.filter((order) => !scope || order.symbol === scope);
  const [busy, setBusy] = useState<string | null>(null);
  const currency = venue.account?.currency ?? '';
  const where = scope ?? 'every symbol';
  const isDisabled = !canTrade || busy !== null;

  const run = async (action: (typeof closeActions)[number]) => {
    const asked = action.kind === 'closeAll' || action.kind === 'closeLosing' || action.kind === 'deletePending' ? action.kind : null;
    if (action.isConfirmed && !(asked
      ? await confirmBulk(asked, positions, orders, currency, scope)
      : await confirmAction({ title: `${action.label} on ${where}?`, body: 'This sends orders to the broker now.', keepLabel: 'Keep them', goLabel: action.label, isDanger: true }))) return;
    const label = `${action.label} ${where}`;
    setBusy(action.kind);
    onOutcome({ text: `${label}…`, isGood: null });
    try {
      const outcomes = await venue.runBulk(label, { kind: action.kind, ...(scope ? { symbol: scope } : {}) });
      const failed = outcomes.filter((outcome) => !outcome.result.isSuccess);
      onOutcome(failed.length
        ? { text: `${label}: ${failed.length} of ${outcomes.length} failed: ${failed[0].result.comment}`, isGood: false }
        : { text: `${label}: ${outcomes.length} done`, isGood: true });
    } catch (error) {
      onOutcome({ text: `${label} failed: ${(error as Error).message}`, isGood: false });
    } finally {
      setBusy(null);
    }
  };

  const closePart = async () => {
    const symbols = session.get().symbols;
    const parts = positions.map((position): [Position, number | null] => {
      const limits = symbols[position.symbol];
      return [position, limits ? partialVolume(position.volume, preferences.closePercent, limits) : null];
    });
    const closable = parts.filter((entry): entry is [Position, number] => entry[1] !== null);
    const label = `Close ${preferences.closePercent}% of ${where}`;
    if (!closable.length) {
      onOutcome({ text: `${label}: no position can be split by ${preferences.closePercent}% in the symbol's volume steps.`, isGood: false });
      return;
    }
    const skipped = parts.length - closable.length;
    setBusy('part');
    onOutcome({ text: `${label}…`, isGood: null });
    try {
      const results = await Promise.all(closable.map(([position, volume]) => venue.closePosition(position, volume)));
      const failed = results.filter((result) => !result.isSuccess);
      const notes = [failed.length ? `${failed.length} failed: ${failed[0].comment}` : '', skipped ? `${skipped} too small to split` : ''].filter(Boolean).join(', ');
      onOutcome({ text: `${label}: ${results.length - failed.length} done${notes ? `, ${notes}` : ''}`, isGood: !failed.length && !skipped });
    } catch (error) {
      onOutcome({ text: `${label} failed: ${(error as Error).message}`, isGood: false });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="assistant-section">
      <Segmented label="Scope" value={preferences.scope} options={closeScopes} onChange={(value) => setPreferences({ scope: value })} />
      <p className="assistant-note">{positions.length} position{positions.length === 1 ? '' : 's'} and {orders.length} pending order{orders.length === 1 ? '' : 's'} on {where}.</p>
      <div className="assistant-buttons">
        {closeActions.map((action) => (
          <button
            key={action.kind}
            type="button"
            className={`plain tap assistant-bulk${action.isConfirmed ? ' is-danger' : ''}`}
            disabled={isDisabled || (action.kind === 'deletePending' ? !orders.length : !positions.length)}
            aria-busy={busy === action.kind}
            onClick={() => void run(action)}
          >
            {busy === action.kind && <span className="spinner" aria-hidden />}{action.label}
          </button>
        ))}
      </div>
      <div className="fgroup assistant-fields">
        <NumberInput label="Close in parts" value={preferences.closePercent} step={5} min={1} max={100} suffix="%" hint="Of every position in scope, in volume steps." onChange={(closePercent) => setPreferences({ closePercent })} />
      </div>
      <button type="button" className="plain tap assistant-plan" disabled={isDisabled || !positions.length || !(preferences.closePercent > 0)} onClick={() => void closePart()}>
        {busy === 'part' && <span className="spinner" aria-hidden />}Close {preferences.closePercent}%
      </button>
    </div>
  );
}

interface ManageSectionProps {
  venue: Venue;
}

function ManageSection({ venue }: ManageSectionProps) {
  const preferences = useStore(assistantPreferences, (state) => state);
  const risk = useStore(riskPreferences, (state) => state);
  const currency = venue.account?.currency ?? '';
  return (
    <div className="assistant-section">
      <p className="assistant-note">{venue.kind === 'backtest' ? 'Applies to trades placed from the Trade Assistant. The backtest manages them bar by bar, as Tradexium does live.' : 'Applies to trades placed from the Trade Assistant. Tradexium manages them while it runs.'}</p>
      <div className="fgroup assistant-fields">
        <Switch label="Break-even after first target" hint="With several targets, later parts move their stop to entry when the first fills." isOn={preferences.isBreakEvenAfterFirst} onChange={(isBreakEvenAfterFirst) => setPreferences({ isBreakEvenAfterFirst })} />
        <NumberInput label="Break-even at" value={preferences.breakEvenR} step={0.25} suffix="R" hint="Moves the stop to entry at this profit. 0 is off." onChange={(breakEvenR) => setPreferences({ breakEvenR })} />
        <NumberInput label="Trailing stop" value={preferences.trailing} step={10} suffix="pts" hint="Starts once in profit by the same distance. 0 is off." onChange={(trailing) => setPreferences({ trailing })} />
        <Switch label="Hidden stops" hint="Stop and targets stay in Tradexium and close at market; the broker sees none." isOn={preferences.isStealth} onChange={(isStealth) => setPreferences({ isStealth })} />
        <NumberInput label="Commission per lot" value={risk.commissionPerLot} step={0.5} suffix={currency} hint="Round turn, counted inside the risk. Shared with the chart planner." onChange={(commissionPerLot) => setRiskPreferences({ commissionPerLot })} />
      </div>
    </div>
  );
}

export function TradeAssistant() {
  const tab = useStore(assistantPreferences, (state) => state.tab);
  const chart = useStore(workspace, activeChart);
  const symbol = chart?.symbol ?? defaultSymbol();
  const isReplaying = useIsReplayingChart(chart?.id);
  // On a chart in the running backtest the assistant trades the backtest's simulated account.
  const isBacktesting = useIsBacktestingChart(chart?.id);
  const venue = useVenue(isBacktesting);
  const isDataOnly = !canTradeSymbol(symbol);
  const canTrade = venue.canTrade && !isDataOnly && (!isReplaying || isBacktesting);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  useEffect(() => setOutcome(null), [symbol, tab]);
  return (
    <Panel title="Trade Assistant">
      <div className="trade-assistant">
        <div className="assistant-tabs">
          <Segmented label="Trade Assistant" value={tab} options={assistantTabs} onChange={(next) => setPreferences({ tab: next })} />
        </div>
        <div className="scroll">
          {isBacktesting && <p className="callout is-warn assistant-callout" role="status">{venue.label}</p>}
          <Summary symbol={symbol} venue={venue} />
          {isDataOnly && <p className="callout is-bad assistant-callout">{dataOnlyHint(symbol)}.</p>}
          {!isDataOnly && isReplaying && !isBacktesting && <p className="callout is-bad assistant-callout">{replayTradingHint}.</p>}
          {tab === 'trade' && !isDataOnly && <TradeSection symbol={symbol} venue={venue} canTrade={canTrade} onOutcome={setOutcome} />}
          {tab === 'close' && !isDataOnly && <CloseSection symbol={symbol} venue={venue} canTrade={canTrade} onOutcome={setOutcome} />}
          {tab === 'manage' && <ManageSection venue={venue} />}
          {outcome && (
            <p className={`callout assistant-callout ${outcome.isGood === true ? 'is-good' : outcome.isGood === false ? 'is-bad' : 'is-plain'}`} role="status">
              {outcome.text}
            </p>
          )}
        </div>
      </div>
    </Panel>
  );
}
