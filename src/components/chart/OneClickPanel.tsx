import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { clampVolume, formatPrice, formatVolume } from '../../lib/format';
import { log, session } from '../../lib/session';
import { playSound } from '../../lib/sounds';
import { useVenue } from '../../lib/trading-venue';
import { useStore } from '../../lib/store';
import { workspace } from '../../lib/workspace';

interface QuickTradePanelProps {
  bid: number | undefined;
  ask: number | undefined;
  digits: number;
  volumeMin: number;
  volumeMax: number;
  volumeStep: number;
  canTrade: boolean;
  onTrade: (side: 'buy' | 'sell', volume: number) => Promise<void>;
}

// Sell and buy at market with a volume between them, on the chart. The live One-Click panel and
// the backtest's panel are the same strip over different brokers.
export function QuickTradePanel({ bid, ask, digits, volumeMin, volumeMax, volumeStep, canTrade, onTrade }: QuickTradePanelProps) {
  // The volume starts from the saved default and stays there until the trader changes it, so
  // every strip and ticket opens on the last lot size chosen.
  const defaultVolume = useStore(workspace, (state) => state.defaultVolume);
  const [volume, setVolume] = useState(() => clampVolume(defaultVolume, volumeMin, volumeMax, volumeStep));
  const [pendingSide, setPendingSide] = useState<'buy' | 'sell' | null>(null);
  const isQuoted = bid !== undefined && ask !== undefined;

  const changeVolume = (value: number) => { setVolume(value); workspace.set({ defaultVolume: clampVolume(value, volumeMin, volumeMax, volumeStep) }); };

  const trade = async (side: 'buy' | 'sell') => {
    playSound('click');
    setPendingSide(side);
    try {
      await onTrade(side, volume);
    } finally {
      setPendingSide(null);
    }
  };

  const adjust = (delta: number) => changeVolume(clampVolume(volume + delta, volumeMin, volumeMax, volumeStep));
  // The - and + buttons step once on press and keep stepping while held, so a finger or mouse
  // that rests on one walks the volume instead of moving it a single step. Shift jumps one lot.
  const latestStep = useRef((_direction: 1 | -1, _isBig: boolean) => {});
  latestStep.current = (direction, isBig) => adjust(direction * (isBig ? 1 : volumeStep));
  const timers = useRef<{ delay?: ReturnType<typeof setTimeout>; rate?: ReturnType<typeof setInterval> }>({});
  const stopStep = () => {
    if (timers.current.delay) clearTimeout(timers.current.delay);
    if (timers.current.rate) clearInterval(timers.current.rate);
    timers.current = {};
  };
  useEffect(() => stopStep, []);
  const beginStep = (direction: 1 | -1) => (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    stopStep();
    const isBig = event.shiftKey;
    latestStep.current(direction, isBig);
    timers.current.delay = setTimeout(() => {
      timers.current.rate = setInterval(() => latestStep.current(direction, isBig), 90);
    }, 380);
  };

  return (
    <div className="one-click" onMouseDown={(event) => event.stopPropagation()}>
      <button className="one-click-side is-sell" disabled={!canTrade || !!pendingSide || !isQuoted} aria-busy={pendingSide === 'sell'} onClick={() => trade('sell')}>
        <span>{pendingSide === 'sell' && <span className="spinner" aria-hidden />}SELL</span>
        <strong>{formatPrice(bid, digits)}</strong>
      </button>
      <div className="one-click-volume">
        <button type="button" aria-label="Decrease volume" onPointerDown={beginStep(-1)} onPointerUp={stopStep} onPointerLeave={stopStep} onPointerCancel={stopStep} onBlur={stopStep} onClick={(event) => { if (event.detail === 0) latestStep.current(-1, event.shiftKey); }}>-</button>
        <input
          value={volume}
          type="number"
          step={volumeStep}
          aria-label="Volume"
          onChange={(event) => changeVolume(Number(event.target.value) || volumeMin)}
          onBlur={() => changeVolume(clampVolume(volume, volumeMin, volumeMax, volumeStep))}
        />
        <button type="button" aria-label="Increase volume" onPointerDown={beginStep(1)} onPointerUp={stopStep} onPointerLeave={stopStep} onPointerCancel={stopStep} onBlur={stopStep} onClick={(event) => { if (event.detail === 0) latestStep.current(1, event.shiftKey); }}>+</button>
      </div>
      <button className="one-click-side is-buy" disabled={!canTrade || !!pendingSide || !isQuoted} aria-busy={pendingSide === 'buy'} onClick={() => trade('buy')}>
        <span>{pendingSide === 'buy' && <span className="spinner" aria-hidden />}BUY</span>
        <strong>{formatPrice(ask, digits)}</strong>
      </button>
    </div>
  );
}

interface OneClickPanelProps {
  symbol: string;
  digits: number;
  // The chart takes part in the running backtest, so the panel trades its simulated account.
  isBacktesting: boolean;
}

export function OneClickPanel({ symbol, digits, isBacktesting }: OneClickPanelProps) {
  const venue = useVenue(isBacktesting, symbol);
  const tick = venue.quotes[symbol];
  const spec = useStore(session, (state) => state.symbols[symbol]);

  const trade = async (side: 'buy' | 'sell', volume: number) => {
    const result = await venue.sendOrder({ action: 'deal', symbol, type: side, volume });
    if (!result.isSuccess) {
      log(`one click ${side} ${formatVolume(volume)} ${symbol} failed: ${result.comment}`, 'Trades');
    }
  };

  return <QuickTradePanel bid={tick?.bid} ask={tick?.ask} digits={digits} volumeMin={spec?.volumeMin && spec.volumeMin > 0 ? spec.volumeMin : 0.01} volumeMax={spec?.volumeMax && spec.volumeMax > 0 ? spec.volumeMax : 100} volumeStep={spec?.volumeStep && spec.volumeStep > 0 ? spec.volumeStep : 0.01} canTrade={venue.canTrade} onTrade={trade} />;
}
