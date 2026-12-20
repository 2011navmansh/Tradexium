# Getting started

This guide takes you from a fresh download to your first chart and order.

## System requirements

| | Minimum |
|---|---|
| Operating system | Windows 10 or later |
| Memory | 4 GB RAM (8 GB recommended with many charts) |
| Network | A stable internet connection to your broker |
| Account | An MT5 account with a broker that offers MT5 web trading, a cTrader account, or a Bybit or Binance account |

Passwords you choose to save are encrypted for your Windows account.

## Installing

### From a release

Download the installer for your platform from the
[releases page](https://github.com/cyenite/Tradexium/releases):

| Platform | File | How to install |
|---|---|---|
| Windows | `Tradexium-Setup-<version>.exe` | Run the installer |

Release builds are not yet signed with a publisher certificate. Windows SmartScreen asks once on
first launch:

- **Windows:** choose **More info → Run anyway**.

### Updates

Tradexium checks GitHub for a new release when it starts and every four hours, and reports what it
finds in the Journal. **Help → Check for Updates** checks now, and **Tools → Options** turns the
automatic checks and downloads off.

- **Windows:** the update downloads in the background. Choose **Restart to update**
  in the status bar to install it now, or it installs when you quit. Tradexium never restarts by
  itself, because the trade copier, signal API and equity guards stop while it is closed.

### From source

You need [Node.js](https://nodejs.org/) 22.12 or later and Git.

```bash
git clone https://github.com/cyenite/Tradexium.git
cd Tradexium
npm ci
npm run dev
```

To build the Windows installer:

```bash
npm run dist:win     # NSIS installer (run on Windows)
```

The output is written to `release/`. For the Android app, install a JDK 21 and the Android SDK, then
run `npm ci --prefix mobile` and `npm run mobile:build` from the repository root.

## Logging in

1. Choose **File → Login to Trade Account**, or click **Log in** in the top-right corner.
2. In **Server**, type part of your broker's name or trade server, for example `ftmo` or
   `MetaQuotes`, and choose your server from the list. Your broker shows the server name in its
   account email and client area.
3. Tradexium looks up the server's address. A green tick shows the broker and the address it will
   connect to.
4. Enter your **login** and **password**. Fill in **One-time code** only if your account uses
   two-factor authentication.
5. Optionally give the account a **label**, and tick **Save password securely** to log in
   automatically next time. For a prop firm account, also tick
   [Generate unique CID](user-guide/accounts-and-brokers.md#unique-client-id-for-prop-firm-accounts).
6. Choose **Login**.

If Tradexium cannot find your server, or asks you to approve an address, read
[Accounts and brokers](user-guide/accounts-and-brokers.md#how-tradexium-finds-your-broker).

To practise without risk, use a demo account. The `MetaQuotes-Demo` server is available to everyone.
Open an account on it from the MetaTrader 5 mobile or desktop app.

## A tour of the window

```
┌ Menu bar ───────────────────────────────────────────────────────────────┐
│ Workspaces: Trading · Trade Copier · Signals · Automation    Account ▾ │
│ Toolbar: panels, New Order, chart tools, timeframes                     │
├──────────────┬──────────────────────────────────────────────────────────┤
│ Market Watch │                                                          │
│              │                   Charts                                 │
├──────────────┤                                                          │
│ Navigator    ├──────────────────────────────────────────────────────────┤
│              │ Toolbox: Trade · Exposure · History · Journal             │
├──────────────┴──────────────────────────────────────────────────────────┤
│ Status bar                                                              │
└─────────────────────────────────────────────────────────────────────────┘
```

- **Workspaces.** The tabs below the menu bar switch between Trading, Trade Copier, Signals and
  Automation (Ctrl+1 to Ctrl+4). The engines behind each workspace keep running while you use another
  one.
- **Account switcher.** The chip in the top-right corner shows the active account and whether it is a
  demo or real account. Click it to switch accounts.
- **Market Watch** lists live quotes. Double-click a symbol to open an order, drag it onto the chart
  area to open a chart, or right-click it for more actions.
- **Navigator** lists your saved accounts and the indicators. Click an account to log in to it.
  Click an indicator to add it to the active chart.
- **Toolbox** shows open positions and orders (**Trade**), net exposure, account history and the
  **Journal**, which records connection events and the result of every order.

Right-click anywhere for actions related to what you clicked. The
[keyboard shortcuts](user-guide/keyboard-shortcuts.md) follow MetaTrader 5.

## Placing your first order

1. Press **F9**, or choose **New Order** on the toolbar.
2. Choose the symbol, volume and optional stop loss and take profit.
3. Choose **Sell by Market** or **Buy by Market**.

The result appears in the dialog and in the Journal. The position appears in **Toolbox → Trade** and
on the chart, where you can drag its stop loss and take profit. See [Trading](user-guide/trading.md)
for pending orders, chart trading and risk-based sizing.

## Where Tradexium stores data

Tradexium keeps its settings in the standard application data directory:

| Platform | Location |
|---|---|
| Windows | `%APPDATA%\Tradexium` |

The folder is named `Tradexium`. Renaming it would lock the app out of the passwords and keys it
saved there, so it stays.

Passwords are only written to disk when you choose **Save password securely**. They are then encrypted
with your operating system's keychain. The data directory also holds connection settings, saved
accounts, automation and copier state, webhook settings and the signal log. Chart layouts and Market
Watch sets are stored with the interface's local storage in the same directory.
