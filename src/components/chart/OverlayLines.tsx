import { useEffect, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import type { MeridianChart } from '@meridian/charts';
import { formatMoney, formatPrice } from '../../lib/format';
import { hoverTrade, leaveTrade, togglePinnedTrade } from '../../lib/trade-focus';
import { NudgeButton } from '../dialogs/TicketParts';

// The draggable price lines the live trade overlay and the backtest overlay draw over a chart.

export type LineRole = 'entry' | 'position' | 'stop' | 'target' | 'pending';

export interface OverlayLine {
  id: string;
  role: LineRole;
  price: number;
  label: string;
  // The filled side pill's side; left out, the label's leading Buy or Sell is read instead.
  side?: 'buy' | 'sell';
  isDraggable: boolean;
  title?: string;
  // One trade's lines share a group, so focusing the trade highlights them together.
  group?: string;
  tag?: string;
  isPlan?: boolean;
  // A stop-loss or take-profit level of a live trade: always on show, sweeping in with the trade's
  // own animation when it first appears.
  isLevel?: boolean;
  // Where the label sits from the line's right edge; the draft lines use it to stay on the
  // latest candle while the chart pans horizontally.
  labelRight?: number;
  moneyAt?: (price: number) => number;
  ghosts?: { kind: 'sl' | 'tp'; line: OverlayLine }[];
  onClose?: () => void;
  // What the close button does, for its hint; closing a position unless said otherwise.
  closeLabel?: string;
  // When set, pressing × asks for confirmation with inline OK and Cancel buttons on the pill
  // instead of acting at once; the action runs only after OK. Trade-level actions (closing a
  // position, cancelling an order) carry one so nothing disappears on a stray click.
  confirm?: { label: string; onOk: () => void };
  // Nudges the level from the label's plus and minus buttons without a drag; the caller sends
  // the change so the chart and the broker move together.
  onNudge?: (price: number) => void;
  onMove?: (price: number) => void;
  onDrop?: (price: number) => void;
}

export interface Edit {
  id: string;
  price: number;
  error?: string;
  // Stop and target drags send on release; only a pending order's price waits for Apply.
  isAuto?: boolean;
  isSending?: boolean;
  apply: (price: number) => Promise<void>;
}

const HANDLE = 6;

interface LineHandleProps {
  line: OverlayLine;
  y: number;
  left: number;
  width: number;
  labelOffset: number;
  focus?: 'focused' | 'dimmed';
  edit?: Edit;
  digits: number;
  currency: string;
  onStartDrag: (line: OverlayLine, event: ReactPointerEvent) => void;
  onApply: () => void;
  onDiscard: () => void;
}

export function LineHandle({ line, y, left, width, labelOffset, focus, edit, digits, currency, onStartDrag, onApply, onDiscard }: LineHandleProps) {
  const money = line.moneyAt?.(line.price);
  const group = line.group;
  // A trade-level × (closing or cancelling) first asks for an inline OK and Cancel, so a stray
  // click never removes the trade; level-level ×s act at once.
  const [isConfirming, setIsConfirming] = useState(false);
  // One press walks the level by a whole unit of the instrument (1 for two-digit quotes), ten
  // steps with Shift; holding a button keeps it stepping and every step is sent at once.
  const nudgeStep = 10 ** (2 - digits);
  const nudge = (direction: 1 | -1) => (isBig: boolean) => line.onNudge?.(Number((line.price + direction * (isBig ? nudgeStep * 10 : nudgeStep)).toFixed(digits)));
  // The filled side pill and the tint follow the trade's side: the line's own side field, or the
  // label's leading Buy or Sell when the caller left it out.
  const side = line.side ?? (/^buy/i.test(line.label) ? 'buy' as const : /^sell/i.test(line.label) ? 'sell' as const : null);
  const chipText = side ? line.label.replace(/^(buy|sell)\s+/i, '') : line.label;
  return (
    <div
      className={`overlay-line is-${line.role}${side ? ` is-side-${side}` : ''}${line.isPlan ? ' is-plan' : ''}${line.isDraggable ? ' is-draggable' : ''}${line.isLevel ? ' is-level' : ''}${edit ? ' is-edited' : ''}${group ? ' has-group' : ''}${focus ? ` is-${focus}` : ''}`}
      style={{ top: y - HANDLE, left, width: width - left }}
      onPointerDown={line.isDraggable ? (event) => onStartDrag(line, event) : undefined}
      onPointerEnter={group ? () => hoverTrade(group) : undefined}
      onPointerLeave={group ? () => leaveTrade(group) : undefined}
      // Draggable lines pin their trade when the drag starts; the rest pin on a click.
      onClick={group && !line.isDraggable ? (event) => { if (!(event.target as Element).closest('button')) togglePinnedTrade(group); } : undefined}
      role={line.isDraggable ? 'slider' : undefined}
      aria-label={line.label}
      aria-valuenow={line.price}
      title={line.title}
    >
      <span className="overlay-rule" />
      <span className="overlay-label" style={{ transform: labelOffset ? `translateY(${labelOffset}px)` : undefined, right: line.labelRight ?? undefined }}>
        {line.onNudge && (
          <span className="overlay-nudges" onPointerDown={(event) => event.stopPropagation()}>
            <NudgeButton glyph="minus" label={`Decrease ${line.label}`} title={`Step ${line.label} down by ${nudgeStep} — hold to keep stepping, Shift for ten steps`} onStep={nudge(-1)} />
          </span>
        )}
        <span className="overlay-chip">
          {side && <b className={`overlay-side is-${side}`}>{side === 'buy' ? 'Buy' : 'Sell'}</b>}
          <svg className="overlay-grip" viewBox="0 0 8 12" aria-hidden="true">
            <circle cx="2" cy="2" r="1.1" />
            <circle cx="6" cy="2" r="1.1" />
            <circle cx="2" cy="6" r="1.1" />
            <circle cx="6" cy="6" r="1.1" />
            <circle cx="2" cy="10" r="1.1" />
            <circle cx="6" cy="10" r="1.1" />
          </svg>
          <span>{chipText}</span>
          {focus === 'focused' && line.tag && <span className="overlay-tag">{line.tag}</span>}
          {money !== undefined && Number.isFinite(money) && <b className={money > 0 ? 'is-up' : money < 0 ? 'is-down' : ''}>{money > 0 ? '+' : ''}{formatMoney(money)} {currency}</b>}
          <span className="overlay-price">{formatPrice(line.price, digits)}</span>
          {line.ghosts?.map((ghost) => (
            <button key={ghost.kind} type="button" className={`overlay-ghost is-${ghost.kind}`} title={`Drag ${ghost.kind === 'tp' ? 'up or down' : 'away'} to set the ${ghost.kind === 'tp' ? 'take profit' : 'stop loss'}`} onPointerDown={(event) => { event.stopPropagation(); onStartDrag(ghost.line, event); }}>{ghost.kind.toUpperCase()}</button>
          ))}
          {line.onClose && !isConfirming && <button type="button" className="overlay-close" title={line.closeLabel ?? 'Close position'} aria-label={line.closeLabel ?? 'Close position'} onPointerDown={(event) => event.stopPropagation()} onClick={() => { if (line.confirm) setIsConfirming(true); else line.onClose?.(); }}>×</button>}
          {isConfirming && line.confirm && (
            <span className="overlay-actions overlay-confirm" onPointerDown={(event) => event.stopPropagation()}>
              <em>{line.confirm.label}</em>
              <button type="button" onClick={() => { setIsConfirming(false); line.confirm?.onOk(); }}>OK</button>
              <button type="button" onClick={() => setIsConfirming(false)}>Cancel</button>
            </span>
          )}
          {edit?.isAuto && (
            <span className="overlay-actions" role="status">
              {edit.error ? <em>{edit.error}</em> : edit.isSending ? <span className="spinner" aria-label="Sending" /> : null}
            </span>
          )}
          {edit && !edit.isAuto && (
            <span className="overlay-actions" onPointerDown={(event) => event.stopPropagation()}>
              {edit.error ? <em>{edit.error}</em> : <button type="button" onClick={onApply}>Apply</button>}
              <button type="button" onClick={onDiscard}>Cancel</button>
            </span>
          )}
        </span>
        {line.onNudge && (
          <span className="overlay-nudges" onPointerDown={(event) => event.stopPropagation()}>
            <NudgeButton glyph="plus" label={`Increase ${line.label}`} title={`Step ${line.label} up by ${nudgeStep} — hold to keep stepping, Shift for ten steps`} onStep={nudge(1)} />
          </span>
        )}
      </span>
    </div>
  );
}

export interface LineGeometry {
  ys: Record<string, number | null>;
  left: number;
  width: number;
  height: number;
  // The x of the newest bar, so overlays can sit on it and follow a horizontal pan.
  lastX: number | null;
}

// Price-to-pixel mapping changes with every scroll, zoom and autoscale, which the chart does not
// announce, so the lines' positions are re-read each frame.
export function useLineGeometry(controller: MeridianChart | null, linesRef: RefObject<readonly OverlayLine[]>): LineGeometry {
  const [geometry, setGeometry] = useState<LineGeometry>({ ys: {}, left: 0, width: 0, height: 0, lastX: null });
  useEffect(() => {
    if (!controller) return;
    let frame = 0;
    let last = '';
    const update = () => {
      const box = controller.plotBox();
      const ys: Record<string, number | null> = {};
      for (const line of linesRef.current ?? []) ys[line.id] = controller.priceToY(line.price);
      const bars = controller.bars();
      const lastX = bars.length ? controller.timeToX(bars[bars.length - 1].time) : null;
      const key = JSON.stringify([ys, box, lastX]);
      if (key !== last) { last = key; setGeometry({ ys, left: box.left, width: box.width, height: box.height, lastX }); }
      frame = requestAnimationFrame(update);
    };
    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  }, [controller]);
  return geometry;
}

// The tick-rounded price under a pointer, read from the chart the overlay sits on.
export function priceAtPointer(controller: MeridianChart | null, clientY: number, element: HTMLElement, round: (price: number) => number): number | null {
  const bounds = element.closest('.chart-window')!.querySelector('.chart-canvas')!.getBoundingClientRect();
  const price = controller?.yToPrice(clientY - bounds.top);
  return price === null || price === undefined ? null : round(price);
}
