// Multi-objective comparison without collapsing dimensions into one score.
// Every dimension value is normalised so that lower is better.

/** Returns the ids of variants not dominated on the selected dimensions. */
export function paretoFront(rows, dimensions) {
  const comparable = rows.filter(row => dimensions.every(dimension => Number.isFinite(row.values[dimension])));
  const dominates = (a, b) =>
    dimensions.every(d => a.values[d] <= b.values[d]) && dimensions.some(d => a.values[d] < b.values[d]);
  return comparable.filter(row => !comparable.some(other => other !== row && dominates(other, row))).map(row => row.id);
}

/**
 * Orders variants by user weights for presentation only. Each dimension is
 * rescaled to [0, 1] across the compared variants so units do not dominate.
 * The ordering is a reading aid; it is never reported as a quality score.
 */
export function weightedOrder(rows, weights) {
  const dimensions = Object.keys(weights).filter(d => weights[d] > 0);
  const ranges = Object.fromEntries(dimensions.map(d => {
    const values = rows.map(row => row.values[d]).filter(Number.isFinite);
    return [d, [Math.min(...values), Math.max(...values)]];
  }));
  const cost = row => dimensions.reduce((sum, d) => {
    const [low, high] = ranges[d];
    const value = row.values[d];
    if (!Number.isFinite(value)) return sum + weights[d];
    return sum + weights[d] * (high === low ? 0 : (value - low) / (high - low));
  }, 0);
  return [...rows].sort((a, b) => cost(a) - cost(b)).map(row => row.id);
}
