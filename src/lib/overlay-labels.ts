export interface LabelSlot {
  id: string;
  y: number;
  lane: string;
}

// Labels whose lines sit within `band` pixels of each other are at the same price on screen, so
// they pile into a deck `step` pixels apart (each pill peeking out above the one below it) instead
// of marching a full row apart up the chart. Every other neighbour keeps the full `gap`.
export interface LabelPile {
  step: number;
  band: number;
}

// Moves labels in the same lane apart so none overlaps another, keeping each as close to its line
// as it can and inside 0..height. Crowded labels stack upwards: the lowest label stays on its line
// and each one above it climbs a step higher, so a new pill piles on top of the previous ones
// instead of pushing the stack down the chart. Returns each label's offset from its line.
export function spreadLabels(slots: readonly LabelSlot[], gap: number, height: number, pile?: LabelPile): Map<string, number> {
  const offsets = new Map<string, number>();
  const lanes = new Map<string, LabelSlot[]>();
  for (const slot of slots) lanes.set(slot.lane, [...(lanes.get(slot.lane) ?? []), slot]);
  for (const lane of lanes.values()) {
    // Bottom-most first, so every label only ever has to climb above the one below it.
    const sorted = [...lane].sort((left, right) => right.y - left.y || left.id.localeCompare(right.id));
    const count = sorted.length;
    if (!count) continue;
    // The gap each label keeps from the one below it: same-price neighbours pile, the rest keep a row.
    const steps = sorted.map((slot, index) => (index > 0 && pile && sorted[index - 1].y - slot.y <= pile.band ? pile.step : gap));
    steps[0] = 0;
    const centres = sorted.map((slot) => slot.y);
    for (let index = 1; index < count; index++) centres[index] = Math.min(centres[index], centres[index - 1] - steps[index]);
    // A stack pushed past the top moves back down, as a block, as far as the bottom allows.
    const overflow = gap / 2 - centres[count - 1];
    if (overflow > 0) {
      centres[count - 1] += overflow;
      for (let index = count - 2; index >= 0; index--) centres[index] = Math.max(centres[index], centres[index + 1] + steps[index + 1]);
    }
    // Every pill stays fully on screen: the stack never runs off the bottom edge.
    let limit = height - gap / 2;
    for (let index = 0; index < count; index++) {
      limit -= steps[index];
      centres[index] = Math.min(centres[index], limit);
    }
    sorted.forEach((slot, index) => offsets.set(slot.id, Math.round(centres[index] - slot.y)));
  }
  return offsets;
}
