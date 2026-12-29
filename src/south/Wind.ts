// Adapted from Felix Yang, Vitrine, A Bend in June (76684e8), MIT. See public/licenses/vitrine.txt.
export function arrival(x: number, y: number) {
  return (
    0.00246 * x +
    0.00178 * y +
    0.21 * Math.sin(0.0088 * y - 0.004 * x + 0.62) +
    0.103 * Math.sin(x * 0.013 + y * 0.0071) +
    0.046 * Math.cos(y * 0.029 - x * 0.005)
  );
}

function swell(phase: number) {
  const a = 0.5 + 0.5 * Math.cos(phase);
  return a * a * a;
}

export function pressure(
  x: number,
  y: number,
  t: number,
  gusts: ArrayLike<number>,
  delay = arrival(x, y),
) {
  const u = t + 0.78 - delay;
  const v = x * 0.0048 - y * 0.0086;
  const phase = 1.91 * u + 0.55 * Math.sin(u * 0.61 + 0.32 * v) + 0.16 * Math.sin(2.65 * u + v);
  const envelope =
    0.88 + 0.21 * Math.sin(0.89 * u + 0.56 * v) + 0.17 * Math.sin(1.73 * v - 0.37 * u);
  const pulse = swell(phase);
  const back = swell(phase - 1.77);
  const eddy = Math.sin(3.89 * u + v + 0.97 * Math.cos(x * 0.019 + y * 0.017 - 1.6 * u));
  const flutter = Math.sin(6.53 * u - 1.23 * v + 0.83 * Math.sin(0.032 * y + 0.019 * x - 1.6 * u));
  let force = envelope * (pulse - 0.34 * back) + 0.16 * eddy + 0.086 * flutter;
  for (let i = 0; i < gusts.length; i += 4) {
    if (!gusts[i + 3]) continue;
    const age = t - gusts[i + 2]!;
    if (age < 0 || age > 2.25) continue;
    const dx = x - gusts[i]! - age * 141,
      dy = y - gusts[i + 1]! - age * 45;
    const r = (dx * dx + dy * dy * 1.68) / (58 + age * 70) ** 2;
    if (r < 8)
      force +=
        1.89 *
        Math.exp(-r - 1.27 * age) *
        Math.min(1, age * 8) *
        Math.cos(3.22 * age - 0.77) *
        (1 - age / 2.25);
  }
  return Math.min(1.56, Math.max(-0.94, force));
}
