import { BrandMark } from './BrandMark';
import { Icon, type IconName } from './Icon';

interface WelcomeScreenProps {
  readonly onStart: () => void;
}

const points: readonly { icon: IconName; title: string; text: string }[] = [
  { icon: 'candles', title: 'Live charts', text: 'Forex, metals, indices, energy and crypto, updated as prices move.' },
  { icon: 'fx', title: 'Indicators', text: 'Moving averages, RSI, MACD and dozens more, on the price or in their own pane.' },
  { icon: 'trade', title: 'Live trading', text: 'Sign in to your MetaTrader 5 broker — XM and most others — and trade straight from the chart.' },
];

export function WelcomeScreen({ onStart }: WelcomeScreenProps) {
  return (
    <main className="welcome">
      <BrandMark size={72} />
      <h1>Tradexium Charts</h1>
      <p className="welcome-lead">Watch the markets and trade from your phone.</p>
      <ul className="welcome-points">
        {points.map((point) => (
          <li key={point.title}>
            <span className="welcome-icon"><Icon name={point.icon} size={20} /></span>
            <span><b>{point.title}</b><small>{point.text}</small></span>
          </li>
        ))}
      </ul>
      <button className="btn is-primary welcome-start tap" onClick={onStart}>Get started</button>
    </main>
  );
}
