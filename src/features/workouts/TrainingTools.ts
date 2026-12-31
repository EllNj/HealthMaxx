export type Plate = { weight: number; count: number };

/** A reusable calculator configured for a gym's bar and plate sizes. */
export class PlateCalculator {
  constructor(
    readonly barWeight: number,
    readonly sizes: readonly number[],
  ) {
    if (
      !Number.isFinite(barWeight) ||
      barWeight < 0 ||
      !sizes.length ||
      sizes.some((size) => !Number.isFinite(size) || size <= 0)
    )
      throw new Error('Enter a valid bar weight and plate sizes.');
  }
  calculate(target: number) {
    if (!Number.isFinite(target) || target < this.barWeight || target > 10000)
      throw new Error('Target must be at least the bar weight.');
    // ponytail: standard descending plate sizes; custom noncanonical sets may leave a remainder.
    let remaining = Math.round((target - this.barWeight) * 500) / 1000;
    const plates: Plate[] = [];
    for (const size of [...new Set(this.sizes)].sort((a, b) => b - a)) {
      const count = Math.floor((remaining + 0.00001) / size);
      if (count) {
        plates.push({ weight: size, count });
        remaining = Math.round((remaining - count * size) * 1000) / 1000;
      }
    }
    return {
      plates,
      achievable: Math.round((target - remaining * 2) * 1000) / 1000,
      remainder: Math.round(remaining * 2000) / 1000,
    };
  }
}
export const standardPlates = (unit: 'kg' | 'lbs') =>
  new PlateCalculator(
    unit === 'kg' ? 20 : 45,
    unit === 'kg' ? [25, 20, 15, 10, 5, 2.5, 1.25] : [45, 35, 25, 10, 5, 2.5],
  );

export function warmupSets(workingWeight: number, barWeight: number, increment = 2.5) {
  if (
    ![workingWeight, barWeight, increment].every(Number.isFinite) ||
    workingWeight <= barWeight ||
    barWeight < 0 ||
    increment <= 0
  )
    return [];
  const result: { weight: number; reps: number }[] = [];
  for (const [fraction, reps] of [
    [0, 8],
    [0.5, 5],
    [0.7, 3],
    [0.85, 1],
  ]) {
    const weight = Math.max(
      barWeight,
      Math.floor((workingWeight * fraction) / increment) * increment,
    );
    if (weight < workingWeight && !result.some((set) => set.weight === weight))
      result.push({ weight, reps });
  }
  return result;
}

export function recommendProgression(
  sets: { reps: number | null; weight_kg: number | null; is_warmup?: boolean }[],
  targetSets: number,
  min: number,
  max: number,
  incrementKg = 2.5,
) {
  const working = sets.filter((set) => !set.is_warmup && set.reps != null && set.weight_kg != null);
  if (
    !working.length ||
    working.length < targetSets ||
    ![targetSets, min, max].every(Number.isInteger) ||
    !Number.isFinite(incrementKg) ||
    targetSets < 1 ||
    min <= 0 ||
    max < min ||
    incrementKg <= 0 ||
    working.some((set) => !Number.isFinite(set.reps) || set.reps! < 1)
  )
    return null;
  const weight = working[0].weight_kg!;
  if (!Number.isFinite(weight) || weight <= 0 || working.some((set) => set.weight_kg !== weight))
    return null;
  const increase = working.slice(0, targetSets).every((set) => set.reps! >= max);
  return {
    weightKg: Math.round((weight + (increase ? incrementKg : 0)) * 1000) / 1000,
    reps: increase
      ? min
      : Math.min(
          max,
          Math.max(min, Math.min(...working.slice(0, targetSets).map((set) => set.reps!)) + 1),
        ),
    reason: increase
      ? 'All working sets reached the top of your range. Try the next increment if technique stays controlled.'
      : 'Keep the same load and work toward the top of your rep range.',
  };
}
