import { useState } from 'react';
import { alertConditions } from '../../lib/price-alerts-model';
import { priceAlerts, updateAlerts } from '../../lib/price-alerts';
import { useStore } from '../../lib/store';
import { closeDialog } from '../../lib/workspace';
import { Dialog } from './Dialog';

interface AlertEditDialogProps {
  // The alert the chart's line belongs to, and the price its drag landed on.
  id: string;
  price: number;
}

// Confirms an alert moved by dragging its chart line: the dragged price arrives pre-filled, and
// can be typed over. Apply saves the new price; Cancel leaves the alert as it was.
export function AlertEditDialog({ id, price }: AlertEditDialogProps) {
  const alert = useStore(priceAlerts, (state) => state.alerts.find((candidate) => candidate.id === id));
  const [value, setValue] = useState(String(price));
  const [error, setError] = useState('');
  if (!alert) return null;

  const apply = (): void => {
    const next = Number(value);
    if (!Number.isFinite(next) || next <= 0) { setError('Enter a positive price.'); return; }
    try {
      updateAlerts(priceAlerts.get().alerts.map((candidate) => candidate.id === id ? { ...candidate, price: next } : candidate));
      closeDialog();
    } catch { setError('The alert could not be saved.'); }
  };

  return (
    <Dialog title="Edit Alert" width={420}>
      <p className="is-muted">{alert.symbol} · {alertConditions.find((item) => item.key === alert.condition)?.label ?? alert.condition}</p>
      <form className="order-form" onSubmit={(event) => { event.preventDefault(); apply(); }}>
        <label className="form-line"><span>Previous price</span><input value={alert.price} readOnly /></label>
        <label className="form-line"><span>New price</span><input value={value} type="number" step="any" min="0" autoFocus onChange={(event) => setValue(event.target.value)} /></label>
      </form>
      {error && <p role="alert" className="is-loss">{error}</p>}
      <div className="dialog-actions">
        <button onClick={closeDialog}>Cancel</button>
        <button className="is-primary" onClick={apply}>Apply</button>
      </div>
    </Dialog>
  );
}