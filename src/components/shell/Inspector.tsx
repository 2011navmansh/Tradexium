import { useState } from 'react';
import { newOrder, showInspector, showToolbox, toggleOneClick, togglePanel } from '../../lib/commands';
import { useTradingOff } from '../../lib/trading-off';
import { useVenue } from '../../lib/trading-venue';
import { sentence } from '../accounts/SignInFoot';
import { Glyph } from '../ui/Glyph';
import { hintProps } from '../ui/Hint';
import { log, session } from '../../lib/session';
import { useStore } from '../../lib/store';
import { activeChart, inspectorTabs, openDialog, tradeLists, workspace } from '../../lib/workspace';
import { canTradeSymbol } from '../../../shared/feeds';
import { formatMoneyIn, formatPrice, formatVolume, roundToStep } from '../../lib/format';
import { VolumeStepper } from '../dialogs/TicketParts';
import { DepthOfMarket } from '../DepthOfMarket';
import { ExposureTab, HistoryTab, JournalTab, OrdersList, PositionsList, TradeTools } from '../Toolbox';
import { TradeAssistant } from '../TradeAssistant';
import { Segments } from '../ui/Segments';

// What the trading panel shows when there is no signed-in account behind it. Balance, positions
// and orders are never shown from memory.
function AccountCover() {
  const signIn = useStore(session, (state) => state.signIn);
  const isBusy = signIn?.state === 'signing-in';
  const isFailed = signIn?.state === 'failed';
  const login = () => openDialog({ kind: 'login', ...(signIn?.id ? { profileId: signIn.id } : {}) });
  return (
    <div className="cover" role="status">
      {isBusy && <span className="busy is-lg" aria-hidden />}
      <h2>{isBusy ? 'Signing in…' : isFailed ? 'Sign-in failed' : 'Not logged in'}</h2>
      <p>{isBusy ? 'Positions and orders appear when the broker answers.' : isFailed ? `${sentence(signIn.error ?? 'The broker refused the sign-in')}${signIn.id ? '' : ' Nothing was saved.'}` : 'Log in to see your balance, positions and orders, and to trade. Charts and lists stay as you left them.'}</p>
      {!isBusy && <button type="button" className="is-go tap" onClick={login}>{isFailed ? 'Try again' : 'Log in'}</button>}
    </div>
  );
}

// Equity first, because it is the number that says how the account stands right now.
function AccountSummary() {
  const account = useStore(session, (state) => state.account);
  if (!account) return null;
  const floating = account.equity - account.balance;
  const isMarginKnown = Number.isFinite(account.margin);
  const used = isMarginKnown && account.equity > 0 ? Math.min(100, account.margin / account.equity * 100) : 0;
  // MT5 web sign-ins send no margin, and the account carries NaN for it rather than a made-up 0.
  const money = (value: number) => Number.isFinite(value) ? formatMoneyIn(value, account.currency) : '-';
  return (
    <div className="summary">
      <div className="summary-cap"><span>Equity</span><span>{account.currency}</span></div>
      <div className="summary-equity">{money(account.equity)}</div>
      <div className={`summary-float ${floating > 0 ? 'is-profit' : floating < 0 ? 'is-loss' : ''}`}>{floating > 0 ? '+' : ''}{money(floating)} <span>open P/L</span></div>
      <div className="summary-margin" title={isMarginKnown ? undefined : 'This connection does not report margin.'}><span>Margin used {isMarginKnown ? `${used.toFixed(1)}%` : '-'}</span><span>Level {account.marginLevel > 0 ? `${account.marginLevel.toFixed(0)}%` : '-'}</span></div>
      <div className="summary-bar" role="progressbar" aria-label="Margin used" aria-valuenow={Math.round(used)} aria-valuemin={0} aria-valuemax={100}><div style={{ width: `${used}%` }} /></div>
      <dl className="summary-stats">
        <div><dt>Balance</dt><dd>{money(account.balance)}</dd></div>
        <div><dt>Margin</dt><dd>{money(account.margin)}</dd></div>
        <div><dt>Free</dt><dd>{money(account.marginFree)}</dd></div>
      </dl>
    </div>
  );
}

function TradesView() {
  const list = useStore(workspace, (state) => state.toolboxTab === 'journal' ? 'trade' : state.toolboxTab);
  const positions = useStore(session, (state) => state.positions.length);
  const orders = useStore(session, (state) => state.orders.length);
  const counts: Partial<Record<typeof list, number>> = { trade: positions, orders };
  return (
    <div className="insp-view">
      <AccountSummary />
      <div className="insp-lists">
        <Segments label="Trades" value={list} height={30} isFitted options={tradeLists.map((item) => ({ key: item.key, label: item.label, count: counts[item.key] }))} onChange={showToolbox} />
        <TradeTools list={list} />
      </div>
      {list === 'trade' && <PositionsList />}
      {list === 'orders' && <OrdersList />}
      {list === 'history' && <HistoryTab />}
      {list === 'exposure' && <ExposureTab />}
    </div>
  );
}

interface QuickTicketProps {
  symbol: string;
  isOff: boolean;
}

// Sell and Buy at market with the volume between them. It is only on screen while One-click is
// on, which the person agreed to once.
function QuickTicket({ symbol, isOff }: QuickTicketProps) {
  const venue = useVenue(false, symbol);
  const tick = venue.quotes[symbol];
  const spec = useStore(session, (state) => state.symbols[symbol]);
  const digits = spec?.digits ?? 5;
  const step = spec?.volumeStep && spec.volumeStep > 0 ? spec.volumeStep : 0.01;
  const minVolume = spec?.volumeMin && spec.volumeMin > 0 ? spec.volumeMin : 0.01;
  const maxVolume = spec?.volumeMax && spec.volumeMax > 0 ? spec.volumeMax : 100;
  // The volume starts from the saved default and stays there until the trader changes it, so
  // every strip and ticket opens on the last lot size chosen.
  const defaultVolume = useStore(workspace, (state) => state.defaultVolume);
  const [volume, setVolume] = useState(() => roundToStep(Math.min(maxVolume, Math.max(minVolume, defaultVolume)), step));
  const [pendingSide, setPendingSide] = useState<'buy' | 'sell' | null>(null);
  const changeVolume = (value: number) => { setVolume(value); workspace.set({ defaultVolume: value }); };
  const isBlocked = isOff || !venue.canTrade || !!pendingSide || !tick;
  const trade = async (side: 'buy' | 'sell') => {
    setPendingSide(side);
    try {
      const result = await venue.sendOrder({ action: 'deal', symbol, type: side, volume });
      if (!result.isSuccess) log(`one click ${side} ${formatVolume(volume)} ${symbol} failed: ${result.comment}`, 'Trades');
    } finally {
      setPendingSide(null);
    }
  };
  return (
    <div className="quick-ticket">
      <button type="button" className="tap quick-side is-sell" disabled={isBlocked} aria-busy={pendingSide === 'sell'} onClick={() => void trade('sell')}>
        <span>SELL</span>
        <strong>{tick ? formatPrice(tick.bid, digits) : '-'}</strong>
      </button>
      <VolumeStepper label={spec?.volumeStep && spec.contractSize === 1 ? 'Size' : 'Lots'} volume={volume} step={step} minVolume={minVolume} maxVolume={maxVolume} onChange={changeVolume} />
      <button type="button" className="tap quick-side is-buy" disabled={isBlocked} aria-busy={pendingSide === 'buy'} onClick={() => void trade('buy')}>
        <span>BUY</span>
        <strong>{tick ? formatPrice(tick.ask, digits) : '-'}</strong>
      </button>
    </div>
  );
}

// One-click and the full ticket, always in the same place under the lists.
function TicketStrip() {
  const chartId = useStore(workspace, (state) => activeChart(state)?.id);
  const symbol = useStore(workspace, (state) => activeChart(state)?.symbol);
  const isOneClickEnabled = useStore(workspace, (state) => state.isOneClickEnabled);
  const reason = useTradingOff({ symbol, chartId });
  const isOpen = isOneClickEnabled && !!symbol;
  return (
    <div className="ticket-strip">
      <div className="fold" style={{ gridTemplateRows: isOpen ? '1fr' : '0fr' }}>
        <div className="fold-in" style={{ visibility: isOpen ? 'visible' : 'hidden' }}>
          {isOpen && <QuickTicket symbol={symbol} isOff={!!reason} />}
        </div>
      </div>
      {reason && <p className="ticket-off" role="status">{reason}</p>}
      <div className="ticket-row">
        <button type="button" role="switch" aria-checked={isOneClickEnabled} className="tap ticket-one-click" title="Buy and sell at once, without a ticket. Turning it on asks once." onClick={() => void toggleOneClick()}>
          <Glyph name="bolt" />One-click<span className="sw"><i /></span>
        </button>
        <button type="button" className="tap ticket-new" aria-disabled={!!reason || undefined} title={reason ?? 'Open the order ticket for the active chart'} onClick={() => { if (!reason) newOrder(); }}>
          New Order<span>F9</span>
        </button>
      </div>
    </div>
  );
}

// The trading panel: positions and orders, depth, the Trade Assistant and the application log.
export function Inspector() {
  const tab = useStore(workspace, (state) => state.inspectorTab);
  const depthSymbol = useStore(workspace, (state) => state.depthSymbol ?? activeChart(state)?.symbol ?? null);
  const hasAccount = useStore(session, (state) => !!state.account);
  const needsAccount = tab !== 'log';
  return (
    <aside className="glass insp mv" aria-label="Trading panel">
      <div className="insp-head">
        <Segments label="Trading panel" value={tab} height={32} options={inspectorTabs} onChange={(key) => showInspector(key)} />
        <button type="button" className="tbtn tap fill-button insp-hide" aria-label="Hide trading panel" onClick={() => togglePanel('isToolboxShown')} {...hintProps({ title: 'Hide trading panel', shortcut: 'Ctrl+T', description: 'Tucks the trading panel away; hold and drag left from the window edge to bring it back.' })}>
          <Glyph name="chevronRight" size={16} />
        </button>
      </div>
      <div className="insp-body">
        {!hasAccount && needsAccount && <AccountCover />}
        {tab === 'trades' && <TradesView />}
        {tab === 'depth' && (depthSymbol && canTradeSymbol(depthSymbol) ? <DepthOfMarket symbol={depthSymbol} /> : <p className="empty is-centred">Depth of Market needs a chart of an instrument your account trades.</p>)}
        {tab === 'assist' && <TradeAssistant />}
        {tab === 'log' && <JournalTab />}
      </div>
      {tab !== 'log' && <TicketStrip />}
    </aside>
  );
}
