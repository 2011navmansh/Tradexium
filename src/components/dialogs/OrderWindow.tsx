import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { orderType, type OrderTypeKey, type SymbolSpec, type TradeResult } from '../../../shared/protocol';
import { buildTradeRequest, describeRetcode, riskSummary, spreadWarning, validateTicket, type TicketInput } from '../../../shared/order-ticket';
import { clampVolume, formatPrice, formatVolume, roundToStep } from '../../lib/format';
import { registerTrailing } from '../../lib/trailing';
import { sendOrder, session } from '../../lib/session';
import { orderDraft, sideForLevel, typeShape, type OrderDraft, type OrderKind } from '../../lib/order-draft';
import { closeDialog, workspace } from '../../lib/workspace';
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

// The volume field steps on its own; no separate quick-lot pills, keeping the ticket clean.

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

// The exits row: the label on the left, the number in the middle and the arm switch on the
// right, like TradingView's take profit and stop loss rows.
function LevelRow({ label, value, step, onChange, isOn, onToggle }: LevelRowProps) {
  const off = isOn === false;
  return (
    <div className={`nrow ticket-line ticket-level${off ? ' is-off' : ''}`}>
      <span className="ticket-level-name">{label}</span>
      <input className="plain ticket-number" type="number" aria-label={label} min={0} step={step} value={value || ''} placeholder="None" disabled={off} onChange={(event) => onChange(Number(event.target.value) || 0)} onBlur={() => onChange(roundToStep(value, step))} />
      {isOn !== undefined && onToggle ? (
        <button type="button" role="switch" aria-checked={isOn} aria-label={`Use ${label}`} className={`ticket-level-toggle tap${isOn ? ' is-on' : ''}`} onClick={() => onToggle(!isOn)}>
          <span className="ticket-level-knob" aria-hidden />
        </button>
      ) : null}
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
  // The lot size the trader's last ticket and one-click strips settled on; a new order starts
  // from it until it is changed again.
  const defaultVolume = useStore(workspace, (state) => state.defaultVolume);
  const [result, setResult] = useState<{ title: string; value: TradeResult | null } | null>(null);
  const [size, setSize] = useState<Offset>({ x: 460, y: 740 });
  const [pos, setPos] = useState<Offset>({ x: 96, y: 44 });
  // While the volume field is being typed in, its text stays local so partial input like "0." or
  // a value below the minimum is not rewritten under the cursor; blur/Enter commits the clamp.
  const [volumeText, setVolumeText] = useState<string | null>(null);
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
  // there and then belongs to the window and the chart's preview lines together. Another request
  // while the window is open (a different price on the scale's "+" menu, say) starts it afresh.
  const seeded = useRef<{ symbol: string; volume?: number; price?: number; type?: OrderTypeKey } | null>(null);
  useEffect(() => {
    const last = seeded.current;
    if (last && last.symbol === symbol && last.volume === volume && last.price === price && last.type === type) return;
    seeded.current = { symbol, volume, price, type };
    setResult(null);
    setVolumeText(null);
    const startType = type ?? 'buy';
    orderDraft.set({
      symbol,
      type: startType,
      ...typeShape(startType),
      volume: volume ?? clampVolume(defaultVolume, minVolume, maxVolume, step),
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

  const width = size.x;
  const height = size.y;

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

  const patch = (next: Partial<OrderDraft>) => orderDraft.set(next);

  // The volume the trader picks is remembered, so the next ticket and the one-click strips
  // start from it until it is changed again.
  const setVolume = (value: number) => { patch({ volume: value }); workspace.set({ defaultVolume: clampVolume(value, minVolume, maxVolume, step) }); };
  // The broker's symbol terms can arrive after the window opened (or change on a symbol pick);
  // pull a draft volume that is below the minimum or off the step back into range at once.
  useEffect(() => {
    if (draft.symbol !== symbol) return;
    const clamped = clampVolume(draft.volume, minVolume, maxVolume, step);
    if (clamped !== draft.volume) {
      patch({ volume: clamped });
      workspace.set({ defaultVolume: clamped });
    }
    setVolumeText(null);
    // Only the symbol and its limits re-clamp the draft; typing is committed on blur.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol, minVolume, maxVolume, step]);

  const commitVolume = (value: number) => {
    setVolumeText(null);
    setVolume(clampVolume(value, minVolume, maxVolume, step));
  };
  // The - and + buttons walk the volume by one lot step; with Shift held they jump one whole lot.
  const adjustVolume = (direction: 1 | -1, isBig: boolean) => {
    const current = clampVolume(draft.volume, minVolume, maxVolume, step);
    commitVolume(current + direction * (isBig ? 1 : step));
  };

  const pickSymbol = (next: string) => { setVolumeText(null); patch({ symbol: next, price: 0, stopLimitPrice: 0, sl: 0, tp: 0, trailDistance: 0 }); };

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
        <div className="ticket-head-title">
          <strong>New order</strong>
          <label className="ticket-symbol">
            <span className="sr-only">Instrument</span>
            <select className="plain" value={draft.symbol} onChange={(event) => pickSymbol(event.target.value)}>
              {[...new Set([draft.symbol, ...symbols.map((candidate) => candidate.name)])].map((name) => <option key={name}>{name}</option>)}
            </select>
            <Glyph name="chevronDown" size={10} isBold />
          </label>
        </div>
      </div>
      <div className="ow-head-btns">
        {/* The press stops here so the header's drag never competes with the close. */}
        <button type="button" className="tbtn tap icon-button" onPointerDown={(event) => event.stopPropagation()} onClick={closeDialog} aria-label="Close the order window" title="Close"><Glyph name="close" size={14} /></button>
      </div>
    </div>
  );

  const typeWord = draft.kind === 'market' ? 'Market' : draft.kind === 'limit' ? 'Limit' : isStopLimit ? 'Stop limit' : 'Stop';

  return (
    <div className="order-window" role="dialog" aria-label={`New order: ${draft.symbol}`} style={{ left: pos.x, top: pos.y, width, height }}>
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
                <div className="nrow ticket-line">
                  <span className="tw-label">{isPending ? entryLabel : 'Price'}</span>
                  <input className="plain ticket-number" type="number" aria-label={isPending ? entryLabel : 'Price'} min={0} step={point} value={isPending ? (draft.price || '') : Number(entry.toFixed(digits))} placeholder="None" onChange={(event) => patch({ price: Number(event.target.value) || 0 })} onBlur={() => patch({ price: roundToStep(draft.price, point) })} />
                  <em className="tw-hint">{tick ? (draft.side === 'buy' ? 'Ask' : 'Bid') : ''}</em>
                </div>
                {isPending && draft.kind === 'stop' && (
                  <div className="nrow ticket-line">
                    <Switch label="Stop–limit" hint="Add a limit price the stop activates as a limit order." isOn={isStopLimit} onChange={(on) => patch({ type: typeFor(draft.side, 'stop', on), stopLimitPrice: on && !draft.stopLimitPrice ? roundToStep(draft.side === 'buy' ? draft.price - 10 * point : draft.price + 10 * point, point) : draft.stopLimitPrice })} />
                  </div>
                )}
                {isPending && isStopLimit && (
                  <div className="nrow ticket-line">
                    <span className="tw-label">Limit price</span>
                    <input className="plain ticket-number" type="number" aria-label="Limit price" min={0} step={point} value={draft.stopLimitPrice || ''} placeholder="None" onChange={(event) => patch({ stopLimitPrice: Number(event.target.value) || 0 })} onBlur={() => patch({ stopLimitPrice: roundToStep(draft.stopLimitPrice, point) })} />
                    <em className="tw-hint">{tick ? (draft.side === 'buy' ? 'Bid' : 'Ask') : ''}</em>
                  </div>
                )}

                {/* Volume and the trade value beside it, with -/+ steps and Shift for a whole lot. */}
                <div className="nrow ticket-line">
                  <span className="tw-label">Volume</span>
                  <span className="ow-volume">
                    <NudgeButton glyph="minus" label="Decrease volume" title={`Step volume down by ${step} — hold to keep stepping, Shift for 1 lot`} onStep={(isBig) => adjustVolume(-1, isBig)} />
                    <input
                      className="plain ticket-number" type="number" aria-label="Volume in lots" min={minVolume} max={maxVolume} step={step}
                      value={volumeText ?? draft.volume}
                      onChange={(event) => {
                        const raw = event.target.value;
                        setVolumeText(raw);
                        const parsed = Number(raw);
                        if (raw !== '' && Number.isFinite(parsed) && parsed >= minVolume && parsed <= maxVolume) setVolume(parsed);
                      }}
                      onBlur={() => commitVolume(volumeText === null ? draft.volume : Number(volumeText) || minVolume)}
                      onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }}
                    />
                    <NudgeButton glyph="plus" label="Increase volume" title={`Step volume up by ${step} — hold to keep stepping, Shift for 1 lot`} onStep={(isBig) => adjustVolume(1, isBig)} />
                  </span>
                  <em className="tw-hint">{formatPrice(tradeValue, 2)} {terms.currencyProfit}</em>
                </div>

                {!isPending && (
                  <>
                    <div className="nrow ticket-line">
                      <span className="tw-label">Max deviation</span>
                      <input className="plain ticket-comment" type="number" min={0} step={1} value={draft.deviation || ''} placeholder="0" aria-label="Max deviation in points" onChange={(event) => patch({ deviation: Math.max(0, Math.round(Number(event.target.value) || 0)) })} />
                      <em className="tw-hint">points of slippage</em>
                    </div>
                    <div className="nrow ticket-line">
                      <span className="tw-label">Comment</span>
                      <input className="plain ticket-comment" type="text" maxLength={64} value={draft.comment} placeholder="Optional" onChange={(event) => patch({ comment: event.target.value })} />
                      <em className="tw-hint">note for the broker</em>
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

              {/* Exits: the take profit and stop loss, each behind its own switch, plus trailing. */}
              <div className="ow-card exits-card">
                <div className="exits-cap"><span>Exits</span><Glyph name="chevronDown" size={10} /></div>
                <LevelRow label="Take profit" value={draft.tp} step={point} isOn={draft.tp > 0} onToggle={(on) => patch({ tp: on ? defaultLevel('tp') : 0, side: sideForLevel('tp', on ? defaultLevel('tp') : draft.tp, entry) })} onChange={(value) => patch({ tp: value, side: sideForLevel('tp', value, entry) })} />
                <LevelRow label="Stop loss" value={draft.sl} step={point} isOn={draft.sl > 0} onToggle={(on) => patch({ sl: on ? defaultLevel('sl') : 0, side: sideForLevel('sl', on ? defaultLevel('sl') : draft.sl, entry) })} onChange={(value) => patch({ sl: value, side: sideForLevel('sl', value, entry) })} />
                <Switch label="Trailing stop" hint="Moves the stop with the price so the trade stays out of loss once it runs." isOn={draft.isTrailingOn} onChange={(isOn) => patch({ isTrailingOn: isOn, trailDistance: isOn && draft.trailDistance <= 0 ? trailDistance : draft.trailDistance })} />
                {draft.isTrailingOn && (
                  <label className="field">
                    <span>Trail distance</span>
                    <input className="plain" type="number" step={point} min={0} value={trailDistance} onChange={(event) => patch({ trailDistance: Number(event.target.value) || 0 })} />
                  </label>
                )}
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