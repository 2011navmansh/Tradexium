# Troubleshooting

Start with **Toolbox → Journal**. It records connection events, logins and the broker's answer to every
order. Right-click it and choose **Copy All** to include it in a bug report, after removing anything
personal.

## Installation and start-up

### Windows SmartScreen blocks the installer

Choose **More info → Run anyway**. Builds are not yet code-signed.

## Logging in

### My server is not in the list

The list comes from MetaQuotes' public directory and is refreshed weekly. Type the full server name
exactly as your broker gives it and press Enter. If the server still cannot be found, enter your
broker's MT5 web trading address under **Advanced**. See
[Accounts and brokers](user-guide/accounts-and-brokers.md#entering-the-address-yourself).

### "Could not find the address of …"

Tradexium could not find a web trading address for the server. Ask your broker for its MT5 web terminal
address (often labelled "WebTrader") and enter it under **Advanced**. Please also send us a
[broker compatibility report](https://github.com/cyenite/Tradexium/issues/new?template=broker_report.yml)
so other users get it automatically.

### Login fails with an authentication error

- Check the login, password and server. Investor (read-only) passwords can log in but cannot trade.
- Accounts with two-factor authentication need a fresh one-time code.
- After many attempts in a short time, brokers can refuse logins for a few minutes. Wait, then try once.

### Logging in elsewhere disconnects Tradexium

A broker allows one web session per login. Logging in to the same account from another web terminal,
or from a second copy of Tradexium, can end the existing session. Use one session per account.

### "Save password securely" is greyed out

No secure key store is available. Tradexium never falls back to storing passwords in plain text.

### Saved passwords stopped working after upgrading

Saved passwords are encrypted with a key tied to the application's storage name. Upgrading within
Tradexium keeps that name, so saved passwords still open. Only an upgrade from a much older development
build needs each password entered once more, with **Save password securely** ticked.

## Trading

### An order was rejected

The Journal shows the broker's return code and message. Common causes:

| Message | Meaning |
|---|---|
| Invalid stops | The stop loss or take profit is too close to the price, or on the wrong side |
| Invalid volume | The volume is below the minimum, above the maximum, or not a multiple of the step |
| Market closed | The symbol is not trading now |
| No money | Not enough free margin |
| Requote, off quotes | The price moved; try again |
| Trade disabled | Trading is disabled for the account or the symbol (for example an investor login) |

### "Outcome unknown" after a disconnection

The connection dropped before the broker confirmed the order. Tradexium never sends the order again on
its own. Check **Toolbox → Trade** and **History** after reconnecting to see whether it was filled.

### Margin and free margin show no value

Margin is not yet calculated by Tradexium, so these values are shown as unavailable rather than as a
wrong figure. Balance, equity and profit are live. See the [roadmap](roadmap.md).

### Automation, copying or signals did nothing

These engines run inside Tradexium. Check that:

- Tradexium is running and connected to every account involved, with saved passwords;
- the copier, follower or signal source is **Enabled** and not in dry-run mode;
- no equity guard has tripped (Automation workspace);
- the signal server is enabled and not paused (Signals workspace).
