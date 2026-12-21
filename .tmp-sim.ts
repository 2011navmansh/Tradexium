import { assistantRequest, defaultAssistantPreferences } from "./src/lib/trade-assistant";
import { planRiskOrder } from "./shared/risk-order";
const risk = { mode: "money", value: 5, commissionPerLot: 0 } as any;
const prefs = { ...defaultAssistantPreferences, unit: "pips", stop: 360, targets: "2", comment: "", entry: "market" } as any;
for (const side of ["buy", "sell"] as const) {
  const req = assistantRequest({ side, symbol: "GOLD", risk, preferences: prefs, price: 0 });
  console.log(side, JSON.stringify(req));
  try {
    const plan = planRiskOrder(req, { quote: { bid: 3618.79, ask: 3619.30 }, limits: { digits: 2, point: 0.01, volumeMin: 0.01, volumeMax: 100, volumeStep: 0.01 }, balance: 10172.1, equity: 10172.1, moneyPerUnit: 100 });
    console.log(JSON.stringify({ lots: plan.plan.lots, entry: plan.entry, sl: plan.stopLoss, legs: plan.legs, risk: plan.plan.riskMoney, warnings: plan.plan.warnings }));
  } catch (e) { console.log("ERR", (e as Error).message); }
}
