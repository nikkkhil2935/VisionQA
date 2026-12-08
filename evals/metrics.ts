export type Sample = { truth: boolean; probability: number | null };
export function metrics(samples: Sample[], threshold: number) {
  let tp = 0,
    fp = 0,
    tn = 0,
    fn = 0,
    missing = 0;
  for (const s of samples) {
    if (
      s.probability === null ||
      !Number.isFinite(s.probability) ||
      s.probability < 0 ||
      s.probability > 1
    ) {
      missing++;
      if (s.truth) fn++;
      continue;
    }
    const yes = s.probability >= threshold;
    if (s.truth) {
      if (yes) tp++;
      else fn++;
    } else {
      if (yes) fp++;
      else tn++;
    }
  }
  const precision = tp + fp ? tp / (tp + fp) : 0;
  const recall = tp + fn ? tp / (tp + fn) : 0;
  return {
    threshold,
    tp,
    fp,
    tn,
    fn,
    missing,
    precision,
    recall,
    pass:
      missing === 0 &&
      tp + fn > 0 &&
      tn + fp > 0 &&
      precision >= 0.75 &&
      recall >= 0.7,
  };
}
export function chooseThreshold(samples: Sample[]) {
  const candidates = Array.from({ length: 99 }, (_, i) =>
    metrics(samples, (i + 1) / 100),
  ).filter((m) => m.pass);
  return (
    candidates.sort(
      (a, b) =>
        b.recall - a.recall ||
        b.precision - a.precision ||
        b.threshold - a.threshold,
    )[0] ?? null
  );
}
