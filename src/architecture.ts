export type FlowerKind =
  | "ray"
  | "lotus"
  | "poppy"
  | "dahlia"
  | "peony"
  | "chrysanthemum"
  | "lily"
  | "passion"
  | "rose";

export type FlowerArchitecture = {
  kind: FlowerKind;
  rings: number;
  weights: readonly number[];
  rootInner: number;
  rootOuter: number;
  rootPower: number;
  radialSpread: number;
  layerHeight: number;
  ringGap: number;
  angleOffset: number;
  centerScale: number;
};

const COMPOSITE_WEIGHTS = [0.55, 0.7, 0.85, 1, 1.12, 1.2, 1.28] as const;
const DENSE_WEIGHTS = [0.45, 0.55, 0.65, 0.78, 0.9, 1, 1.1, 1.18, 1.25] as const;

const ray: FlowerArchitecture = {
  kind: "ray", rings: 1, weights: [1], rootInner: 0.09, rootOuter: 0.14, rootPower: 1,
  radialSpread: 0.05, layerHeight: 0.03, ringGap: 0.012, angleOffset: 0, centerScale: 0,
};

const ARCHITECTURES: Record<string, FlowerArchitecture> = {
  FieldPoppy: { ...ray, kind: "poppy", rings: 2, weights: [1, 1] },
  OxeyeDaisy: { ...ray, rings: 2, weights: [1, 1] },
  Sunflower: { ...ray, rings: 2, weights: [1, 1] },
  GardenCosmos: ray,
  SacredLotus: { ...ray, kind: "lotus", rings: 3, weights: [1,1,1] },
  PomponChrysanthemum: { ...ray, kind: "chrysanthemum", rings: 9, weights: DENSE_WEIGHTS },
  VelvetDahlia: {
    kind: "dahlia", rings: 7, weights: COMPOSITE_WEIGHTS,
    rootInner: 0.24, rootOuter: 1.38, rootPower: 0.82,
    radialSpread: 0.2, layerHeight: 0.34, ringGap: 0.024, angleOffset: 0.1, centerScale: 0.65,
  },
  SoftPeony: {
    kind: "peony", rings: 4, weights: COMPOSITE_WEIGHTS,
    rootInner: 0.42, rootOuter: 0.92, rootPower: 0.7,
    radialSpread: 0.18, layerHeight: 0.68, ringGap: 0.014, angleOffset: 0.32, centerScale: 0.26,
  },
  GardenChrysanthemum: {
    kind: "chrysanthemum", rings: 9, weights: DENSE_WEIGHTS,
    rootInner: 0.08, rootOuter: 1.48, rootPower: 0.76,
    radialSpread: 0.14, layerHeight: 1.25, ringGap: 0.012, angleOffset: 0, centerScale: 0.25,
  },
  SunburstDahlia: {
    kind: "dahlia", rings: 7, weights: COMPOSITE_WEIGHTS,
    rootInner: 0.22, rootOuter: 1, rootPower: 0.82,
    radialSpread: 0.16, layerHeight: 0.82, ringGap: 0.016, angleOffset: 0.2, centerScale: 0.4,
  },
  BlueAnemone: { ...ray, rings: 2, weights: [1,1] },
  StargazerLily: {
    kind: "lily", rings: 1, weights: [1],
    rootInner: 1.08, rootOuter: 1.22, rootPower: 1,
    radialSpread: 0.025, layerHeight: 0, ringGap: 0, angleOffset: Math.PI / 6, centerScale: 0.5,
  },
  PassionFlower: {
    kind: "passion", rings: 1, weights: [1],
    rootInner: 1.2, rootOuter: 1.38, rootPower: 1,
    radialSpread: 0.03, layerHeight: 0, ringGap: 0, angleOffset: Math.PI / 10, centerScale: 0,
  },
  CopperRose: {
    kind: "rose", rings: 7, weights: COMPOSITE_WEIGHTS,
    rootInner: 0.03, rootOuter: 0.56, rootPower: 0.62,
    radialSpread: 0.06, layerHeight: 1, ringGap: 0.008, angleOffset: 0.4, centerScale: 0,
  },
  TwilightRose: {
    kind: "rose", rings: 7, weights: COMPOSITE_WEIGHTS,
    rootInner: 0.03, rootOuter: 0.56, rootPower: 0.62,
    radialSpread: 0.06, layerHeight: 1, ringGap: 0.008, angleOffset: 0.4, centerScale: 0,
  },
  ObsidianSunflower: { ...ray, rings: 2, weights: [1, 1] },
  MidnightClematis: { ...ray, rings: 2, weights: [1, 1] },
  TigerMallow: { ...ray, kind: "poppy", rings: 2, weights: [1, 1] },
  FrostAster: { ...ray, rings: 2, weights: [1, 1] },
  PlumPeony: {
    kind: "peony", rings: 4, weights: COMPOSITE_WEIGHTS,
    rootInner: 0.42, rootOuter: 0.92, rootPower: 0.7,
    radialSpread: 0.18, layerHeight: 0.68, ringGap: 0.014, angleOffset: 0.32, centerScale: 0.28,
  },
  CoralGerbera: { ...ray, rings: 2, weights: [1, 1] },
  ChampagneDaisy: { ...ray, rings: 2, weights: [1, 1] },
  CrimsonGerbera: { ...ray, rings: 2, weights: [1, 1] },
  EmberLotus: {
    kind: "peony", rings: 4, weights: COMPOSITE_WEIGHTS,
    rootInner: 0.42, rootOuter: 0.92, rootPower: 0.7,
    radialSpread: 0.18, layerHeight: 0.66, ringGap: 0.014, angleOffset: 0.25, centerScale: 0.26,
  },
  AbyssalDahlia: { ...ray, kind: "chrysanthemum", rings: 9, weights: DENSE_WEIGHTS },
  AutumnAmaryllis: { ...ray, rings: 2, weights: [1, 1] },
  VelvetAnemone: { ...ray, rings: 2, weights: [1, 1] },
};

export function architectureFor(name: string): FlowerArchitecture {
  return ARCHITECTURES[name] ?? ARCHITECTURES.VelvetDahlia!;
}

export function allocateWhorls(count: number, architecture: FlowerArchitecture): number[] {
  const rings = Math.max(1, Math.min(architecture.rings, Math.floor(count / 3)));
  if (rings === 1) return [count];
  const weights = architecture.weights.slice(0, rings);
  const total = weights.reduce((sum, value) => sum + value, 0);
  const counts = weights.map((weight) => Math.max(3, Math.floor((weight / total) * count)));
  let remainder = count - counts.reduce((sum, value) => sum + value, 0);
  let cursor = counts.length - 1;
  while (remainder > 0) {
    counts[cursor] = (counts[cursor] ?? 0) + 1;
    remainder -= 1;
    cursor = (cursor - 1 + counts.length) % counts.length;
  }
  while (remainder < 0) {
    const index = counts.findIndex((value) => value > 3);
    if (index < 0) break;
    counts[index] = (counts[index] ?? 0) - 1;
    remainder += 1;
  }
  return counts;
}
