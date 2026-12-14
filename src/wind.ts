/** One continuous wind field for the stem, blade tips and flower head.
 * x and z are the lateral displacement at the top of a 2.7-unit stem. */
export function sampleWind(time: number, strength: number, direction: number, gusts: number) {
  const gust = (0.5 + 0.31 * Math.sin(time * 1.13) + 0.19 * Math.sin(time * 2.21 + 2)) ** 3;
  const force = strength * (0.48 + 0.22 * Math.sin(time * 1.8) + gusts * gust);
  const heading = direction * Math.PI / 180 + 0.38 * Math.sin(time * 0.83) + 0.16 * Math.sin(time * 2.6);
  const drift = 0.19 * force + 0.044 * strength * Math.sin(time * 2.93);
  const flutter = strength * (0.55 + gusts * gust);
  return {
    x: Math.cos(heading) * drift, z: Math.sin(heading) * drift,
    twist: strength * (0.043 * Math.sin(time * 1.61) + 0.018 * Math.sin(time * 3.4)),
    flutter, time, heading,
  };
}

export type Wind = ReturnType<typeof sampleWind>;
