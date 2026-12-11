import GUI, { type Controller } from "lil-gui";
import { PRESETS } from "./presets";
import { type FlowerSettings, type MotionMode } from "./settings";
import type { FlowerView } from "./flowerMaterial";
import { createCurveEditor } from "./curveEditor";
import { photoSettings } from "./photography";
import { photographic } from "./petalMaterial";


type RefreshKind = "mesh" | "instances" | "material" | "uniform";
type BackdropName = "black" | "gray";

type Panel = {
  refresh: () => void;
  tickPreset: (now: number) => void;
};

type Choice = {
  name: string;
  row: HTMLElement;
};

const DESCRIPTIONS: Record<string, string> = {
  VelvetDahlia: "Cupped velvet petals peel away from a dense cluster of small folded center petals.",
  SoftPeony: "Broad, cupped pink ruffles surround an open cluster of golden stamens.",
  WildOrchid: "Five sculpted tepals surround a golden-throated lip and a pale central column.",
  GardenChrysanthemum: "Slender, curling petals rise through a tall, densely layered center.",
  SunburstDahlia: "Pointed golden petals radiate in precise layers with warm, luminous edges.",
  StoneRosette: "Waxy spoon-shaped leaves spiral into a compact botanical rosette.",
  StargazerLily: "Six speckled, recurved tepals frame a crown of pollen-rich stamens.",
  PassionFlower: "Lavender-white petals frame a blue-purple corona and raised central crown.",
  CopperRose: "Copper-toned petals wrap a raised heart in an elegant spiral whorl.",
};

export function createPanel(
  settings: FlowerSettings,
  flower: FlowerView,
  setBackdrop: (tone: BackdropName) => void,
  selectSpecimen: (name: string) => void,
): Panel {
  const controllers: Controller[] = [];
  const curveEditors: ReturnType<typeof createCurveEditor>[] = [];
  const presetNames = PRESETS.map((preset) => preset.name);
  const selection = { preset: settings.name };
  const presetRows: Choice[] = [];
  const backdropRows: Choice[] = [];
  const motionButtons = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-motion]"));
  const nameOutput = document.querySelector<HTMLElement>("#flower-name");
  const indexOutput = document.querySelector<HTMLElement>("#flower-index");
  const descriptionOutput = document.querySelector<HTMLElement>("#flower-description");
  const countOutput = document.querySelector<HTMLElement>("#petal-count");
  const updateInterface = (): void => {
    document.body.dataset.specimen = settings.name;
    const presetIndex = Math.max(0, presetNames.indexOf(selection.preset));
    if (nameOutput) nameOutput.textContent = presetLabel(selection.preset);
    if (indexOutput) indexOutput.textContent = String(presetIndex + 1).padStart(2, "0");
    if (descriptionOutput) descriptionOutput.textContent = DESCRIPTIONS[selection.preset] ?? "A procedural botanical specimen.";
    if (countOutput) countOutput.textContent = String(Math.round(settings.instanceCount));
    for (const button of motionButtons) {
      const active = button.dataset.motion === settings.motionMode;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    }
  };
  let backdrop: BackdropName = "black";

  const track = (controller: Controller, kind: RefreshKind, key?: keyof FlowerSettings): Controller => {
    controller.onChange(() => {
      apply(kind, key);
    });
    controllers.push(controller);
    return controller;
  };

  const apply = (kind: RefreshKind, key?: keyof FlowerSettings): void => {
    if (key === "animation") { settings.motionMode = "off"; updateInterface(); }
    if (key) writeUniform(key);
    switch (kind) {
      case "mesh":
        flower.rebuildPetal();
        break;
      case "instances":
        flower.updateInstances();
        break;
      case "material":
        flower.updateMaterial();
        break;
      case "uniform":
        break;
      default: {
        const unreachable: never = kind;
        throw new Error(unreachable);
      }
    }
  };

  const writeUniform = (key: keyof FlowerSettings): void => {
    if (typeof settings[key] === "number" || typeof settings[key] === "boolean") flower.syncUniforms();
  };

  const refresh = (): void => {
    for (const controller of controllers) controller.updateDisplay();
    for (const editor of curveEditors) editor.refresh();
    updateInterface();
  };

  const finishPreset = (name: string): void => {
    const preset = PRESETS.find((entry) => entry.name === name);
    if (!preset) return;
    selectSpecimen(name);
    selection.preset = name;
    refresh();
    markChoices();
    paintAccent();
    document.body.dataset.transitioning = "false";
  };

  const markChoices = (): void => {
    for (const choice of presetRows) choice.row.classList.toggle("is-current", choice.name === selection.preset);
    for (const choice of backdropRows) choice.row.classList.toggle("is-current", choice.name === backdrop);
    updateInterface();
  };

  let accentRoot: HTMLElement | null = null;
  const paintAccent = (): void => {
    accentRoot?.style.setProperty("--accent", settings.materialColorTop);
    accentRoot?.style.setProperty("--accent-deep", settings.materialColorBottom);
    document.documentElement.style.setProperty("--accent", settings.materialColorTop);
    document.documentElement.style.setProperty("--accent-deep", settings.materialColorBottom);
  };

  const chooseBackdrop = (tone: BackdropName): void => {
    backdrop = tone;
    setBackdrop(tone);
    markChoices();
  };

  const startPreset = (name: string): void => { finishPreset(name); };
  const tickPreset = (_now: number): void => {};

  const stepPreset = (direction: 1 | -1): void => {
    const index = presetNames.indexOf(selection.preset);
    const next = (index + direction + presetNames.length) % presetNames.length;
    const name = presetNames[next];
    if (!name) return;
    startPreset(name);
  };

  let armed: MotionMode = settings.motionMode === "off" ? "bloom" : settings.motionMode;
  const togglePlayback = (): void => {
    if (settings.motionMode === "off") settings.motionMode = armed;
    else {
      armed = settings.motionMode;
      settings.motionMode = "off";
    }
    refresh();
  };

  window.addEventListener("keydown", (event) => {
    const tag = document.activeElement?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || document.activeElement?.getAttribute("role") === "slider") return;
    if (event.code === "Space") {
      if (tag === "BUTTON" || tag === "A") return;
      event.preventDefault();
      togglePlayback();
    } else if (event.code === "ArrowRight") {
      event.preventDefault();
      stepPreset(1);
    } else if (event.code === "ArrowLeft") {
      event.preventDefault();
      stepPreset(-1);
    }
  });

  const copySettings = async (): Promise<void> => {
    const text = JSON.stringify(settings, null, 2);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement("textarea");
      area.value = text;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
  };

  const pasteSettings = async (): Promise<void> => {
    try {
      const parsed: unknown = JSON.parse(await navigator.clipboard.readText());
      if (!parsed || typeof parsed !== "object") return;
      const record = parsed as Record<string, unknown>;
      if (typeof record.name === "string" && record.name !== selection.preset) {
        if (!presetNames.includes(record.name)) return;
        finishPreset(record.name);
      }
      for (const key of Object.keys(settings) as (keyof FlowerSettings)[]) {
        const next = record[key];
        if (typeof next === typeof settings[key]) {
          Object.assign(settings, { [key]: next });
        }
      }
      flower.syncUniforms();
      flower.updateMaterial();
      flower.rebuildPetal();
      flower.updateInstances();
      flower.setWireframe(settings.wireframe);
      refresh();
    } catch (error) {
      console.error("Paste failed:", error);
    }
  };

  const gui = new GUI({ title: "Botanical studio" });
  gui.domElement.id = "studio-panel";
  accentRoot = gui.domElement;
  const flowers = gui.addFolder("Flowers");
  for (const preset of PRESETS) {
    const choice = flowers.add({ pick: () => startPreset(preset.name) }, "pick").name(presetLabel(preset.name));
    choice.domElement.classList.add("preset-choice");
    presetRows.push({ name: preset.name, row: choice.domElement });
  }
  const settingsFolder = gui.addFolder("Settings");
  settingsFolder.add({ prevPreset: () => stepPreset(-1) }, "prevPreset").name("Previous");
  settingsFolder.add({ nextPreset: () => stepPreset(1) }, "nextPreset").name("Next");
  settingsFolder.add({ copySettings }, "copySettings").name("Copy Settings");
  settingsFolder.add({ pasteSettings }, "pasteSettings").name("Paste Settings");
  const stage = gui.addFolder("Stage");
  const photo = stage.addFolder("Photography");
  photo.add(photoSettings,"enabled").name("Photographic camera").onChange((enabled:boolean)=>{
    photographic.value=enabled?1:0;
    if(enabled) window.dispatchEvent(new CustomEvent('flower-photograph'));
    else window.dispatchEvent(new CustomEvent('flower-reset-view'));
  });
  photo.add(photoSettings,"depthOfField").name("Depth of field").onChange(()=>window.snapFlowerView("home"));
  photo.add(photoSettings,"exposure",0.4,1.8,0.01).name("Exposure");
  photo.add(photoSettings,"focusOffset",-2,2,0.01).name("Focus offset");
  photo.add(photoSettings,"focusRange",0.2,3,0.01).name("Focus range");
  photo.add(photoSettings,"bokeh",0,2,0.05).name("Lens blur");
  photo.add(photoSettings,"contactShading").name("Contact shading");
  photo.add(photoSettings,"contactStrength",0,0.8,0.01).name("Contact strength");
  photo.add(photoSettings,"contactRadius",0.03,0.4,0.01).name("Contact radius");
  const lighting=photo.addFolder("Lighting");
  lighting.add(photoSettings,"lighting",['Soft studio','Backlit','Daylight']).name("Light setup");
  lighting.add(photoSettings,"keyStrength",0,2,0.01).name("Key light");
  lighting.add(photoSettings,"rimStrength",0,2,0.01).name("Back light");
  lighting.add(photoSettings,"fillStrength",0,2,0.01).name("Soft fill");
  lighting.add(photoSettings,"environmentStrength",0,2,0.01).name("Environment");
  lighting.add(photoSettings,"lightAngle",-180,180,1).name("Light angle");
  lighting.add(photoSettings,"lightElevation",5,85,1).name("Light height");
  const views = stage.addFolder("Inspection views");
  for (const [label, view] of [["Front", "front"], ["Side", "right"], ["Top", "top"], ["Below", "underneath"], ["Three quarter", "threeQuarter"], ["Free orbit", "home"]] as const) {
    views.add({view() { settings.motionMode = "off"; flower.syncUniforms(); refresh(); window.snapFlowerView(view); }}, "view").name(label);
  }
  for (const tone of ["black", "gray"] as const) {
    const choice = stage.add({ pick: () => chooseBackdrop(tone) }, "pick").name(tone === "black" ? "Black" : "Medium Gray");
    choice.domElement.classList.add("stage-choice");
    backdropRows.push({ name: tone, row: choice.domElement });
  }
  markChoices();
  paintAccent();

  const petal = gui.addFolder("Petal");
  const profileControl = petal.add(settings, "petalProfile", {
    Pointed: "pointed",
    Round: "round",
    Strap: "strap",
    Spoon: "spoon",
    Bell: "bell",
    Rose: "rose",
    Ruffled: "ruffled",
  }).name("Profile").onChange(() => {
    flower.syncUniforms();
    flower.rebuildPetal();
  });
  controllers.push(profileControl);
  number(petal, "length", 1, 8, 0.01, "Length", "mesh");
  number(petal, "width", 0.5, 3, 0.01, "Width", "mesh");
  number(petal, "segments", 8, 64, 1, "Length Segments", "mesh");
  number(petal, "widthSegments", 8, 48, 1, "Width Segments", "mesh");
  number(petal, "baseWidth", 0.05, 1, 0.01, "Base Width", "mesh");
  number(petal, "tipWidth", 0.1, 1, 0.01, "Tip Width", "mesh");
  number(petal, "rootLength", 0.02, 0.6, 0.01, "Root Length", "mesh");
  number(petal, "bloomRootRoundness", 0, 1.5, 0.01, "Root Roundness", "mesh");
  const curvature = gui.addFolder("Curvature");
  const profileEditor = createCurveEditor(settings, "petal", () => flower.syncUniforms());
  curvature.domElement.querySelector(".lil-children")!.append(profileEditor.element);
  curveEditors.push(profileEditor);
  number(curvature, "petalCup", 0, 1.5, 0.01, "Petal Cup", "uniform");
  const distribution = gui.addFolder("Distribution");
  const heightEditor = createCurveEditor(settings, "height", () => flower.updateInstances());
  distribution.domElement.querySelector(".lil-children")!.append(heightEditor.element);
  curveEditors.push(heightEditor);
  number(distribution, "radialSpan", 0, 1.5, 0.01, "Attachment Radius", "instances");
  number(distribution, "petalClearance", 0, 0.18, 0.005, "Overlap Clearance", "instances");
  number(distribution, "petalRandomness", 0, 0.35, 0.01, "Petal Randomness", "instances");
  number(distribution, "radialLengthRamp", -0.2, 0.5, 0.01, "Outer Petal Length", "instances");
  distribution.add({
    randomize() {
      settings.variationSeed += 1;
      flower.updateInstances();
    },
  }, "randomize").name("Randomize Petals");
  const phyllotaxis = distribution.addFolder("Phyllotaxis");
  number(phyllotaxis, "instanceCount", 1, 300, 1, "Count", "instances");
  number(phyllotaxis, "phyllotaxisStartRadius", 0, 1, 0.01, "Start Radius", "instances");
  number(phyllotaxis, "phyllotaxisSpacing", 0.01, 0.3, 0.005, "Spacing", "instances");
  number(phyllotaxis, "phyllotaxisExponent", 0.3, 0.8, 0.01, "Exponent", "instances");
  number(phyllotaxis, "phyllotaxisAngle", 90, 180, 0.1, "Angle", "instances");
  number(phyllotaxis, "radialJitter", 0, 0.1, 0.001, "Radial Jitter", "instances");
  number(phyllotaxis, "angularJitter", 0, 0.15, 0.001, "Angular Jitter", "instances");
  const index = distribution.addFolder("Index Variation");
  number(index, "indexYSpacing", -0.1, 0.1, 0.001, "Y Spacing", "instances");
  number(index, "indexYOffset", -5, 5, 0.01, "Y Offset", "instances");
  number(index, "indexScaleMin", 0.1, 1.2, 0.01, "Scale Min", "instances");
  number(index, "indexScaleMax", 0.5, 1.5, 0.01, "Scale Max", "instances");
  number(index, "indexScalePower", 0.2, 2, 0.01, "Scale Power", "instances");
  number(index, "indexLengthMin", 0.5, 1.2, 0.01, "Length Min", "uniform");
  number(index, "indexLengthMax", 0.5, 1.3, 0.01, "Length Max", "uniform");
  number(index, "indexWidthMin", 0.5, 1.2, 0.01, "Width Min", "uniform");
  number(index, "indexWidthMax", 0.5, 1.3, 0.01, "Width Max", "uniform");
  number(index, "indexBendMin", -0.5, 0.5, 0.01, "Bend Min", "uniform");
  number(index, "indexBendMax", -0.5, 0.7, 0.01, "Bend Max", "uniform");
  number(index, "indexTwist", 0, 0.2, 0.005, "Twist", "uniform");
  number(index, "indexVariation", 0, 0.15, 0.005, "Surface / Twist", "uniform");

  const growth = gui.addFolder("Growth");
  const motionChoices: Record<string, MotionMode> = {
    Off: "off",
    Bloom: "bloom",
    Rotate: "rotate",
    Sway: "sway",
  };
  controllers.push(growth.add(settings, "motionMode", motionChoices).name("Mode").onChange((mode: MotionMode) => {
    if (mode !== "off") armed = mode;
  }));
  number(growth, "closedScale", 0.25, 1, 0.01, "Closed Size", "uniform");
  number(growth, "animation", 0, 10, 0.01, "Progress", "uniform");
  number(growth, "animationSpread", 0, 1, 0.01, "Spread", "uniform");
  number(growth, "animationDuration", 0.1, 1, 0.01, "Duration", "uniform");
  number(growth, "animationOrder", 0.2, 3, 0.01, "Order", "uniform");
  number(growth, "animationJitter", 0, 0.15, 0.005, "Jitter", "uniform");
  growth.add({
    reset() {
      settings.motionMode = "off";
      settings.animation = 0;
      flower.syncUniforms();
      refresh();
    },
  }, "reset").name("Closed Bud");
  growth.add({
    half() {
      settings.motionMode = "off";
      settings.animation = 5;
      flower.syncUniforms();
      refresh();
    },
  }, "half").name("Half Bloom");
  growth.add({
    bloom() {
      settings.motionMode = "off";
      settings.animation = 10;
      flower.syncUniforms();
      refresh();
    },
  }, "bloom").name("Full Bloom");
  const materialFolder = gui.addFolder("Material");
  const color = materialFolder.addFolder("Color");
  colorControl(color, "materialColorBottom", "Bottom");
  colorControl(color, "materialColorTop", "Top");
  colorControl(color, "materialTipColor", "Tip");
  const radial = materialFolder.addFolder("Radial color ramp");
  number(radial,"materialRadialInner",0.35,1.5,0.01,"Inner brightness","material");
  number(radial,"materialRadialOuter",0.1,1.5,0.01,"Outer brightness","material");
  number(radial,"materialRadialPower",0.2,4,0.01,"Ramp curve","material");
  number(radial,"materialRadialStrength",0,1,0.01,"Ramp amount","material");
  number(radial,"materialRadialFloor",0.1,1,0.01,"Minimum brightness","material");
  const surface = materialFolder.addFolder("Surface");
  number(surface, "materialRoughness", 0, 1, 0.01, "Roughness", "material");
  number(surface, "materialTransmission", 0, 1, 0.01, "Translucency", "material");
  number(surface, "materialSpecular", 0, 1, 0.01, "Specular", "material");

  const debug = gui.addFolder("Debug");
  track(debug.add(settings, "wireframe").name("Wireframe"), "uniform").onChange((enabled: boolean) => {
    flower.setWireframe(enabled);
  });
  debug.add({ reload: () => location.reload() }, "reload").name("Reload");

  for (const folder of [settingsFolder, stage, petal, curvature, distribution, growth, materialFolder, debug]) folder.close();

  for (const button of motionButtons) {
    button.addEventListener("click", () => {
      const mode = button.dataset.motion as MotionMode | undefined;
      if (mode !== "off" && mode !== "sway" && mode !== "bloom" && mode !== "rotate") return;
      settings.motionMode = mode;
      if (mode !== "off") armed = mode;
      refresh();
    });
  }

  const panelToggle = document.querySelector<HTMLButtonElement>("[data-action='toggle-panel']");
  const setPanelOpen = (open: boolean): void => {
    document.body.classList.toggle("panel-hidden", !open);
    panelToggle?.setAttribute("aria-expanded", String(open));
  };
  panelToggle?.addEventListener("click", () => setPanelOpen(document.body.classList.contains("panel-hidden")));
  setPanelOpen(!window.matchMedia("(max-width: 900px)").matches);

  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-action]")) {
    const action = button.dataset.action;
    if (action === "toggle-panel") continue;
    button.addEventListener("click", () => {
      if (action === "previous") stepPreset(-1);
      if (action === "next") stepPreset(1);
      if (action === "reset-view") window.dispatchEvent(new CustomEvent("flower-reset-view"));
    });
  }
  refresh();

  function number<K extends NumericKey>(
    folder: GUI,
    key: K,
    min: number,
    max: number,
    step: number,
    label: string,
    kind: RefreshKind,
  ): void {
    const controller = track(folder.add(settings, key, min, max, step).name(label), kind, key);
    paintRange(controller, min, max);
  }

  function colorControl(folder: GUI, key: ColorKey, label: string): void {
    track(folder.addColor(settings, key).name(label), "material", key);
  }

  return { refresh, tickPreset };
}

type NumericKey = {
  [K in keyof FlowerSettings]: FlowerSettings[K] extends number ? K : never;
}[keyof FlowerSettings];

type ColorKey = {
  [K in keyof FlowerSettings]: FlowerSettings[K] extends string ? K : never;
}[keyof FlowerSettings];

function paintRange(controller: Controller, min: number, max: number): void {
  const crosses = min < 0 && max > 0;
  const span = max - min;
  const zero = crosses ? -min / span : 0;
  const fill = controller.domElement.querySelector(".lil-fill");
  if (!(fill instanceof HTMLElement) || span === 0) return;
  controller.domElement.classList.add(crosses ? "range-out" : "range-up");
  controller.domElement.style.setProperty("--zero", `${zero * 100}%`);
  const showValue = controller.updateDisplay.bind(controller);
  controller.updateDisplay = () => {
    showValue();
    const value = Number(controller.getValue());
    const percent = Math.min(1, Math.max(0, (value - min) / span));
    const from = crosses ? Math.min(percent, zero) : 0;
    const to = crosses ? Math.max(percent, zero) : percent;
    fill.style.left = `${from * 100}%`;
    fill.style.width = `${(to - from) * 100}%`;
    fill.style.setProperty("--origin", String(from));
    controller.domElement.classList.toggle("range-neg", crosses && value < 0);
    return controller;
  };
  controller.updateDisplay();
}

function presetLabel(name: string): string {
  if (name === "GardenChrysanthemum") return "Chrysanthemum";
  return name.replace(/([a-z])([A-Z])/g, "$1 $2");
}

