/**
 * Small area chart of the last `length` values. `max` fixes the top of the scale
 * (use 100 for percentages); otherwise it follows the largest value shown.
 */
export default function Sparkline({ data, max, length = 60, height = 44 }) {
  const W = 120;
  if (!data.length) return <svg className="sparkline" viewBox={`0 0 ${W} ${height}`} />;
  const top = max ?? Math.max(1, ...data);
  const step = W / (length - 1);
  const off = (length - data.length) * step;
  const pts = data.map((v, i) => `${(off + i * step).toFixed(1)},${(height - (v / top) * (height - 4) - 2).toFixed(1)}`).join(" ");
  return (
    <svg className="sparkline" viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" style={{ height }}>
      <polyline points={`${off},${height} ${pts} ${W},${height}`} style={{ fill: "var(--color-chart-fill)" }} stroke="none" />
      <polyline points={pts} fill="none" style={{ stroke: "var(--color-chart-line)" }} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
