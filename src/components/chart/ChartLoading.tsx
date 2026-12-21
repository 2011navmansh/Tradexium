// The chart's loading veil: the word "Loading" set in the theme's accent, each letter riding a
// soft wave while three dots keep time, with an indeterminate bar sliding beneath. It appears
// the moment a new market is requested and leaves when the ready promise resolves, so a slow
// feed never looks like a dead chart.

interface ChartLoadingProps {
  visible: boolean;
}

const WORD = 'Loading';
// One letter joins the wave, then the next: the delays stagger across the word and the dots.
const LETTER_STEP_MS = 110;
const DOT_STEP_MS = 180;

export function ChartLoading({ visible }: ChartLoadingProps) {
  if (!visible) return null;
  return (
    <div className="chart-loading" role="status" aria-label="Loading the chart">
      <div className="chart-loading-word" aria-hidden="true">
        {[...WORD].map((letter, index) => (
          <span key={index} style={{ animationDelay: `${index * LETTER_STEP_MS}ms` }}>{letter}</span>
        ))}
        {[0, 1, 2].map((dot) => (
          <span
            key={`dot-${dot}`}
            className="chart-loading-dot"
            style={{ animationDelay: `${WORD.length * LETTER_STEP_MS + dot * DOT_STEP_MS}ms` }}
          >
            .
          </span>
        ))}
      </div>
      <div className="chart-loading-track" aria-hidden="true">
        <span className="chart-loading-sweep" />
      </div>
    </div>
  );
}
