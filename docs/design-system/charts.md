# Charts

The chart is a direct-manipulation surface. Everything on it can be grabbed, and nothing needs a dialog to move.

## Navigation

| Gesture | Result |
| --- | --- |
| Drag on the plot | Pan through time. With a manual price scale the drag also moves price. |
| Release a drag at speed | The chart keeps gliding and slows down (see Motion, Inertia) |
| Wheel over the plot or time axis | Zoom time around the bar under the pointer. With Auto Fit Data on, the price scale zooms by the same ratio around the price under the pointer, so candles grow wider and taller together; panning refits it to the visible candles. |
| Shift + wheel, or a sideways wheel | Pan through time |
| Drag the price axis | Stretch or squeeze the price scale around its centre. The scale becomes manual. |
| Wheel over the price axis | Zoom only the price scale, around the price under the pointer. The scale becomes manual. |
| The "A" button at the foot of the price axis | Toggle Auto Fit Data on (lit) or off (dimmed) |
| Drag the time axis | Stretch or squeeze the bars |
| Double-click an axis | Reset that axis: the price scale back to Auto Fit Data around the visible candles, the time scale back to its default zoom (the default view opens with 80 bars across the plot, on every timeframe and pane width) |
| Home or End | Back to the latest bar, default zoom, automatic price scale |
| Drag a pane splitter | Resize an indicator pane |
| Arrow left and right | Pan 3 bars, or 12 with Shift |
| Arrow up, `+` | Zoom in. Arrow down, `-`: zoom out |
| Escape | Drop the current tool, selection, measure, plan or popover |
| Delete | Remove the selected drawing |

Rules:
- The axes are controls. Show `ns-resize` on the price axis and `ew-resize` on the time axis, and tint them with `card` on hover.
- Zoom keeps the bar under the pointer where it is.
- The view cannot be panned so far that fewer than 30% of the visible bars are data.
- A view pinned to the latest bar stays pinned as bars arrive. Panning unpins it.
- An automatic price scale fits the visible bars and any line marked as "keep in view" (open orders, a plan). Overlay indicator plots outside the visible candles' high/low do not stretch it.

## Hit testing

Hit tests run in pixels, not in price and time, so the grab distance is the same at every zoom.
- A line, a level or a draggable order line is hit within 6px.
- Handles on a selected drawing are 11px.
- Draggable order lines win over drawings, and the newest drawing wins over older ones.
- The cursor says what a press will do: `crosshair` on the plot, `move` over a drawing, `ns-resize` over a draggable price line, `grabbing` while dragging.

## Drawings

- Pick a tool, then press and drag, or click twice. The draft follows the pointer in `accent-ink` until it is placed.
- A placed drawing is selected: it shows its handles and a small bar with colours and Delete.
- Drag the body to move, a handle to reshape. Magnet mode snaps to open, high, low and close.
- Drawings belong to the symbol and are saved as they change. Each change is one undo step.
- A drawing whose anchor is ahead of a backtest's clock is hidden until the clock reaches it.

## Lines you can drag

Stops, targets, pending orders, alerts and the plan are lines on the chart with a label on the left and a value on the right.
- Drag a line and its numbers update as it moves: price, distance in pips, money at risk, and the resulting volume when size is risk based.
- Entry is `accent-ink`, stop is `down`, target is `up`. Text on the label is `on-signal`.
- A line that is being dragged never commits until release. Escape cancels.

## Overlays

- The plot is an SVG with a fixed `viewBox` for candles and series, and HTML overlays positioned in percent of the plot for everything else.
- Grid lines are `.gridline` at each price label.
- The ask price is a dotted line across the plot above the market, and the bid price is a dotted line where the latest candle is, each with a `.pricetag` on the axis: the bid tag in `up` or `down` by the last bar's direction, the ask tag in the theme's ask-line colour.
- The crosshair shows price on the price axis and time on the time axis, and feeds the Data Window.

## Marks made by the agent and by a backtest

- A zone is a tinted `accent-soft` box with an `accent-ink` edge and its name: "Z1 Asia range".
- A watch on a price is a dashed `accent-ink` line with a solid tag at the right edge: "W2 Sweep of Asia low".
- A closed simulated trade is an entry mark, a dashed path and an exit mark with its result in R, coloured `up-t` or `down-t`.
- While the agent reads a chart, its cell gets an `accent-ink` outline and a scan sweep, and a pill in the top bar says what it is doing.
- A chart in a backtest never shows a bar after the clock, and while a run exists the top bar carries the "Simulated trades" tag.

## Multiple charts

- Charts in a layout share symbol, crosshair and time unless the person unlinks them.
- The focus chart is the large one. See Layout for the arrangement.
- Each chart pans and zooms on its own.
