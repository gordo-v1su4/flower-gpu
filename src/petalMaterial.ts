import { Color, DoubleSide, MeshSSSNodeMaterial, Vector3 } from "three/webgpu";
import { abs, attribute, cameraProjectionMatrix, clamp, dot, float, mix, modelViewMatrix, normalMap, normalWorld, positionLocal, pow, sin, smoothstep, texture, uniform, uv, vec2, vec3, vec4 } from "three/tsl";
import { brushMap, brushStrength } from "./petalBrush";
import type { Wind } from "./wind";
import { hasPetalSectors } from "./speciesSurfaces";
import type { FlowerSettings } from "./settings";
import { createSurfaceTextures } from "./surfaceTextures";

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
  const baseEnd=s.name==='FieldPoppy'?0.32:s.name==='OxeyeDaisy'?0.36:s.name==='Sunflower'?0.6:0.8;
  let color=mix(mix(bottom,top,smoothstep(0.04,baseEnd,length)),tip,smoothstep(0.68,1,length).mul(0.68));
  if (s.name==='Sunflower') {
    // The disk hides the first part of each blade. Start the amber wash
    // at its visible edge, with a little streaking along the veins.
    const ray=length.add(tone.mul(0.15)).sub(map.g.mul(markings).mul(0.052));
    color=mix(mix(bottom,top,smoothstep(0.36,0.73,ray)),tip,smoothstep(0.62,1,ray).mul(0.82));
  }
  if (s.name==='StargazerLily') {
    const stripe=float(1).sub(smoothstep(0.1,0.93,abs(across).add(tone.mul(0.34))));
    color=mix(mix(bottom,top,smoothstep(0,0.45,along)),tip,stripe.mul(0.9));
    const spots=map.a.mul(0.97);
    color=mix(color,uniform(new Color(s.materialVeinColor)).mul(0.24),spots.mul(markings));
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
  if (s.name==='CopperRose'||s.name==='SoftPeony') {
    color=mix(color,tip,smoothstep(0.72,1,abs(across)).mul(0.36));
  }
  const variation=seed.mul(s.materialColorVariation).add(1);
  const radialRamp=clamp(mix(radialInner,radialOuter,pow(attribute('radialT','float'),radialPower)),radialFloor,1.5);
  const veins=map.g.mul(veinStrength);
  const pigment=color.mul(variation).mul(mix(1,radialRamp,radialStrength))
    .mul(clamp(tone.mul(0.93).add(1).sub(veins.mul(1.18)).add(edge.mul(0.08)),0.24,1.55))
    .mul(mix(0.62,1,smoothstep(0.03,0.61,along)));
  const material=new MeshSSSNodeMaterial({side:DoubleSide});
  // Both forces bend the tip and twist its margins around a fixed socket.
  const travel=positionLocal.x.mul(dx).add(positionLocal.z.mul(dz));
  const wave=time.sub(travel.mul(2.5)).sub(along.mul(1.7)).add(seed.mul(2.9));
  const twist=sin(wave.mul(1.47).add(id.mul(71))).mul(across);
  const flutter=sin(wave).add(twist.mul(0.53));
  // Use physical radius instead of instance order so the entire heart
  // stays still even for a single ring of long, broad petals.
  const outer=smoothstep(0.26,1.27,positionLocal.xz.length());
  const flex=along.mul(along).mul(outer);
  // PositionLocal is the open rest pose on WebGPU. Bring the brush target
  // towards the receptacle as the head closes, including in perspective.
  const target=mix(vec3(0,along.mul(0.9),0),positionLocal,openness);
  const projected=cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(target,1)));
  const screen=projected.xy.div(projected.w).mul(0.5).add(0.5);
  const push=texture(brushMap,screen).level(0).rg.mul(255).sub(128).div(127);
  // Project the pointer vector onto each local axis so gestures follow
  // the hand after orbit, including side and underneath inspection.
  const direction=vec3(dot(modelViewMatrix.element(0).xy,push),
    dot(modelViewMatrix.element(1).xy,push),dot(modelViewMatrix.element(2).xy,push));
  const slotted=hasPetalSectors(s.name);
  const bend=direction.mul(flex).mul(openness).mul(brushStrength).mul(slotted?0.14:0.22);
  const lift=flutter.mul(breeze).mul(flex);
  const radial=clamp(lift.mul(0.49),-0.135,0.135);
  const drift=flex.mul(breeze).mul(sin(wave.add(0.84))).mul(slotted?0:0.44);
  material.positionNode=positionLocal.add(bend).add(vec3(
    positionLocal.x.mul(radial).add(dx.mul(drift)),lift,
    positionLocal.z.mul(radial).add(dz.mul(drift))));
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
  material.emissiveNode=pigment.mul(glow).mul(vec3(0.86,0.66,0.51));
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
    const soft=s.name==='FieldPoppy'||s.name==='GardenCosmos'||s.name==='OxeyeDaisy';
    const packed=s.instanceCount>=100 || s.name==='CopperRose'||s.name==='SoftPeony';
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
