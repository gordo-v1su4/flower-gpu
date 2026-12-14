import { BufferGeometry, Float32BufferAttribute, Uint32BufferAttribute, Mesh, SphereGeometry, MeshPhysicalNodeMaterial } from "three/webgpu";
import type { FlowerView } from "./flowerMaterial";
import type { FlowerSettings } from "./settings";
import type { PreparedSurface } from "./prepareSurface";
import { createSurfaceMaterial } from "./petalMaterial";
import { createAnatomy } from "./anatomy";
import { bloomState } from "./bloom";
import { sampleWind } from "./wind";

export function createSurfaceFlower(settings: FlowerSettings): FlowerView {
  const anatomy=createAnatomy(settings);
  const { group: mesh, head } = anatomy;
  const appearance=createSurfaceMaterial(settings);
  let petals=new Mesh(new BufferGeometry(),appearance.material);
  const receptacle=new Mesh(new SphereGeometry(0.2,48,24),new MeshPhysicalNodeMaterial({color:'#344b28',roughness:0.85}));
  receptacle.scale.set(1,0.35,1);
  head.add(receptacle);
  petals.visible=false;
  petals.frustumCulled=false;
  petals.castShadow=true;
  petals.receiveShadow=true;
  head.add(petals);
  let worker=new Worker(new URL('./surface.worker.ts',import.meta.url),{type:'module'});
  let request=0, signature='', times:number[]=[], disposed=false;
  const shapeSignature=()=>JSON.stringify(Object.fromEntries(Object.entries(settings).filter(([k])=>!k.startsWith('material') && !k.startsWith('wind') && !['animation','motionMode','wireframe','closedScale','bloomSpeed'].includes(k))));
  function prepare() {
    const next=shapeSignature(); if(signature===next) return;
    signature=next; document.body.dataset.preparing='true';
    if(request) {worker.terminate(); worker=new Worker(new URL('./surface.worker.ts',import.meta.url),{type:'module'});}
    worker.onmessage=receive;
    worker.postMessage({id:++request,settings:{...settings},open:bloomState(settings.animation/10,settings.closedScale).open});
  }
  function receive(event: MessageEvent) {
    if(disposed || event.data.id!==request) return;
    if(event.data.error) { console.error(event.data.error); document.body.dataset.preparing='error'; return; }
    const preview=event.data.preview;
    if (preview && petals.visible) return;
    const result=event.data.result as PreparedSurface;
    const data=preview ?? result;
    const geometry=new BufferGeometry();
    geometry.setAttribute('position',new Float32BufferAttribute(preview?.positions ?? result.poses.at(-1)!,3));
    geometry.setAttribute('uv',new Float32BufferAttribute(data.uv,2));
    geometry.setAttribute('petalId',new Float32BufferAttribute(data.ids,1));
    geometry.setAttribute('radialT',new Float32BufferAttribute(data.radial,1));
    geometry.setIndex(new Uint32BufferAttribute(data.indices,1));
    if (preview) {
      geometry.setAttribute('normal',new Float32BufferAttribute(preview.normal,3));
      petals.geometry.dispose();
      petals.geometry=geometry;
      petals.visible=true;
      document.body.dataset.preparing='poses';
      return;
    }
    geometry.morphTargetsRelative = true;
    geometry.morphAttributes.position=result.poses.slice(0,-1).map(p=>new Float32BufferAttribute(p,3));
    const normals = result.normals;
    geometry.morphAttributes.normal = normals.slice(0,-1).map(n => new Float32BufferAttribute(n, 3));
    geometry.setAttribute('normal',new Float32BufferAttribute(normals.at(-1)!,3));
    // A static preview and a morph mesh require different vertex pipelines.
    // Replace the object so the renderer rebuilds its morph bindings.
    head.remove(petals);
    petals.geometry.dispose();
    petals=new Mesh(geometry,appearance.material);
    petals.castShadow=petals.receiveShadow=true;
    petals.frustumCulled=false;
    head.add(petals);
    times=result.times;
    document.body.dataset.preparing='false';
    document.body.dataset.surfaceReport=JSON.stringify({milliseconds:Math.round(result.milliseconds),contacts:result.contacts,vertices:result.ids.length,poses:times.length});
    syncUniforms();
  }
  function syncUniforms() {
    prepare();
    const state=bloomState(settings.animation/10,settings.closedScale);
    head.scale.setScalar(state.scale); anatomy.setBloom(state.open); appearance.setBloom(state.open);
    if(times.length) {
      const end=times.findIndex(t=>t>=state.open);
      const hi=end<0?times.length-1:end, lo=Math.max(0,hi-1);
      const t=hi===lo?0:(state.open-times[lo]!)/(times[hi]!-times[lo]!);
      petals.morphTargetInfluences!.fill(0);
      if (lo < times.length-1) petals.morphTargetInfluences![lo]=1-t;
      if (hi < times.length-1) petals.morphTargetInfluences![hi]+=t;
    }
  }
  syncUniforms();
  return {mesh,syncUniforms,updateInstances:syncUniforms,rebuildPetal:syncUniforms,
    updateMaterial:()=>{appearance.update();anatomy.update();},
    setSway(time,strength) {
      const stiffness = settings.name === 'StoneRosette' ? 0.06 : settings.name === 'Sunflower' ? 0.68 : 1;
      const wind = sampleWind(time, strength * stiffness, settings.windDirection, settings.windGusts);
      anatomy.setWind(wind);
      appearance.setWind(wind, bloomState(settings.animation / 10).open);
    },
    setWireframe:value=>{appearance.material.wireframe=value;anatomy.setWireframe(value);},
    dispose:()=>{disposed=true;worker.terminate();appearance.dispose();},
  };
}
