import { expect, test } from "bun:test";
import { createBloomPlayback } from "../src/playback";
import { sampleWind } from "../src/wind";
import { prepareSurface } from "../src/prepareSurface";
import { assignPreset, createSettings, formFor } from "../src/settings";
import { relativeFrames } from "../src/bloom";
import { PRESETS } from "../src/presets";
import { createSurfaceTextures } from "../src/surfaceTextures";

test("wind is deterministic, directional and still at zero strength", () => {
  for (let i=0; i<100; i++) {
    const t = i * 0.12;
    const wind = sampleWind(t, 1, 0, 1);
    expect(wind).toEqual(sampleWind(t, 1, 0, 1));
    const rotated = sampleWind(t, 1, 90, 1);
    expect(rotated.x).toBeCloseTo(-wind.z);
    expect(rotated.z).toBeCloseTo(wind.x);
    const calm = sampleWind(t, 0, 45, 1);
    expect(Math.hypot(calm.x, calm.z, calm.twist, calm.flutter)).toBe(0);
  }
});

test("bloom holds both endpoints, resumes on the same leg and follows a scrub", () => {
  const advance = createBloomPlayback();
  const partial = advance(10, 1);
  expect(partial).toBeLessThan(10);
  expect(advance(partial, 0)).toBe(partial);
  expect(advance(partial, 0.1)).toBeLessThan(partial);
  expect(advance(3, 0.1)).toBeGreaterThan(3);
  expect(advance(10, 5)).toBe(0);
  expect(advance(0, 0.2)).toBe(0);
  expect(advance(0, 6)).toBe(10);
  expect(advance(10, 1)).toBe(10);
  expect(advance(10, 1)).toBeLessThan(10);
});

test("bloom offsets retain petal motion when the preview is replaced", () => {
  const closed = new Float32Array([0.1,0.4,0.2]);
  const open = new Float32Array([1,0.6,1.1]);
  const midway = new Float32Array([0.6,0.9,0.7]);
  const motion = 0.075;
  relativeFrames([closed,midway,open]);
  expect(open[0]).toBe(1);
  expect(open[0]+motion+closed[0]).toBeCloseTo(0.1+motion);
  expect(open[0]+motion+0.5*midway[0]).toBeCloseTo(0.8+motion);
});

test("changing flower form preserves fixed anatomies and recovers natural proportions", () => {
  for (const p of PRESETS) {
    const airy = formFor(p,"Airy"), full = formFor(p,"Full");
    expect(formFor(p,"Natural")).toEqual({width:p.width,length:p.length,instanceCount:p.instanceCount});
    expect(airy.width).toBeLessThan(full.width);
    if (p.name==="StargazerLily" || p.name==="PassionFlower") {
      expect(airy.instanceCount).toBe(p.instanceCount);
      expect(full.instanceCount).toBe(p.instanceCount);
    } else {
      expect(full.instanceCount).toBeGreaterThan(airy.instanceCount);
    }
  }
});

test("open preview uses the final morph pose and playback stays chronological", () => {
  const settings = createSettings();
  assignPreset(settings, PRESETS.find(p => p.name === "OxeyeDaisy")!);
  settings.segments = 12;
  settings.widthSegments = 8;
  let open: Float32Array | undefined;
  const surface = prepareSurface(settings, preview => { open = preview.positions; });
  expect(open).toBeDefined();
  expect(surface.poses.at(-1)).toBe(open);
  expect(surface.times).toEqual([...surface.times].sort((a,b) => a-b));
  expect(surface.poses[0]).not.toEqual(open);
});

test("a partially open preview matches the final interpolated frame and normals", () => {
  const settings=createSettings();
  settings.segments=12;
  settings.widthSegments=8;
  const previews:{positions:Float32Array;normal:Float32Array}[]=[];
  const mesh=prepareSurface(settings,frame=>previews.push(frame),0.25);
  expect(previews).toHaveLength(1);
  expect(mesh.times.slice(1,3)).toEqual([0.17,0.33]);
  for (let i=0;i<previews[0]!.positions.length;i+=103) {
    expect(previews[0]!.positions[i]).toBeCloseTo((mesh.poses[1]![i]!+mesh.poses[2]![i]!)/2,5);
    expect(previews[0]!.normal[i]).toBeCloseTo((mesh.normals[1]![i]!+mesh.normals[2]![i]!)/2,5);
  }
});

test("pigment maps are repeatable and the lily carries a separate freckle mask", () => {
  function pixels(name: string) {
    const texture = createSurfaceTextures(name);
    const image = texture.detail.image;
    texture.dispose();
    return image.data;
  }
  const lily = pixels("StargazerLily");
  expect(lily).toEqual(pixels("StargazerLily"));
  const hasSpots = (data: Uint8Array) => data.some((v,i) => i % 4 === 3 && v > 0);
  expect(hasSpots(lily)).toBe(true);
  expect(hasSpots(pixels("OxeyeDaisy"))).toBe(false);
});

test("both dahlia presets use the smaller animation mesh budget", () => {
  for (const name of ["VelvetDahlia","SunburstDahlia"]) {
    const settings=createSettings();
    assignPreset(settings,PRESETS.find(p=>p.name===name)!);
    const mesh=prepareSurface(settings);
    expect(mesh.ids.length).toBeLessThan(80000);
    expect(mesh.times).toHaveLength(7);
    expect(mesh.times[0]).toEqual(0);
    expect(mesh.times.at(-1)).toEqual(1);
    expect(mesh.poses.every(pose=>pose.every(Number.isFinite))).toBe(true);
  }
});
