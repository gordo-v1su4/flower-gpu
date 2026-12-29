import { PRESETS, type FlowerPreset } from "./presets";
import { shapeFor, type ShapeSettings } from "./shape";

export type MotionMode = "off" | "bloom" | "rotate" | "sway";

export type FlowerSettings = FlowerPreset & ShapeSettings & {
  segments: number;
  widthSegments: number;
  materialSparkleIntensity: number;
  materialHueShift: number;
  materialRadialInner: number;
  materialRadialOuter: number;
  materialRadialPower: number;
  materialRadialStrength: number;
  materialRadialFloor: number;
  wireframe: boolean;
  motionMode: MotionMode;
  windStrength: number;
  windSpeed: number;
  windDirection: number;
  windGusts: number;
  windFrequency: number;
  windFlutter: number;
  materialStyle: "Botanical" | "Smooth" | "Veined";
  bloomSpeed: number;
  materialDetail: number;
  petalRandomness: number;
  radialLengthRamp: number;
  variationSeed: number;
  petalClearance: number;
  closedScale: number;
  deintersectionRadius: number;
  deintersectionStrength: number;
  collisionScale: number;
  collisionPadding: number;
  collisionStep: number;
  collisionIterations: number;
};

const STARTING_PRESET = "VelvetDahlia";

export function createSettings(): FlowerSettings {
  const preset = PRESETS.find((entry) => entry.name === STARTING_PRESET);
  if (!preset) throw new Error(`Missing ${STARTING_PRESET} preset`);
  return {
    ...preset,
    ...shapeFor(preset.name),
    segments: 30,
    widthSegments: 14,
    materialSparkleIntensity: 0.18,
    materialHueShift: 0,
    materialRadialInner: 1.08,
    materialRadialOuter: 0.72,
    materialRadialPower: 1,
    materialRadialStrength: 0.6,
    materialRadialFloor: 0.35,
    wireframe: false,
    motionMode: "sway",
    windStrength: 0.4,
    windSpeed: 1,
    windDirection: 25,
    windGusts: 0.85,
    windFrequency: 1.35,
    windFlutter: 0.75,
    materialStyle: "Botanical",
    bloomSpeed: 1,
    materialDetail: 1,
    petalRandomness: 0.07,
    radialLengthRamp: 0.22,
    variationSeed: 1,
    petalClearance: 0.045,
    closedScale: 0.59,
    deintersectionRadius: 0.85,
    deintersectionStrength: 0.4,
    collisionScale: 0.01,
    collisionPadding: 0.02,
    collisionStep: 0.00125,
    collisionIterations: 80,
  };
}

export const FORMS = ["Natural", "Airy", "Full"] as const;
export type Form = typeof FORMS[number];

export function fixedCount(name: string) {
  return name === "StargazerLily" || name === "PassionFlower";
}

/** Shape presets always start from the species proportions, preserving
 * independent pigment, lighting, wind and animation edits. */
export function formFor(preset: FlowerPreset, form: Form) {
  const bias = form === "Natural" ? 0 : form === "Full" ? 1 : -1;
  const step = ["FieldPoppy","TigerMallow","GardenCosmos","Sunflower","ObsidianSunflower","FrostAster","CoralGerbera","ChampagneDaisy","CrimsonGerbera","MidnightClematis","AutumnAmaryllis"].includes(preset.name) ? 2 : 1;
  const count = Math.round(preset.instanceCount * (1 + bias * 0.26) / step) * step;
  return {
    instanceCount: fixedCount(preset.name) ? preset.instanceCount : Math.min(300, Math.max(4, count)),
    length: preset.length * (1 - bias * 0.045),
    width: preset.width * (1 + bias * 0.13),
  };
}

export function assignPreset(settings: FlowerSettings, preset: FlowerPreset): void {
  Object.assign(settings, preset, shapeFor(preset.name));
  settings.closedScale = preset.name === "FieldPoppy" || preset.name === "TigerMallow" ? 0.46 : 0.59;
  const dense = preset.instanceCount >= 100;
  settings.segments = dense ? 30 : 48;
  settings.widthSegments = dense ? 14 : ['FieldPoppy','TigerMallow','GardenCosmos','CopperRose','TwilightRose','SoftPeony','PlumPeony','EmberLotus'].includes(preset.name) ? 48 : 32;
  settings.petalRandomness=["Sunflower","ObsidianSunflower","ChampagneDaisy"].includes(preset.name)?0.029:['GardenChrysanthemum','SoftPeony','PlumPeony','EmberLotus','AbyssalDahlia'].includes(preset.name)?0.18:preset.name.includes('Dahlia')?0.14:0.07;
}
