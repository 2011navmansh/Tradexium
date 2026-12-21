import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { orderType, type OrderTypeKey, type SymbolSpec, type TradeResult } from '../../../shared/protocol';
import { buildTradeRequest, describeRetcode, riskSummary, spreadWarning, validateTicket, type TicketInput } from '../../../shared/order-ticket';
import { formatPrice, formatVolume, roundToStep } from '../../lib/format';
import { registerTrailing } from '../../lib/trailing';
import { sendOrder, session } from '../../lib/session';
import { orderDraft, sideForLevel, typeShape, type OrderDraft, type OrderKind } from '../../lib/order-draft';
import { closeDialog } from '../../lib/workspace';
import { useStore } from '../../lib/store';
import { useTradingOff } from '../../lib/trading-off';
import { useWatchedSpecs } from '../../lib/watchlists';
import { playSound } from '../../lib/sounds';
import { useSurface } from '../ui/Surface';
import { Glyph } from '../ui/Glyph';
import { BrandMark } from '../onboarding/BrandMark';
import { Segments } from '../ui/Segments';
import { Switch } from '../ui/Controls';
import { NudgeButton, ResultView } from './TicketParts';

// The three order kinds TradingView's ticket offers; the side (buy or sell) is a separate split.
const kindTabs = [
  { key: 'market', label: 'Market' },
  { key: 'limit', label: 'Limit' },
  { key: 'stop', label: 'Stop' },
] as const;

// The quick lot pills under the volume field.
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
  // Optional on/off switch: a level with one is only sent while the switch is on, so the trader
  // can arm the stop and target without clearing the price they typed.
  isOn?: boolean;
  onToggle?: (isOn: boolean) => void;
}

// The same row the volume uses: a switch or label on the left, minus and plus around the number,
// Shift for ten steps. Stop loss, take profit and the pending price all size their levels this way.
function LevelRow({ label, value, step, onChange, isOn, onToggle }: LevelRowProps) {
  const off = isOn === false;
  return (
    <div className={`nrow ticket-line ticket-level${off ? ' is-off' : ''}`}>
      {isOn !== undefined && onToggle ? (
        <button type="button" role="switch" aria-checked={isOn} aria-label={`Use ${label}`} className={`ticket-level-toggle tap${isOn ? ' is-on' : ''}`} onClick={() => onToggle(!isOn)}>
          <span className="ticket-level-knob" aria-hidden />
        </button>
      ) : (
        <span>{label}</span>
      )}
      <span className="ticket-level-name">{label}</span>
      <NudgeButton glyph="minus" label={`Decrease ${label}`} title={`Hold to keep stepping, Shift for ${step * 10} steps`} onStep={(isBig) => onChange(roundToStep(Math.max(0, value - (isBig ? step * 10 : step)), step))} />
      <input className="plain ticket-number" type="number" aria-label={label} min={0} step={step} value={value || ''} placeholder="None" disabled={off} onChange={(event) => onChange(Number(event.target.value) || 0)} onBlur={() => onChange(roundToStep(value, step))} />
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

// The order ticket as a plain floating window over the charts, laid out like TradingView's: a
// sell/buy split with the volume between them, market/limit/stop kinds, a price and units field,
// a figures card, an exits card and one big coloured button. It never blurs what is behind it.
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
  const contract = terms.contractSize > 0 ? terms.contractSize : 100;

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

  // The type the side and kind combine to, keeping a stop-limit's extra limit leg when there is one.
  const typeFor = (side: 'buy' | 'sell', kind: OrderKind, stopLimit: boolean): OrderTypeKey => {
    if (kind === 'market') return side;
    if (kind === 'limit') return side === 'buy' ? 'buyLimit' : 'sellLimit';
    if (stopLimit) return side === 'buy' ? 'buyStopLimit' : 'sellStopLimit';
    return side === 'buy' ? 'buyStop' : 'sellStop';
  };

  const isStopLimit = draft.type === 'buyStopLimit' || draft.type === 'sellStopLimit';

  // The split row and the kind segments both move the type; the side and kind stay in step so the
  // chart's preview lines keep working off the same draft.
  const setSide = (side: 'buy' | 'sell') => patch({ side, type: typeFor(side, draft.kind, isStopLimit) });
  const setKind = (kind: OrderKind) => patch({ kind, type: typeFor(draft.side, kind, kind === 'stop' && isStopLimit), ...(kind !== 'market' && !draft.price ? { price: Math.round((draft.side === 'buy' ? tick?.ask ?? tick?.bid ?? 0 : tick?.bid ?? 0) / point) * point } : {}) });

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

  const isPending = draft.kind !== 'market';
  const isReady = canTrade && errors.length === 0;
  const trailDistance = draft.trailDistance > 0 ? draft.trailDistance : Number((20 * point).toFixed(digits));
  const entryLabel = draft.type === 'buyLimit' || draft.type === 'sellLimit' ? 'Limit price'
    : draft.type === 'buyStop' || draft.type === 'sellStop' ? 'Stop price' : 'Stop (trigger)';

  // The level a freshly armed stop or target lands on: twenty points from the entry, on the
  // losing side for the stop and the winning side for the target.
  const defaultLevel = (kind: 'sl' | 'tp'): number => {
    const entry = entryOfPrice(ticket, quote);
    const away = 20 * point;
    const raw = kind === 'sl'
      ? (draft.side === 'buy' ? entry - away : entry + away)
      : (draft.side === 'buy' ? entry + away : entry - away);
    return roundToStep(Math.max(0, raw), point);
  };

  // The figures card: what the trade costs, the margin it locks and what a tick is worth.
  const entry = entryOfPrice(ticket, quote);
  const tradeValue = draft.volume * contract * (entry || 0);
  const availableMargin = risk.margin;
  const tickValue = point * contract * draft.volume;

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
        <BrandMark size={26} />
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
        <button type="button" className="tbtn tap icon-button" onClick={closeDialog} aria-label="Close the order window" title="Close"><Glyph name="close" size={14} /></button>
      </div>
    </div>
  );

  const typeWord = draft.kind === 'market' ? 'market' : draft.kind === 'limit' ? 'limit' : isStopLimit ? 'stop limit' : 'stop';

  return (
    <div className={`order-window${isMax ? ' is-max' : ''}`} role="dialog" aria-label={`New order: ${draft.symbol}`} style={{ left: pos.x, top: pos.y, width, height }}>
      {header}
      <div className="ow-body">
        {result ? (
          <div className="ticket-foot"><ResultView title={result.title} result={result.value} onBack={() => setResult(null)} /></div>
        ) : (
          <>
            {/* The sell/buy split with the volume pill between them, like TradingView's header. */}
            <div className="tw-sides">
              <button type="button" className={`tw-side is-sell${draft.side === 'sell' ? ' is-on' : ''}`} onClick={() => setSide('sell')}>
                <span>Sell</span>
                <strong>{tick ? formatPrice(tick.bid, digits) : '-'}</strong>
              </button>
              <div className="tw-vol" title="Volume in lots">{formatVolume(draft.volume)}</div>
              <button type="button" className={`tw-side is-buy${draft.side === 'buy' ? ' is-on' : ''}`} onClick={() => setSide('buy')}>
                <span>Buy</span>
                <strong>{tick ? formatPrice(tick.ask, digits) : '-'}</strong>
              </button>
            </div>

            <div className="tw-pad">
              <div className="tw-kinds" role="tablist" aria-label="Order type">
                {kindTabs.map((tab) => (
                  <button key={tab.key} type="button" role="tab" aria-selected={draft.kind === tab.key} className={`tw-kind tap${draft.kind === tab.key ? ' is-on' : ''}`} onClick={() => setKind(tab.key as OrderKind)}>{tab.label}</button>
                ))}
              </div>

              {/* Price for a limit or stop, and the stop-limit's extra leg. */}
              <div className="ow-card tw-fields">
                {isPending && (
                  <div className="nrow ticket-line">
                    <span className="tw-label">{entryLabel}</span>
                    <NudgeButton glyph="minus" label={`Decrease ${entryLabel}`} title="Hold to keep stepping, Shift for ten steps" onStep={(isBig) => patch({ price: roundToStep(Math.max(0, draft.price - (isBig ? step * 10 : step)), point) })} />
                    <input className="plain ticket-number" type="number" aria-label={entryLabel} min={0} step={point} value={draft.price || ''} placeholder="None" onChange={(event) => patch({ price: Number(event.target.value) || 0 })} onBlur={() => patch({ price: roundToStep(draft.price, point) })} />
                    <NudgeButton glyph="plus" label={`Increase ${entryLabel}`} title="Hold to keep stepping, Shift for ten steps" onStep={(isBig) => patch({ price: roundToStep(draft.price + (isBig ? step * 10 : step), point) })} />
                    <em className="tw-hint">{tick ? (draft.side === 'buy' ? 'Ask' : 'Bid') : ''}</em>
                  </div>
                )}
                {isPending && draft.kind === 'stop' && (
                  <div className="nrow ticket-line">
                    <Switch label="Stop–limit" hint="Add a limit price the stop activates as a limit order." isOn={isStopLimit} onChange={(on) => patch({ type: typeFor(draft.side, 'stop', on), stopLimitPrice: on && !draft.stopLimitPrice ? roundToStep(draft.side === 'buy' ? draft.price - 10 * point : draft.price + 10 * point, point) : draft.stopLimitPrice })} />
                  </div>
                )}
                {isPending && isStopLimit && (
                  <div className="nrow ticket-line">
                    <span className="tw-label">Limit price</span>
                    <NudgeButton glyph="minus" label="Decrease limit price" title="Hold to keep stepping, Shift for ten steps" onStep={(isBig) => patch({ stopLimitPrice: roundToStep(Math.max(0, draft.stopLimitPrice - (isBig ? step * 10 : step)), point) })} />
                    <input className="plain ticket-number" type="number" aria-label="Limit price" min={0} step={point} value={draft.stopLimitPrice || ''} placeholder="None" onChange={(event) => patch({ stopLimitPrice: Number(event.target.value) || 0 })} onBlur={() => patch({ stopLimitPrice: roundToStep(draft.stopLimitPrice, point) })} />
                    <NudgeButton glyph="plus" label="Increase limit price" title="Hold to keep stepping, Shift for ten steps" onStep={(isBig) => patch({ stopLimitPrice: roundToStep(draft.stopLimitPrice + (isBig ? step * 10 : step), point) })} />
                    <em className="tw-hint">{tick ? (draft.side === 'buy' ? 'Bid' : 'Ask') : ''}</em>
                  </div>
                )}

                {/* Volume with the quick lots under it. */}
                <div className="nrow ticket-line">
                  <span className="tw-label">Volume</span>
                  <NudgeButton glyph="minus" label="Decrease volume" title="Hold to keep stepping, Shift for ten steps" onStep={(isBig) => patch({ volume: roundToStep(Math.max(minVolume, draft.volume - (isBig ? step * 10 : step)), step) })} />
                  <input className="plain ticket-number" type="number" aria-label="Volume in lots" min={minVolume} max={maxVolume} step={step} value={draft.volume} onChange={(event) => patch({ volume: Number(event.target.value) || minVolume })} onBlur={() => patch({ volume: roundToStep(draft.volume, step) })} />
                  <NudgeButton glyph="plus" label="Increase volume" title="Hold to keep stepping, Shift for ten steps" onStep={(isBig) => patch({ volume: roundToStep(Math.min(maxVolume, draft.volume + (isBig ? step * 10 : step)), step) })} />
                  <em className="tw-hint">{formatVolume(minVolume)}–{formatVolume(maxVolume)}</em>
                </div>
                <div className="ticket-lots" role="group" aria-label="Quick lots">
                  {quickLots.map((lots) => (
                    <button key={lots} type="button" className={`pill tap${Math.abs(draft.volume - lots) < 1e-9 ? ' is-go' : ''}`} onClick={() => patch({ volume: roundToStep(Math.min(maxVolume, Math.max(minVolume, lots)), step) })}>
                      {formatVolume(lots)}
                    </button>
                  ))}
                </div>

                {!isPending && (
                  <>
                    <div className="nrow ticket-line">
                      <span className="tw-label">Max deviation</span>
                      <input className="plain ticket-comment" type="number" min={0} step={1} value={draft.deviation || ''} placeholder="0" aria-label="Max deviation in points" onChange={(event) => patch({ deviation: Math.max(0, Math.round(Number(event.target.value) || 0)) })} />
                      <em className="tw-hint">points</em>
                    </div>
                    <div className="nrow ticket-line">
                      <span className="tw-label">Comment</span>
                      <input className="plain ticket-comment" type="text" maxLength={64} value={draft.comment} placeholder="Optional" onChange={(event) => patch({ comment: event.target.value })} />
                    </div>
                  </>
                )}
              </div>

              {/* The figures card: trade value, margin and tick value, live. */}
              <div className="ow-card info-card" aria-label="Order figures">
                <div><span>Trade value</span><b>{formatPrice(tradeValue, 2)}</b></div>
                <div><span>Available margin</span><b>{formatPrice(availableMargin, 2)}</b></div>
                <div><span>Tick value</span><b>{formatPrice(tickValue, 2)}</b></div>
              </div>

              {/* Exits: the take profit and stop loss, each behind its own switch. */}
              <div className="ow-card exits-card">
                <div className="exits-cap"><span>Exits</span><Glyph name="chevronDown" size={10} /></div>
                <LevelRow label="Take profit" value={draft.tp} step={point} isOn={draft.tp > 0} onToggle={(on) => patch({ tp: on ? defaultLevel('tp') : 0, side: sideForLevel('tp', on ? defaultLevel('tp') : draft.tp, entry) })} onChange={(value) => patch({ tp: value, side: sideForLevel('tp', value, entry) })} />
                <LevelRow label="Stop loss" value={draft.sl} step={point} isOn={draft.sl > 0} onToggle={(on) => patch({ sl: on ? defaultLevel('sl') : 0, side: sideForLevel('sl', on ? defaultLevel('sl') : draft.sl, entry) })} onChange={(value) => patch({ sl: value, side: sideForLevel('sl', value, entry) })} />
              </div>

              {/* Time in force for a pending order. */}
              {isPending && (
                <div className="ow-card">
                  <Segments
                    label="Time in force"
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

              {/* Trailing, kept as a switch like the exits. */}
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

              {/* One big coloured button, the side's colour, like TradingView's. */}
              <div className="ticket-foot">
                <button type="button" className={`tap ticket-submit is-${draft.side} tw-submit`} aria-disabled={!isReady || undefined} title={canTrade ? undefined : offReason ?? undefined} onClick={() => { if (isReady) void submit(); }}>
                  <strong>{draft.side === 'buy' ? 'Buy' : 'Sell'}</strong>
                  <small>{typeWord} · {formatVolume(draft.volume)} {draft.symbol}</small>
                </button>
              </div>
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