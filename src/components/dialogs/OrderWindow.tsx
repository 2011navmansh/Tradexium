import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { orderType, type OrderTypeKey, type TradeRequest, type TradeResult } from '../../../shared/protocol';
import { formatPrice, formatVolume, roundToStep } from '../../lib/format';
import { registerTrailing } from '../../lib/trailing';
import { sendOrder, session } from '../../lib/session';
import { orderDraft, sideForLevel, type OrderDraft, type OrderKind } from '../../lib/order-draft';
import { closeDialog } from '../../lib/workspace';
import { useStore } from '../../lib/store';
import { useTradingOff } from '../../lib/trading-off';
import { useWatchedSpecs } from '../../lib/watchlists';
import { useSurface } from '../ui/Surface';
import { Glyph } from '../ui/Glyph';
import { Segments } from '../ui/Segments';
import { Switch } from '../ui/Controls';
import { NudgeButton, ResultView, SideSegments, VolumeStepper } from './TicketParts';
import { TickChart } from './TickChart';

const kindOptions = [
  { key: 'market', label: 'Market' },
  { key: 'limit', label: 'Limit' },
  { key: 'stop', label: 'Stop' },
] as const;

interface OrderWindowProps {
  symbol: string;
  volume?: number;
  price?: number;
  type?: OrderTypeKey;
}

const kindOf = (type: OrderTypeKey | undefined): OrderKind =>
  type && /stop/i.test(type) ? 'stop' : type && /limit/i.test(type) ? 'limit' : 'market';

const sideOf = (type: OrderTypeKey | undefined): 'buy' | 'sell' => {
  const definition = type ? orderType(type) : undefined;
  return definition && !definition.isBuy ? 'sell' : 'buy';
};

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

// The order ticket as a plain floating window over the charts, like TradingView's: it never
// blurs what is behind it, it is dragged by its header, resized from its corner, and expanded
// from the header like a window's own button.
export function OrderWindow({ symbol, volume, price, type }: OrderWindowProps) {
  const view = useSurface();
  const symbols = useWatchedSpecs();
  const draft = useStore(orderDraft, (state) => state);
  const spec = useStore(session, (state) => state.symbols[draft.symbol]);
  const tick = useStore(session, (state) => state.ticks[draft.symbol]);
  const canTrade = useStore(session, (state) => !!state.account && state.status?.isTradeAllowed === true && state.status?.capabilities?.trading === true && state.link.state === 'open');
  const offReason = useTradingOff({ symbol: draft.symbol });
  const [result, setResult] = useState<{ title: string; value: TradeResult | null } | null>(null);
  const [size, setSize] = useState<Offset>({ x: 400, y: 780 });
  const [pos, setPos] = useState<Offset>({ x: 96, y: 44 });
  const [isMax, setIsMax] = useState(false);
  const restore = useRef<Offset | null>(null);
  const drag = useRef<{ startX: number; startY: number; origin: Offset } | null>(null);
  const grip = useRef<{ startX: number; startY: number; origin: Offset } | null>(null);
  const digits = spec?.digits ?? 5;
  const point = spec?.point ?? 10 ** -digits;
  const step = spec?.volumeStep && spec.volumeStep > 0 ? spec.volumeStep : 0.01;
  const minVolume = spec?.volumeMin && spec.volumeMin > 0 ? spec.volumeMin : step;
  const maxVolume = spec?.volumeMax && spec.volumeMax > 0 ? spec.volumeMax : 100;

  // The window opens from a chart's menu or F9 with whatever the caller knew; the draft starts
  // there and then belongs to the window and the chart's preview lines together.
  const seeded = useRef(false);
  useEffect(() => {
    if (seeded.current) return;
    seeded.current = true;
    orderDraft.set({
      symbol,
      side: sideOf(type),
      kind: kindOf(type),
      volume: volume ?? minVolume,
      price: price ?? 0,
      sl: 0,
      tp: 0,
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

  const pickSymbol = (next: string) => patch({ symbol: next, price: 0, sl: 0, tp: 0, trailDistance: 0 });

  const submit = async () => {
    const current = orderDraft.get();
    const pendingType = `${current.side}${current.kind === 'limit' ? 'Limit' : 'Stop'}` as OrderTypeKey;
    const request: TradeRequest = current.kind === 'market'
      ? { action: 'deal', symbol: current.symbol, type: current.side, volume: current.volume, sl: current.sl, tp: current.tp }
      : { action: 'pending', symbol: current.symbol, type: pendingType, volume: current.volume, price: current.price, sl: current.sl, tp: current.tp };
    const title = current.kind === 'market'
      ? `Market ${current.side} ${formatVolume(current.volume)} ${current.symbol}`
      : `${orderType(pendingType)?.label ?? pendingType} ${formatVolume(current.volume)} ${current.symbol} at ${formatPrice(current.price, digits)}`;
    setResult({ title, value: null });
    const answer = await sendOrder(request, title);
    setResult({ title, value: answer });
    if (answer.isSuccess && current.isTrailingOn && current.trailDistance > 0) {
      registerTrailing({ ticket: answer.position ?? answer.order ?? 0, symbol: current.symbol, side: current.side, distance: current.trailDistance });
    }
  };

  const isPending = draft.kind !== 'market';
  const isReady = canTrade && draft.volume >= minVolume && draft.volume <= maxVolume && (isPending ? draft.price > 0 : !!tick);
  const trailDistance = draft.trailDistance > 0 ? draft.trailDistance : Number((20 * point).toFixed(digits));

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
        {(spec?.description) && <div className="ticket-head-sub">{spec.description}</div>}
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
              <Segments label="Order type" value={draft.kind} options={kindOptions} onChange={(kind) => patch({ kind })} />
              {/* Switching side mirrors the levels: a buy's target above entry becomes a sell's
                  stop above entry, and its stop below becomes the target below. */}
              <SideSegments side={draft.side} onChange={(side) => patch({ side, tp: draft.sl, sl: draft.tp })} />
            </div>
            <div className="ow-card">
              <VolumeStepper label="Volume" volume={draft.volume} step={step} minVolume={minVolume} maxVolume={maxVolume} onChange={(volume) => patch({ volume })} />
            </div>
            <div className="ow-card">
              {isPending && (
                <LevelRow label={draft.kind === 'limit' ? 'Limit price' : 'Stop price'} value={draft.price} step={point} onChange={(value) => patch({ price: value })} />
              )}
              <LevelRow label="Stop loss" value={draft.sl} step={point} onChange={(value) => patch({ sl: value, side: sideForLevel('sl', value, tick?.bid ?? draft.price) })} />
              <LevelRow label="Take profit" value={draft.tp} step={point} onChange={(value) => patch({ tp: value, side: sideForLevel('tp', value, tick?.bid ?? draft.price) })} />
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
            {!canTrade && offReason && <p className="ticket-off" role="status">{offReason}</p>}
            <div className="ticket-foot">
              <button type="button" className={`tap ticket-submit is-${draft.side}`} aria-disabled={!isReady || undefined} title={canTrade ? undefined : offReason ?? undefined} onClick={() => { if (isReady) void submit(); }}>
                {isPending
                  ? `Place ${draft.side === 'buy' ? 'buy' : 'sell'} ${draft.kind} ${formatVolume(draft.volume)} at ${formatPrice(draft.price, digits)}`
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