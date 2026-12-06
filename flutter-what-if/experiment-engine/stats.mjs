import { SeededRandom } from './random.mjs';

const sorted = values => [...values].sort((a, b) => a - b);

/** Linear-interpolation quantile (type 7, as in R and NumPy defaults). */
export function quantile(values, q) {
  if (!values.length) return NaN;
  const data = sorted(values);
  const position = (data.length - 1) * q;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  return data[lower] + (data[upper] - data[lower]) * (position - lower);
}

export const median = values => quantile(values, 0.5);

export function summarise(values) {
  const n = values.length;
  const q1 = quantile(values, 0.25);
  const q3 = quantile(values, 0.75);
  const summary = { n, median: median(values), q1, q3, iqr: q3 - q1, min: Math.min(...values), max: Math.max(...values) };
  // Tail percentiles are reported only when there are enough samples for
  // them to be more than the maximum under another name.
  if (n >= 20) summary.p90 = quantile(values, 0.9);
  return summary;
}

/**
 * Percentile bootstrap confidence interval for the ratio of medians
 * (candidate / reference). A ratio below 1 means the candidate is faster.
 */
export function bootstrapMedianRatio(reference, candidate, { resamples = 2000, confidence = 0.95, seed = 1 } = {}) {
  const random = new SeededRandom(seed);
  const draw = values => Array.from(values, () => values[random.nextInt(values.length)]);
  const ratios = [];
  for (let i = 0; i < resamples; i++) ratios.push(median(draw(candidate)) / median(draw(reference)));
  const alpha = (1 - confidence) / 2;
  return { ratio: median(candidate) / median(reference), low: quantile(ratios, alpha), high: quantile(ratios, 1 - alpha), resamples, confidence };
}

/**
 * Locate a break-even point along an ordered workload axis. A crossing is
 * reported only when the interval for the candidate/reference ratio excludes
 * 1 on both sides of it and stays on the same side for every larger
 * measured value. Otherwise the result says why none was established.
 */
export function breakEven(points) {
  const better = point => point.ci.high < 1;
  const worse = point => point.ci.low > 1;
  if (!points.length) return { established: false, reason: 'No measured points.' };
  if (points.every(better)) return { established: false, reason: 'The alternative was faster at every measured size; the crossing lies below the measured range.', below: points[0].x };
  if (points.every(point => !better(point))) return { established: false, reason: 'The alternative was never reliably faster in the measured range.' };
  for (let i = 1; i < points.length; i++) {
    if (better(points[i]) && points.slice(i).every(better)) {
      if (!worse(points[i - 1])) {
        return { established: false, reason: `The alternative is reliably faster from ${points[i].x} upwards, but the interval at ${points[i - 1].x} includes parity, so the crossing cannot be located more precisely than “at or below ${points[i].x}”.`, upper: points[i].x };
      }
      return { established: true, between: [points[i - 1].x, points[i].x], reason: `Slower at ${points[i - 1].x}, reliably faster from ${points[i].x} upwards.` };
    }
  }
  return { established: false, reason: 'The advantage is not consistent across larger measured sizes.' };
}
