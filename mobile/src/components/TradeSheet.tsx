import { useState } from 'react';
import { formatMoneyIn, formatPrice, formatVolume } from '../../../src/lib/format';
import { orderTypes, type OrderTypeKey } from '../../../shared/protocol';
import { useStore } from '../../../src/lib/store';
import { mt5, type Mt5State } from '../host/mt5';
import { prefs } from '../prefs';
import { SignInPanel } from './SignInPanel';
import { Sheet } from './Sheet';
import { TradeLists } from './TradeLists';
import { Icon } from './Icon';

const selectState = (state: Mt5State) => state;
const selectSymbol = (state: { symbol: string }) => state.symbol;

const modeLabel = (mode: string) => mode === 'real' ? 'Live' : mode === 'contest' ? 'Contest' : 'Demo';

// The account's own summary: who is signed in, what the account holds and how the link is doing.
function AccountHeader({ state }: { state: Mt5State }) {
  const account = state.account!;
  return (
    <div className="card account-card">
      <div className="account-status">
        <Icon name="person" />
        <span className="grow">
          <b>{account.company} · #{account.login}</b>
          <small>{account.server} · {account.name}</small>
        </span>
        <span className="tag">{modeLabel(account.tradeMode)}</span>
        <span className={state.link.state === 'open' ? 'status-dot is-on' : 'status-dot'} title={state.link.state} />
      </div>
      <div className="account-stats">
        <div><small>Balance</small><b className="num">{formatMoneyIn(account.balance, account.currency)}</b></div>
        <div><small>Equity</small><b className="num">{formatMoneyIn(account.equity, account.currency)}</b></div>
        <div><small>Free margin</small><b className="num">{formatMoneyIn(account.marginFree, account.currency)}</b></div>
        <div><small>Margin level</small><b className="num">{account.marginLevel ? account.marginLevel.toFixed(1) : '–'}</b></div>
        <div><small>Leverage</small><b className="num">1:{account.leverage || '–'}</b></div>
        <div><small>Open P/L</small><b className={`num ${account.profit >= 0 ? 'is-up' : 'is-down'}`}>{formatMoneyIn(account.profit, account.currency)}</b></div>
      </div>
      <button className="secondary-button tap" onClick={() => mt5.disconnect()}><Icon name="close" size={16} /> Sign out</button>
    </div>
  );
}

// One-click and full orders on the chart's symbol: a volume, the two market buttons, and a form
// for the pending types with their own price, stops and expiry.
function QuickTrade({ symbol }: { symbol: string }) {
  const tick = useStore(mt5.ticks, (state) => state.ticks[symbol]);
  const spec = useStore(mt5.symbols, (state) => state.symbols.find((item) => item.name === symbol));
  const [volume, setVolume] = useState<string>('');
  const [type, setType] = useState<OrderTypeKey>('buy');
  const [price, setPrice] = useState('');
  const [sl, setSl] = useState('');
  const [tp, setTp] = useState('');
  const [expiration, setExpiration] = useState('');
  const [comment, setComment] = useState('');
  const [isDetailed, setIsDetailed] = useState(false);
  const [notice, setNotice] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  const digits = spec?.digits ?? 5;
  const step = spec?.volumeStep && spec.volumeStep > 0 ? spec.volumeStep : 0.01;
  const wanted = Number(volume) || spec?.volumeMin || 0.01;
  const clamp = (value: number) => Math.max(spec?.volumeMin ?? 0.01, Math.min(spec?.volumeMax ?? 100, Math.round(value / step) * step));
  const isPending = !!orderTypes.find((option) => option.key === type)?.isPending;

  const send = async (extra: { price?: number; sl?: number; tp?: number }) => {
    setIsBusy(true);
    setNotice('');
    const request = {
      action: 'deal' as const, type, symbol, volume: clamp(wanted),
      ...(isPending ? { price: extra.price ?? ((orderTypes.find((option) => option.key === type)?.isBuy ? ask : bid) || clamp(wanted) * 1.0005) } : {}),
      ...(extra.sl ? { sl: extra.sl } : {}), ...(extra.tp ? { tp: extra.tp } : {}),
      ...(isPending && expiration ? { expiration: Math.floor(Date.now() / 1000) + Number(expiration) * 86400 } : {}),
      ...(comment.trim() ? { comment: comment.trim() } : {}),
    };
    const result = await mt5.order(request);
    setNotice(result.isSuccess ? `${orderTypes.find((option) => option.key === type)?.label} ${formatVolume(clamp(wanted))} sent: ${result.comment || 'done'}` : `Order failed: ${result.comment}`);
    setIsBusy(false);
  };

  const bid = tick?.bid ?? 0;
  const ask = tick?.ask ?? 0;

  return (
    <div className="card account-card quick-trade">
      <div className="quote-pair">
        <div><small>Bid</small><b className="num is-down">{bid ? formatPrice(bid, digits) : '–'}</b></div>
        <div><small>Ask</small><b className="num is-up">{ask ? formatPrice(ask, digits) : '–'}</b></div>
        <div className="volume-pick">
          <small>Volume</small>
          <div className="volume-stepper">
            <button className="tap" aria-label="Less volume" onClick={() => setVolume(String(clamp(wanted - step)))}>−</button>
            <b className="num">{formatVolume(clamp(wanted))}</b>
            <button className="tap" aria-label="More volume" onClick={() => setVolume(String(clamp(wanted + step)))}>+</button>
          </div>
        </div>
      </div>
      <div className="account-actions">
        <button className="danger-button tap" disabled={isBusy} onClick={() => void send({ sl: Number(sl) || undefined, tp: Number(tp) || undefined })}>
          <Icon name="trend" size={16} /> Sell @ {bid ? formatPrice(bid, digits) : 'bid'}
        </button>
        <button className="btn is-primary tap" disabled={isBusy} onClick={() => void send({ sl: Number(sl) || undefined, tp: Number(tp) || undefined })}>
          <Icon name="trend" size={16} /> Buy @ {ask ? formatPrice(ask, digits) : 'ask'}
        </button>
      </div>
      <button className="text-button tap" onClick={() => setIsDetailed(!isDetailed)}>{isDetailed ? 'Hide order options' : 'More order options'}</button>
      {isDetailed && (
        <div className="account-form">
          <label className="field-label">Order type
            <select className="note-field" value={type} onChange={(event) => setType(event.target.value as OrderTypeKey)}>
              {orderTypes.map((option) => <option key={option.key} value={option.key}>{option.label}</option>)}
            </select>
          </label>
          {isPending && (
            <label className="field-label">Price
              <input className="note-field num" type="number" inputMode="decimal" step="0.00001" placeholder={formatPrice(ask, digits)} value={price} onChange={(event) => setPrice(event.target.value)} />
            </label>
          )}
          <label className="field-label">Stop loss
            <input className="note-field num" type="number" inputMode="decimal" step="0.00001" value={sl} onChange={(event) => setSl(event.target.value)} />
          </label>
          <label className="field-label">Take profit
            <input className="note-field num" type="number" inputMode="decimal" step="0.00001" value={tp} onChange={(event) => setTp(event.target.value)} />
          </label>
          {isPending && (
            <label className="field-label">Valid for (days)
              <input className="note-field num" type="number" inputMode="numeric" value={expiration} onChange={(event) => setExpiration(event.target.value)} />
            </label>
          )}
          <label className="field-label">Comment (optional)
            <input className="note-field" value={comment} onChange={(event) => setComment(event.target.value)} />
          </label>
          <button className="btn is-primary tap" disabled={isBusy} onClick={() => void send({ price: Number(price) || undefined })}>Send {orderTypes.find((option) => option.key === type)?.label} order</button>
        </div>
      )}
      {notice && <p className="notice is-quiet">{notice}</p>}
    </div>
  );
}

// The Trade dock tool: sign-in when no account is live, the account's own trading desk once one is.
export function TradeSheet({ onClose }: { onClose: () => void }) {
  const state = useStore(mt5.state, selectState);
  const symbol = useStore(prefs, selectSymbol);
  const account = state.account;

  return (
    <Sheet title="Trade" isTall onClose={onClose}>
      {state.phase === 'ready' && account ? (
        <>
          <AccountHeader state={state} />
          <QuickTrade symbol={symbol} />
          <TradeLists />
        </>
      ) : state.phase === 'connecting' ? (
        <div className="card account-card">
          <div className="account-status">
            <Icon name="clock" />
            <span className="grow"><b>Connecting…</b><small>{state.link.url || 'your broker'}</small></span>
            <span className="status-dot" />
          </div>
        </div>
      ) : (
        <>
          {state.phase === 'error' && state.error && <p className="account-error">{state.error}</p>}
          <SignInPanel />
        </>
      )}
    </Sheet>
  );
}
