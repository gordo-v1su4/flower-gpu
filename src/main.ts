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
import { createPhotography, photoSettings } from "./photography";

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
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.92;
renderer.shadowMap.enabled = true;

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
const HOME_POSITION = [2.0, 3.05, 5.35] as const;
const HOME_TARGET = [0, 0.65, 0] as const;
camera.position.set(HOME_POSITION[0], HOME_POSITION[1], HOME_POSITION[2]);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.target.set(HOME_TARGET[0], HOME_TARGET[1], HOME_TARGET[2]);
controls.autoRotate = false;

function fitCamera(): void {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.fov = camera.aspect < 0.75 ? 62 : 42;
  camera.updateProjectionMatrix();
}
fitCamera();
if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) settings.motionMode = "off";
/** The opening view is a free perspective orbit, so dragging turns the flower
 * straight away. Fixed inspection views stay available under Stage. */
function homeView(): void {
  fitCamera();
  camera.position.set(HOME_POSITION[0], HOME_POSITION[1], HOME_POSITION[2]);
  controls.target.set(HOME_TARGET[0], HOME_TARGET[1], HOME_TARGET[2]);
  studyView = null;
}
window.addEventListener("flower-reset-view", homeView);
window.addEventListener('flower-photograph',()=>{
  settings.motionMode='off';
  camera.position.set(2.5,3.6,6.6);
  camera.fov=38;camera.updateProjectionMatrix();
  controls.target.set(0,0.65,0);
  studyView=null;
});

type StudyView = "front" | "left" | "right" | "top" | "threeQuarter" | "underneath";
type StudyCommand = StudyView | "home";

let studyView: StudyView | null = null;

function fitOrtho(): void {
  const aspect = window.innerWidth / window.innerHeight;
  const halfHeight = 2.15;
  ortho.top = halfHeight;
  ortho.bottom = -halfHeight;
  ortho.left = -halfHeight * aspect;
  ortho.right = halfHeight * aspect;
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
  ortho.position.set(x, y, z);
  ortho.lookAt(0, focusY, 0);
}

function snapFlowerView(view: StudyCommand): void {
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

// Inspection views render through a fixed orthographic camera, while the orbit
// controls move the perspective one. Dragging used to change nothing on screen.
// Starting a drag or zoom now continues in free orbit from the same direction.
controls.addEventListener("start", () => {
  if (studyView === null) return;
  const focusY = studyView === "top" ? 0.2 : 0.62;
  placeStudyView(studyView);
  const dx = ortho.position.x, dy = ortho.position.y - focusY, dz = ortho.position.z;
  const length = Math.hypot(dx, dy, dz) || 1;
  const distance = 2.15 / Math.tan((camera.fov * Math.PI) / 360);
  camera.position.set((dx / length) * distance, focusY + (dy / length) * distance, (dz / length) * distance);
  controls.target.set(0, focusY, 0);
  studyView = null;
});

const specimens = createSpecimens(settings);
const flower = specimens.view;
const flowerGroup = new Group();
flowerGroup.add(flower.mesh);
scene.add(flowerGroup);

const ambient=new HemisphereLight(0xf4f6ee,0x59645c,0.65);
scene.add(ambient);
const key = new DirectionalLight(0xfff5ec, 2.2);
key.position.set(3, 5, 4);
scene.add(key);
key.castShadow=true;
key.shadow.mapSize.set(2048,2048);
key.shadow.camera.left=-3;key.shadow.camera.right=3;
key.shadow.camera.top=3;key.shadow.camera.bottom=-3;
key.shadow.bias=-0.0003;
key.shadow.normalBias=0.012;
key.shadow.radius=3;
const warm = new DirectionalLight(0xffe6ce, 1.5);
warm.position.set(2, 3, -5);
scene.add(warm);

const panel = createPanel(settings, flower, setBackdrop, name=>{
  specimens.select(name);
  try {sessionStorage.setItem('flora-specimen',name);} catch { /* Optional reload convenience. */ }
});
const photography = createPhotography(renderer,scene,camera);

let motionTime = 0;
let last = performance.now();
let previousMode: MotionMode = settings.motionMode;

function applyMotion(mode: MotionMode, dt: number): void {
  if (mode === "bloom" && previousMode !== "bloom") {
    motionTime = Math.PI - Math.asin(Math.max(-1, Math.min(1, settings.animation / 5 - 1)));
  }
  previousMode = mode;
  controls.autoRotate = mode === "rotate";
  if (mode !== "off") motionTime += dt * (mode === "bloom" ? 0.55 : 1);
  flowerGroup.rotation.y = mode === "sway" ? Math.sin(motionTime * 0.52) * 0.12 : 0;
  flowerGroup.rotation.z = mode === "sway" ? Math.sin(motionTime * 0.7) * 0.022 : 0;
  flower.setSway(motionTime, mode === "sway" ? 1 : mode === "bloom" ? 0.22 : 0);
  if (mode === "bloom") {
    const opened = Math.sin(motionTime) * 0.5 + 0.5;
    settings.animation = opened * 10;
    flower.syncUniforms();
    panel.refresh();
  }
}

let presented = false;
let frameSamples=0,frameTotal=0,submitTotal=0;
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
    panel.tickPreset(now);
    applyMotion(settings.motionMode, dt);
    controls.update();
    if(photoSettings.enabled) {
      const backlit=photoSettings.lighting==='Backlit',daylight=photoSettings.lighting==='Daylight';
      ambient.intensity=(backlit?0.18:0.35)*photoSettings.fillStrength;
      scene.environmentIntensity=(daylight?0.65:backlit?0.2:0.4)*photoSettings.environmentStrength;
      key.intensity=(backlit?0.8:daylight?2.8:2.2)*photoSettings.keyStrength;
      warm.intensity=(backlit?3.2:1.5)*photoSettings.rimStrength;
      key.color.set(daylight?0xf1f6ff:0xfff5ec);
      warm.color.set(daylight?0xe7efff:0xffe6ce);
      const az=photoSettings.lightAngle*Math.PI/180,el=photoSettings.lightElevation*Math.PI/180;
      key.position.set(Math.sin(az)*Math.cos(el)*6,Math.sin(el)*6,Math.cos(az)*Math.cos(el)*6);
      warm.position.set(-Math.sin(az)*4,3,-Math.cos(az)*5);
      if(backlit){
        const viewingCamera=studyView===null?camera:ortho;
        warm.position.set(-viewingCamera.position.x*0.8,0.65-(viewingCamera.position.y-0.65)*0.8,-viewingCamera.position.z*0.8);
      }
    } else {
      ambient.intensity=0.65;scene.environmentIntensity=0.5;
      key.intensity=2.2;warm.intensity=1.5;
      key.color.set(0xfff5ec);warm.color.set(0xffe6ce);
      key.position.set(3,5,4);warm.position.set(2,3,-5);
    }
    if (studyView === null) {
      photography.render();
    } else {
      placeStudyView(studyView);
      renderer.render(scene, ortho);
    }
    frameSamples++; frameTotal+=interval; submitTotal+=performance.now()-submitStart;
    if(frameSamples===120) {
      document.body.dataset.performance=JSON.stringify({frameMs:+(frameTotal/frameSamples).toFixed(2),submitMs:+(submitTotal/frameSamples).toFixed(2),dof:photoSettings.enabled&&photoSettings.depthOfField&&studyView===null});
      frameSamples=0;frameTotal=0;submitTotal=0;
    }
    if (!presented) {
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
  // Start fetching the studio lighting before the GPU is ready, and start drawing
  // before it arrives: the 1.6 MB HDR used to hold back the first frame.
  const studio = new RGBELoader().loadAsync("/environments/studio.hdr");
  await renderer.init();
  document.body.dataset.backend = (renderer.backend.isWebGPUBackend ? "WebGPU" : "WebGL fallback");
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  renderer.setAnimationLoop(frame);
  studio.then(hdr => {
    const room = scene.environment;
    scene.environment = pmrem.fromEquirectangular(hdr).texture;
    scene.environmentIntensity = 0.55;
    hdr.dispose();
    (room as { dispose?: () => void } | null)?.dispose?.();
  }).catch(() => { /* Keep the room environment. */ }).finally(() => pmrem.dispose());
} catch (error) {
  showError(error);
}
