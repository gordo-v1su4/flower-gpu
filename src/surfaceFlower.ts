import { BufferGeometry, Float32BufferAttribute, Uint32BufferAttribute, Group, Mesh, SphereGeometry, MeshPhysicalNodeMaterial } from "three/webgpu";
import type { FlowerView } from "./flowerMaterial";
import type { FlowerSettings } from "./settings";
import type { PreparedSurface } from "./prepareSurface";
import { createSurfaceMaterial } from "./petalMaterial";
import { createAnatomy } from "./anatomy";
import { bloomState } from "./bloom";

export function createSurfaceFlower(settings: FlowerSettings): FlowerView {
  const mesh=new Group(), head=new Group(), anatomy=createAnatomy(settings);
  const appearance=createSurfaceMaterial(settings);
  const petals=new Mesh(new BufferGeometry(),appearance.material);
  const receptacle=new Mesh(new SphereGeometry(0.2,48,24),new MeshPhysicalNodeMaterial({color:'#344b28',roughness:0.85}));
  receptacle.scale.set(1,0.35,1);
  head.add(receptacle);
  petals.visible=false;
  petals.frustumCulled=false;
  petals.castShadow=true;
  petals.receiveShadow=true;
  // The early single-pose preview gets its own plain mesh. Swapping a static
  // geometry and then a morph geometry through the same mesh left the morph
  // targets unapplied (the closed bud showed), so the morph mesh only ever
  // receives morph geometry, as before.
  const preview=new Mesh(new BufferGeometry(),appearance.material);
  preview.visible=false;
  preview.frustumCulled=false;
  preview.castShadow=true;
  preview.receiveShadow=true;
  head.add(petals,preview); mesh.add(head,anatomy.group);
  let worker=new Worker(new URL('./surface.worker.ts',import.meta.url),{type:'module'});
  let request=0, signature='', times:number[]=[], disposed=false;
  const shapeSignature=()=>JSON.stringify(Object.fromEntries(Object.entries(settings).filter(([k])=>!k.startsWith('material') && !['animation','motionMode','wireframe','closedScale'].includes(k))));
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
    const result=event.data.result as PreparedSurface;
    // Normals are computed in the worker. Doing this here for twelve dense poses
    // blocked the main thread, which froze the page while a specimen loaded.
    const geometry=new BufferGeometry();
    geometry.setAttribute('uv',new Float32BufferAttribute(result.uv,2));
    geometry.setAttribute('petalId',new Float32BufferAttribute(result.ids,1));
    geometry.setAttribute('radialT',new Float32BufferAttribute(result.radial,1));
    geometry.setIndex(new Uint32BufferAttribute(result.indices,1));
    if(event.data.complete) {
      geometry.setAttribute('position',new Float32BufferAttribute(result.poses[0]!,3));
      geometry.setAttribute('normal',new Float32BufferAttribute(result.normals[0]!,3));
      geometry.morphAttributes.position=result.poses.map(p=>new Float32BufferAttribute(p,3));
      geometry.morphAttributes.normal=result.normals.map(n=>new Float32BufferAttribute(n,3));
      const previous=petals.geometry; petals.geometry=geometry; petals.updateMorphTargets(); previous.dispose();
      times=result.times;
      petals.visible=true;
      const shown=preview.geometry; preview.geometry=new BufferGeometry(); preview.visible=false; shown.dispose();
      document.body.dataset.preparing='false';
      document.body.dataset.surfaceReport=JSON.stringify({milliseconds:Math.round(result.milliseconds),contacts:result.contacts,vertices:result.ids.length,poses:times.length});
    } else {
      const {position,normal}=blendPreview(result);
      geometry.setAttribute('position',new Float32BufferAttribute(position,3));
      geometry.setAttribute('normal',new Float32BufferAttribute(normal,3));
      const shown=preview.geometry; preview.geometry=geometry; shown.dispose();
      preview.visible=true; petals.visible=false;
      document.body.dataset.preparing='partial';
    }
    syncUniforms();
  }
  function blendPreview(result:PreparedSurface) {
    const open=bloomState(settings.animation/10,settings.closedScale).open;
    if(result.poses.length===1) return {position:result.poses[0]!,normal:result.normals[0]!};
    const [t0,t1]=result.times as [number,number], t=Math.max(0,Math.min(1,(open-t0)/(t1-t0)));
    const position=new Float32Array(result.poses[0]!.length), normal=new Float32Array(position.length);
    for(let i=0;i<position.length;i++) {
      position[i]=result.poses[0]![i]!*(1-t)+result.poses[1]![i]!*t;
      normal[i]=result.normals[0]![i]!*(1-t)+result.normals[1]![i]!*t;
    }
    return {position,normal};
  }
  function syncUniforms() {
    prepare();
    const state=bloomState(settings.animation/10,settings.closedScale);
    head.scale.setScalar(state.scale); anatomy.head.scale.setScalar(state.scale); anatomy.setBloom(state.open);
    if(times.length && petals.morphTargetInfluences) {
      const end=times.findIndex(t=>t>=state.open);
      const hi=end<0?times.length-1:end, lo=Math.max(0,hi-1);
      const t=hi===lo?0:(state.open-times[lo]!)/(times[hi]!-times[lo]!);
      {
        petals.morphTargetInfluences.fill(0);
        petals.morphTargetInfluences[lo]=1-t; petals.morphTargetInfluences[hi]!+=t;
      }
    }
  }
  syncUniforms();
  return {mesh,syncUniforms,updateInstances:syncUniforms,rebuildPetal:syncUniforms,
    updateMaterial:()=>{appearance.update();anatomy.update();},
    setSway:(time,strength)=>{anatomy.setSway(time,strength);},
    setWireframe:value=>{appearance.material.wireframe=value;anatomy.setWireframe(value);},
    dispose:()=>{disposed=true;worker.terminate();appearance.dispose();},
  };
}
