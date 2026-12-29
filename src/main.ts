import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RGBELoader } from "three/addons/loaders/RGBELoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import {
  ACESFilmicToneMapping,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  OrthographicCamera,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  WebGPURenderer,
} from "three/webgpu";
import type { MotionMode } from "./settings";
import { createSpecimens } from "./specimens";
import { createPanel } from "./gui";
import { assignPreset, createSettings } from "./settings";
import { PRESETS } from "./presets";
import { lightingSettings } from "./lighting";
import { brushHead, brushStem, interaction, trackPetalBrush } from "./petalBrush";
import { createBloomPlayback } from "./playback";
import { rimDirection, rimPower } from "./petalMaterial";
import { getSurfaceRevision } from "./surfaceFlower";

const canvas = document.querySelector("#view");
const status = document.querySelector("#status");
if (!(canvas instanceof HTMLCanvasElement) || !(status instanceof HTMLParagraphElement)) {
  throw new Error("Missing flower page");
}
const pageStatus = status;

const settings = createSettings();
try {
  const previous=PRESETS.find(p=>p.name===sessionStorage.getItem('flora-specimen'));
  if(previous)assignPreset(settings,previous);
} catch { /* Storage can be unavailable in embedded/private browser contexts. */ }
const renderer = new WebGPURenderer({ canvas, antialias: true });
const isCompactMobile = window.matchMedia("(max-width: 600px)").matches;
renderer.setPixelRatio(Math.min(window.devicePixelRatio, isCompactMobile ? 1.5 : 1.75));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.92;
renderer.shadowMap.enabled = true;
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;

const scene = new Scene();
const backdrop = new Color("#0d110f");
scene.background = backdrop;

function setBackdrop(tone: "black" | "gray"): void {
  backdrop.set(tone === "gray" ? "#525752" : "#0d110f");
  document.body.style.background = `#${backdrop.getHexString()}`;
}
const camera = new PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.01, 100);
camera.position.set(2.0, 3.0, 6.5);
const ortho = new OrthographicCamera(-2, 2, 2, -2, 0.01, 50);
const controls = new OrbitControls(camera, canvas);
const inspection = new OrbitControls(ortho, canvas);
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
inspection.enableDamping = !reducedMotion.matches;
inspection.dampingFactor = 0.09;
inspection.minZoom = 0.3;
inspection.maxZoom = 5;
controls.enableDamping = !reducedMotion.matches;
controls.dampingFactor = 0.06;
controls.target.set(0, -0.35, 0);
controls.autoRotate = false;

function fitCamera(): void {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.fov = camera.aspect < 0.75 ? 62 : 42;
  camera.updateProjectionMatrix();
}
fitCamera();
if (reducedMotion.matches) settings.motionMode = "off";
// Direct pointer brushing is user-initiated, so keep it enabled by default.
interaction.enabled = true;
const updateBrush = trackPetalBrush(canvas);
window.addEventListener("flower-reset-view", () => {
  flowerGroup.rotation.y = 0;
  camera.position.set(2.0, 3.0, 6.5);
  controls.target.set(0, -0.35, 0);
  snapFlowerView(defaultView());
});


type StudyView = "front" | "left" | "right" | "top" | "threeQuarter" | "underneath";
type StudyCommand = StudyView | "home";

function defaultView(): StudyView {
  return "top";
}
let studyView: StudyView | null = defaultView();

function fitOrtho(): void {
  const aspect = window.innerWidth / window.innerHeight;
  const panel = document.body.classList.contains("panel-hidden") || window.innerWidth <= 900 ? 0 : (document.getElementById("studio-panel")?.offsetWidth ?? 396) + 20;
  const available = (window.innerWidth - panel) / window.innerHeight;
  const halfHeight = Math.max(2.32, 2.15 / available);
  const offset = halfHeight * panel / window.innerHeight * (available > 1.1 ? 0.46 : 0.88);
  const lift = halfHeight * (aspect < 1.2 ? 0.19 : 0.08);
  ortho.top = halfHeight - lift;
  ortho.bottom = -halfHeight - lift;
  ortho.left = -halfHeight * aspect + offset;
  ortho.right = halfHeight * aspect + offset;
  ortho.updateProjectionMatrix();
}

function placeStudyView(view: StudyView): void {
  const distance = 8;
  const focusY = view === "top" ? 0.2 : 0.62;
  let x = 0;
  let y = focusY;
  let z = distance;
  switch (view) {
    case "front":
      break;
    case "left":
      x = -distance;
      z = 0;
      break;
    case "right":
      x = distance;
      z = 0;
      break;
    case "top":
      y = distance;
      z = 0.02;
      break;
    case "threeQuarter":
      x = -distance * 0.62;
      y = distance * 0.7;
      z = distance * 0.5;
      break;
    case "underneath":
      y = -distance * 0.45;
      z = distance * 0.85;
      break;
    default: {
      const unreachable: never = view;
      throw new Error(unreachable);
    }
  }
  // Consume residual drag inertia before applying an exact inspection pose.
  inspection.enableDamping = false;
  inspection.update();
  inspection.enableDamping = !reducedMotion.matches;
  ortho.position.set(x, y, z);
  ortho.zoom = 1;
  ortho.updateProjectionMatrix();
  inspection.target.set(0, focusY, 0);
  inspection.update();
}

function snapFlowerView(view: StudyCommand): void {
  controls.enabled = view === "home";
  inspection.enabled = !controls.enabled;
  flowerGroup.rotation.y = 0;
  if (settings.motionMode === "off") flower.setSway(0, 0);
  if (view === "home") {
    studyView = null;
    return;
  }
  switch (view) {
    case "front":
    case "left":
    case "right":
    case "top":
    case "threeQuarter":
    case "underneath":
      studyView = view;
      placeStudyView(view);
      return;
    default: {
      const unreachable: never = view;
      throw new Error(unreachable);
    }
  }
}

declare global {
  interface Window {
    snapFlowerView: (view: StudyCommand) => void;
  }
}

fitOrtho();
window.snapFlowerView = snapFlowerView;

const specimens = createSpecimens(settings);
const flower = specimens.view;
const flowerGroup = new Group();
flowerGroup.add(flower.mesh);
scene.add(flowerGroup);

const ambient=new HemisphereLight(0xedf2ff,0x756475,0.65);
scene.add(ambient);
const key = new DirectionalLight(0xfff5ec, 2.2);
key.position.set(3, 5, 4);
scene.add(key);
key.castShadow=true;
const shadowSize = isCompactMobile ? 1024 : 1536;
key.shadow.mapSize.set(shadowSize, shadowSize);
key.shadow.camera.left=-3;key.shadow.camera.right=3;
key.shadow.camera.top=3;key.shadow.camera.bottom=-3;
key.shadow.bias=-0.0003;
key.shadow.normalBias=0.012;
key.shadow.radius=3;
const warm = new DirectionalLight(0xffe6ce, 1.5);
warm.position.set(2, 3, -5);
scene.add(warm);

const panel = createPanel(settings, flower, setBackdrop, name=>{
  const usingDefault = studyView === defaultView();
  specimens.select(name);
  renderer.shadowMap.needsUpdate = true;
  if (usingDefault) snapFlowerView(defaultView());
  try {sessionStorage.setItem('flora-specimen',name);} catch { /* Optional reload convenience. */ }
});
fitOrtho();
window.addEventListener("flower-panel", fitOrtho);
snapFlowerView(defaultView());

let windTime = 0, windAmount = 0;
let last = performance.now();
const advanceBloom = createBloomPlayback();

function applyMotion(mode: MotionMode, dt: number): void {
  if (mode === "off") return;
  windTime += dt * settings.windSpeed;
  const target = settings.windStrength * (mode === "sway" ? 1 : 0.65);
  windAmount += (target - windAmount) * (1 - Math.exp(-dt * 5));
  if (mode === "rotate") flowerGroup.rotation.y += dt * 0.28;
  if (mode === "bloom" && document.body.dataset.preparing === "false") {
    const progress = advanceBloom(settings.animation, dt * settings.bloomSpeed);
    if (progress !== settings.animation) {
      settings.animation = progress;
      flower.syncUniforms();
      panel.updateProgress();
    }
  }
  flower.setSway(windTime, windAmount);
}

let presented = false;
let frameSamples=0,frameTotal=0,submitTotal=0;
let lastShadowRevision=-1, lastLightKey="", shadowTick=0;
const loading = document.querySelector<HTMLElement>("#loading");

function showError(error: unknown): void {
  if (loading) loading.hidden = true;
  pageStatus.hidden = false;
  pageStatus.textContent = error instanceof Error ? error.message : "The flower renderer could not start.";
}

function frame(now: number): void {
  try {
    const submitStart=performance.now();
    const interval=now-last;
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    applyMotion(settings.motionMode, dt);
    if (studyView === null) controls.update(dt);
    else inspection.update(dt);
    const brushMoved = updateBrush(dt);
    // Project screen-space brush push onto the flower's local XZ plane so brushing
    // physically leans the flexible stem & head in the direction of the stroke.
    const activeCam = studyView === null ? camera : ortho;
    const m = activeCam.matrixWorld.elements;
    const rx = m[0]!, rz = m[2]!, ux = m[4]!, uz = m[6]!;
    const hx = Math.tanh(brushHead.x * 1.4) * interaction.strength;
    const hy = Math.tanh(brushHead.y * 1.4) * interaction.strength;
    const worldPushX = rx * hx + ux * hy;
    const worldPushZ = rz * hx + uz * hy;
    const cosY = Math.cos(-flowerGroup.rotation.y), sinY = Math.sin(-flowerGroup.rotation.y);
    brushStem.x = worldPushX * cosY - worldPushZ * sinY;
    brushStem.z = worldPushX * sinY + worldPushZ * cosY;
    if (brushMoved && settings.motionMode === "off") {
      flower.setSway(windTime, 0);
    }
    renderer.toneMappingExposure=lightingSettings.exposure;
    const eye=(studyView===null?camera:ortho).position;
    const lightKey=`${lightingSettings.lighting}:${lightingSettings.fillStrength}:${lightingSettings.environmentStrength}:${lightingSettings.keyStrength}:${lightingSettings.rimStrength}:${lightingSettings.lightAngle}:${lightingSettings.lightElevation}:${lightingSettings.lighting==='Backlit'?`${eye.x.toFixed(2)},${eye.y.toFixed(2)},${eye.z.toFixed(2)}`:""}`;
    if (lightKey !== lastLightKey) {
      lastLightKey = lightKey;
      renderer.shadowMap.needsUpdate = true;
      const backlit=lightingSettings.lighting==='Backlit',daylight=lightingSettings.lighting==='Daylight';
      ambient.intensity=(backlit?0.21:daylight?0.68:0.29)*lightingSettings.fillStrength;
      scene.environmentIntensity=(daylight?0.36:backlit?0.15:0.26)*lightingSettings.environmentStrength;
      key.intensity=(backlit?0.83:daylight?2.85:2.34)*lightingSettings.keyStrength;
      warm.intensity=(backlit?2.7:daylight?0.59:0.92)*lightingSettings.rimStrength;
      key.color.set(daylight?0xfff8ed:backlit?0xdbe6ff:0xfff3e9);
      warm.color.set(daylight?0xd5e2ff:backlit?0xffd496:0xffe5d3);
      const az=lightingSettings.lightAngle*Math.PI/180;
      const el=lightingSettings.lightElevation*Math.PI/180*(daylight?1:backlit?0.54:0.74);
      const angle=az+(daylight?1.94:0);
      key.position.set(Math.sin(angle)*Math.cos(el)*6,Math.sin(el)*6,Math.cos(angle)*Math.cos(el)*6);
      warm.position.set(-Math.sin(angle)*4,-1.45,-Math.cos(angle)*5);
      if(backlit){
        // Offset the backlight so one side catches a rim even from above.
        warm.position.set(-eye.x*0.7-3.2*Math.sin(az),0.7-eye.y*0.7,-eye.z*0.7-3.2*Math.cos(az));
      }
      rimDirection.value.copy(warm.position).normalize();
      rimPower.value=warm.intensity;
    }
    const rev = getSurfaceRevision();
    if (rev !== lastShadowRevision || !presented || brushMoved || settings.motionMode === "bloom" || settings.motionMode === "rotate" || (settings.motionMode === "sway" && (++shadowTick & 1) === 0)) {
      lastShadowRevision = rev;
      renderer.shadowMap.needsUpdate = true;
    }
    renderer.render(scene, studyView === null ? camera : ortho);
    frameSamples++; frameTotal+=interval; submitTotal+=performance.now()-submitStart;
    if(frameSamples===120) {
      document.body.dataset.performance=JSON.stringify({frameMs:+(frameTotal/frameSamples).toFixed(2),submitMs:+(submitTotal/frameSamples).toFixed(2)});
      frameSamples=0;frameTotal=0;submitTotal=0;
    }
    if (document.body.dataset.preparing === "error") throw new Error("Flower geometry could not be prepared.");
    if (!presented && document.body.dataset.preparing !== "true") {
      presented = true;
      document.body.classList.add("is-ready");
      if (loading) loading.hidden = true;
    }
  } catch (error) {
    renderer.setAnimationLoop(null);
    showError(error);
  }
}

window.addEventListener("resize", () => {
  fitCamera();
  fitOrtho();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

try {
  await renderer.init();
  document.body.dataset.backend = (renderer.backend.isWebGPUBackend ? "WebGPU" : "WebGL fallback");
  const pmrem = new PMREMGenerator(renderer);
  try {
    const hdr = await new RGBELoader().loadAsync("/environments/studio.hdr");
    scene.environment = pmrem.fromEquirectangular(hdr).texture;
    scene.environmentIntensity = 0.55;
    hdr.dispose();
  } catch {
    const room = new RoomEnvironment();
    scene.environment = pmrem.fromScene(room, 0.04).texture;
  }
  pmrem.dispose();
  renderer.setAnimationLoop(frame);
} catch (error) {
  showError(error);
}
