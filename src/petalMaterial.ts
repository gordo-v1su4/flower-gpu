import { Color, DoubleSide, MeshSSSNodeMaterial, Vector3 } from "three/webgpu";
import { abs, attribute, cameraProjectionMatrix, clamp, cos, cross, dot, float, frontFacing, max, mix, modelViewMatrix, normalMap, normalWorld, positionLocal, pow, sin, smoothstep, texture, uniform, uv, vec2, vec3, vec4 } from "three/tsl";
import { brushMap, brushStrength } from "./petalBrush";
import type { Wind } from "./wind";
import { hasPetalSectors } from "./speciesSurfaces";
import type { FlowerSettings } from "./settings";
import { createSurfaceTextures } from "./surfaceTextures";

const RAY_DISK_SPECIES = new Set([
  "Sunflower", "ObsidianSunflower", "FrostAster", "CoralGerbera", "ChampagneDaisy", "CrimsonGerbera",
]);

type RadialOuterPalette = { bottom: string; top: string; tip: string; mix: number; pow: number };
const RADIAL_OUTER: Record<string, RadialOuterPalette> = {
  TwilightRose: { bottom: "#2a091b", top: "#531c3c", tip: "#9a6c86", mix: 0.94, pow: 1.1 },
  PlumPeony: { bottom: "#3b0a1d", top: "#6e1b36", tip: "#a84460", mix: 0.88, pow: 0.95 },
  EmberLotus: { bottom: "#132032", top: "#2e4866", tip: "#9ab4cc", mix: 0.96, pow: 0.72 },
  AbyssalDahlia: { bottom: "#061522", top: "#0e384e", tip: "#805234", mix: 0.9, pow: 0.88 },
  AutumnAmaryllis: { bottom: "#1a1f18", top: "#384638", tip: "#b6bea8", mix: 0.92, pow: 1.0 },
  VelvetAnemone: { bottom: "#2e060b", top: "#86151e", tip: "#b62630", mix: 0.92, pow: 1.0 },
};

export const rimDirection = uniform(new Vector3(0,-1,0));
export const rimPower = uniform(1);

/** Procedural pigment, longitudinal branching veins and restrained micro-normal.
 * No imported texture assets. UVs follow the petal surface on both sides. */
export function createSurfaceMaterial(s: FlowerSettings) {
  const bottom=uniform(new Color(s.materialColorBottom)), top=uniform(new Color(s.materialColorTop)), tip=uniform(new Color(s.materialTipColor));
  const roughness=uniform(s.materialRoughness), transmission=uniform(s.materialTransmission);
  const specular=uniform(s.materialSpecular);
  const radialInner=uniform(s.materialRadialInner),radialOuter=uniform(s.materialRadialOuter),radialPower=uniform(s.materialRadialPower),radialStrength=uniform(s.materialRadialStrength),radialFloor=uniform(s.materialRadialFloor);
  const maps=createSurfaceTextures(s.name);
  const detail=uniform(1), veinStrength=uniform(1), markings=uniform(1);
  function setFinish() {
    const smooth=s.materialStyle==='Smooth', bold=s.materialStyle==='Veined';
    markings.value=smooth?0:1;
    detail.value=smooth?0:s.materialDetail*(bold?1.36:1);
    veinStrength.value=smooth?0:Math.min(0.55,s.materialVeinIntensity*(bold?3:1.45));
  }
  setFinish();
  const time=uniform(0), breeze=uniform(0), dx=uniform(0), dz=uniform(0), openness=uniform(1);
  const p=uv(), across=p.x.sub(0.5).mul(2), along=p.y;
  const id=attribute("petalId","float"), seed=sin(id.mul(371));
  const coords=vec2(p.x.add(seed.mul(0.075).mul(float(1).sub(across.mul(across)))),
    along.add(sin(id.mul(127)).mul(0.15).mul(along).mul(float(1).sub(along))));
  const map=texture(maps.detail,coords);
  const tone=map.r.sub(0.5).mul(detail);
  const edge=smoothstep(0.79,1,abs(across));
  const length=along.add(tone.mul(0.13));
  const baseEnd=s.name==='FieldPoppy'||s.name==='TigerMallow'?0.32:s.name==='OxeyeDaisy'?0.36:RAY_DISK_SPECIES.has(s.name)?0.6:0.8;
  let color=mix(mix(bottom,top,smoothstep(0.04,baseEnd,length)),tip,smoothstep(0.68,1,length).mul(0.68));
  if (RAY_DISK_SPECIES.has(s.name)) {
    // The disk hides the first part of each blade. Start the pigment wash
    // at its visible edge, with natural streaking along the veins.
    const ray=length.add(tone.mul(0.15)).sub(map.g.mul(markings).mul(0.052));
    color=mix(mix(bottom,top,smoothstep(0.36,0.73,ray)),tip,smoothstep(0.62,1,ray).mul(0.82));
  }
  const outerPalette = RADIAL_OUTER[s.name];
  if (outerPalette) {
    const oBot = uniform(new Color(outerPalette.bottom));
    const oTop = uniform(new Color(outerPalette.top));
    const oTip = uniform(new Color(outerPalette.tip));
    const outerCol = mix(mix(oBot, oTop, smoothstep(0.04, baseEnd, length)), oTip, smoothstep(0.68, 1, length).mul(0.68));
    color = mix(color, outerCol, pow(clamp(attribute("radialT", "float"), 0, 1), outerPalette.pow).mul(outerPalette.mix));
  }
  if (s.name==='StargazerLily') {
    const stripe=float(1).sub(smoothstep(0.1,0.93,abs(across).add(tone.mul(0.34))));
    color=mix(mix(bottom,top,smoothstep(0,0.45,along)),tip,stripe.mul(0.9));
    const spots=map.a.mul(0.97);
    color=mix(color,uniform(new Color(s.materialVeinColor)).mul(0.24),spots.mul(markings));
  }
  if (s.name==='TigerMallow') {
    const darkRay = float(1).sub(smoothstep(0.04, 0.34, abs(across).add(tone.mul(0.12)))).mul(smoothstep(0.16, 0.58, along));
    const spotInk = uniform(new Color(s.materialVeinColor));
    color = mix(color, spotInk, clamp(map.a.mul(0.88).add(darkRay.mul(0.62)), 0, 0.9).mul(markings));
  }
  if (s.name==='MidnightClematis') {
    const midrib = float(1).sub(smoothstep(0.02, 0.34, abs(across).add(tone.mul(0.1)))).mul(smoothstep(0.05, 0.25, along));
    color = mix(color, uniform(new Color(s.materialVeinColor)), midrib.mul(0.76));
    const rim = clamp(smoothstep(0.58, 0.96, abs(across)).add(smoothstep(0.86, 1.0, along)), 0, 1);
    color = mix(color, uniform(new Color(s.materialBorderColor)), rim.mul(0.64));
  }
  if (s.name==='BlueAnemone') {
    const halo=smoothstep(0.21,0.43,length.add(map.g.mul(0.047)).add(tone.mul(0.24)));
    color=mix(bottom,mix(top,tip,smoothstep(0.65,1,length).mul(0.66)),halo);
  }
  if (s.name==='PassionFlower') {
    const rib=float(1).sub(smoothstep(0,0.32,abs(across).add(tone.mul(0.15))));
    const flush=map.g.mul(0.54).add(rib.mul(0.42)).mul(markings);
    color=mix(color,bottom,flush.mul(float(1).sub(smoothstep(0.7,1,along))));
  }
  if (s.name==='SacredLotus') {
    const blush=smoothstep(0.51,1,length.add(abs(across).mul(0.18)).add(map.g.mul(0.09).mul(markings)));
    color=mix(color,tip,blush.mul(0.76));
  }
  if (s.name==='CopperRose'||s.name==='SoftPeony'||s.name==='TwilightRose') {
    color=mix(color,tip,smoothstep(0.72,1,abs(across)).mul(0.36));
  }
  if (s.name==='PlumPeony'||s.name==='EmberLotus') {
    const frost = clamp(smoothstep(0.66, 0.98, abs(across)).add(smoothstep(0.8, 1.0, along)), 0, 1);
    color = mix(color, uniform(new Color(s.materialHighlightColor)), frost.mul(s.name==='PlumPeony'?0.48:0.32));
  }
  if (s.name==='AutumnAmaryllis') {
    const throat = float(1).sub(smoothstep(0.08, 0.38, along));
    color = mix(color, uniform(new Color("#4c1208")), throat.mul(0.82));
  }
  const variation=seed.mul(s.materialColorVariation).add(1);
  const radialRamp=clamp(mix(radialInner,radialOuter,pow(attribute('radialT','float'),radialPower)),radialFloor,1.5);
  const veins=map.g.mul(veinStrength);
  const pigment=color.mul(variation).mul(mix(1,radialRamp,radialStrength))
    .mul(clamp(tone.mul(0.93).add(1).sub(veins.mul(1.18)).add(edge.mul(0.08)),0.24,1.55))
    .mul(mix(0.62,1,smoothstep(0.03,0.61,along)));
  const material=new MeshSSSNodeMaterial({side:DoubleSide});
  const radialAttr = clamp(attribute("radialT", "float"), 0, 1);
  const petalRef = attribute("petalRef", "vec3");
  // Spatially coherent traveling breeze (subtle per-petal lag instead of chaotic
  // phase inversion) prevents overlapping petals from slicing through each other.
  const travel = petalRef.x.mul(dx).add(petalRef.z.mul(dz));
  const wave = time.sub(travel.mul(2.1)).sub(along.mul(1.5)).add(seed.mul(0.24));
  const twist = sin(wave.mul(1.32).add(seed.mul(0.35))).mul(across).mul(0.3);
  const flutter = sin(wave).add(twist);
  // Radial + layer falloff keeps the flower heart calm while outer petals flex freely.
  const outer = smoothstep(0.26, 1.32, positionLocal.xz.length());
  const layerFreedom = mix(0.45, 1.0, radialAttr);
  const flex = along.mul(along).mul(outer).mul(layerFreedom);
  // Sample the brush field ONCE per petal at its physical mid-blade centroid so
  // every vertex of a petal moves coherently without rubber-warping across width.
  const refTarget = mix(vec3(0, 0.35, 0), petalRef, openness);
  const projected = cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(refTarget, 1)));
  const screen = projected.xy.div(projected.w).mul(0.5).add(0.5);
  const push = texture(brushMap, screen).level(0).rg.mul(255).sub(128).div(127);
  // Project the pointer stroke into local 3D space, then apply an isometric
  // Rodrigues rotation around the petal's attachment pivot so blades swing and
  // yield naturally while preserving petal length and silhouette.
  const force = vec3(
    dot(modelViewMatrix.element(0).xy, push),
    dot(modelViewMatrix.element(1).xy, push),
    dot(modelViewMatrix.element(2).xy, push),
  );
  const slotted = hasPetalSectors(s.name);
  const pivot = vec3(petalRef.x.mul(0.12), float(0.04), petalRef.z.mul(0.12));
  const bladeVec = petalRef.sub(pivot);
  const bladeDir = bladeVec.div(max(bladeVec.length(), float(0.001)));
  const forceMag = force.length();
  // Strong center freeze: inner heart & petal bases stay firmly anchored while
  // supple outer blades and distal tips curve smoothly with the brush.
  const centerFreeze = smoothstep(0.32, 1.08, positionLocal.xz.length());
  const spineFlex = along.mul(along).mul(smoothstep(0.16, 0.52, along));
  const scaledForce = force.mul(openness).mul(brushStrength).mul(slotted ? 0.5 : 0.66);
  const rawAxis = cross(bladeDir, scaledForce.add(vec3(0, forceMag.mul(0.06), 0)));
  const axisLen = rawAxis.length();
  const rotAxis = rawAxis.div(max(axisLen, float(0.0001)));
  // Progressive quadratic cantilever curve + subtle supple tip follow-through so
  // petals bend like soft botanical tissue instead of pivoting like rigid boards.
  const saturatedAngle = float(0.26).mul(axisLen.div(axisLen.add(0.42)));
  const brushAngle = saturatedAngle.mul(spineFlex).mul(centerFreeze).mul(smoothstep(0.001, 0.012, axisLen));
  const cB = cos(brushAngle), sB = sin(brushAngle);
  const rel = positionLocal.sub(pivot);
  const tipGive = scaledForce.mul(spineFlex).mul(along).mul(centerFreeze).mul(0.16);
  const brushed = pivot.add(
    rel.mul(cB)
      .add(cross(rotAxis, rel).mul(sB))
      .add(rotAxis.mul(dot(rotAxis, rel)).mul(float(1).sub(cB)))
  ).add(tipGive);
  const lift = flutter.mul(breeze).mul(flex).mul(0.68);
  const radial = clamp(lift.mul(0.38), -0.1, 0.1);
  const drift = flex.mul(breeze).mul(sin(wave.add(0.84))).mul(slotted ? 0.1 : 0.34);
  material.positionNode = brushed.add(vec3(
    positionLocal.x.mul(radial).add(dx.mul(drift)),
    lift,
    positionLocal.z.mul(radial).add(dz.mul(drift)),
  ));
  material.colorNode=pigment;
  // Thin tissue passes more diffuse backlight than the rib and basal folds.
  // Use the actual light direction and power in every camera.
  const back=clamp(dot(normalWorld,rimDirection).negate(),0,1);
  const thin=clamp(along.mul(0.53).add(0.25).add(edge.mul(0.29))
    .sub(map.g.mul(markings).mul(0.43)).sub(tone.mul(0.56)),0.06,1);
  // Keep the ribs and base denser than the tissue between veins. Retain
  // depth writes so a stack of many petals doesn't wash out the center.
  material.transparent=true;
  material.forceSinglePass=true;
  material.opacityNode=float(1).sub(transmission.mul(transmission).mul(thin).mul(0.53));
  const glow=transmission.mul(rimPower).mul(thin).mul(thin)
    .mul(back.mul(back).mul(0.74).add(0.08)).mul(edge.mul(0.22).add(1));
  // Soft transmitted scatter on back-facing petal surfaces prevents dark/black
  // patches when petals curl or deflect under strong brushing.
  const backFaceLift = mix(float(0.22).add(transmission.mul(0.22)), float(0), frontFacing);
  material.emissiveNode=pigment.mul(glow.mul(vec3(0.86,0.66,0.51)).add(backFaceLift));
  material.roughnessNode=clamp(roughness.add(map.b.sub(0.5).mul(detail).mul(0.38)),0.08,1);
  material.specularIntensityNode=specular;
  material.normalNode=normalMap(texture(maps.normal,coords),vec2(detail.mul(1.38)));
  // Most petal translucency is diffuse back-scattering. Keep refractive
  // transmission small so overlapping petals do not read as colored glass.
  material.transmissionNode=transmission.mul(0.025);
  material.thicknessNode=float(0.045).mul(veins.add(1).sub(edge.mul(0.38)));
  material.thicknessColorNode=pigment;
  material.thicknessDistortionNode=float(0.3);
  material.thicknessAmbientNode=transmission.mul(0.015);
  material.thicknessAttenuationNode=float(0.45);
  material.thicknessPowerNode=float(1.5);
  material.thicknessScaleNode=transmission.mul(1.4).mul(thin);
  material.metalness=0; material.sheen=0.09;
  material.iorNode=float(1.36);
  let lastWindTime: number | undefined;
  return {material,setBloom(open: number) { openness.value=open; },setWind(wind: Wind, open: number) {
    const dt=lastWindTime===undefined?0:Math.max(0,wind.time-lastWindTime)/Math.max(0.1,s.windSpeed);
    time.value+=Math.min(dt,0.1)*Math.PI*2*s.windFrequency;
    lastWindTime=wind.time;
    dx.value=Math.cos(wind.heading);
    dz.value=Math.sin(wind.heading);
    const soft=s.name==='FieldPoppy'||s.name==='TigerMallow'||s.name==='GardenCosmos'||s.name==='OxeyeDaisy';
    const packed=s.instanceCount>=100 || s.name==='CopperRose'||s.name==='TwilightRose'||s.name==='SoftPeony'||s.name==='PlumPeony'||s.name==='EmberLotus';
    const amplitude=packed?0.092:soft?0.155:0.118;
    breeze.value=Math.min(packed?0.135:0.21,wind.flutter*s.windFlutter*amplitude)*(0.025+0.975*open);
  },update() {
    setFinish();
    bottom.value.set(s.materialColorBottom); top.value.set(s.materialColorTop); tip.value.set(s.materialTipColor);
    roughness.value=s.materialRoughness; transmission.value=s.materialTransmission; material.wireframe=s.wireframe;
    specular.value=s.materialSpecular;
    radialInner.value=s.materialRadialInner;radialOuter.value=s.materialRadialOuter;radialPower.value=s.materialRadialPower;radialStrength.value=s.materialRadialStrength;radialFloor.value=s.materialRadialFloor;
  },dispose:()=>maps.dispose()};
}
