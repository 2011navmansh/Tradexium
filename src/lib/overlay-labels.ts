export interface LabelSlot {
  id: string;
  y: number;
  lane: string;
}

// Moves labels in the same lane apart so none overlaps another, keeping each as close to its line
// as it can and inside 0..height. Crowded labels stack upwards: the lowest label stays on its line
// and each one above it climbs a step higher, so a new pill piles on top of the previous ones
// instead of pushing the stack down the chart. Returns each label's offset from its line.
export function spreadLabels(slots: readonly LabelSlot[], gap: number, height: number): Map<string, number> {
  const offsets = new Map<string, number>();
  const lanes = new Map<string, LabelSlot[]>();
  for (const slot of slots) lanes.set(slot.lane, [...(lanes.get(slot.lane) ?? []), slot]);
  for (const lane of lanes.values()) {
    // Bottom-most first, so every label only ever has to climb above the one below it.
    const sorted = [...lane].sort((left, right) => right.y - left.y || left.id.localeCompare(right.id));
    const centres = sorted.map((slot) => slot.y);
    for (let index = 1; index < centres.length; index++) centres[index] = Math.min(centres[index], centres[index - 1] - gap);
    // A stack pushed past the top moves back down, as a block, as far as the bottom allows.
    const overflow = centres.length ? gap / 2 - centres[centres.length - 1] : 0;
    if (overflow > 0) {
      centres[centres.length - 1] += overflow;
      for (let index = centres.length - 2; index >= 0; index--) centres[index] = Math.max(centres[index], centres[index + 1] + gap);
    }
    // Every pill stays fully on screen: the stack never runs off the bottom edge.
    for (let index = 0; index < centres.length; index++) centres[index] = Math.min(centres[index], height - gap / 2 - index * gap);
    sorted.forEach((slot, index) => offsets.set(slot.id, Math.round(centres[index] - slot.y)));
  }
  return offsets;
}
