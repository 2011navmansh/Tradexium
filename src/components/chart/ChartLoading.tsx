// The chart's loading veil: the word "loading" written by one loose cursive stroke in the
// theme's accent, drawn stroke by stroke and looped with a soft glow while the broker's bars
// travel. It appears the moment a new market is requested and leaves when the ready promise
// resolves, so a slow feed never looks like a dead chart.

interface ChartLoadingProps {
  visible: boolean;
}

// One stroke for the cursive word, plus the dot of the i, as the reference frames draw it.
const WORD_PATH = 'M14 84 C60 80 90 80 118 82 C126 58 138 40 140 58 C142 76 132 88 140 86 C148 82 156 80 162 84 C172 74 186 76 184 86 C182 94 168 94 164 87 C162 82 168 79 172 81 C180 77 190 77 196 83 C204 74 214 78 211 86 C208 93 197 92 196 86 C195 81 200 79 204 81 C210 84 216 84 220 80 C228 54 240 44 242 62 C244 80 234 90 242 88 C250 84 258 80 262 84 C264 88 266 88 268 84 C272 78 276 78 278 84 C282 76 292 76 296 84 C298 88 300 88 302 84 C306 78 312 78 314 84 C318 92 314 104 306 108 C298 112 292 106 296 100';
const DOT_PATH = 'M268 62 l1.5 2';

export function ChartLoading({ visible }: ChartLoadingProps) {
  if (!visible) return null;
  return (
    <div className="chart-loading" role="status" aria-label="Loading the chart">
      <svg viewBox="0 0 340 130" aria-hidden="true">
        <defs>
          <linearGradient id="chart-loading-ink" x1="0" y1="0" x2="1" y2="0.4">
            <stop offset="0" stopColor="var(--accent)" />
            <stop offset="0.6" stopColor="var(--accent-ink)" />
            <stop offset="1" stopColor="var(--up)" />
          </linearGradient>
        </defs>
        <path className="chart-loading-stroke" d={WORD_PATH} />
        <path className="chart-loading-dot" d={DOT_PATH} />
      </svg>
    </div>
  );
}