import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { type TradeResult } from '../../../shared/protocol';
import { clampVolume, formatVolume } from '../../lib/format';
import { isUnknownOutcome } from '../../lib/session';
import { showToolbox } from '../../lib/commands';
import { closeDialog } from '../../lib/workspace';
import { Glyph } from '../ui/Glyph';

interface PriceFieldProps {
  label: string;
  value: number;
  digits: number;
  onChange: (value: number) => void;
}

export function PriceField({ label, value, digits, onChange }: PriceFieldProps) {
  // One press walks the price by a whole unit of the instrument (1 for two-digit quotes like gold),
  // ten steps with Shift, and holding a button keeps it stepping.
  const step = 10 ** (2 - digits);
  const nudge = (direction: 1 | -1, isBig: boolean) => onChange(Math.max(0, Number((value + direction * (isBig ? step * 10 : step)).toFixed(digits))));
  return (
    <label className="field price-field">
      <span>{label}</span>
      <span className="price-row">
        <NudgeButton glyph="minus" label={`Decrease ${label}`} title={`Step ${label.toLowerCase()} down by ${step} — hold to keep stepping, Shift for ten steps`} onStep={(isBig) => nudge(-1, isBig)} />
        <input className="plain price-number" type="number" step={step} min={0} value={value || ''} placeholder="None" onChange={(event) => onChange(Number(event.target.value) || 0)} />
        <NudgeButton glyph="plus" label={`Increase ${label}`} title={`Step ${label.toLowerCase()} up by ${step} — hold to keep stepping, Shift for ten steps`} onStep={(isBig) => nudge(1, isBig)} />
      </span>
    </label>
  );
}

interface ResultViewProps {
  title: string;
  result: TradeResult | null;
  onBack: () => void;
}

// What a ticket shows after its button is pressed, in the place where the button was: the
// request going out, then the broker's answer in the broker's words. An answer that never came
// is reported as unknown, never as failed, and is never offered again.
export function ResultView({ title, result, onBack }: ResultViewProps) {
  const [startedAt] = useState(() => performance.now());
  const [, setTick] = useState(0);
  useEffect(() => {
    if (result) return;
    const timer = setInterval(() => setTick((tick) => tick + 1), 100);
    return () => clearInterval(timer);
  }, [result]);
  if (result) {
    const isUnknown = !result.isSuccess && isUnknownOutcome(result.comment);
    const words = result.retcode ? `${result.comment} (${result.retcode})` : result.comment;
    const heading = result.isSuccess ? title : isUnknown ? 'Order outcome is unknown' : 'The broker refused the order';
    const text = result.isSuccess
      ? `${words}${result.price ? ` at ${result.price}` : ''}.`
      : isUnknown
        ? `"${title}" was sent, and the connection dropped before the broker answered. It may or may not have gone through. Check Positions and History before sending it again. Tradexium will not send it again by itself.`
        : `${words}. Nothing was opened and nothing was changed on the account.`;
    const checkPositions = () => { showToolbox('trade'); closeDialog(); };
    return (
      <div className="result pop" role="alert">
        <h2><span className={`dot ${result.isSuccess ? 'is-good' : isUnknown ? 'is-wait' : 'is-bad'}`} aria-hidden />{heading}</h2>
        <p>{text}</p>
        <div className="code">{title}</div>
        <div className="acts">
          {!result.isSuccess && !isUnknown && <button type="button" className="pill tap" onClick={onBack}>Back to the ticket</button>}
          <button type="button" className="tap is-go" autoFocus onClick={result.isSuccess ? closeDialog : checkPositions}>{result.isSuccess ? 'Done' : 'Check positions'}</button>
        </div>
      </div>
    );
  }
  return (
    <div className="ticket-sending" role="status" aria-live="polite"><span className="busy" aria-hidden />Sending to the broker…<span>{((performance.now() - startedAt) / 1000).toFixed(1)} s</span></div>
  );
}

interface NudgeButtonProps {
  glyph: 'minus' | 'plus';
  label: string;
  title: string;
  onStep: (isBig: boolean) => void;
}

// A single plus or minus button that steps once on press and keeps stepping for as long as it is
// held, so a finger or mouse that rests on it walks the value instead of moving it one step.
export function NudgeButton({ glyph, label, title, onStep }: NudgeButtonProps) {
  const latest = useRef(onStep);
  latest.current = onStep;
  const timers = useRef<{ delay?: ReturnType<typeof setTimeout>; rate?: ReturnType<typeof setInterval> }>({});
  const stop = () => {
    if (timers.current.delay) clearTimeout(timers.current.delay);
    if (timers.current.rate) clearInterval(timers.current.rate);
    timers.current = {};
  };
  useEffect(() => stop, []);
  const begin = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    stop();
    const isBig = event.shiftKey;
    latest.current(isBig);
    timers.current.delay = setTimeout(() => {
      timers.current.rate = setInterval(() => latest.current(isBig), 90);
    }, 380);
  };
  return (
    <button type="button" className="nudge tap" aria-label={label} title={title}
      onPointerDown={begin} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
      onClick={(event) => { if (event.detail === 0) latest.current(false); }}>
      <Glyph name={glyph} size={12} isBold />
    </button>
  );
}

interface VolumeStepperProps {
  label: string;
  volume: number;
  step: number;
  minVolume: number;
  maxVolume: number;
  onChange: (volume: number) => void;
}

// The volume selector both tickets share: label on the left, minus and plus around the number,
// Shift for a whole lot, and holding either button keeps it stepping.
export function VolumeStepper({ label, volume, step, minVolume, maxVolume, onChange }: VolumeStepperProps) {
  const adjust = (direction: 1 | -1, isBig: boolean) => {
    const current = clampVolume(volume, minVolume, maxVolume, step);
    onChange(clampVolume(current + direction * (isBig ? 1 : step), minVolume, maxVolume, step));
  };
  return (
    <div className="nrow ticket-line volume-stepper" title={`${formatVolume(minVolume)} to ${formatVolume(maxVolume)}`}>
      <span>{label}</span>
      <NudgeButton glyph="minus" label={`Decrease ${label}`} title="Hold to keep stepping, Shift for 1 lot" onStep={(isBig) => adjust(-1, isBig)} />
      <input className="plain ticket-number" type="number" aria-label={`${label} in lots`} min={minVolume} max={maxVolume} step={step} value={volume} onChange={(event) => onChange(Number(event.target.value))} onBlur={() => onChange(clampVolume(volume, minVolume, maxVolume, step))} />
      <NudgeButton glyph="plus" label={`Increase ${label}`} title="Hold to keep stepping, Shift for 1 lot" onStep={(isBig) => adjust(1, isBig)} />
    </div>
  );
}

interface SideSegmentsProps {
  side: 'buy' | 'sell';
  onChange: (side: 'buy' | 'sell') => void;
}

// Buy or Sell, with the thumb filled in the direction's colour so the side is never in doubt.
export function SideSegments({ side, onChange }: SideSegmentsProps) {
  return (
    <div className={`segs ticket-side is-${side}`} role="radiogroup" aria-label="Side">
      <span className="thumb" style={{ left: side === 'buy' ? 2 : 'calc(2px + (100% - 4px) / 2)', width: 'calc((100% - 4px) / 2)' }} />
      <button type="button" role="radio" aria-checked={side === 'buy'} className={`seg tap${side === 'buy' ? ' is-on' : ''}`} onClick={() => onChange('buy')}>Buy</button>
      <button type="button" role="radio" aria-checked={side === 'sell'} className={`seg tap${side === 'sell' ? ' is-on' : ''}`} onClick={() => onChange('sell')}>Sell</button>
    </div>
  );
}