# Brand

Tradexium is the open trading terminal. The name is one word with a capital T.

## The mark

A ring that has come all the way round and stays open at the upper right, ending beside a live dot, with an M inside it.

- The ring is a price line that never closes: the market is open, and so is the source.
- The dot is the last price. It is the only green in the mark, and it is `good`, the colour the app uses for live, on and connected.
- The M is the letter at the centre of the mark.

Construction, on a 120 unit square: ring radius 44 and stroke 15 with round caps, running clockwise from just before 3 o'clock round to half past 12; the dot sits in the gap at 2 o'clock with a radius a little over half the stroke; the M's stems and diagonals use a stroke of about three quarters of the ring's, also with round caps and joins.

## The app icon

The mark on a dark tile: an 824 unit rounded square (radius 185) centred on a 1024 canvas, filled from `#232327` down to `#0E0E10`, with a hairline highlight along the top edge and a soft shadow. The M is `#F5F5F7`.

## The wordmark

"Tradexium" in monoline letters drawn on the same stroke as the mark, with round caps and joins. The O is the mark's ring and dot without the centre letter. There is no typeface behind it: the letters are paths, so the wordmark looks the same everywhere. The shipped wordmark artwork needs to be redrawn for Tradexium; until it is, prefer the mark alone where the name is introduced.

Use the wordmark where the name is introduced (the README, the site header, About, the sign-in cover). Use the mark alone where space is short (the window icon, the docs sidebar, a favicon).

## Colours

| Name | Value | Use |
| --- | --- | --- |
| Signal blue | `#0A84FF`, lightening to `#4DA8FF` along the ring | The ring. The same blue is the app's default accent. |
| Live green | `#30D158` | The dot, and nothing else in the brand. |
| Ink | `#0E0E10` | The icon tile and dark grounds. |
| Paper | `#F5F5F7` | The M and the letters on a dark ground. |
| Graphite | `#1D1D1F` | The letters on a light ground. |

The brand colours do not follow the person's accent setting. A trader who picks a purple accent still sees a blue ring.

## Files

| File | What it is |
| --- | --- |
| `build/icon.svg` | The app icon. `npm run icons` renders `build/icon.png` and the sizes in `build/icons/`. |
| `src/assets/brand/tradexium-mark.svg` | The mark for use in the app. The M is `currentColor`. |
| `src/assets/brand/tradexium-wordmark.svg` | The wordmark for use in the app. The letters are `currentColor`. |
| `docs/images/brand/tradexium-wordmark-dark.svg`, `-light.svg` | The wordmark with fixed colours, for the README and the site. |
| `docs/images/brand/tradexium-mark.svg` | The mark with a neutral M that reads on dark and light grounds. |
| `docs/images/brand/social-preview.html`, `docs/images/social-preview.png` | The 1280 by 640 card for link previews: the tagline on the site's light ground over the Trade mode screenshot. Render the PNG from the HTML with headless Chrome at 1280 by 640, scale 1, with network access for its font (Instrument Sans, as on the site). Upload the PNG in the repository's Settings, Social preview; GitHub has no API for it. |

## Rules

- Keep clear space of two stroke widths around the mark and the wordmark.
- Do not draw the mark smaller than 16px or the wordmark narrower than 96px. Below 24px use the app icon's own small sizes.
- Do not recolour the ring or the dot, close the ring, move the dot, rotate the mark or set the M in a typeface.
- Do not put the wordmark in a sentence. In running text write "Tradexium" in the text face.
- Write the name exactly as "Tradexium" in new text.
- The tagline is "The open trading terminal." with a full stop. It may stand alone under the wordmark.

## Identifiers that stay fixed

These are identifiers that are stored on disk, registered with another service or part of a file format. Renaming any of them would lock people out of their own data or break a link that someone depends on, so they stay fixed once shipped.

| Identifier | Why it stays |
| --- | --- |
| The settings folder `Tradexium` and the runtime app name behind it | Saved passwords, API keys and the sync key are encrypted with a keychain entry filed under that name. |
| The app id `io.github.cyenite.tradexium` and the package name `tradexium` | Installers upgrade in place only while these match. |
| The link scheme `tradexium://` and the redirect path `/tradexium/ctrader` | They are registered with the services that call back into the app, and in people's own cTrader applications. |
| Sync formats, the `.ot5sync` extension and the GitHub App `tradexium-sync`, shown by GitHub as "Tradexium Sync" | Existing sync data and repositories use them, and the app asks people to check that GitHub's page shows that exact name. |
| The MCP server name `tradexium` and its tool names | Agents and their allow lists refer to them. |

Release links point at `github.com/cyenite/Tradexium`.
