import { timeUnits } from './timeframes';

// Horizontal geometry. Bars are placed by index ("logical" position), so market closures leave
// no gaps; times outside the loaded bars are extrapolated with the bar interval.

// The default view a fresh chart, "Reset chart view" and a reset of the time axis open on: this
// many bars across the plot, whatever the pane width or timeframe. TradingView's default is a
// fixed 6px bar gap, which on a wide desktop pane squeezes in over two hundred bars and reads as
// a thin strip; a fixed bar count keeps the candles as wide relative to the pane, like a chart
// zoomed in to a comfortable swing count.
export const DEFAULT_VISIBLE_BARS = 80;

// Bar spacing before the plot has a width to divide across the default bars.
export const DEFAULT_TIME_SPACING = 8;

// TradingView never zooms past two bars across the plot, and keeps at least two bars on screen
// whichever way the view is panned: the right edge may sit up to (visible bars - 2) past the
// newest bar, and the left edge at most one bar short of the oldest.
export const MIN_VISIBLE_BARS = 2;

export class TimeScale {
  // Logical index at the right edge of the plot.
  rightEdge = 0;
  interval = 60_000;
  private times: number[] = [];
  private _width = 0;
  private _spacing = DEFAULT_TIME_SPACING;
  // While true the spacing follows the default view's bar count for the current width, so a pane
  // resize keeps that count; any explicit spacing, zoom step or fit turns it off until the next
  // reset.
  private isDefaultSpacing = true;
  readonly minSpacing = 0.5;
  rightMarginBars = 10;

  get width(): number {
    return this._width;
  }

  set width(value: number) {
    this._width = value;
    if (this.isDefaultSpacing) this.applyDefaultSpacing();
  }

  get spacing(): number {
    return this._spacing;
  }

  set spacing(value: number) {
    this._spacing = value;
    this.isDefaultSpacing = false;
  }

  // Returns the bar spacing to the default view across the current plot width. The chart pairs
  // this with `scrollToEnd` for its reset commands.
  resetSpacing(): void {
    this.isDefaultSpacing = true;
    this.applyDefaultSpacing();
  }

  private applyDefaultSpacing(): void {
    this._spacing = this._width > 0
      ? Math.max(this.minSpacing, Math.min(this.maxSpacing, this._width / DEFAULT_VISIBLE_BARS))
      : DEFAULT_TIME_SPACING;
  }

  // As TradingView: zoomed in until two bars fill the plot.
  get maxSpacing(): number {
    return Math.max(this.minSpacing, this.width / MIN_VISIBLE_BARS);
  }

  get count(): number {
    return this.times.length;
  }

  get lastIndex(): number {
    return this.times.length - 1;
  }

  // The bar times in index order, for reading without copying.
  get timeValues(): readonly number[] {
    return this.times;
  }

  // `added` bars were prepended (older history); the view stays on the same bars.
  setTimes(times: number[], interval: number, added = 0): void {
    const isFirst = this.times.length === 0;
    this.times = times;
    this.interval = interval;
    if (isFirst) this.scrollToEnd();
    else this.rightEdge += added;
  }

  // A new bar arrived at the end; follow it when the latest bar was in view.
  append(time: number): void {
    const wasFollowing = this.rightEdge >= this.lastIndex;
    this.times.push(time);
    if (wasFollowing) this.rightEdge += 1;
  }

  indexToX(index: number): number {
    return this.width - (this.rightEdge - index) * this.spacing;
  }

  xToIndex(x: number): number {
    return this.rightEdge - (this.width - x) / this.spacing;
  }

  timeAt(index: number): number {
    const times = this.times;
    if (!times.length) return 0;
    if (index <= 0) return times[0] + index * this.interval;
    if (index >= times.length - 1) return times[times.length - 1] + (index - times.length + 1) * this.interval;
    const lower = Math.floor(index);
    return times[lower] + (index - lower) * (times[lower + 1] - times[lower]);
  }

  indexOf(time: number): number {
    const times = this.times;
    if (!times.length) return 0;
    if (time <= times[0]) return (time - times[0]) / this.interval;
    const last = times.length - 1;
    if (time >= times[last]) return last + (time - times[last]) / this.interval;
    let low = 0;
    let high = last;
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (times[middle] <= time) low = middle;
      else high = middle;
    }
    return low + (time - times[low]) / (times[high] - times[low]);
  }

  timeToX(time: number): number {
    return this.indexToX(this.indexOf(time));
  }

  xToTime(x: number): number {
    return this.timeAt(this.xToIndex(x));
  }

  // The loaded bar whose span holds `time`, so another chart's time lands on this chart's own bar
  // whatever the intervals. A time in a market closure belongs to the first bar after it.
  barContaining(time: number): number | null {
    const times = this.times;
    const last = times.length - 1;
    if (last < 0 || time < times[0]) return null;
    // Calendar months outlast the nominal 30 days of a month interval.
    const span = this.interval >= 28 * timeUnits.DAY ? this.interval * 31 / 30 : this.interval;
    let low = 0;
    let high = last;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (times[middle] <= time) low = middle;
      else high = middle - 1;
    }
    if (time < times[low] + span) return low;
    return low === last ? null : low + 1;
  }

  // As `barContaining`, but a time after the last bar lands on the future slot holding it, so
  // another chart's crosshair can follow into the space right of the bars.
  slotContaining(time: number): number | null {
    const index = this.barContaining(time);
    const last = this.lastIndex;
    if (index !== null || last < 0 || time < this.times[last]) return index;
    return last + Math.floor((time - this.times[last]) / this.interval);
  }

  // The bar index nearest to x, clamped to the loaded bars.
  barAt(x: number): number {
    return Math.max(0, Math.min(this.lastIndex, Math.round(this.xToIndex(x))));
  }

  // The bar slot nearest to x: a loaded bar, or past the last one a future slot (see `timeAt`),
  // as TradingView's crosshair moves on into the space right of the bars.
  slotAt(x: number): number {
    return Math.max(0, Math.round(this.xToIndex(x)));
  }

  // The bars whose slot (half a bar either side of their centre) touches the plot. The edges of
  // the viewport fall between bars, so rounding out to whole bars would pull in the neighbouring
  // off-screen bar; Auto Fit Data would then stretch the price scale for candles nobody can see.
  visible(): { from: number; to: number } {
    const left = this.xToIndex(0);
    return {
      from: Math.max(0, Math.ceil(left - 0.5)),
      to: Math.min(this.lastIndex, Math.floor(this.rightEdge + 0.5)),
    };
  }

  // Fits the logical range [from, to] into the width, within the spacing limits.
  fit(from: number, to: number): void {
    if (!(to > from)) return;
    this.spacing = Math.max(this.minSpacing, Math.min(this.maxSpacing, this.width / (to - from)));
    this.rightEdge = to;
    this.clamp();
  }

  centerOn(index: number): void {
    this.rightEdge = index + this.width / this.spacing / 2;
    this.clamp();
  }

  pan(dx: number): void {
    this.rightEdge -= dx / this.spacing;
    this.clamp();
  }

  // Zooms around the bar under `anchorX`: that bar stays at the same pixel while the spacing
  // changes, and the right edge absorbs the rest. The wheel passes the pointer's x (or the plot's
  // right edge when the pointer is over the price axis), so the scroll offset stays put; the view
  // buttons leave the default anchor at the right edge.
  zoom(factor: number, anchorX = this.width): void {
    if (!(factor > 0) || !Number.isFinite(factor) || !(this.width > 0)) return;
    const x = Math.max(0, Math.min(this.width, anchorX));
    const anchor = this.xToIndex(x);
    this.spacing = Math.max(this.minSpacing, Math.min(this.maxSpacing, this.spacing * factor));
    this.rightEdge = anchor + (this.width - x) / this.spacing;
    this.clamp();
  }

  // One wheel step, TradingView's way: `step` in [-1, 1] changes the spacing by up to a tenth, so a
  // burst of fast notches (or a large delta from a free-spinning wheel) cannot leap several zoom
  // levels at once.
  zoomStep(step: number, anchorX = this.width): void {
    const clamped = Math.max(-1, Math.min(1, step));
    this.zoom(1 + clamped / 10, anchorX);
  }

  scrollToEnd(): void {
    this.rightEdge = this.lastIndex + this.rightMarginBars;
  }

  isAtEnd(): boolean {
    return this.rightEdge >= this.lastIndex;
  }

  // TradingView's pan bounds: at least two bars stay in view on either side, so the newest bars
  // can be scrolled well left of the right edge (zooming in at the right edge keeps the right
  // offset and lets the last bar drift left just like TradingView), and the oldest bars cannot
  // be dragged past the right edge.
  private clamp(): void {
    const visibleBars = this.width / this.spacing;
    const keep = Math.min(MIN_VISIBLE_BARS, this.count);
    this.rightEdge = Math.max(keep - 1, Math.min(this.lastIndex + visibleBars - keep, this.rightEdge));
  }
}
