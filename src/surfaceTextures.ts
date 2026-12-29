import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, UnsignedByteType } from "three/webgpu";

const size = 512;
const byte = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Tangential cells, larger pigment clouds and narrow longitudinal fibres. */
function noiseField(columns: number, rows: number, random: () => number) {
  const stride = columns + 1;
  const grid = Float32Array.from({length: stride * (rows + 1)}, () => random() - 0.5);
  return (x: number, y: number) => {
    const u = x * columns / size, v = y * rows / size;
    const index = Math.floor(v) * stride + Math.floor(u);
    const a = u % 1, b = v % 1;
    return lerp(lerp(grid[index]!, grid[index+1]!, a),
      lerp(grid[index+stride]!, grid[index+stride+1]!, a), b);
  };
}

/** UV-space vascular tree. Forks inherit their parent's position at the junction. */
function veinField(random: () => number, narrow: boolean) {
  const veins = new Float32Array(size * size);
  function grow(start: number, root: number, tip: number, width: number, depth: number) {
    const phase = random() * 6.28;
    const fork = start + Math.floor((size - start) * (0.18 + 0.32 * random()));
    const second = fork + Math.floor((size-fork)*(0.28+0.3*random()));
    for (let y = start; y < size; y++) {
      const t = (y - start) / (size - start);
      const center = lerp(root, tip, t * (1.6 - t * 0.6))
        + Math.sin(t * Math.PI) * (3.5 * Math.sin(7*t + phase) + 1.3 * Math.sin(19*t + phase));
      const radius = width * (1 - 0.54 * t);
      for (let x = Math.max(0, Math.floor(center - 3 * radius)); x < Math.min(size, center + 3 * radius); x++) {
        const d = (x - center) / radius;
        const index = y * size + x;
        veins[index] = Math.max(veins[index]!, Math.exp(-d*d) * Math.min(1, width * 0.55) * (1 - t**5));
      }
      if ((y === fork || y === second) && depth > 0) {
        const offset=(y===fork?1:-1)*(9+random()*34);
        grow(y, center, tip+offset, width * 0.66, depth-1);
      }
    }
  }
  const count = narrow ? 4 : 8;
  for (let i = -count; i <= count; i++) {
    const lateral = (i + (i === 0 ? 0 : random() * 0.55)) / count;
    grow(0, 256 + lateral * 145, 256 + lateral * 257, i === 0 ? 3.8 : 1.4 + random(), 3);
  }
  return veins;
}

function freckles(random: () => number) {
  const spots = new Float32Array(size * size);
  for (let i = 0; i < 130; i++) {
    const cx = 256 + (random() + random() - 1) * 220;
    const cy = 46 + (random() + random()) * 166;
    const radius = 1.4 + random() ** 2 * 5;
    for (let y = Math.floor(cy - 3*radius); y <= cy + 3*radius; y++) {
      for (let x = Math.floor(cx - 2*radius); x <= cx + 2*radius; x++) {
        const d = ((x-cx)**2 + (y-cy)**2 * 0.44) / (radius*radius);
        spots[y*size+x] = Math.max(0, Math.min(1, 1.8 - d));
      }
    }
  }
  return spots;
}

function leopardSpots(random: () => number) {
  const spots = new Float32Array(size * size);
  for (let i = 0; i < 95; i++) {
    const cx = 256 + (random() + random() - 1) * 210;
    const cy = 96 + random() * 320;
    const rx = 5 + random() ** 1.4 * 14;
    const ry = rx * (1.25 + random() * 0.85);
    const minY = Math.max(0, Math.floor(cy - 2.2 * ry));
    const maxY = Math.min(size - 1, Math.ceil(cy + 2.2 * ry));
    const minX = Math.max(0, Math.floor(cx - 2.2 * rx));
    const maxX = Math.min(size - 1, Math.ceil(cx + 2.2 * rx));
    for (let y = minY; y <= maxY; y++) {
      const dy = (y - cy) / ry;
      const dy2 = dy * dy;
      const row = y * size;
      for (let x = minX; x <= maxX; x++) {
        const dx = (x - cx) / rx;
        const d = dx * dx + dy2;
        if (d < 1.8) {
          const val = Math.min(1, (1.8 - d) * 0.95);
          if (val > spots[row + x]!) spots[row + x] = val;
        }
      }
    }
  }
  return spots;
}

type SurfaceTextureSet = { detail: DataTexture; normal: DataTexture; dispose: () => void };
const textureCache = new Map<string, SurfaceTextureSet>();

const NARROW_VEINS = new Set([
  "OxeyeDaisy", "Sunflower", "GardenChrysanthemum", "ObsidianSunflower",
  "FrostAster", "CoralGerbera", "ChampagneDaisy", "CrimsonGerbera", "AbyssalDahlia",
]);
const VELVET_PETALS = new Set([
  "VelvetDahlia", "CopperRose", "SoftPeony", "TwilightRose", "PlumPeony", "EmberLotus", "VelvetAnemone",
]);

export function createSurfaceTextures(name: string): SurfaceTextureSet {
  const cached = textureCache.get(name);
  if (cached) return cached;

  let seed = 413;
  for (const c of name) seed = Math.imul(seed, 31) + c.charCodeAt(0);
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const veins = veinField(random, NARROW_VEINS.has(name));
  const spots = name === "StargazerLily" ? freckles(random) : name === "TigerMallow" ? leopardSpots(random) : undefined;
  const clouds = noiseField(15, 11, random), fibres = noiseField(185, 14, random), cells = noiseField(260, 148, random);
  const islands = noiseField(51, 42, random);
  const velvet = VELVET_PETALS.has(name);
  const detail = new Uint8Array(size * size * 4), normal = new Uint8Array(detail.length);
  const heights = new Float32Array(size * size);
  const pleatScale = name === "FieldPoppy" ? 0.24 : velvet ? 0.023 : 0.055;
  const fibreWeight = velvet ? 0.14 : 0.24;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const row = y * size;
    const oneMinusV22 = (1 - v) * 22;
    const v4 = v * 4;
    for (let x = 0; x < size; x++) {
      const i = row + x, offset = i * 4;
      const u = (x / size) * 2 - 1;
      const mottle = clouds(x, y) * 0.84 + islands(x, y) * 0.49;
      const grain = cells(x, y) + (random() - 0.5) * 0.48;
      const fx = x + mottle * 7 + u * oneMinusV22;
      const fibre = fibres(fx < 0 ? 0 : fx > size - 1 ? size - 1 : fx, y);
      const vein = veins[i]!;
      const pleat = Math.sin(u * 49 + mottle * 2 + v4) * pleatScale;
      const relief = velvet ? fibre * 0.023 + grain * 0.068 : fibre * 0.049 + grain * 0.035;
      heights[i] = vein * 0.14 + relief + pleat;
      // Pack pigment variation, veins, roughness and markings in one fetch.
      detail[offset] = byte(0.5 + mottle * 0.38 + fibre * fibreWeight + grain * 0.21 + pleat * 0.34);
      detail[offset + 1] = byte(vein);
      detail[offset + 2] = byte(0.5 + grain * 0.46 + mottle * 0.25 - vein * 0.25);
      detail[offset + 3] = byte(spots ? spots[i]! : 0);
    }
  }
  for (let y = 0; y < size; y++) {
    const row = y * size;
    const dyUp = y < size - 1 ? size : 0;
    const dyDn = y > 0 ? size : 0;
    for (let x = 0; x < size; x++) {
      const i = row + x;
      const dx = heights[i + (x < size - 1 ? 1 : 0)]! - heights[i - (x > 0 ? 1 : 0)]!;
      const dy = heights[i + dyUp]! - heights[i - dyDn]!;
      const invLen = 0.5 / Math.hypot(dx, dy, 1);
      const o = i * 4;
      normal[o] = byte(0.5 - dx * invLen);
      normal[o + 1] = byte(0.5 - dy * invLen);
      normal[o + 2] = byte(0.5 + invLen);
      normal[o + 3] = 255;
    }
  }
  function make(data: Uint8Array) {
    const map = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
    map.magFilter = LinearFilter;
    map.minFilter = LinearMipmapLinearFilter;
    map.generateMipmaps = true;
    map.needsUpdate = true;
    return map;
  }
  const entry: SurfaceTextureSet = {
    detail: make(detail),
    normal: make(normal),
    // Shared across specimen switches to eliminate CPU texture rebuilds and GPU re-uploads.
    dispose() {},
  };
  textureCache.set(name, entry);
  return entry;
}
