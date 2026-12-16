// triangle-trig/ratios's demo math: P(2 cos θ, 2 sin θ) on the upper semicircle of radius 2, and sin θ = y/2,
// cos θ = x/2, tan θ = y/x (not determined at θ = 90°). θ in whole degrees, 0 to 180.

export const R = 2;

export function values(theta: number) {
  const rad = (theta * Math.PI) / 180;
  // Exact zeros at 0°, 90° and 180°, so that no "−0.000" can appear.
  const x = theta === 90 ? 0 : R * Math.cos(rad);
  const y = theta === 0 || theta === 180 ? 0 : R * Math.sin(rad);
  return { x, y, sin: y / R, cos: x / R, tan: theta === 90 ? null : y / x };
}

// Three decimals, with "−" and never "−0.000".
export function dec3(v: number) {
  const s = (Math.abs(v) < 0.0005 ? 0 : v).toFixed(3);
  return s.replace('-', '−');
}

export function angleOf(x: number, y: number) {
  let deg = Math.round((Math.atan2(y, x) * 180) / Math.PI);
  if (deg < 0) deg = x >= 0 ? 0 : 180;
  return Math.max(0, Math.min(180, deg));
}
