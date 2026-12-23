import { isMt5Required, visibleServerError } from '../../../shared/protocol';

interface Mt5RequiredDialogProps {
  message: string | null;
  onClose: () => void;
}

// Shown when a broker server has no MT5 web terminal and only accepts desktop terminals.
export function Mt5RequiredDialog({ message, onClose }: Mt5RequiredDialogProps) {
  if (!isMt5Required(message)) return null;
  return (
    <div className="mt5-guide-overlay" onClick={onClose}>
      <div className="mt5-guide" role="dialog" aria-modal="true" aria-labelledby="mt5-guide-title" onClick={(event) => event.stopPropagation()}>
        <h2 id="mt5-guide-title">This broker needs MetaTrader 5 desktop</h2>
        <p className="mt5-guide-lead">{visibleServerError(message ?? '')}</p>
        <ol className="mt5-guide-steps">
          <li><b>Open MetaTrader 5 desktop</b> and go to <b>File → Login to Trade Account</b>.</li>
          <li>Enter your <b>trading login and password</b> and pick this broker's server in the Server field (the server name is shown above).</li>
          <li><b>Tradexium cannot place trades on this server yet.</b> Desktop-only servers need the <b>Tradexium Bridge</b>, a local MetaTrader 5 connector that this build does not include.</li>
          <li>Want to trade inside Tradexium without MetaTrader 5? Choose a broker whose server has an MT5 web terminal or a MetaQuotes access point, such as <b>FTMO, Exness or Elefin</b>.</li>
        </ol>
        <div className="mt5-guide-foot">
          <button type="button" className="pill tap" onClick={onClose}>Got it</button>
        </div>
      </div>
    </div>
  );
}
