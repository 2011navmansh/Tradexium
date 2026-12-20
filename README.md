<p align="center">
  <img src="https://i.imageupload.app/b11733d9b5576f7dcc53.png" width="340" alt="Tradexium">
</p>

<p align="center">
  <strong>The open trading terminal.</strong><br>
  Your MetaTrader 5, cTrader, Bybit and Binance accounts in one native Windows desktop app.<br>
  Open source, on Windows and Android. No Wine, no VM.
</p>

<p align="center">
  <a href="https://github.com/cyenite/Tradexium/actions/workflows/ci.yml"><img src="https://github.com/cyenite/Tradexium/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/cyenite/Tradexium/releases"><img src="https://img.shields.io/github/v/release/cyenite/Tradexium?label=download&color=0A84FF" alt="Latest release"></a>
  <img src="https://img.shields.io/badge/platforms-Windows%20%7C%20Android-0A84FF" alt="Platforms: Windows, Android">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-30D158.svg" alt="License: AGPL-3.0"></a>
  <a href="https://buymeacoffee.com/cyenite"><img src="https://img.shields.io/badge/buy%20me%20a%20coffee-FFDD00?logo=buymeacoffee&logoColor=000000" alt="Buy me a coffee"></a>
</p>

<p align="center">
  <a href="https://cyenite.github.io/Tradexium/">Website</a> ·
  <a href="#a-quick-tour">Tour</a> ·
  <a href="#supported-brokers">Brokers</a> ·
  <a href="#in-a-browser-and-on-your-phone">Web and phone</a> ·
  <a href="#everything-in-the-box">Features</a> ·
  <a href="#how-tradexium-is-built">How it's built</a> ·
  <a href="#get-it-running">Install</a> ·
  <a href="https://cyenite.github.io/Tradexium/docs/">Docs</a> ·
  <a href="#contributing">Contribute</a>
</p>

<p align="center">
  <strong>Created and maintained by <a href="#author">Navmansh Sen</a>.</strong>
</p>

![Tradexium's trading workspace on an XM Global demo account: a BTCUSD M5 candlestick chart in the Meridian chart engine, with the watchlist on the right, the drawing toolbar on the left, timeframes and indicators above, and the Trade, Analysis and Backtest switch at the top right](https://i.imageupload.app/955a3a22aab28efb64b3.png)

<sub>The trading workspace on a demo account: BTCUSD M5 in Meridian, the watchlist on the right, drawing tools on the left, and Trade / Analysis / Backtest at the top right. Every screenshot below is from the running app.</sub>

Tradexium connects straight to your broker or exchange and gives you the desktop workflow you already
know: watchlists, charts, a trading panel, one-click trading. Then it keeps going. The tools traders
usually buy as Expert Advisors, VPS add-ons or monthly subscriptions come built in, and the charts
start working before you even log in.

<table>
  <tr>
    <td width="50%" valign="top"><strong>Charts that feel like TradingView</strong><br>Drawn by Meridian, Tradexium's own canvas chart engine: 86 studies, 82 drawing tools, Pine Script indicators, layouts of up to 16 synced charts, bar replay, and drawings kept in step with your TradingView account.</td>
    <td width="50%" valign="top"><strong>Orders sized by risk</strong><br>Say "1% of balance, stop under that low" and Tradexium works out the volume, commission included, and splits it across up to five targets.</td>
  </tr>
  <tr>
    <td valign="top"><strong>Four kinds of account, one terminal</strong><br>MetaTrader 5 and cTrader brokers and prop firms, and Bybit and Binance perpetuals, with leverage suggested from your stop and liquidation checked before crypto orders.</td>
    <td valign="top"><strong>A trade copier</strong><br>One master to any number of followers, across brokers and platforms, with six sizing modes and an audit export.</td>
  </tr>
  <tr>
    <td valign="top"><strong>Prop firm guards</strong><br>Daily loss, max drawdown, request caps and news blackouts, enforced on every order from every source.</td>
    <td valign="top"><strong>A webhook signal API</strong><br>TradingView alerts and bots in, risk-sized orders out, with secrets, rate limits and a dry-run mode.</td>
  </tr>
  <tr>
    <td valign="top"><strong>Backtesting on replayed history</strong><br>Trade a simulated account bar by bar with the tools you trade with: realistic fills, saved sessions and full statistics.</td>
    <td valign="top"><strong>An AI agent that works in the open</strong><br>It reads your charts, draws what it sees, tests strategies on a simulated account and shows every step. It never places, changes or closes a trade.</td>
  </tr>
  <tr>
    <td valign="top"><strong>Automatic journaling</strong><br>Verified trade sync to <a href="https://tradescribe.io">Tradescribe</a>, with a quick review of every closed trade right inside the terminal.</td>
    <td valign="top"><strong>Live charts before you log in</strong><br>The hosted Tradexium Feed, HeatCharting CF data and Hyperliquid (main and xyz builder-dex markets) put live prices, history and drawings on screen with no broker login. Data-only charts never trade.</td>
  </tr>
</table>

> [!WARNING]
> **Risk warning.** Trading foreign exchange, CFDs, futures and other leveraged products carries a high
> level of risk and may not be suitable for all investors. Tradexium is provided "as is", without
> warranty of any kind. Test every feature on a demo account before using it with real money. You are
> responsible for every order placed from your accounts.

<sub>Tradexium is an independent open-source project and is not affiliated with, endorsed by or sponsored by MetaQuotes Ltd. See <a href="#licence">Licence</a> for trademark notices.</sub>

---

## A quick tour

*All screenshots show a demo account with sample prices and positions.*

### One window, three ways to work

Tradexium draws its own window: no title bar, and panels sit over the chart as glass instead of boxing
it in. A switch at the top right moves between **Trade** (orders, positions and the trading panel),
**Analysis** (drawing tools and the chart, with the watchlist moved aside) and **Backtest** (replayed
history on a simulated account). A welcome and a one-minute walkthrough greet you on first run; replay
the walkthrough any time from **Settings → About**.

![Trade mode in Tradexium: the trading panel on the right shows live equity, balance, free margin and a History list of closed BTCUSD and GOLD deals, with one-click Sell and Buy at 0.10 lots and New Order (F9) below](https://i.imageupload.app/8285847e44bd7c5bb793.png)

<sub>Trade mode: live equity and balance, deal history, one-click Sell / Buy and New Order (F9).</sub>

The trading panel holds **Trades**, **Depth** (Depth of Market), **Assist** and **Log**, with
**Positions**, **Orders**, **History** (CSV export) and **Exposure** views. Market and pending orders,
stop-loss and take-profit changes, partial closes, Close By and One-Click trading are all there.
Orders report their progress as they go: a live timer over the chart, then the broker's actual result.
If the connection drops before the broker answers, Tradexium says the outcome is unknown and never
silently sends the order again.

### Charts by Meridian

Every chart is drawn by **Meridian** (`packages/meridian-charts`), Tradexium's own canvas chart engine,
theme system and study library.

- **Timeframes and chart types:** all 21 MetaTrader 5 timeframes plus S1, S5, S15 and S30 seconds
  charts built from live quotes. Candles, hollow candles, bars, line, area, baseline and Heikin Ashi.
- **Indicators:** 86 Meridian studies (DEMA, TEMA, KAMA, ALMA, Ichimoku, SuperTrend, TTM Squeeze,
  Connors RSI, Fisher Transform and many more) alongside MetaTrader's own indicator formulas. One
  Indicators dialog for built-in, MetaTrader and Pine indicators, with search, favourites and a
  favourites menu; press <kbd>/</kbd> to open it.
- **Pine Script:** Pine Script v5 and v6 indicators run through [PineTS](https://github.com/LuxAlgo/PineTS).
  Paste a TradingView script link (open-source scripts only) or the source, or import TradingView's
  Popular lists. Plots, fills (gradients too), shapes, bar and background colours, lines, boxes,
  labels, polylines, tables and `request.security()` are drawn, and each script keeps its author and
  licence.
- **Drawing tools:** 82 tools in six groups, including Fibonacci, Gann, pitchforks, channels,
  patterns, long and short positions and volume profiles. Favourites, a magnet snapping to
  open/high/low/close, a floating style bar, per-timeframe visibility, templates and a
  TradingView-style settings dialog with live preview and a real Cancel. <kbd>Ctrl</kbd>+drag or
  <kbd>Ctrl</kbd>+click selects several drawings to move, copy or delete together.
- **Typing on a chart:** letters open symbol search with what you typed, numbers change the timeframe
  (<code>15</code>, <code>4h</code>, <code>1D</code>, or MetaTrader's <code>M15</code> and
  <code>H4</code>). Favourite timeframes sit on the chart bar.
- **Layouts:** every tab is a layout of 1 to 16 charts, picked from 55 layouts. Drag dividers to
  resize (Shift moves matching lines together, double-click evens them out), press
  <kbd>Alt</kbd>+<kbd>Enter</kbd> to maximise the active chart and <kbd>Tab</kbd> to move between
  charts. Symbol, interval, crosshair, time and date range can sync per tab, with coloured sync
  groups; new drawings can show on every chart of the same symbol, or in every tab, from one drawing
  toolbar.
- **Bar replay:** pick a start on any chart, then play, step (<kbd>Shift</kbd>+<kbd>→</kbd>) or
  change the speed, and every chart in the layout moves on one clock. Longer timeframes build their
  current candle bar by bar, so higher-timeframe charts never reveal their own future. Trading from a
  replaying chart is switched off.
- **Backtesting:** switch to **Backtest** mode to trade a simulated account with your own balance,
  leverage, spread, slippage and commission. Place orders by dragging entry, stop loss and take profit
  lines on the chart; volume follows your risk. Orders fill on bars passed, stops and targets in the
  order each bar traded, gaps at the opening price. Jump to the next London or New York open, and
  follow R multiples, MAE, MFE, win rate, profit factor, drawdown and an equity curve in the side
  panel, with CSV export. Sessions save as you go and resume where they stopped.
  [How backtesting works](docs/user-guide/backtesting.md).
- **Also on the chart:** picture-in-picture pop-out windows (charts only, or full with tools and
  panels), undo and redo, copy and paste between charts, an object tree, price alerts drawn on the
  chart, Chart Settings saved per chart and as templates, older history loading as you scroll, and a
  weekly economic calendar from ForexFactory with impact, currency, forecast, previous reading and a
  countdown.

### Size every trade by risk, not by guesswork

Choose **Risk-based** in the order ticket and say how much you are willing to lose: a % of balance, a
% of equity or a fixed amount. Tradexium sizes the position with commission counted inside the risk,
expresses stops as a price or a distance in points, pips or % of price, and can split the volume across
up to five take-profit levels with break-even and trailing rules attached from the start. Prefer
drawing the trade? Drag the risk planner on the chart instead.

Open positions can be managed with break-even, trailing stops, partial targets, hidden stops and time
exits, and bulk actions close everything, close winners or losers, close by side or symbol, delete
pending orders or move every stop to break-even in one click. On Bybit and Binance the risk ticket
shows contract leverage, lets you change it, suggests a leverage that keeps liquidation behind your
stop, and refuses an order that exceeds free margin or puts its stop beyond the liquidation price.
[Risk and automation](docs/user-guide/risk-and-automation.md).

### Log in by server name

Type part of your broker's server name (`FTMO-Server`, `XMGlobal`, `vantage`, `exness`…) and
Tradexium searches MetaQuotes' public directory of about 2,800 MT5 servers, then works out the broker's
web trading address. Verified addresses ship for around 290 servers; for others Tradexium checks the
broker's hosts and only uses an address whose page lists your exact server. An address it cannot verify
must be approved before your password goes anywhere. One sign-in sheet handles **MetaTrader 5**,
**Bybit**, **Binance** and **cTrader**, and every account you log in to is saved on the left.

<table>
  <tr>
    <td width="50%"><img src="https://i.imageupload.app/a24218e01de36d863bc1.png" alt="Accounts page with a saved XM Global demo account on the left and the Log in to a trade account form on the right: MetaTrader 5, Bybit, Binance and cTrader tabs, Trade server, Login, Password, One-time code, Label, Save password securely, Generate unique CID and Advanced"></td>
    <td width="50%"><img src="https://i.imageupload.app/c522647b72a08623503f.png" alt="A saved XM Global Limited demo account selected in Accounts: platform MetaTrader 5, login, server XMGlobal-MT5 10, WebSocket connection address, password kept in the system keychain, a client ID unique to this computer, and Open the workspace, Edit login and Forget buttons"></td>
  </tr>
  <tr>
    <td align="center"><sub>One sign-in sheet for four platforms; saved accounts sit on the left.</sub></td>
    <td align="center"><sub>A saved account: server, connection, keychain storage and a per-computer client ID.</sub></td>
  </tr>
</table>

Optional fields cover a one-time code for two-factor accounts, a label, a **Save password securely**
switch (the password is encrypted with the system keychain and never stored as plain text) and
**Generate unique CID** for prop firm accounts, so your computer sends a client ID no one else shares.
Saved logins, servers and passwords are sealed together with the Windows key store; later logins are
remembered and the most recent one opens automatically.

<table>
  <tr>
    <td width="50%"><img src="https://i.imageupload.app/976553fa29ab12f46f93.png" alt="The MT5 login form with the trade server search open for vanta, listing VantageMarkets demo and live servers, with Password, One-time code, Label, Save password securely, Generate unique CID, Advanced and Log in below"></td>
    <td width="50%"><img src="https://i.imageupload.app/356aac7f396c07f54c94.png" alt="Trade server search for exness listing ExnessCY-Demo, ExnessUK-Demo, Exness-MT5Real 1 to 9 and Exness-MT5Trial, with the saved XM demo account visible on the left"></td>
  </tr>
  <tr>
    <td align="center"><sub>Typing <code>vanta</code> finds VantageMarkets servers and reveals the rest of the form.</sub></td>
    <td align="center"><sub>Typing <code>exness</code> lists Exness trial and real servers.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="https://i.imageupload.app/8c4d262654f69dd60a9c.png" alt="VantageMarkets-Demo, VantageMarkets-Live and VantageMarkets-Live 2 to Live 9, plus VantageMarketsMU-Demo and VantageMarketsMU-Live in the trade server list"></td>
    <td width="50%"><img src="https://i.imageupload.app/45081c7e12e373c585b2.png" alt="XM trade server list including XM.COM-MT5, XMMena-MT5, XMZA-MT5, XMGlobal-MT5, XMTrading-MT5 and more XMGlobal servers"></td>
  </tr>
  <tr>
    <td align="center"><sub>Vantage demo, live and MU servers.</sub></td>
    <td align="center"><sub>XM global, MENA, South Africa and trading servers.</sub></td>
  </tr>
</table>

For another MT5 broker, enter its web trading address once under **Advanced** in the log-in form.
The sheet also always shows a HeatCharting sign-in above the trade-account form for live CFD charts
with no broker login (see [Market data without an account](#market-data-without-an-account)).
cTrader, Bybit and Binance sign-in forms are shown under [Supported brokers](#supported-brokers).

### An AI agent that shows its work

Open the AI Agent panel with <kbd>Ctrl</kbd>+<kbd>I</kbd> and ask about the chart in front of you.
The agent reads structure, momentum, candles, levels and liquidity across timeframes, adds indicators
where they help, draws its analysis on the chart and explains it. Every drawing it makes has a name
and can be removed in one click; your own drawings are never touched. Ask it to write a Pine Script
indicator or set a price alert and it does that too.

![The AI Agent panel beside a BTCUSD M5 chart: the user says hi, the agent shows its thinking and runs chart_state and read_chart tools in 0.0s, answers 'Read BTCUSD M5: major trend up', and the composer offers 49 tools for BTCUSD M5](https://i.imageupload.app/52628e3f0e009935a068.png)

<sub>The AI Agent beside the chart: its thinking, tool steps, timings, chart reads and the 49-tool composer.</sub>

For strategy work, describe the rules in your own words or point it at a script. It can run a fast
systematic test over loaded history (entries at the next bar's open, stops checked before targets
inside each bar, spread charged on every trade), try one or two settings side by side, or run a
walk-forward replay where it places risk-sized orders on a simulated account and explains every one.
Reports lead with R multiples, expectancy, win rate, profit factor, SQN, drawdown, streaks and
consistency between the first and second half of the trades, and plainly flag small samples. Ask for a
forecast and it gives scenarios and odds on the chart; the app grades each forecast when its time is
up. Backtests are ordinary saved sessions, and everything that happens in one is clearly marked
simulated: no broker order is sent, nothing is journaled, nothing is copied.

The agent runs only on a model you choose and pay for yourself:

- **OpenRouter**, signed in from the panel or with an API key, for Claude, GPT, Gemini and more.
- **OpenAI-compatible**, for any server that speaks the OpenAI chat API: paste its base URL and key,
  then pick a model from the server's list. Ollama, LM Studio, vLLM and hosted endpoints all work.
- **Agents on this computer**, such as Claude Code, Codex or any ACP agent, using their own sign-in,
  locked to Tradexium's chart tools and nothing else.

<p align="center">
  <img src="https://i.imageupload.app/a4bcea53646958c7d40c.png" width="360" alt="AI Agent setup with OpenAI-compatible selected: base URL https://api.inferway.ai/v1, API key saved, model qwen/qwen4-35b-a3b-uncensored, reasoning effort Default, choices for OpenRouter, Claude Code, Codex and another ACP agent, and a privacy note">
</p>

<p align="center"><sub>Model setup: OpenRouter, any OpenAI-compatible endpoint, or an agent already on the PC.</sub></p>

Your messages and the chart data the agent reads go to the provider you chose; your accounts,
balances, positions and orders never do. **The agent cannot place, change or close a trade, and it can
never touch a live account.** API keys are stored encrypted with the Windows key store.
[How the AI Agent works](docs/user-guide/ai-agent.md).

### Trade Copier: one master, as many followers as you like

Copy from one account to any number of others, across brokers and platforms. Six sizing modes cover
fixed lot, lot multiplier, balance or equity multiplier, fixed master balance and fixed % risk. Symbol
mapping understands broker suffixes, and each follower can have filters, trading hours, delays and
equity protection. When a prop firm asks questions, **Export audit** saves every copy with tickets,
times and account logins. [Trade Copier guide](docs/user-guide/trade-copier.md).

### Signal API: TradingView alerts in, orders out

Tradexium runs a local HTTP server for TradingView alerts, bots and scripts, listening on
`127.0.0.1:8787` by default. Each source gets its own secret, account, sizing rules, allowed symbols
and rate limit, with token or HMAC authentication, replay protection, idempotency keys and a dry-run
mode for testing. Results can be pushed to Discord, Slack, Telegram or any HTTPS endpoint.

```json
{ "secret": "your-source-secret", "action": "buy", "symbol": "{{ticker}}", "risk": 1, "sl_pips": 20, "tp_r": 2 }
```

Or in plain text: `buy EURUSD risk=1 sl_pips=20 tp_r=1,2`

![The Signals workspace: server off, webhook address http://127.0.0.1:8787 listening on this computer only, Today and Executed counters at zero, No signal sources, notification channels, and Recent signals with All and Problems filters](https://i.imageupload.app/f2bad2f8ef6faa73f875.png)

<sub>Signals: a loopback webhook, per-source rules, notification channels and a log of every signal.</sub>

![The Signals workspace with the watchlist switched to Details for BTCUSD: description Bitcoin vs US Dollar, path Cryptocurrencies, 2 digits, contract size 1, floating spread, stops level 0, margin and profit currency USD, volume limits 0.01 to 80, swap long and short, and full trading access](https://i.imageupload.app/d5796cb381521e47bb95.png)

<sub>With the Details tab open: contract size, digits, spread, stops level, volume limits and swaps for BTCUSD.</sub>

### Equity guard: prop-firm rules that don't blink

Set the rules once per account and Tradexium enforces them on every order, whether it came from you,
the risk ticket, a signal source or the copier. Limits include daily loss as a percentage or an amount
in account currency, maximum drawdown from the equity peak, a daily profit lock, maximum open
positions, maximum lots per symbol and a cap on trade requests per day (FTMO allows 2,000; closes and
deletes still go through past the cap). Choose what happens when a limit trips, such as blocking new
trades, pick the reset clock your firm uses (broker server time, Prague, New York, UTC or your own),
and choose whether daily loss is measured from the higher of balance and equity. A **news blackout**
blocks trading around high-impact releases from the ForexFactory calendar, and **Trade management**
attaches break-even, trailing and exit rules.

![Automation, Equity guard for XM Global Limited demo: switch off, explanation that limits block new trades from manual orders, the risk ticket, signals and the copier, summary cards for daily loss, drawdown from peak and trade requests today, tabs for Limits, News blackout and Trade management, and the limit fields below](https://i.imageupload.app/0ead851edba7ccbfec1b.png)

<sub>Equity guard: one switch, one set of limits, enforced across every source of orders.</sub>

![Equity guard limits scrolled down: Daily loss %, Daily loss in money, Max drawdown %, Daily profit lock, Max open positions, Max lots per symbol, Max trade requests a day, Day resets on Broker server time, Day starts at 0:00 and Daily loss measured from the Higher of balance and equity](https://i.imageupload.app/ca13ccb93c18ffebf659.png)

<sub>Limits: daily loss, drawdown, profit lock, exposure and request caps, plus the reset clock and daily-loss baseline.</sub>

> [!IMPORTANT]
> Guards, trade management and hidden stops run inside Tradexium only while it is open and connected.
> Keep a broker-side stop on every position you cannot watch.

### Journaling: every trade reviewed, zero copy and paste

Connect a [Tradescribe](https://tradescribe.io) journal and the MetaTrader 5 deals of the active
account flow in automatically, with earlier trades from the last 90 days arriving on first sync. They
come from MT5's own deal records, so Tradescribe marks them as verified. Rate trades, tag setups and
mistakes and write your day note without leaving Tradexium, then jump to Tradescribe for the calendar,
reports and AI review. It is free for up to 20 trades a month. Press <kbd>Ctrl</kbd>+<kbd>5</kbd> to
open the Journal page, or connect from Tradescribe's Accounts or Import page with a `tradexium://`
link or an eight-character code.

![Journal page: 'Journal every trade automatically', Connect Tradescribe, points for Automatic, Verified, Reviewed here and Free up to 20 trades a month, a code field with Connect with code, and 'Journals to https://tradescribe.io' with a Change the address link](https://i.imageupload.app/917e2175204e3edb0edc.png)

<sub>Journaling: automatic, verified MT5 deal sync to Tradescribe, with in-terminal review.</sub>

### Make it yours: themes, chart defaults, TradingView, shortcuts and connection

**42 themes** are built in: 8 Featured (Meridian Dark, Meridian Midnight, Tokyo Night, Nord, Catppuccin
Mocha, High Contrast, Meridian Light and Paper), 21 Dark and 13 Light. Search by name, follow the
system's light and dark preference, pick an accent hue (text on it is darkened until white text stays
readable), set candle colours, corner styles, translucent glass panels and chart grid, give a single
chart one of 7 chart themes, or import a saved TradingView theme.

![Settings, Appearance: the theme gallery with 8 Featured themes, 21 Dark themes and 13 Light themes, Match the system switch, accent swatches and hue slider, and Reset to defaults](https://i.imageupload.app/907971b83cb74e248934.png)

<sub>Appearance: 42 themes in three shelves, match-the-system, and an accent hue that keeps text readable.</sub>

**Chart settings and templates.** Each chart keeps its own colours, scales and status line. Open
**Settings → Chart** to change the defaults for new charts, start new charts like the active chart, or
save the active chart as a template.

![Settings, Chart: Start new charts like BTCUSD, Open Chart Settings, and the Templates panel with Save the active chart as a template](https://i.imageupload.app/7e9798b6e794a33e585d.png)

<sub>Chart settings and templates: new charts open with the look you choose.</sub>

**TradingView.** Sign in to TradingView in its own separate window to import your drawings (placed on
your broker's bars, daylight saving included), drawing templates, chart themes and chart settings.
Link a TradingView symbol to an account symbol and drawings stay in step: what you draw or change
there shows up here within seconds, and edits, deletions and undos here are saved back. Drawings you
create in Tradexium stay local for now. The TradingView session is kept apart from your trading
accounts.

![Settings, TradingView: 'Bring your charting over once, or keep a symbol's drawings in step both ways', with Sign in to TradingView and a note that the sign-in page opens in a separate window](https://i.imageupload.app/5f2bea77c4daa5148e72.png)

<sub>TradingView: its own sign-in window, kept separate from trading accounts.</sub>

**Keyboard shortcuts.** Every shortcut is listed in **Settings → Shortcuts**, searchable by action or
key. Pages are <kbd>Ctrl</kbd>+<kbd>1</kbd> to <kbd>Ctrl</kbd>+<kbd>7</kbd>; charts, tools, window
switching and drawing keys are all documented there. The common ones are in
[a few shortcuts worth learning first](#a-few-shortcuts-worth-learning-first).

![Settings, Shortcuts: a filter field, Pages (Trading Ctrl+1 through Settings Ctrl+7), File (Close Ctrl+F4, Accounts Ctrl+6) and View shortcuts including Analysis Mode Ctrl+Shift+A, Market Watch Ctrl+M, Data Window Ctrl+D, AI Agent Ctrl+I, Navigator Ctrl+N, Trading Panel Ctrl+T, Application Log Ctrl+Shift+L, Depth of Market Alt+B, Full Screen F11 and zoom keys](https://i.imageupload.app/8bbc562fcd407e7e2b7c.png)

<sub>Shortcuts, top: pages, file commands and view panels.</sub>

![Settings, Shortcuts scrolled down: chart keys (Candlesticks Alt+2, Line Chart Alt+3, Objects List Ctrl+B, Grid Ctrl+G, Volumes Ctrl+L, Zoom In/Out +/-, Scroll to End End), Tools (New Order F9, Options Ctrl+O, Settings Ctrl+,), Window (Next Chart Tab, Previous Chart Shift+Tab, Maximize Chart Alt+Enter) and On a chart (undo, redo, copy, paste, delete, zoom, scroll, Escape, Alt+T trend line, Alt+H horizontal line, Alt+J horizontal ray)](https://i.imageupload.app/f378a0993194c5aa0bbf.png)

<sub>Shortcuts, bottom: chart keys, tool and window commands, and drawing shortcuts.</sub>

**Connection.** The trade server address and journaling platform address live in **Settings →
Connection**. They rarely need changing; the Accounts page fills in the server address from the server
you picked. If you host Tradescribe yourself, point the journaling address at your own instance (plain
`http` works for `localhost`). **Apply and reconnect** reconnects with the new address without closing
your positions at the broker.

![Settings, Connection: Trade server address wss://mt5-10.xm-bz.com/terminal with Connected status, Apply and reconnect and Revert; Journaling platform address https://tradescribe.io with Save platform](https://i.imageupload.app/e6bdffd5b80f0fa49374.png)

<sub>Connection: trade server and journaling addresses.</sub>

---

## Supported brokers

Tradexium works with MetaTrader 5 brokers that offer MT5 web trading, with cTrader accounts through
the Open API, and with Bybit and Binance through their APIs. The MT5 brokers below were checked on
27 and 28 October 2026: Tradexium finds their address from the server name alone and completed the MT5
connection with each one. For another MT5 broker, enter its web trading address once under **Advanced**
in the log-in form.

| Account type | Platform | What you trade |
| --- | --- | --- |
| **CFD** | MT5 | Forex, metals, indices, energies, stock and crypto CFDs, as your broker lists them |
| **Prop firm** | MT5 | The same CFDs on challenge and funded accounts, with [prop firm guards](#equity-guard-prop-firm-rules-that-dont-blink) |
| **CFD** | cTrader | Forex, metals, indices and other CFDs, as your cTrader broker lists them, demo and live |
| **Crypto** | Exchange API | USDT and USDC perpetual and futures contracts (Bybit), USDⓈ-M futures (Binance) |
| **Data only** | Built-in feeds | Tradexium Feed markets, Hyperliquid perpetual and spot markets (main and xyz builder dex) and HeatCharting CFD charts, with no broker login needed |

### What each connection can do

| | MetaTrader 5 | cTrader | Bybit | Binance |
|---|---|---|---|---|
| Charts, quotes and history | Yes | Yes | Yes | Yes |
| Market and pending orders, stops and targets | Yes | Yes | Yes | Yes |
| Risk-based orders | Yes | Yes | Yes, taker fee counted | Yes, taker fee counted |
| Leverage from the ticket | Set by the broker | Not yet | Yes, with a suggestion | Yes, with a suggestion |
| Depth of Market | Yes | Not yet | Not yet | Not yet |
| Trade Copier, Signal API and equity guards | Yes | Yes | Yes | Yes |
| Journaling to Tradescribe | Yes | Not yet | Not yet | Not yet |
| Order expiry | Yes | Yes | Not yet | Not yet |
| Close By | Yes | Not yet | Not yet | Not yet |

Also not built yet: cTrader trailing stops and guaranteed stops, Bybit spot and inverse contracts,
and Binance COIN-M, spot and margin. MetaTrader 5 and cTrader accounts share the forex workspaces
and watchlists; Bybit and Binance accounts share the crypto ones, and switching account switches to
the tabs of its market.

### CFD brokers (MT5)

<table>
  <tr>
    <td align="center" width="16%"><img src="docs/images/brokers/admirals.png" width="40" height="40" alt="Admirals logo"><br><b>Admirals</b><br><sub>Demo, Live</sub></td>
    <td align="center" width="16%"><img src="docs/images/brokers/axi.png" width="40" height="40" alt="Axi logo"><br><b>Axi</b><br><sub>Demo, Live</sub></td>
    <td align="center" width="16%"><img src="docs/images/brokers/blackbull.png" width="40" height="40" alt="BlackBull Markets logo"><br><b>BlackBull Markets</b><br><sub>Live</sub></td>
    <td align="center" width="16%"><img src="docs/images/brokers/blueberry.png" width="40" height="40" alt="Blueberry Markets logo"><br><b>Blueberry Markets</b><br><sub>Demo, Live</sub></td>
    <td align="center" width="16%"><img src="docs/images/brokers/deriv.png" width="40" height="40" alt="Deriv logo"><br><b>Deriv</b><br><sub>Demo, Live</sub></td>
    <td align="center" width="16%"><img src="docs/images/brokers/equiti.png" width="40" height="40" alt="Equiti logo"><br><b>Equiti</b><br><sub>Demo, Live</sub></td>
  </tr>
  <tr>
    <td align="center" width="16%"><img src="docs/images/brokers/exness.png" width="40" height="40" alt="Exness logo"><br><b>Exness</b><br><sub>Trial, Live</sub></td>
    <td align="center" width="16%"><img src="docs/images/brokers/fbs.png" width="40" height="40" alt="FBS logo"><br><b>FBS</b><br><sub>Demo, Live</sub></td>
    <td align="center" width="16%"><img src="docs/images/brokers/fpmarkets.png" width="40" height="40" alt="FP Markets logo"><br><b>FP Markets</b><br><sub>Demo, Live</sub></td>
    <td align="center" width="16%"><img src="docs/images/brokers/fusion.png" width="40" height="40" alt="Fusion Markets logo"><br><b>Fusion Markets</b><br><sub>Demo, Live</sub></td>
    <td align="center" width="16%"><img src="docs/images/brokers/fxpro.png" width="40" height="40" alt="FxPro logo"><br><b>FxPro</b><br><sub>Live</sub></td>
    <td align="center" width="16%"><img src="docs/images/brokers/hfm.png" width="40" height="40" alt="HFM logo"><br><b>HFM</b><br><sub>Demo, Live</sub></td>
  </tr>
  <tr>
    <td align="center" width="16%"><img src="docs/images/brokers/icmarkets.png" width="40" height="40" alt="IC Markets logo"><br><b>IC Markets</b><br><sub>Demo, Live</sub></td>
    <td align="center" width="16%"><img src="docs/images/brokers/ig.png" width="40" height="40" alt="IG logo"><br><b>IG</b><br><sub>Demo, Live</sub></td>
    <td align="center" width="16%"><img src="docs/images/brokers/infinox.png" width="40" height="40" alt="Infinox logo"><br><b>Infinox</b><br><sub>Live</sub></td>
    <td align="center" width="16%"><img src="docs/images/brokers/ingot.png" width="40" height="40" alt="INGOT Brokers logo"><br><b>INGOT Brokers</b><br><sub>Demo, Live</sub></td>
    <td align="center" width="16%"><img src="docs/images/brokers/iux.png" width="40" height="40" alt="IUX logo"><br><b>IUX</b><br><sub>Live</sub></td>
    <td align="center" width="16%"><img src="docs/images/brokers/justmarkets.png" width="40" height="40" alt="JustMarkets logo"><br><b>JustMarkets</b><br><sub>Demo, Live</sub></td>
  </tr>
  <tr>
    <td align="center" width="16%"><img src="docs/images/brokers/metaquotes.png" width="40" height="40" alt="MetaQuotes logo"><br><b>MetaQuotes</b><br><sub>Demo</sub></td>
    <td align="center" width="16%"><img src="docs/images/brokers/moneta.png" width="40" height="40" alt="Moneta Markets logo"><br><b>Moneta Markets</b><br><sub>Demo, Live</sub></td>
    <td align="center" width="16%"><img src="docs/images/brokers/multibank.png" width="40" height="40" alt="MultiBank logo"><br><b>MultiBank</b><br><sub>Live</sub></td>
    <td align="center" width="16%"><img src="docs/images/brokers/pepperstone.png" width="40" height="40" alt="Pepperstone logo"><br><b>Pepperstone</b><br><sub>Demo, Live</sub></td>
    <td align="center" width="16%"><img src="docs/images/brokers/puprime.png" width="40" height="40" alt="PU Prime logo"><br><b>PU Prime</b><br><sub>Demo, Live</sub></td>
    <td align="center" width="16%"><img src="docs/images/brokers/roboforex.png" width="40" height="40" alt="RoboForex logo"><br><b>RoboForex</b><br><sub>Live</sub></td>
  </tr>
  <tr>
    <td align="center" width="16%"><img src="docs/images/brokers/scope.png" width="40" height="40" alt="Scope Markets logo"><br><b>Scope Markets</b><br><sub>Live</sub></td>
    <td align="center" width="16%"><img src="docs/images/brokers/startrader.png" width="40" height="40" alt="Startrader logo"><br><b>Startrader</b><br><sub>Demo, Live</sub></td>
    <td align="center" width="16%"><img src="docs/images/brokers/swissquote.png" width="40" height="40" alt="Swissquote logo"><br><b>Swissquote</b><br><sub>Live</sub></td>
    <td align="center" width="16%"><img src="docs/images/brokers/tickmill.png" width="40" height="40" alt="Tickmill logo"><br><b>Tickmill</b><br><sub>Demo, Live</sub></td>
    <td align="center" width="16%"><img src="docs/images/brokers/ultima.png" width="40" height="40" alt="Ultima Markets logo"><br><b>Ultima Markets</b><br><sub>Demo, Live</sub></td>
    <td align="center" width="16%"><img src="docs/images/brokers/valetax.png" width="40" height="40" alt="Valetax logo"><br><b>Valetax</b><br><sub>Live</sub></td>
  </tr>
  <tr>
    <td align="center" width="16%"><img src="docs/images/brokers/vantage.png" width="40" height="40" alt="Vantage logo"><br><b>Vantage</b><br><sub>Demo, Live</sub></td>
    <td align="center" width="16%"><img src="docs/images/brokers/vtmarkets.png" width="40" height="40" alt="VT Markets logo"><br><b>VT Markets</b><br><sub>Live</sub></td>
    <td align="center" width="16%"><img src="docs/images/brokers/xm.png" width="40" height="40" alt="XM logo"><br><b>XM</b><br><sub>Live</sub></td>
  </tr>
</table>

### Prop firms (MT5)

<table>
  <tr>
    <td align="center" width="16%"><img src="docs/images/brokers/ftmo.png" width="40" height="40" alt="FTMO logo"><br><b>FTMO</b><br><sub>Free trial, Challenge, Funded</sub></td>
    <td align="center" width="16%"><img src="docs/images/brokers/fundednext.png" width="40" height="40" alt="FundedNext logo"><br><b>FundedNext</b><br><sub>Challenge, Funded</sub></td>
    <td align="center" width="16%"><img src="docs/images/brokers/fundingpips.png" width="40" height="40" alt="FundingPips logo"><br><b>FundingPips</b><br><sub>Trial, Challenge, Funded</sub></td>
    <td align="center" width="16%"><img src="docs/images/brokers/the5ers.png" width="40" height="40" alt="The5ers logo"><br><b>The5ers</b><br><sub>Challenge, Funded</sub></td>
    <td align="center" width="16%"><img src="docs/images/brokers/oanda.png" width="40" height="40" alt="OANDA Prop Trader logo"><br><b>OANDA Prop Trader</b><br><sub>Challenge, Funded</sub></td>
  </tr>
</table>

### Bybit

Log in to a Bybit Unified Trading Account with an API key and trade its USDT and USDC perpetual and
futures contracts from the same terminal. Choose **Demo trading**, **Live** or **Testnet**. Risk
orders size by coin quantity with Bybit's taker fee counted inside the risk, split into partial
targets that each carry their own stop. The risk ticket shows leverage, lets you change it and
suggests one that keeps liquidation well behind your stop. An order that needs more than your free
margin, or whose stop sits beyond the liquidation price, is refused before anything is sent. Keys that
can withdraw funds are refused. [How Bybit accounts work](docs/user-guide/accounts-and-brokers.md#bybit-accounts).

<table>
  <tr>
    <td width="50%"><img src="https://i.imageupload.app/3357f87cefa2fff21bd8.png" alt="Bybit sign-in: Connect a Bybit Unified Trading Account with an API key; Demo trading, Live and Testnet; API key, API secret, Label, Save API secret securely, and a note about system-generated keys that cannot withdraw"></td>
    <td width="50%"><img src="https://i.imageupload.app/13c1f2f79e2debe5ebf3.png" alt="Bybit sign-in with Demo trading selected, showing API key, API secret, Label and instructions to create a system-generated key after switching to Demo Trading with Contract Orders and Positions allowed and Withdraw off"></td>
  </tr>
  <tr>
    <td align="center"><sub>Bybit live: API key and secret, with withdrawal-capable keys refused.</sub></td>
    <td align="center"><sub>Bybit demo trading: a key generated under Demo Trading.</sub></td>
  </tr>
</table>

### Binance

Binance USDⓈ-M futures work the same way, with an HMAC key or a self-generated Ed25519 key that can
trade without an IP restriction. Choose **Demo trading** or **Live**. Keys with withdrawals enabled
are refused, and an HMAC key needs an IP restriction before Binance lets it trade. Crypto chart tabs
and watchlists stay on crypto accounts and forex ones on MT5 accounts.
[How Binance accounts work](docs/user-guide/accounts-and-brokers.md#binance-accounts).

<table>
  <tr>
    <td width="50%"><img src="https://i.imageupload.app/d419e0cf07c5f36e0b09.png" alt="Binance sign-in with Live selected: HMAC and Ed25519 key types, API key, API secret, Label, Save API secret securely, and the note that Tradexium refuses keys that can withdraw and that HMAC keys need an IP restriction"></td>
    <td width="50%"><img src="https://i.imageupload.app/08f488de9eda9173ffce.png" alt="Binance sign-in with Demo trading selected and HMAC key type, API key and secret fields, and instructions to create a key on demo.binance.com with Enable Futures on and Enable Withdrawals off"></td>
  </tr>
  <tr>
    <td align="center"><sub>Binance live: HMAC or a self-generated Ed25519 key.</sub></td>
    <td align="center"><sub>Binance demo trading: a key from demo.binance.com.</sub></td>
  </tr>
</table>

### cTrader

Any broker offering cTrader accounts works through cTrader's Open API. Create your own Open API
application at [openapi.ctrader.com](https://openapi.ctrader.com), enter its Client ID, Client secret
and the redirect URI `http://localhost/tradexium/ctrader`, then sign in with cTrader ID in a separate
window and pick which of your accounts to use. You get charts with live quotes and history, the
watchlist, market and pending orders with stop loss and take profit, closing and deal history. If you
allow view-only access, charts and history still work and orders are refused. The sign-in renews
itself before it expires and can be saved securely on this computer.
[How cTrader accounts work](docs/user-guide/accounts-and-brokers.md#ctrader-accounts).

<p align="center">
  <img src="https://i.imageupload.app/fb1641ea446bf873a536.png" width="760" alt="cTrader sign-in with three steps (Your Open API application, Sign in with cTrader ID, Choose the account), Client id, Client secret, Redirect URI http://localhost/tradexium/ctrader, explanatory notes and Sign in with cTrader ID">
</p>

<p align="center"><sub>cTrader: bring your own Open API application; cTrader ID signs in through its own window.</sub></p>

### Market data without an account

**Tradexium Feed** is a hosted data feed that needs no broker login at all. A fresh install opens on
a live EURUSD H1 chart from the Tradexium Feed, with Bollinger Bands, SuperTrend and RSI already on
it, and an empty watchlist ready for you to add symbols. Until you connect a trading account, Tradexium
runs in analysis-only mode: the trading pages and order tools stay hidden and the status line says
**Analysis only**.

**HeatCharting CF** charts need no broker login either. The sign-in sheet always shows a
HeatCharting sign-in above the trade-account form: sign in with Google (in HeatCharting's own
window) or with your HeatCharting email and password, then search for markets such as `CF:XAUUSD`,
`CF:EURUSD` or `CF:BTCUSDT`. They chart like any other market, live updates included, before — or
entirely without — an MT5 login. They are data-only charts, and the HeatCharting session is stored
encrypted on this computer like saved account passwords.

**Hyperliquid** perpetuals and spot markets — including the xyz builder dex's GOLD, SILVER, COPPER
and stock and index perps — can be added to any chart and watchlist, whichever account you are
signed in to and also while signed out. All three feeds are **data only**: every way of placing an
order is switched off, and orders from the copier, Signal API or automation for a data-feed symbol
are refused. Price alerts and backtests do not take Hyperliquid markets yet.
[Connections](docs/user-guide/connections.md) lists every service Tradexium talks to, and what each
one can do.

Regional entities matter because each one runs its own servers. Kenyan accounts are supported at
IC Markets, HFM, XM, FP Markets and Scope Markets; XM South Africa, HFM Seychelles, Tickmill UK and
EU, OANDA's UK, Australian, Singapore and global servers, and Vantage Mauritius are covered too. A few
servers have no working web terminal (for example ExnessKE, FXTM, Octa and FXPesa). The full server
list, and the brokers that could not be verified, are in
[Accounts and brokers](docs/user-guide/accounts-and-brokers.md#brokers-with-verified-addresses).

<sub>Broker and exchange names and logos are trademarks of their owners, shown only to say which
services Tradexium can connect to. Tradexium is not affiliated with or endorsed by any of them.</sub>

---

## In a browser and on your phone

**Tradexium Charts** is the charting side of Tradexium without the trading: the same chart engine,
drawing tools and themes on live market data, with no account needed. Open
**[charts.tradescribe.io](https://charts.tradescribe.io)** in any modern browser; it is a web app you
can install from the address bar. On a touch phone the same address switches to a layout built for
one hand, the one the Android app uses. The Android app lives in `mobile/` (Capacitor) and is in
testing, not in the stores yet. Linux and macOS desktop builds and the iOS app project have been
removed: the desktop app is Windows only, and the phone app is Android only. Everything in the browser
and phone version is analysis only and never places an order.

| | Desktop app (Windows) | Tradexium Charts in a browser | On a phone: web phone layout and Android app (in testing) |
|---|---|---|---|
| Market data | Your broker or exchange, the Tradexium Feed and Hyperliquid | The Tradexium Feed and Hyperliquid | The Tradexium Feed |
| Charts | 86 studies, 82 drawing tools, layouts of up to 16 synced charts | The same studies, drawing tools and layouts | Built-in studies and drawing tools made for touch; one, two or four charts |
| Pine Script indicators | Paste code, or search and import TradingView community scripts | The same | Search and add TradingView community scripts |
| Bar replay | Yes | Yes | Yes |
| Price alerts | In the app | In the open tab, while it stays open | Kept on the server and sent as a push notification by the Android app; in a browser, while the page is open |
| Economic calendar | This week's releases by impact and currency, also marked on the chart by the AI agent | The same calendar | Yes, with an optional reminder before events |
| TradingView drawing sync | Yes | No | No |
| Trading, risk-sized orders and Backtest mode | Yes | No | No |
| Trade Copier, Signal API, prop firm guards, automation and journaling | Yes | No | No |
| AI agent | Yes | No | No |

Layouts, drawings, watchlists, settings and saved accounts live on the computer or device where you
made them. There is no account sign-in or cloud sync in Tradexium; only TradingView drawing sync and
Tradescribe journaling talk to outside services, and only the ones you connect on purpose.

---

## Everything in the box

<details open>
<summary><strong>A complete trading terminal</strong></summary>

- A frameless window with glass panels that dock, stack, resize and move to either side, and a
  first-run welcome plus a one-minute walkthrough you can replay from **Settings → About**.
- Three modes on one switch: **Trade** (orders, positions, trading panel), **Analysis** (chart and
  drawing tools, with automation still running in the background) and **Backtest** (replayed history
  on a simulated account).
- **Tradexium Feed** charts before you log in: an EURUSD H1 starter chart with Bollinger Bands,
  SuperTrend and RSI, live prices with no broker account, and an empty watchlist that starts clean.
- Watchlists with foldable sections, multiple named watchlists, saved symbol sets and as-you-type
  symbol search that follows each broker's symbol names (`EURUSD.m`, `GOLD`), plus a Navigator, a
  Data Window and symbol **Details / Specification** with contract size, volume limits, swaps and
  trading access.
- A trading panel with **Trades**, **Depth** (Depth of Market), **Assist** and **Log**, and
  **Positions**, **Orders**, **History** (CSV export) and **Exposure** views, plus a Trade Assistant
  and the application log.
- Market and pending orders, stop-loss and take-profit changes, partial closes, Close By, One-Click
  trading and order expiry where the broker supports it.
- Order progress as it happens: a live timer over the chart, the broker's final result, a journal
  entry with timings, and an explicit "outcome unknown" if the connection drops instead of silent
  retries.
- Bybit accounts (USDT and USDC perpetuals and futures) and Binance USDⓈ-M futures accounts next to
  MT5 and cTrader accounts, sharing one set of crypto watchlists and risk-ticket settings.
- cTrader demo and live accounts through cTrader ID and your own Open API application: charts,
  watchlist, market and pending orders with stop loss and take profit, closing and history.
- Several saved accounts with one-click switching. Saved logins and passwords are sealed with the
  Windows key store; no plain-text fallback.
- 42 themes with accent colour, candle colours and corner styles, following the system's light and
  dark preference if you like, plus 7 per-chart themes and imported TradingView themes.
- Context menus throughout and the MetaTrader 5 shortcuts traders already know.
- Layouts, drawings, watchlists and settings are stored on this computer only. There is no account
  or cloud sync.

</details>

<details open>
<summary><strong>Charts by Meridian</strong></summary>

- All 21 MT5 timeframes plus S1, S5, S15 and S30 seconds charts built from live bid quotes.
- Candles, hollow candles, bars, line, area, baseline and Heikin Ashi chart types.
- 86 Meridian studies (DEMA, TEMA, KAMA, ALMA, Ichimoku, SuperTrend, TTM Squeeze, Connors RSI,
  Fisher Transform and many more) next to MetaTrader's own indicator formulas.
- One Indicators dialog for every indicator (built-in, MetaTrader and Pine), with search, favourites
  and a favourites menu on the toolbar; <kbd>/</kbd> opens it.
- Pine Script v5 and v6 indicators run by [PineTS](https://github.com/LuxAlgo/PineTS): paste a
  TradingView script link (open-source only) or source code, or import TradingView's Popular lists.
  Plots, fills, gradients, shapes, bar and background colours, lines, boxes, labels, polylines,
  tables and `request.security()` are drawn; each script keeps its author and licence.
- 82 drawing tools in six groups, with favourites, a magnet that snaps to open/high/low/close, text
  on lines, templates, per-timeframe visibility and Ctrl+click or Ctrl+drag multi-selection.
- Type on a chart to switch symbol or timeframe; star favourite timeframes to keep them on the bar.
- Layouts of 1 to 16 charts per tab from 55 layout presets, with symbol, interval, crosshair, time,
  date range and drawing sync, coloured sync groups, draggable dividers and one drawing toolbar for
  the whole layout.
- Bar replay that drives every chart in a layout on one clock, building larger timeframes bar by bar
  so the future is never revealed, with play, step, speed and jump controls.
- Backtest mode: simulated account with balance, leverage, spread, slippage, commission and stop
  out; orders placed and adjusted by dragging lines on the chart and filled along each bar; R, MAE
  and MFE per trade; statistics, equity curve, CSV export and resumable sessions.
- Picture-in-picture: pop a chart tab out into an always-on-top window, charts only (Lite) or with
  toolbars, drawing tools and panels (Full), and drag it back.
- Undo and redo, copy and paste between charts, an object tree, saved Chart Settings and templates,
  and drawing style presets.
- Price alerts drawn on the chart, and an economic calendar in the chart toolbar: this week's
  ForexFactory releases by impact and currency, with forecast, previous reading and a countdown.
- Older history loads as you scroll; panes resize and axes drag; profiles and templates keep
  different setups; Alt shortcuts cover common tools (<kbd>Alt</kbd>+<kbd>T</kbd> trend line,
  <kbd>Alt</kbd>+<kbd>H</kbd> horizontal line, <kbd>Alt</kbd>+<kbd>J</kbd> horizontal ray,
  <kbd>Alt</kbd>+<kbd>F</kbd> Fibonacci and more).

</details>

<details open>
<summary><strong>Risk and automation</strong></summary>

- Size orders by % of balance, % of equity or a fixed amount, with commission counted inside the
  risk and volume rounded to the broker's lot or contract step.
- Stops as a price or a distance in points, pips or % of price, in the risk ticket and as a signal
  source's default.
- On Bybit and Binance, leverage shown and set from the risk ticket, a suggested leverage that keeps
  liquidation behind the stop, and margin and liquidation checks before every order.
- Split a position across up to five take-profit levels, each optionally carrying its own stop, and
  attach break-even and trailing rules on entry.
- Manage open positions with break-even, trailing stops, partial targets, hidden stops and time
  exits.
- One-click bulk actions: close all, close winners or losers, close by side or symbol, delete
  pending orders, move every stop to break-even.
- Equity guards per account: daily loss in % or money, max drawdown, daily profit lock, max open
  positions, max lots per symbol, daily trade request caps, configurable reset clock and baseline,
  news blackouts and trade management.
- Signal API: a local webhook server for TradingView alerts and bots, with per-source secrets,
  accounts, sizing, allowed symbols, rate limits, token or HMAC authentication, replay protection,
  idempotency keys, dry-run mode and notifications to Discord, Slack, Telegram or any HTTPS address.
- Trade Copier: one master to any number of followers across brokers and platforms, six sizing
  modes, suffix-aware symbol mapping, filters, trading hours, delays, per-follower equity
  protection and an audit export.

</details>

<details open>
<summary><strong>Connections, imports and data</strong></summary>

- **MetaTrader 5:** any broker offering MT5 web trading, with server search over about 2,800
  servers, about 290 verified addresses, automatic host discovery and manual approval for anything
  unverified; one saved MT5 session per account.
- **cTrader:** demo and live accounts through your own Open API application and cTrader ID, with
  charts, history, market and pending orders, SL/TP and closing.
- **Bybit:** Unified Trading Account perpetuals and futures in demo trading, live or testnet.
- **Binance:** USDⓈ-M futures in demo or live with HMAC or self-generated Ed25519 keys.
- **Market data with no account:** the hosted Tradexium Feed (forex, metals, indices, crypto, with
  history and live prices), HeatCharting CFD charts (`CF:` symbols, signed in by email or Google in
  HeatCharting's own window) and Hyperliquid main plus xyz builder-dex perpetual and spot markets —
  all data only and trade-disabled. The HeatCharting session is stored encrypted.
- **TradingView import:** drawings, drawing templates, chart themes and chart settings, placed on
  your broker's bars with daylight saving handled.
- **TradingView sync:** link a TradingView symbol to an account symbol and drawings stay in step
  within seconds; edits, deletions and undos are saved back. Drawings made in Tradexium stay local
  for now.
- **Journaling:** automatic, verified deal sync to Tradescribe, with in-app rating, tagging and day
  notes.
- **Notifications:** order results, copier events, guard trips and trade-manager actions can be sent
  to Discord, Slack, Telegram or JSON endpoints.

</details>

<details open>
<summary><strong>AI Agent</strong></summary>

- A dockable panel beside the charts (<kbd>Ctrl</kbd>+<kbd>I</kbd>) that reads structure, momentum,
  candles, levels and liquidity across timeframes, draws its analysis on the chart and removes its
  own marks in one click.
- Runs on a model you choose and pay for yourself: OpenRouter, any OpenAI-compatible endpoint
  (hosted, Ollama, LM Studio, vLLM…), Claude Code, Codex or any ACP agent already on your computer.
- Finds installed coding agents and lets them use their own sign-in and plan, isolated to
  Tradexium's chart tools. Keys are stored encrypted with the Windows key store.
- Reads the chart without changing your view, inspects other timeframes, adds indicators where they
  help and explains its reasoning step by step, with timings for every tool call.
- Writes Pine Script indicators and adds them to the chart, and sets price alerts.
- Strategy research and backtests: fast systematic tests over loaded history, parameter comparisons,
  walk-forward replays with risk-sized orders on a simulated account, detailed R-multiple statistics,
  sample-size honesty checks, saved sessions and CSV or HTML reports.
- Forecasts with scenarios and odds drawn on the chart, graded by the app from later bars, with the
  record always on show.
- Reads this week's economic calendar and marks releases on the chart.
- **Never places, changes or closes a real trade.** Backtests are simulated and clearly labelled;
  live accounts are never touched.

</details>

---

## How Tradexium is built

Tradexium is a Windows desktop application built with **Electron**, **TypeScript**, **React** and its
own **Meridian** chart engine. The same chart code also builds Tradexium Charts for the browser and the
Android app. Everything runs on your computer: there is no Tradexium account server in the middle of
your trading.

### The stack

| Layer | What Tradexium uses |
|---|---|
| Desktop shell | Electron 45.7, electron-builder 26.18 (NSIS installer for Windows), electron-updater 6.8 |
| Language and UI | Strict TypeScript 7.0, React 19.3, Vite 8.4, Node.js 22.12 or later |
| Charts | **Meridian** (`packages/meridian-charts`): canvas rendering, scales, studies, drawing tools, themes; PineTS 0.13 for Pine Script v5/v6 |
| Connections | Independent MT5 web-protocol client (`ws`), cTrader Open API (Protobuf over WebSocket), Bybit and Binance REST + WebSocket APIs, Tradexium Feed and Hyperliquid feed clients |
| Automation | `AutomationHost`: TradeManager, Trade Copier, SignalExecutor, local webhook server and notifier |
| Security and storage | Sandboxed renderer, context-isolated preload, Content Security Policy, Electron `safeStorage` backed by the Windows key store, atomic JSON stores under `%APPDATA%\Tradexium` |
| Tests and CI | Node's test runner through `tsx`; GitHub Actions run typecheck, tests and build on Windows |

### How the pieces fit together

- **Renderer (`src/`)** — the React interface: workspaces, panels, charts, dialogs and stores
  (`session`, `workspace`, `automation`). It draws the UI only. It has no direct access to Node.js,
  the file system or the network, and cannot navigate away from the app.
- **Preload (`electron/preload.ts`)** — exposes two narrow IPC bridges, `window.terminal` for broker
  requests and events and `window.automation` for the automation engines.
- **Main process (`electron/`)** — owns every broker connection, credential and engine. `SessionPool`
  keeps one link per account; `Mt5WebLink` handles MT5 state, subscriptions, polling, reconnecting
  and trading; `AutomationHost` runs the trade manager, copier, signal server, notifier and their
  stores alongside it. Because the engines live in the main process, they keep working whichever
  workspace is on screen.
- **Shared (`shared/`)** — the IPC contract plus pure logic used by both sides: risk sizing, currency
  valuation, order planning and data-feed routing.
- **Meridian (`packages/meridian-charts/`)** — the chart engine and theme system, shared by the
  desktop app, the web charts and the Android app.

**Talking to brokers.** For MetaTrader 5, Tradexium implements the MT5 web trading protocol itself in
the main process: an encrypted WebSocket transport, a bounded binary codec, request correlation and
separate queues for chart/history reads and trading. Broker traffic uses Chromium's persistent broker
session through hidden relay pages, so logins and reconnects share one session per account. cTrader
speaks the Open API over Protobuf/WebSocket; Bybit and Binance use their REST and WebSocket APIs.
All of them sit behind one interface so the rest of the app treats them like any other account.

**Data flow.** Quote notifications are decoded against the symbol table, adjusted for the symbol's
spread and published as ticks to watchlists, charts and the trade overlay. Chart bars are requested
on demand; timeframes the broker does not provide are aggregated locally and seconds charts are built
from live quotes. Orders go out on a serialized queue (one command on the wire at a time), admission
is kept distinct from execution, and trade transaction notifications update positions, orders and
balances. The renderer tracks every order it sent so rows disable while a request is in flight and
unknown outcomes are never retried automatically.

**Security model.** Passwords stay in main-process memory unless you tick *Save password securely*;
saved accounts are sealed as a whole with the Windows key store and saving is refused if encryption
is unavailable. Passwords are never sent back to the renderer after login. A discovered broker
address only receives credentials after you approve it. The Signal API binds to `127.0.0.1`, compares
secrets in constant time, supports HMAC with a replay window, and applies lockouts, rate limits and a
body-size limit. The renderer's Content Security Policy allows only the app's own scripts.

**Web and Android targets.** `src/web` and the Vite web/mobile configs build Tradexium Charts: the
same Meridian engine, studies, drawings and themes running in a browser with a service worker for
offline caching. `mobile/` wraps the phone layout in Capacitor for Android. Both are analysis only.

### Build commands

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server plus Electron, recompiling the main process and waiting for port 5199 |
| `npm run typecheck` | Strict TypeScript check for the renderer, web and Electron projects |
| `npm test` | Automated tests across `src/`, `electron/`, `shared/`, Meridian, web and mobile |
| `npm run build` | Typecheck, build the renderer with Vite, compile Electron and embed endpoints |
| `npm run check` | Typecheck, tests and build in one go |
| `npm run dist:win` | Build and package the Windows NSIS installer into `release/` |
| `npm run build:web` | Build Tradexium Charts for the browser and the phone web layout |
| `npm run mobile:build` | Build the Android web bundle (requires JDK 21 and the Android SDK, plus `npm ci --prefix mobile`) |

The CI workflow runs `npm ci`, `npm ci --prefix mobile`, `npm run typecheck`, `npm test` and
`npm run build` on Windows. Releases are built only for Windows; the installer is not code-signed yet,
so Windows SmartScreen shows its usual warning on first launch. Tradexium checks GitHub for updates at
startup and every four hours, downloads in the background, and installs only when you choose
**Restart to update** or quit; it never restarts itself while your copier, signals or guards are live.

See [Architecture](docs/development/architecture.md) for the module map and data flow, and
[MT5 web protocol notes](docs/development/mt5-web-protocol.md) for the broker protocol details.

---

## Get it running

Download the Windows installer from the [releases page](https://github.com/cyenite/Tradexium/releases)
(`Tradexium-Setup-<version>.exe`). Release builds are not signed yet, so on first launch click
**More info → Run anyway**. The [Getting started guide](docs/getting-started.md) covers install,
updates and first login in detail.

| Requirement | Minimum |
|---|---|
| Operating system | Windows 10 or later |
| Memory | 4 GB RAM (8 GB recommended with many charts) |
| Network | A stable internet connection to your broker or exchange |
| Account | An MT5 account, cTrader account, or Bybit / Binance API key. No account is needed to try the charts with the Tradexium Feed |

Prefer building it yourself? You need [Node.js 22.12 or later](https://nodejs.org/) and Git:

```bash
git clone https://github.com/cyenite/Tradexium.git
cd Tradexium
npm ci
npm run dev
```

To make the Windows installer (run on Windows):

```bash
npm run dist:win
```

The output is written to `release/`. Then log in with **File → Login to Trade Account** (or **Log in**
in the top right), search for your broker's server, and start on a demo account. If you would rather
just look around, the starter EURUSD chart already shows live data from the Tradexium Feed while the
status line says **Analysis only**.

### A few shortcuts worth learning first

| Keys | What it does |
|---|---|
| <kbd>F9</kbd> | New order |
| <kbd>Ctrl</kbd>+<kbd>1</kbd> … <kbd>Ctrl</kbd>+<kbd>7</kbd> | Trading, Trade Copier, Signals, Automation, Journal, Accounts, Settings |
| <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>A</kbd> | Switch between trading and analysis mode |
| <kbd>Ctrl</kbd>+<kbd>I</kbd> | Open or close the AI Agent |
| <kbd>Ctrl</kbd>+<kbd>M</kbd> / <kbd>Ctrl</kbd>+<kbd>D</kbd> / <kbd>Ctrl</kbd>+<kbd>N</kbd> / <kbd>Ctrl</kbd>+<kbd>T</kbd> | Market Watch, Data Window, Navigator, Trading Panel |
| <kbd>Ctrl</kbd>+<kbd>B</kbd> | Objects List (drawings and indicators) |
| <kbd>Alt</kbd>+<kbd>B</kbd> | Depth of Market |
| <kbd>Alt</kbd>+<kbd>Enter</kbd> | Maximise the active chart |
| <kbd>Tab</kbd> / <kbd>Shift</kbd>+<kbd>Tab</kbd> | Next / previous chart |
| Type on a chart | A symbol name opens symbol search, a number changes the timeframe |
| <kbd>/</kbd> | Open the Indicators dialog |
| <kbd>Ctrl</kbd>+<kbd>Z</kbd> / <kbd>Ctrl</kbd>+<kbd>Y</kbd> | Undo and redo on the chart |
| <kbd>Alt</kbd>+<kbd>T</kbd> / <kbd>Alt</kbd>+<kbd>H</kbd> / <kbd>Alt</kbd>+<kbd>J</kbd> | Trend line / horizontal line / horizontal ray |
| <kbd>Alt</kbd>+<kbd>1</kbd> / <kbd>Alt</kbd>+<kbd>2</kbd> / <kbd>Alt</kbd>+<kbd>3</kbd> | Bar chart / candlesticks / line chart |
| <kbd>Ctrl</kbd>+<kbd>,</kbd> | Settings |

The full list, with every chart, window and drawing shortcut, is in
[Keyboard shortcuts](docs/user-guide/keyboard-shortcuts.md).

## Documentation

The guides are published with search at
**[cyenite.github.io/Tradexium/docs](https://cyenite.github.io/Tradexium/docs/)**. The same pages are
in this repository:

| Guide | Contents |
|---|---|
| [Getting started](docs/getting-started.md) | Install, build, log in and find your way around |
| [Trading](docs/user-guide/trading.md) | Market Watch, charts, layouts, orders and trading from the chart |
| [Connections](docs/user-guide/connections.md) | Every broker, exchange and data service, compared |
| [Accounts and brokers](docs/user-guide/accounts-and-brokers.md) | Logging in, saved accounts, broker detection, cTrader, Bybit and Binance accounts |
| [AI Agent](docs/user-guide/ai-agent.md) | Connecting a model, chart reads, strategy backtests, forecasts and what the agent may not do |
| [Backtesting](docs/user-guide/backtesting.md) | Backtest sessions, placing orders, fills and statistics |
| [Risk and automation](docs/user-guide/risk-and-automation.md) | Risk-based orders, chart risk planner, position management and equity guards |
| [Trade Copier](docs/user-guide/trade-copier.md) | Copying trades between accounts |
| [Signal API](docs/user-guide/signal-api.md) | Webhook reference for TradingView and bots |
| [Keyboard shortcuts](docs/user-guide/keyboard-shortcuts.md) | Shortcut reference |
| [Troubleshooting](docs/troubleshooting.md) | Common problems and their fixes |
| [Architecture](docs/development/architecture.md) | How Tradexium is built |
| [MT5 web protocol notes](docs/development/mt5-web-protocol.md) | How the MT5 web client works |
| [Testing](docs/development/testing.md) | Automated tests and manual verification |
| [Roadmap](docs/roadmap.md) | Known gaps and planned work |
| [Design system](docs/design-system/README.md) | Tokens, components and the rules for layout, charts, orders and the agent |

The feature list is also on the website:
[cyenite.github.io/Tradexium/features.html](https://cyenite.github.io/Tradexium/features.html).

## Project status

Tradexium is young software, currently at **2.4.0**. Its behaviour has been verified mainly against
the MetaQuotes demo server, with brokers including FTMO, Pepperstone and XM confirmed reachable and
their accounts tested. Margin figures, trade history arrows on the chart, reports, more indicator
and object controls and even broader broker coverage are still in progress; the
[roadmap](docs/roadmap.md) lists what is missing and what is deliberately not planned (MQL5 Expert
Advisors, MetaEditor, broker deposits and withdrawals). Reports from other brokers and prop firms are
very welcome.

## Contributing

Contributions of every size are welcome: bug reports, broker compatibility reports, documentation and
code. Read the [contributing guide](CONTRIBUTING.md) to get started, and follow the
[code of conduct](CODE_OF_CONDUCT.md). Please report security issues privately as described in
[SECURITY.md](SECURITY.md).

If Tradexium saves you a subscription or two, a star on the repo is a lovely way to say thanks. You
can also [buy me a coffee](https://buymeacoffee.com/cyenite).

## Author

**Navmansh Sen** created and maintains Tradexium: the desktop app, the Meridian chart engine, the
MT5 web-protocol client, the automation engines and the Android/web chart builds. The author is shown
in the app itself under **Settings → About**, alongside the update state, the active trade server and
the walkthrough button.

![Settings, About: Tradexium — 'A Windows trading terminal modelled on the MetaTrader 5 desktop workflow', Author Navmansh Sen, Updates, Trade server Connected to XM Global Limited server build 5660, the MetaTrader trademark notice, Check for updates and Show the walkthrough](https://i.imageupload.app/b49a088746b9c4b69b8f.png)

<sub>Settings → About: author Navmansh Sen, update state, trade server and the walkthrough.</sub>

## Licence

Tradexium is created and maintained by **Navmansh Sen**. It is released under the
[GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0-only). Versions up to and including 0.3.0
were released under the MIT License and remain available under it. The move to AGPL lets Tradexium run
Pine Script indicators with [PineTS](https://github.com/LuxAlgo/PineTS), which is itself AGPL-3.0.
Third-party components and their licences are listed in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Pine Script indicators you import keep their own authors' licences. Tradexium shows each script's
licence and author when you import it, and stores the script on your computer only.

MetaTrader and MetaQuotes are trademarks of MetaQuotes Ltd. cTrader is a trademark of Spotware Systems
Ltd. TradingView is a trademark of TradingView, Inc. Bybit, Binance, Hyperliquid and all other broker
and exchange names and logos are trademarks of their respective owners, shown only to say which
services Tradexium can connect to. Tradexium is an independent project and is not affiliated with,
endorsed by or sponsored by MetaQuotes Ltd., Spotware Systems Ltd., TradingView, Inc. or any broker or
exchange.
