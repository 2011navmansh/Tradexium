import { useState } from 'react';
import { formatMoney, formatPrice, formatVolume } from '../../../src/lib/format';
import { orderType, type History, type Order, type Position } from '../../../shared/protocol';
import { useStore } from '../../../src/lib/store';
import { mt5, type Mt5State } from '../host/mt5';
import { Icon } from './Icon';

type Tab = 'positions' | 'orders' | 'history';

const selectState = (state: Mt5State) => state;

const DAY_MS = 86_400_000;
const dateOf = (time: number) => new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(time * 1000);
const money = (value: number) => `${value > 0 ? '+' : ''}${formatMoney(value)}`;
const toneOf = (value: number) => value >= 0 ? 'is-up' : 'is-down';

interface EditForm {
  readonly price: string;
  readonly sl: string;
  readonly tp: string;
}

// Positions, pending orders and history of the signed-in account, each row with its own actions:
// close, modify and delete send the same terminal requests the desktop's trading panels send.
export function TradeLists() {
  const { positions, orders } = useStore(mt5.state, selectState);
  const [tab, setTab] = useState<Tab>('positions');
  const [editing, setEditing] = useState<{ ticket: number; kind: Tab } | null>(null);
  const [form, setForm] = useState<EditForm>({ price: '', sl: '', tp: '' });
  const [notice, setNotice] = useState('');
  const [isClosingAll, setIsClosingAll] = useState(false);
  const [history, setHistory] = useState<History | null>(null);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);

  const digitsOf = (symbol: string) => mt5.symbolSpec(symbol)?.digits ?? 5;

  const send = async (request: Parameters<typeof mt5.order>[0], what: string) => {
    const result = await mt5.order(request);
    setNotice(result.isSuccess ? `${what}: ${result.comment || 'done'}` : `${what} failed: ${result.comment}`);
  };

  const openEdit = (ticket: number, kind: Tab, price: number, sl: number, tp: number) => {
    setEditing({ ticket, kind });
    setForm({ price: price ? String(price) : '', sl: sl ? String(sl) : '', tp: tp ? String(tp) : '' });
  };

  const applyEdit = (item: Order | Position) => {
    if (!editing) return;
    const price = Number(form.price) || undefined;
    const sl = Number(form.sl) || undefined;
    const tp = Number(form.tp) || undefined;
    if ('side' in item) {
      void send({ action: 'sltp', symbol: item.symbol, position: item.ticket, ...(sl === undefined ? {} : { sl }), ...(tp === undefined ? {} : { tp }) }, `Modify #${item.ticket}`);
    } else {
      void send({ action: 'modify', order: item.ticket, symbol: item.symbol, ...(price === undefined ? {} : { price }), ...(sl === undefined ? {} : { sl }), ...(tp === undefined ? {} : { tp }), volume: item.volume }, `Modify #${item.ticket}`);
    }
    setEditing(null);
  };

  const loadHistory = () => {
    if (history || isLoadingHistory) return;
    setIsLoadingHistory(true);
    mt5.history(Date.now() - 30 * DAY_MS, Date.now()).then(setHistory).catch(() => setNotice('History could not be loaded.')).finally(() => setIsLoadingHistory(false));
  };

  const pickTab = (next: Tab) => {
    setTab(next);
    if (next === 'history') loadHistory();
  };

  const closeAll = () => {
    setIsClosingAll(false);
    void (async () => {
      for (const position of positions) await send({ action: 'closeBy', position: position.ticket, positionBy: position.volume }, `Close #${position.ticket}`);
    })();
  };

  return (
    <div className="trade-lists">
      <div className="chips" role="tablist" aria-label="Account activity">
        {(['positions', 'orders', 'history'] as const).map((key) => (
          <button key={key} role="tab" aria-selected={tab === key} className={tab === key ? 'chip tap is-on' : 'chip tap'} onClick={() => pickTab(key)}>
            {key === 'positions' ? `Positions ${positions.length || ''}` : key === 'orders' ? `Orders ${orders.length || ''}` : 'History'}
          </button>
        ))}
      </div>
      {notice && <p className="notice is-quiet">{notice}</p>}

      {tab === 'positions' && (
        <>
          {positions.length > 0 && (
            <button className="secondary-button tap" onClick={() => setIsClosingAll(true)}><Icon name="close" size={16} /> Close all positions</button>
          )}
          {isClosingAll && (
            <div className="account-confirm card">
              <p>Close all {positions.length} positions at market? The result at current prices is {money(positions.reduce((sum, position) => sum + position.profit + position.swap, 0))}.</p>
              <div className="account-actions">
                <button className="secondary-button tap" onClick={() => setIsClosingAll(false)}>Keep them</button>
                <button className="btn is-primary tap" onClick={closeAll}>Close {positions.length}</button>
              </div>
            </div>
          )}
          <ul className="list card">
            {positions.length === 0 && <li><div className="list-row"><span className="grow">No open positions. One-click Buy and Sell above opens them.</span></div></li>}
            {positions.map((position) => (
              <li key={position.ticket}>
                <button className="list-row tap" onClick={() => openEdit(position.ticket, 'positions', position.priceCurrent || position.priceOpen, position.sl, position.tp)}>
                  <span className="grow">
                    <b>{position.symbol} <span className={position.side === 'buy' ? 'is-up' : 'is-down'}>{position.side === 'buy' ? 'Buy' : 'Sell'}</span> {formatVolume(position.volume)}</b>
                    <small className="num">{formatPrice(position.priceOpen, digitsOf(position.symbol))} → {formatPrice(position.priceCurrent, digitsOf(position.symbol))} · SL {position.sl ? formatPrice(position.sl, digitsOf(position.symbol)) : '–'} · TP {position.tp ? formatPrice(position.tp, digitsOf(position.symbol)) : '–'}</small>
                  </span>
                  <span className={`num ${toneOf(position.profit + position.swap)}`}>{money(position.profit + position.swap)}</span>
                </button>
                {editing?.ticket === position.ticket && editing.kind === 'positions' && (
                  <div className="account-confirm">
                    <label className="field-label">Stop loss<input className="note-field num" type="number" inputMode="decimal" value={form.sl} onChange={(event) => setForm({ ...form, sl: event.target.value })} /></label>
                    <label className="field-label">Take profit<input className="note-field num" type="number" inputMode="decimal" value={form.tp} onChange={(event) => setForm({ ...form, tp: event.target.value })} /></label>
                    <div className="account-actions">
                      <button className="secondary-button tap" onClick={() => setEditing(null)}>Cancel</button>
                      <button className="btn is-primary tap" onClick={() => applyEdit(position)}>Save SL/TP</button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      {tab === 'orders' && (
        <ul className="list card">
          {orders.length === 0 && <li><div className="list-row"><span className="grow">No pending orders. The Trade form places limit and stop orders.</span></div></li>}
          {orders.map((order) => (
            <li key={order.ticket}>
              <button className="list-row tap" onClick={() => openEdit(order.ticket, 'orders', order.priceOpen, order.sl, order.tp)}>
                <span className="grow">
                  <b>{order.symbol} {orderType(order.type)?.label ?? order.type} {formatVolume(order.volume)}</b>
                  <small className="num">@ {formatPrice(order.priceOpen, digitsOf(order.symbol))} · SL {order.sl ? formatPrice(order.sl, digitsOf(order.symbol)) : '–'} · TP {order.tp ? formatPrice(order.tp, digitsOf(order.symbol)) : '–'}</small>
                </span>
                <span className="account-actions">
                  <button className="secondary-button tap" aria-label={`Delete order ${order.ticket}`} onClick={() => void send({ action: 'remove', order: order.ticket }, `Delete #${order.ticket}`)}><Icon name="trash" size={15} /></button>
                </span>
              </button>
              {editing?.ticket === order.ticket && editing.kind === 'orders' && (
                <div className="account-confirm">
                  <label className="field-label">Price<input className="note-field num" type="number" inputMode="decimal" value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} /></label>
                  <label className="field-label">Stop loss<input className="note-field num" type="number" inputMode="decimal" value={form.sl} onChange={(event) => setForm({ ...form, sl: event.target.value })} /></label>
                  <label className="field-label">Take profit<input className="note-field num" type="number" inputMode="decimal" value={form.tp} onChange={(event) => setForm({ ...form, tp: event.target.value })} /></label>
                  <div className="account-actions">
                    <button className="secondary-button tap" onClick={() => setEditing(null)}>Cancel</button>
                    <button className="btn is-primary tap" onClick={() => applyEdit(order)}>Save</button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {tab === 'history' && (
        <ul className="list card">
          {isLoadingHistory && <li><div className="list-row"><span className="grow">Loading the last 30 days…</span></div></li>}
          {!isLoadingHistory && !history && <li><div className="list-row"><span className="grow">History could not be loaded.</span></div></li>}
          {history?.deals.slice().reverse().map((deal) => (
            <li key={`${deal.ticket}${deal.time}`}>
              <div className="list-row">
                <span className="grow">
                  <b>{deal.symbol} {deal.entry} {formatVolume(deal.volume)} @ {formatPrice(deal.price, digitsOf(deal.symbol))}</b>
                  <small className="num">{dateOf(deal.time)} · {deal.type}{deal.comment ? ` · ${deal.comment}` : ''}</small>
                </span>
                <span className={`num ${toneOf(deal.profit)}`}>{money(deal.profit)}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
