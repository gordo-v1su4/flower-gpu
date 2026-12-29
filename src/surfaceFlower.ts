import { BufferGeometry, Float32BufferAttribute, Uint32BufferAttribute, Mesh, SphereGeometry, MeshPhysicalNodeMaterial } from "three/webgpu";
import type { FlowerView } from "./flowerMaterial";
import { assignPreset, createSettings, type FlowerSettings } from "./settings";
import { PRESETS } from "./presets";
import type { PreparedSurface } from "./prepareSurface";
import { createSurfaceMaterial } from "./petalMaterial";
import { createSurfaceTextures } from "./surfaceTextures";
import { createAnatomy } from "./anatomy";
import { bloomState } from "./bloom";
import { sampleWind } from "./wind";
import { brushStem } from "./petalBrush";

const MAX_CACHE_ENTRIES = 36;
const surfaceCache = new Map<string, PreparedSurface>();
let sharedWorker: Worker | null = null;
let sharedRequestId = 0;
let activeHandler: ((event: MessageEvent) => void) | null = null;
let surfaceRevision = 0;

let prewarmStarted = false;
let prewarmQueue: FlowerSettings[] = [];
let prewarmCursor = 0;

export function getSurfaceRevision(): number {
  return surfaceRevision;
}

function shapeSignatureFor(settings: FlowerSettings): string {
  const keys = Object.keys(settings) as (keyof FlowerSettings)[];
  let out = "";
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i]!;
    if (k.startsWith("material") || k.startsWith("wind") || k === "animation" || k === "motionMode" || k === "wireframe" || k === "closedScale" || k === "bloomSpeed") {
      continue;
    }
    out += `${k}:${String(settings[k])};`;
  }
  return out;
}

function cacheSurface(sig: string, result: PreparedSurface): void {
  if (surfaceCache.has(sig)) surfaceCache.delete(sig);
  surfaceCache.set(sig, result);
  if (surfaceCache.size > MAX_CACHE_ENTRIES) {
    const oldest = surfaceCache.keys().next().value;
    if (oldest !== undefined) surfaceCache.delete(oldest);
  }
}

function getSharedWorker(): Worker {
  if (!sharedWorker) {
    sharedWorker = new Worker(new URL("./surface.worker.ts", import.meta.url), { type: "module" });
  }
  return sharedWorker;
}

function schedulePrewarm(activeName: string): void {
  if (prewarmStarted || typeof Worker === "undefined") return;
  prewarmStarted = true;
  const activeIdx = Math.max(0, PRESETS.findIndex(p => p.name === activeName));
  // Order neighbors of the current flower first so next/prev stepping is always instant.
  const ordered: typeof PRESETS[number][] = [];
  for (let delta = 1; delta < PRESETS.length; delta++) {
    const fwd = PRESETS[(activeIdx + delta) % PRESETS.length];
    if (fwd && !ordered.includes(fwd)) ordered.push(fwd);
  }
  prewarmQueue = ordered.map(preset => {
    const s = createSettings();
    assignPreset(s, preset);
    return s;
  });
  prewarmCursor = 0;

  const scheduleIdle = (fn: () => void) => {
    const ric = (globalThis as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void }).requestIdleCallback;
    if (ric) ric(fn, { timeout: 60 });
    else setTimeout(fn, 16);
  };

  const spawnPoolWorker = () => {
    let worker: Worker | null = new Worker(new URL("./surface.worker.ts", import.meta.url), { type: "module" });
    let localReq = 0;
    const step = () => {
      while (prewarmCursor < prewarmQueue.length) {
        const candidate = prewarmQueue[prewarmCursor++]!;
        const sig = shapeSignatureFor(candidate);
        if (surfaceCache.has(sig)) continue;
        const reqId = ++localReq;
        worker!.onmessage = (event: MessageEvent) => {
          if (event.data.id !== reqId || event.data.preview) return;
          if (!event.data.error && event.data.result) {
            cacheSurface(sig, event.data.result as PreparedSurface);
            scheduleIdle(() => {
              createSurfaceTextures(candidate.name);
              step();
            });
            return;
          }
          scheduleIdle(step);
        };
        worker!.postMessage({ id: reqId, settings: candidate, open: 1 });
        return;
      }
      if (worker) {
        worker.terminate();
        worker = null;
      }
    };
    scheduleIdle(step);
  };

  setTimeout(() => {
    spawnPoolWorker();
    spawnPoolWorker();
  }, 180);
}

function buildMorphGeometry(result: PreparedSurface): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(result.poses.at(-1)!, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(result.uv, 2));
  geometry.setAttribute("petalId", new Float32BufferAttribute(result.ids, 1));
  geometry.setAttribute("radialT", new Float32BufferAttribute(result.radial, 1));
  geometry.setAttribute("petalRef", new Float32BufferAttribute(result.ref, 3));
  geometry.setIndex(new Uint32BufferAttribute(result.indices, 1));
  geometry.morphTargetsRelative = true;
  geometry.morphAttributes.position = result.poses.slice(0, -1).map(p => new Float32BufferAttribute(p, 3));
  geometry.morphAttributes.normal = result.normals.slice(0, -1).map(n => new Float32BufferAttribute(n, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(result.normals.at(-1)!, 3));
  return geometry;
}

export function createSurfaceFlower(settings: FlowerSettings): FlowerView {
  const anatomy = createAnatomy(settings);
  const { group: mesh, head } = anatomy;
  const appearance = createSurfaceMaterial(settings);
  let petals = new Mesh(new BufferGeometry(), appearance.material);
  petals.visible = false;
  petals.frustumCulled = false;
  petals.castShadow = true;
  petals.receiveShadow = true;
  head.add(petals);

  let signature = "", times: number[] = [], disposed = false;

  function mountFull(result: PreparedSurface, cached: boolean) {
    const geometry = buildMorphGeometry(result);
    // A static preview and a morph mesh require different vertex pipelines.
    // Replace the object so the renderer rebuilds its morph bindings cleanly.
    head.remove(petals);
    petals.geometry.dispose();
    petals = new Mesh(geometry, appearance.material);
    petals.castShadow = petals.receiveShadow = true;
    petals.frustumCulled = false;
    head.add(petals);
    times = result.times;
    surfaceRevision++;
    if (typeof document !== "undefined") {
      document.body.dataset.preparing = "false";
      document.body.dataset.surfaceReport = JSON.stringify({
        milliseconds: cached ? 0 : Math.round(result.milliseconds),
        contacts: result.contacts,
        vertices: result.ids.length,
        poses: times.length,
        cached,
      });
    }
    schedulePrewarm(settings.name);
    applyBloomMorph();
  }

  function prepare() {
    const next = shapeSignatureFor(settings);
    if (signature === next) return;
    signature = next;

    const cached = surfaceCache.get(next);
    if (cached) {
      mountFull(cached, true);
      return;
    }

    if (typeof document !== "undefined") document.body.dataset.preparing = "true";
    const worker = getSharedWorker();
    const currentReq = ++sharedRequestId;
    const handler = (event: MessageEvent) => {
      if (disposed || event.data.id !== currentReq) return;
      if (event.data.error) {
        console.error(event.data.error);
        if (typeof document !== "undefined") document.body.dataset.preparing = "error";
        return;
      }
      const preview = event.data.preview;
      if (preview) {
        if (petals.visible) return;
        const geometry = new BufferGeometry();
        geometry.setAttribute("position", new Float32BufferAttribute(preview.positions, 3));
        geometry.setAttribute("uv", new Float32BufferAttribute(preview.uv, 2));
        geometry.setAttribute("petalId", new Float32BufferAttribute(preview.ids, 1));
        geometry.setAttribute("radialT", new Float32BufferAttribute(preview.radial, 1));
        geometry.setAttribute("petalRef", new Float32BufferAttribute(preview.ref, 3));
        geometry.setIndex(new Uint32BufferAttribute(preview.indices, 1));
        geometry.setAttribute("normal", new Float32BufferAttribute(preview.normal, 3));
        petals.geometry.dispose();
        petals.geometry = geometry;
        petals.visible = true;
        surfaceRevision++;
        if (typeof document !== "undefined") document.body.dataset.preparing = "poses";
        return;
      }
      const result = event.data.result as PreparedSurface;
      cacheSurface(next, result);
      if (signature !== next) return;
      mountFull(result, false);
    };
    activeHandler = handler;
    worker.onmessage = handler;
    worker.postMessage({
      id: currentReq,
      settings: { ...settings },
      open: bloomState(settings.animation / 10, settings.closedScale).open,
    });
  }

  function applyBloomMorph() {
    const state = bloomState(settings.animation / 10, settings.closedScale);
    head.scale.setScalar(state.scale);
    anatomy.setBloom(state.open);
    appearance.setBloom(state.open);
    if (times.length && petals.morphTargetInfluences) {
      const end = times.findIndex(t => t >= state.open);
      const hi = end < 0 ? times.length - 1 : end, lo = Math.max(0, hi - 1);
      const t = hi === lo ? 0 : (state.open - times[lo]!) / (times[hi]! - times[lo]!);
      petals.morphTargetInfluences.fill(0);
      if (lo < times.length - 1) petals.morphTargetInfluences[lo] = 1 - t;
      if (hi < times.length - 1) petals.morphTargetInfluences[hi]! += t;
    }
  }

  function syncUniforms() {
    prepare();
    applyBloomMorph();
  }

  syncUniforms();
  return {
    mesh,
    syncUniforms,
    updateInstances: syncUniforms,
    rebuildPetal: syncUniforms,
    updateMaterial: () => { appearance.update(); anatomy.update(); },
    setSway(time, strength) {
      const stiffness = settings.name === "Sunflower" || settings.name === "ObsidianSunflower" ? 0.68 : 1;
      const base = sampleWind(time, strength * stiffness, settings.windDirection, settings.windGusts);
      const pushScale = stiffness * 0.68;
      const wind = {
        ...base,
        x: base.x + brushStem.x * pushScale,
        z: base.z + brushStem.z * pushScale,
        twist: base.twist + (brushStem.x - brushStem.z) * 0.14 * pushScale,
      };
      anatomy.setWind(wind);
      appearance.setWind(wind, bloomState(settings.animation / 10).open);
    },
    setWireframe: value => { appearance.material.wireframe = value; anatomy.setWireframe(value); },
    dispose: () => {
      disposed = true;
      if (sharedWorker && activeHandler && sharedWorker.onmessage === activeHandler) {
        sharedWorker.onmessage = null;
      }
      appearance.dispose();
    },
  };
}
