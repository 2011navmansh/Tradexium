import { spreadLabels } from "../src/lib/overlay-labels";
// The screenshot's 8 fills, placed at ~12 px per price point.
const fills = [27756.77, 27756.64, 27756.54, 27756.53, 27756.41, 27756.28, 27752.10, 27749.28];
const slots = fills.map((price, i) => ({ id: `#${i + 1} ${price}`, y: Math.round((27756.77 - price) * 12) + 100, lane: "trades" }));
const old = spreadLabels(slots, 26, 800);
const pile = spreadLabels(slots, 26, 800, { step: 6, band: 12 });
for (const slot of slots) {
  console.log(`${slot.id.padEnd(16)} line y=${String(slot.y).padStart(3)}  before=${String(slot.y + old.get(slot.id)!).padStart(3)}  after=${String(slot.y + pile.get(slot.id)!).padStart(3)}`);
}
