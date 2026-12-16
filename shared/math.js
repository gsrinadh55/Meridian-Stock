export function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export function computeStdDev(values, mean) {
  if (values.length <= 1) return 0;
  const variance = values.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / (values.length - 1);
  return Math.sqrt(variance);
}
