# Tradexium Session Handoff — Crosshair/Plus-Button + Smooth Scale Zoom
(Date: 20 Dec 2026, session continued in a new window if needed)

## PROJECT
- Repo: `C:\Projects\Tradexium` (Electron + React trading terminal "Tradexium" v2.5.0).
- Chart engine: `C:\Projects\Tradexium\packages\meridian-charts\src\` — main file `chart.ts` (~4700 lines, class `MeridianChart`).
- Host chart component: `C:\Projects\Tradexium\src\components\chart\ChartWindow.tsx`.
- Commands: `npm run typecheck`, `npm test` (tsx --test), `npm run dev` (Electron+vite), `npm run dev:web`.

## USER'S REQUESTS (clarified via questions + TradingView screenshots)
1. **Smooth wheel zoom on the VERTICAL (price) scale** — scroll wheel over price axis should zoom
   the price scale smoothly (no delay/jump, "120Hz smooth"). Was instant per wheel event (jerky).
2. **TradingView-style "+" (plus) button concept** (user gave 5 TradingView screenshots):
   - Crosshair with dashed lines; cursor becomes a crosshair (+).
   - On the price scale at the crosshair's price: a badge with a ⊕ (circle-plus) button + the price.
   - Clicking ⊕ opens a menu with 5 actions at that price (like TradingView):
     * Add alert at <price>
     * Sell <symbol> @ <price> limit
     * Buy <symbol> @ <price> stop
     * Add order on <symbol> at <price>…
     * Draw horizontal line at <price>
   - "Draw horizontal line" draws a horizontal line with a price badge (user's image 5: blue line + blue badge).
   - ALL options must work ("sare works krne chiye").
3. **Colors**: user's software is a BLACK/DARK theme; remove black-gray from the + button and the
   price badge → make them **white** ("kala gray hata ke bilkul safed", "badge bhi safed").
4. **Verification**: user wants everything verified by the agent itself ("bilkul verify karke,
   check karke khud"). User tests by running the app himself too.

## USER'S WORKING PREFERENCES (important!)
- Speaks Hinglish; wants FAST work.
- If anything unclear → ASK him (he answers quickly, invites questions: "puch le jo samajh na aaye").
- **Edits: ONE AT A TIME, step by step** (so an API error doesn't break a big batch). He said this explicitly.
- He may open new sessions by mistake; handoff files like this help.

## WORK ALREADY DONE (all edits applied, typecheck re-run pending at time of writing)
### A. `packages/meridian-charts/src/chart.ts`
1. `MeridianChartOptions`: added `onScalePriceAction?(action: ScalePriceAction, price: number): void;`
   and exported `export type ScalePriceAction = 'alert' | 'sell' | 'buy' | 'order' | 'draw-line';`
2. `type ViewMotion = 'glide' | 'zoom' | 'scale-zoom' | 'return';` (added 'scale-zoom').
3. New constants near ZOOM_NOTCH: `SCALE_ZOOM_NOTCH = 1.15`, `SCALE_ZOOM_EASE_MS = 60`.
4. New fields next to `private wheel = ...`: `scaleZoomPending = 0`, `scaleZoomPane: Pane | null = null`,
   `scalePriceAction: ((action: ScalePriceAction, price: number) => void) | null`.
5. Constructor: `this.scalePriceAction = options.onScalePriceAction ?? null;` (after drawingTemplates).
6. `onWheel`: price-scale branch now calls `this.easeScaleZoom(Math.max(-2, Math.min(2, deltaY)), pane)`
   (was instant `pane.scale.stretch(...)`).
7. New method `easeScaleZoom(notches: number, pane: Pane)`: eased rAF motion ('scale-zoom'),
   exponential ease `1 - exp(-elapsed/60)`, respects `isMotionReduced` (instant stretch then),
   notches joining an active motion accumulate in `scaleZoomPending`.
8. `onPointerDown`: NEW first check — press on the scale's ⊕ badge (`scaleButtonAt(this.hover ?? p)`,
   hit radius 12) → `openScalePriceMenu(price, p)`; works in ALL cursor modes (placed BEFORE the
   `isCrosshairMode` early-return).
9. `paintCrosshair`: REMOVED the old floating "+" circle (was at plotWidth-16, gray surfaceRaised).
   The ⊕ now lives inside the white price badge (priceTag).
10. Replaced `crosshairButtonAt` with:
    - `scaleButtonAt(hover)`: returns `{ x: plotWidth + 17, y: crosshairY(hover) }` when a crosshair
      shows (hover on chart, no tool/drag). Null otherwise.
    - `openScalePriceMenu(price, at)`: uses `openMenu(this.main, max(4, at.x-190), max(4, at.y+14), [...])`
      with entries: Add alert (icon 'alert'), Sell limit (icon 'stop'), Buy stop (icon 'play'),
      Add order (icon 'settings'), separator, Draw horizontal line (icon 'horizontal-line').
      Labels include the formatted price via `this.axisText(this.panes[0], price)` and `this.symbol`.
    - `runScalePriceAction(action, price)`: for 'draw-line' ALWAYS commits a real drawing:
      `this.commit('horizontal-line', [{ time: timeScale.timeAt(timeScale.slotAt(round(plotWidth*0.55))), price }], true)`
      (commit() checkpoints internally); then calls `this.scalePriceAction?.(action, price)` for the host.
11. `priceTag(pane, y)` rewritten: WHITE badge — fill `#ffffff`, ink = `readableTextOn('#ffffff', this.theme)`;
    ⊕ button drawn as ring (arc r=6.5 at x=plotWidth+17) + plus strokes; price text at plotWidth+28.
    (Was: theme.ui.muted gray fill, text at plotWidth+8.)

### B. `src/lib/chart-menu.ts`
- `function addAlert(symbol, price, digits)` → `export function addAlert(...)` (was private).

### C. `src/components/chart/ChartWindow.tsx`
- Import changed to `import { addAlert, chartMenu, liteChartMenu } from '../../lib/chart-menu';`
  plus new `import { newOrder } from '../../lib/commands';`
- In the `new MeridianChart(...)` options (after `drawingTemplates: drawingTemplateStore,`):
  ```ts
  onScalePriceAction: (action, price) => {
    if (action === 'alert') addAlert(current.symbol, price, symbolDigits(current.symbol));
    else if (action !== 'draw-line') newOrder(current.symbol);
  },
  ```
  NOTE: sell/buy/order open the order ticket via `newOrder(symbol)` — the price is NOT prefilled
  into the ticket (future improvement: pass price into the order dialog if TradeSheet supports it).

## TYPECHECK STATUS
- First `npm run typecheck` FAILED with 3 errors (TS2551/TS2740) — cause: `easeScaleZoom` was typed
  with `PriceScale` instead of `Pane`. BOTH FIXED (field `scaleZoomPane: Pane | null`, param `pane: Pane`).
- Second typecheck run was STARTED in background (shell sh_2945c0873001uD4voZNJWPZwOI) — CHECK ITS RESULT.
  If clean → run `npm test` next.

## REMAINING WORK (in order)
1. **Confirm typecheck passes** (`npm run typecheck` in C:\Projects\Tradexium).
2. **Run `npm test`** — existing suite must stay green (test glob covers meridian-charts src).
3. **Empirically verify the new behavior** (user demanded self-verification). Plan:
   - jsdom was installed `--no-save` (node_modules has it; package.json unchanged). Build a harness
     test (e.g. `packages/meridian-charts/src/chart-interaction.test.ts` or a scratch tsx script) that:
     a. creates a fake document/window/canvas-2d-context (jsdom + a recording 2d stub),
     b. instantiates `MeridianChart` with a stub DataProvider (getBars returns ~100 bars),
     c. dispatches pointermove near the price scale → assert overlay ctx drew a WHITE badge
        (fillStyle '#ffffff') with a ⊕ ring (arc r 6.5) + price text,
     d. dispatches pointerdown on the ⊕ (x = plotWidth+17, y = crosshair y) → assert a menu popup
        appeared in the DOM (`.mc-menu-popup` with 6 entries incl. 'Draw horizontal line at ...'),
     e. click 'Draw horizontal line' entry → assert a drawing of type 'horizontal-line' exists
        (`chart.drawings()`),
     f. dispatch a wheel event over the price scale (x >= plotWidth) → assert the pane's scale range
        changed AND that motion eased over multiple frames (scaleZoomPending > 0 right after,
        converges to 0; scale min/max changed smoothly, e.g. after 1 event the span grows by ~15%
        total, not instantly).
   - Alternatively/simply: run `npm run dev:web` and check in a browser if the new session has a
     browse tool (this session's browse tools were unavailable).
4. **Optional polish** (only if user asks): prefill price into the order ticket for sell/buy/order;
   decide whether the transient `crosshairLinePrice` (double-click-to-remove dotted line) should stay
   (it still exists; nothing sets it anymore except dblclick removal).
5. Tell the user what to test himself: scroll wheel over price axis (smooth), hover near scale
   (white badge + ⊕), click ⊕ (menu with 5 options), each option works, 'Draw horizontal line'
   draws a line with price badge.

## KEY TECHNICAL FACTS (for quick orientation)
- `MeridianChart` draws on 2 canvases: main (`this.context`) + overlay (`paintOverlay` → paintCrosshair).
- Crosshair: dashed lines (settings.crosshairStyle/Width/Color), `priceTag` (price badge) + `timeTag`.
- `Pane` = { id, weight, scale: PriceScale, top, height, legend }; panes[0] is the price pane.
- Price scale width: `axisWidth` (default 64, measured dynamically via `measureAxis()`).
- View motion system: `startMotion(kind, step)` rAF loop; kinds glide/zoom/scale-zoom/return.
- Drawing tools: `toolDefinitions` in `drawings/tools.ts`; 'horizontal-line' is a ONE-anchor tool
  (`one('horizontal-line', ...)`) with option showPrice (default true) → line + price label.
- `commit(type, anchors, isFromUser)` creates a SerializedDrawing, checkpoints undo, emits 'drawings'.
- Host chart menu already had `addAlert` (price alerts store `priceAlerts`, condition bidAbove/bidBelow).
- `newOrder(symbol?)` in `src/lib/commands.ts` opens the order dialog (`openDialog({ kind: 'order', ... })`).
- A question file was left at `C:\Users\2011\plus-button-question.txt` (user never answered Q1 in it;
  he answered with screenshots instead — default taken: ⊕ badge always at the crosshair price on scale).

## USER MESSAGE STYLE
Hinglish, casual ("bhai", "jaldi"). Keep replies short, concrete, file-path clear. Ask when unsure.