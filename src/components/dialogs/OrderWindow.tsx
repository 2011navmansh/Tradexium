import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { orderType, type OrderTypeKey, type SymbolSpec, type TradeResult } from '../../../shared/protocol';
import { PENDING_TICKET_TYPES, buildTradeRequest, describeRetcode, riskSummary, spreadWarning, validateTicket, type TicketInput } from '../../../shared/order-ticket';
import { formatPrice, formatVolume, roundToStep } from '../../lib/format';
import { registerTrailing } from '../../lib/trailing';
import { sendOrder, session } from '../../lib/session';
import { orderDraft, sideForLevel, typeShape, type OrderDraft } from '../../lib/order-draft';
import { closeDialog } from '../../lib/workspace';
import { useStore } from '../../lib/store';
import { useTradingOff } from '../../lib/trading-off';
import { useWatchedSpecs } from '../../lib/watchlists';
import { playSound } from '../../lib/sounds';
import { useSurface } from '../ui/Surface';
import { Glyph } from '../ui/Glyph';
import { Segments } from '../ui/Segments';
import { Switch } from '../ui/Controls';
import { NudgeButton, ResultView, SideSegments, VolumeStepper } from './TicketParts';
import { TickChart } from './TickChart';

// The two halves of the ticket: instant market execution and the six pending types.
const tabs = [
  { key: 'market', label: 'Market Execution' },
  { key: 'pending', label: 'Pending Order' },
] as const;

// The quick lot pills, as in the MT5 ticket.
const quickLots = [0.01, 0.05, 0.1, 0.5, 1] as const;

// Stands in for the symbol's terms before the symbol list has loaded, so the risk preview and
// the checks never wait on the network.
const FALLBACK_TERMS: SymbolSpec = {
  name: '', path: '', tradeMode: 'Full access', description: '',
  currencyBase: 'USD', currencyProfit: 'USD', currencyMargin: 'USD',
  point: 0.01, digits: 2, spread: 0, swapLong: 0, swapShort: 0,
  volumeMin: 0.01, volumeMax: 100, stopsLevel: 0, volumeStep: 0.01, contractSize: 100,
  visible: true, isSpreadFloat: false,
};

interface OrderWindowProps {
  symbol: string;
  volume?: number;
  price?: number;
  type?: OrderTypeKey;
}

interface Offset {
  readonly x: number;
  readonly y: number;
}

interface LevelRowProps {
  label: string;
  value: number;
  step: number;
  onChange: (value: number) => void;
}

// The same row the volume uses: label on the left, minus and plus around the number, Shift for
// ten steps. Stop loss, take profit and the pending price all size their levels this way.
function LevelRow({ label, value, step, onChange }: LevelRowProps) {
  return (
    <div className="nrow ticket-line">
      <span>{label}</span>
      <NudgeButton glyph="minus" label={`Decrease ${label}`} title={`Hold to keep stepping, Shift for ${step * 10} steps`} onStep={(isBig) => onChange(roundToStep(Math.max(0, value - (isBig ? step * 10 : step)), step))} />
      <input className="plain ticket-number" type="number" aria-label={label} min={0} step={step} value={value || ''} placeholder="None" onChange={(event) => onChange(Number(event.target.value) || 0)} onBlur={() => onChange(roundToStep(value, step))} />
      <NudgeButton glyph="plus" label={`Increase ${label}`} title={`Hold to keep stepping, Shift for ${step * 10} steps`} onStep={(isBig) => onChange(roundToStep(value + (isBig ? step * 10 : step), step))} />
    </div>
  );
}

// A datetime-local value for the specified expiration.
function localInput(ms: number): string {
  const date = new Date(ms);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

// The order ticket as a plain floating window over the charts, like TradingView's: it never
// blurs what is behind it, it is dragged by its header, resized from its corner, and expanded
// from the header like a window's own button.
export function OrderWindow({ symbol, volume, price, type }: OrderWindowProps) {
  const view = useSurface();
  const symbols = useWatchedSpecs();
  const draft = useStore(orderDraft, (state) => state);
  const spec = useStore(session, (state) => state.symbols[draft.symbol]);
  const tick = useStore(session, (state) => state.ticks[draft.symbol]);
  const leverage = useStore(session, (state) => state.account?.leverage ?? 0);
  const canTrade = useStore(session, (state) => !!state.account && state.status?.isTradeAllowed === true && state.status?.capabilities?.trading === true && state.link.state === 'open');
  const offReason = useTradingOff({ symbol: draft.symbol });
  const [result, setResult] = useState<{ title: string; value: TradeResult | null } | null>(null);
  const [size, setSize] = useState<Offset>({ x: 400, y: 780 });
  const [pos, setPos] = useState<Offset>({ x: 96, y: 44 });
  const [isMax, setIsMax] = useState(false);
  const restore = useRef<Offset | null>(null);
  const drag = useRef<{ startX: number; startY: number; origin: Offset } | null>(null);
  const grip = useRef<{ startX: number; startY: number; origin: Offset } | null>(null);
  const terms = spec ?? FALLBACK_TERMS;
  const digits = terms.digits;
  const point = terms.point > 0 ? terms.point : 10 ** -Math.min(Math.max(digits, 0), 8);
  const step = terms.volumeStep && terms.volumeStep > 0 ? terms.volumeStep : 0.01;
  const minVolume = terms.volumeMin && terms.volumeMin > 0 ? terms.volumeMin : step;
  const maxVolume = terms.volumeMax && terms.volumeMax > 0 ? terms.volumeMax : 100;

  // The window opens from a chart's menu or F9 with whatever the caller knew; the draft starts
  // there and then belongs to the window and the chart's preview lines together.
  const seeded = useRef(false);
  useEffect(() => {
    if (seeded.current) return;
    seeded.current = true;
    const startType = type ?? 'buy';
    orderDraft.set({
      symbol,
      type: startType,
      ...typeShape(startType),
      volume: volume ?? minVolume,
      price: price ?? 0,
      stopLimitPrice: 0,
      sl: 0,
      tp: 0,
      deviation: 0,
      comment: '',
      expiration: { mode: 'gtc' },
      isTrailingOn: false,
      trailDistance: 0,
    });
  }, [symbol, volume, price, type, minVolume]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && closeDialog();
    view.addEventListener('keydown', onKey);
    return () => view.removeEventListener('keydown', onKey);
  }, [view]);

  const width = isMax ? Math.round(view.innerWidth * 0.92) : size.x;
  const height = isMax ? Math.round(view.innerHeight * 0.88) : size.y;

  const beginDrag = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.button !== 0 || (event.target as HTMLElement).closest('button, select, input')) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { startX: event.clientX, startY: event.clientY, origin: pos };
  };
  const moveDrag = (event: ReactPointerEvent<HTMLElement>) => {
    if (!drag.current) return;
    const x = drag.current.origin.x + event.clientX - drag.current.startX;
    const y = drag.current.origin.y + event.clientY - drag.current.startY;
    setPos({ x: Math.max(80 - width, Math.min(view.innerWidth - 80, x)), y: Math.max(0, Math.min(view.innerHeight - 40, y)) });
  };
  const endDrag = () => { drag.current = null; };

  const beginResize = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    grip.current = { startX: event.clientX, startY: event.clientY, origin: size };
  };
  const moveResize = (event: ReactPointerEvent<HTMLElement>) => {
    if (!grip.current) return;
    setSize({
      x: Math.max(340, Math.min(view.innerWidth - 80, grip.current.origin.x + event.clientX - grip.current.startX)),
      y: Math.max(420, Math.min(view.innerHeight - 40, grip.current.origin.y + event.clientY - grip.current.startY)),
    });
  };
  const endResize = () => { grip.current = null; };

  const toggleMax = () => {
    if (isMax) {
      setIsMax(false);
      if (restore.current) setSize(restore.current);
    } else {
      restore.current = size;
      setIsMax(true);
      setPos({ x: Math.round(view.innerWidth * 0.04), y: Math.round(view.innerHeight * 0.06) });
    }
  };

  const patch = (next: Partial<OrderDraft>) => orderDraft.set(next);

  const pickSymbol = (next: string) => patch({ symbol: next, price: 0, stopLimitPrice: 0, sl: 0, tp: 0, trailDistance: 0 });

  // The tab and the pending dropdown both move the type; the side and kind follow from it so
  // the chart's preview lines keep working off the same draft.
  const setTab = (tab: (typeof tabs)[number]['key']) => {
    if (tab === 'market') patch({ type: draft.side === 'buy' ? 'buy' : 'sell' });
    else {
      const next = PENDING_TICKET_TYPES.find((type) => type.startsWith(draft.side)) ?? 'buyLimit';
      patch({ type: next });
    }
  };
  const pickType = (next: OrderTypeKey) => patch({ type: next });

  // The live ticket the validation module checks: built from the draft on every keystroke.
  const ticket: TicketInput = useMemo(() => ({
    symbol: draft.symbol,
    type: draft.type,
    volume: draft.volume,
    price: draft.price,
    stopLimitPrice: draft.stopLimitPrice,
    sl: draft.sl,
    tp: draft.tp,
    deviation: draft.deviation,
    comment: draft.comment,
    expiration: draft.expiration,
  }), [draft]);
  const quote = useMemo(() => (tick ? { bid: tick.bid, ask: tick.ask } : { bid: 0, ask: 0 }), [tick]);
  const errors = useMemo(() => validateTicket(ticket, quote, terms), [ticket, quote, terms]);
  const warning = spreadWarning(ticket, quote, terms);
  const risk = useMemo(() => riskSummary(ticket, quote, terms, leverage || 100), [ticket, quote, terms, leverage]);

  const isPending = draft.type !== 'buy' && draft.type !== 'sell';
  const isReady = canTrade && errors.length === 0;
  const trailDistance = draft.trailDistance > 0 ? draft.trailDistance : Number((20 * point).toFixed(digits));
  const entryLabel = draft.type === 'buyLimit' || draft.type === 'sellLimit' ? 'Limit price'
    : draft.type === 'buyStop' || draft.type === 'sellStop' ? 'Stop price' : 'Stop (trigger)';

  const submit = async () => {
    if (!isReady) return;
    playSound('click');
    const current = ticket;
    const request = buildTradeRequest(current);
    const title = isPending
      ? `${orderType(current.type)?.label ?? current.type} ${formatVolume(current.volume)} ${current.symbol} at ${formatPrice(current.price, digits)}`
      : `Market ${current.type} ${formatVolume(current.volume)} ${current.symbol}`;
    // The window answers at once: the spinner shows while the network lane works, and the chart
    // behind keeps ticking.
    setResult({ title, value: null });
    const answer = await sendOrder(request, title);
    const value = !answer.isSuccess && answer.retcode ? { ...answer, comment: `${answer.comment} ${describeRetcode(answer.retcode)}` } : answer;
    if (!answer.isSuccess) playSound('alert');
    else if (request.action === 'deal') playSound('orderFilled');
    setResult({ title, value });
    if (answer.isSuccess && current.symbol && draft.isTrailingOn && draft.trailDistance > 0) {
      registerTrailing({ ticket: answer.position ?? answer.order ?? 0, symbol: current.symbol, side: draft.side, distance: draft.trailDistance });
    }
  };

  const header = (
    <div className="ow-head" onPointerDown={beginDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag}>
      <div className="ticket-head-main">
        <div className="ticket-head-cap">New order</div>
        <label className="ticket-symbol">
          <span className="sr-only">Instrument</span>
          <select className="plain" value={draft.symbol} onChange={(event) => pickSymbol(event.target.value)}>
            {[...new Set([draft.symbol, ...symbols.map((candidate) => candidate.name)])].map((name) => <option key={name}>{name}</option>)}
          </select>
          <Glyph name="chevronDown" size={10} isBold />
        </label>
        {(terms.description) && <div className="ticket-head-sub">{terms.description}</div>}
      </div>
      <div className="ticket-head-quote">
        <div className="ticket-head-sub">Bid · Ask</div>
        <div>{tick ? `${formatPrice(tick.bid, digits)} · ${formatPrice(tick.ask, digits)}` : '-'}</div>
      </div>
      <div className="ow-head-btns">
        <button type="button" className="tbtn tap icon-button" onClick={toggleMax} aria-label={isMax ? 'Restore the window' : 'Expand the window'} title={isMax ? 'Restore' : 'Expand'}><Glyph name={isMax ? 'restore' : 'maximise'} /></button>
        <button type="button" className="kbd plain" onClick={closeDialog} aria-label="Close the order window" title="Close (Esc)">Esc</button>
      </div>
    </div>
  );

  return (
    <div className="order-window" role="dialog" aria-label={`New order: ${draft.symbol}`} style={{ left: pos.x, top: pos.y, width, height }}>
      {header}
      <div className="ow-body">
        {result ? (
          <div className="ticket-foot"><ResultView title={result.title} result={result.value} onBack={() => setResult(null)} /></div>
        ) : (
          <>
            <TickChart symbol={draft.symbol} digits={digits} />
            <div className="ticket-pad">
              <Segments label="Order type" value={isPending ? 'pending' : 'market'} options={tabs} onChange={setTab} />
              {/* Switching side mirrors the levels: a buy's target above entry becomes a sell's
                  stop above entry, and its stop below becomes the target below. */}
              {!isPending && <SideSegments side={draft.side} onChange={(side) => patch({ type: side, side, kind: 'market' })} />}
              {isPending && (
                <label className="field ticket-type-pick">
                  <span>Pending type</span>
                  <select className="plain" value={draft.type} onChange={(event) => pickType(event.target.value as OrderTypeKey)}>
                    {PENDING_TICKET_TYPES.map((key) => <option key={key} value={key}>{orderType(key)?.label ?? key}</option>)}
                  </select>
                  <Glyph name="chevronDown" size={10} isBold />
                </label>
              )}
            </div>
            <div className="ow-card">
              <VolumeStepper label="Volume" volume={draft.volume} step={step} minVolume={minVolume} maxVolume={maxVolume} onChange={(volume) => patch({ volume })} />
              <div className="ticket-lots" role="group" aria-label="Quick lots">
                {quickLots.map((lots) => (
                  <button key={lots} type="button" className="pill tap" onClick={() => patch({ volume: roundToStep(Math.min(maxVolume, Math.max(minVolume, lots)), step) })}>
                    {formatVolume(lots)}
                  </button>
                ))}
              </div>
            </div>
            <div className="ow-card">
              {isPending && <LevelRow label={entryLabel} value={draft.price} step={point} onChange={(value) => patch({ price: value })} />}
              {isPending && (draft.type === 'buyStopLimit' || draft.type === 'sellStopLimit') && (
                <LevelRow label="Limit price" value={draft.stopLimitPrice} step={point} onChange={(value) => patch({ stopLimitPrice: value })} />
              )}
              <LevelRow label="Stop loss" value={draft.sl} step={point} onChange={(value) => patch({ sl: value, side: sideForLevel('sl', value, entryOfPrice(ticket, quote)) })} />
              <LevelRow label="Take profit" value={draft.tp} step={point} onChange={(value) => patch({ tp: value, side: sideForLevel('tp', value, entryOfPrice(ticket, quote)) })} />
              {!isPending && (
                <LevelRow label="Max deviation" value={draft.deviation} step={1} onChange={(value) => patch({ deviation: Math.max(0, Math.round(value)) })} />
              )}
              {!isPending && (
                <div className="nrow ticket-line">
                  <span>Comment</span>
                  <input className="plain ticket-comment" type="text" maxLength={64} value={draft.comment} placeholder="Optional" onChange={(event) => patch({ comment: event.target.value })} />
                </div>
              )}
            </div>
            {isPending && (
              <div className="ow-card">
                <Segments
                  label="Expiration"
                  value={draft.expiration.mode}
                  options={[{ key: 'gtc', label: 'GTC' }, { key: 'today', label: 'Today' }, { key: 'specified', label: 'Specified' }]}
                  onChange={(mode) => patch({ expiration: { mode, ...(mode === 'specified' && !draft.expiration.time ? { time: Date.now() + 3_600_000 } : {}) } })}
                />
                {draft.expiration.mode === 'specified' && (
                  <label className="field">
                    <span>Date and time</span>
                    <input
                      className="plain"
                      type="datetime-local"
                      value={draft.expiration.time ? localInput(draft.expiration.time) : ''}
                      onChange={(event) => patch({ expiration: { mode: 'specified', time: event.target.value ? Date.parse(event.target.value) || undefined : undefined } })}
                    />
                  </label>
                )}
              </div>
            )}
            <div className="ow-card risk-card" aria-label="Risk preview">
              <div><small>Risk</small><b>${risk.risk.toFixed(2)}</b></div>
              <div><small>Reward</small><b>${risk.reward.toFixed(2)}</b></div>
              <div><small>R:R</small><b>{risk.ratio ? risk.ratio.toFixed(2) : '—'}</b></div>
              <div><small>Margin</small><b>${risk.margin.toFixed(2)}</b></div>
            </div>
            <div className="ow-card ow-trail">
              <Switch label="Trailing stop" hint="Moves the stop with the price so the trade stays out of loss once it runs." isOn={draft.isTrailingOn} onChange={(isOn) => patch({ isTrailingOn: isOn, trailDistance: isOn && draft.trailDistance <= 0 ? trailDistance : draft.trailDistance })} />
              {draft.isTrailingOn && (
                <label className="field">
                  <span>Trail distance</span>
                  <input className="plain" type="number" step={point} min={0} value={trailDistance} onChange={(event) => patch({ trailDistance: Number(event.target.value) || 0 })} />
                </label>
              )}
            </div>
            {errors.length > 0 && (
              <ul className="ticket-errors" role="alert">
                {errors.map((error) => <li key={error}>{error}</li>)}
              </ul>
            )}
            {warning && <p className="ticket-warning" role="status">{warning}</p>}
            {!canTrade && offReason && <p className="ticket-off" role="status">{offReason}</p>}
            <div className="ticket-foot">
              <button type="button" className={`tap ticket-submit is-${draft.side}`} aria-disabled={!isReady || undefined} title={canTrade ? undefined : offReason ?? undefined} onClick={() => { if (isReady) void submit(); }}>
                {isPending
                  ? `Place ${orderType(draft.type)?.label ?? draft.type} ${formatVolume(draft.volume)} at ${formatPrice(draft.price, digits)}`
                  : `${draft.side === 'buy' ? 'Buy' : 'Sell'} ${formatVolume(draft.volume)} lots at market`}
              </button>
            </div>
          </>
        )}
      </div>
      <div className="ow-resize" onPointerDown={beginResize} onPointerMove={moveResize} onPointerUp={endResize} onPointerCancel={endResize} aria-hidden />
    </div>
  );
}

// The entry the SL and TP rows measure against: the pending price when one is typed, otherwise
// the market fill from the live quote.
function entryOfPrice(ticket: TicketInput, quote: { bid: number; ask: number }): number {
  return ticket.price > 0 ? ticket.price : (ticket.type.startsWith('buy') ? quote.ask : quote.bid);
}