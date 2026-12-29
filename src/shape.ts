import { architectureFor } from "./architecture";

export type ShapeSettings = {
  curveBase: number; curveShoulder: number; curveBend: number; curveTip: number;
  outerBase: number; outerShoulder: number; outerBend: number; outerTip: number;
  heightCenter: number; heightShoulder: number; heightRim: number; heightEdge: number;
  radialSpan: number; petalCup: number;
};

export const INNER_KEYS = ["curveBase", "curveShoulder", "curveBend", "curveTip"] as const;
export const OUTER_KEYS = ["outerBase", "outerShoulder", "outerBend", "outerTip"] as const;
export const HEIGHT_KEYS = ["heightCenter", "heightShoulder", "heightRim", "heightEdge"] as const;

/** Cubic Bernstein interpolation. t is normalized distance, values retain their units. */
export function cubic(values: readonly number[], t: number): number {
  const u = 1 - t;
  return u * u * u * values[0]! + 3 * u * u * t * values[1]!
    + 3 * u * t * t * values[2]! + t * t * t * values[3]!;
}

/** Integrate tangent angle from vertical; no displacement clamp or tip reset. */
export function samplePetal(angles: readonly number[], along: number, steps = 24): [number, number] {
  let radius = 0, height = 0;
  for (let i = 0; i < steps; i++) {
    const theta = cubic(angles, along * (i + 0.5) / steps);
    radius += Math.sin(theta) * along / steps;
    height += Math.cos(theta) * along / steps;
  }
  return [radius, height];
}

export function shapeFor(name: string): ShapeSettings {
  const kind = architectureFor(name).kind;
  let inner = [0.1, 0.3, 0.5, 0.8], outer = [0.5, 1.1, 1.5, 1.8];
  let heights = [0.12, 0.1, 0.04, 0], span = 0.35, cup = 0.32;
  switch (kind) {
    case "lotus":
      inner = [1.13,0.83,0.38,0.11]; outer = [1.46,1.68,1.48,1.04];
      heights = [0.075,0.055,0.032,0.012]; span = 0.075; cup = 0.33; break;
    case "poppy":
      inner = [1.32, 1.12, 0.62, 0.72]; outer = [1.45, 1.4, 1.12, 1.24];
      heights = [0.04, 0.03, 0.02, 0.01]; span = 0.04; cup = 0.22; break;
    case "ray":
      inner = [1.46, 1.48, 1.44, 1.66]; outer = [1.52, 1.54, 1.54, 1.78];
      if (name === "GardenCosmos") inner = outer = [1.24, 1.34, 1.18, 1.38];
      if (name === "Sunflower" || name === "ObsidianSunflower" || name === "FrostAster" || name === "CoralGerbera" || name === "ChampagneDaisy" || name === "CrimsonGerbera") {
        inner = [1.54, 1.48, 1.42, 1.62]; outer = [1.58, 1.54, 1.54, 1.76];
      }
      if (name === "MidnightClematis" || name === "AutumnAmaryllis") {
        inner = [1.26, 1.38, 1.44, 1.62]; outer = [1.34, 1.46, 1.56, 1.74];
      }
      if (name === "BlueAnemone" || name === "VelvetAnemone") {
        inner = [1.04, 0.94, 1.2, 1.72]; outer = [1.28, 1.28, 1.48, 1.92];
      }
      heights = [0.055, 0.045, 0.032, 0.02]; span = 0.045; cup = 0.24; break;
    case "rose":
      inner = [0.8, 0.02, 0.05, 0.35]; outer = [1.15, 0.15, 0.6, 1.7];
      heights = [0.2, 0.18, 0.06, 0.02]; span = 0.24; cup = 0.5; break;
    case "chrysanthemum":
      inner = [0.05, 1.3, 1.4, -3.0]; outer = [0.6, 1.6, 3.2, 4.2];
      heights = [0.2, 0.16, 0.06, 0]; span = 0.3; cup = 0.4; break;
    case "dahlia":
      inner = [0.2, 0.55, 1, 0.3]; outer = [1.5, 1.7, 2.3, 2.85];
      heights = [0.96, 0.88, 0.5, 0.27]; span = 0.32; cup = 0.55; break;
    case "peony":
      inner = [0.45, 0.7, -0.3, -1.2]; outer = [1.5, 1.5, 0.15, -0.55];
      heights = [0.78, 0.6, 0.22, 0.02]; span = 0.25; cup = 0.6; break;
    case "lily":
      inner = [0.85, 1.06, 1.57, 2.73]; outer = [1, 1.28, 1.95, 2.98];
      heights = [0.015, 0.015, 0.015, 0.015]; span = 0.01; cup = 0.22; break;
    case "passion":
      inner = outer = [1.2, 1.65, 1.65, 1.5];
      heights = [0.03, 0.03, 0.03, 0.03]; span = 0.01; cup = 0.12; break;
  }
  return Object.fromEntries([
    ...INNER_KEYS.map((key, i) => [key, inner[i]]),
    ...OUTER_KEYS.map((key, i) => [key, outer[i]]),
    ...HEIGHT_KEYS.map((key, i) => [key, heights[i]]),
    ["radialSpan", span], ["petalCup", cup],
  ]) as ShapeSettings;
}
