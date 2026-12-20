import { useEffect } from 'react';
import { log, sendOrder, session } from './session';

interface TrailingRule {
  ticket: number;
  symbol: string;
  side: 'buy' | 'sell';
  distance: number;
  registeredAt: number;
  lastSentAt: number;
}

const rules = new Map<number, TrailingRule>();

// A fill that should trail its stop. The broker's answer may not carry the position ticket on
// netting accounts, so the rule re-binds itself to the newest position on the symbol for its
// first minute.
export function registerTrailing(rule: { ticket: number; symbol: string; side: 'buy' | 'sell'; distance: number }): void {
  rules.set(rule.ticket, { ...rule, registeredAt: Date.now(), lastSentAt: 0 });
}

// Sends a trailing stop only in the direction that protects profit: a buy's stop rises with the
// price, a sell's falls. It never moves a stop backwards.
export function useTrailingStops(): void {
  useEffect(() => {
    const check = () => {
      const now = Date.now();
      const state = session.get();
      for (const [ticket, rule] of [...rules]) {
        let position = state.positions.find((item) => item.ticket === rule.ticket);
        if (!position && now - rule.registeredAt < 60_000) {
          position = state.positions
            .filter((item) => item.symbol === rule.symbol)
            .sort((left, right) => right.time - left.time)[0];
          if (position) rule.ticket = position.ticket;
        }
        if (!position) {
          if (now - rule.registeredAt > 60_000) rules.delete(ticket);
          continue;
        }
        if (now - rule.lastSentAt < 1000) continue;
        const tick = state.ticks[position.symbol];
        if (!tick) continue;
        const desired = rule.side === 'buy' ? tick.bid - rule.distance : tick.ask + rule.distance;
        if (!(desired > 0)) continue;
        const isBetter = position.sl === 0 || (rule.side === 'buy' ? desired > position.sl : desired < position.sl);
        if (!isBetter) continue;
        rule.lastSentAt = now;
        const next = Number(desired.toFixed(5));
        void sendOrder({ action: 'sltp', symbol: position.symbol, position: position.ticket, sl: next, tp: position.tp })
          .then((result) => log(`#${position.ticket} trailing stop to ${next}: ${result.isSuccess ? 'done' : result.comment}`, 'Trades'))
          .catch((error: Error) => log(`#${position.ticket} trailing stop: ${error.message}`, 'Trades'));
      }
    };
    return session.subscribe(check);
  }, []);
}