import { BufferGeometry, Float32BufferAttribute, Uint32BufferAttribute, Group, Mesh, SphereGeometry, MeshPhysicalNodeMaterial } from "three/webgpu";
import type { FlowerView } from "./flowerMaterial";
import type { FlowerSettings } from "./settings";
import { MOBILE_VERTEX_BUDGET, VERTEX_BUDGET, type PreparedSurface } from "./prepareSurface";
import { createSurfaceMaterial } from "./petalMaterial";
import { createAnatomy } from "./anatomy";
import { bloomState } from "./bloom";

/** Phones (or `?mobile` in the address, for testing on a computer) get the smaller
 * mesh and blend the bloom poses on the CPU instead of using GPU morph targets. */
const PHONE=(()=>{
  try { if(new URLSearchParams(location.search).has('mobile')) return true; } catch { /* no location */ }
  return typeof matchMedia==='function' && matchMedia('(pointer: coarse)').matches && Math.min(screen.width,screen.height)<900;
})();
function vertexBudget() { return PHONE?MOBILE_VERTEX_BUDGET:VERTEX_BUDGET; }
if(typeof document!=='undefined') document.body.dataset.petalPath=PHONE?'cpu-blend':'morph';

type Blend={poses:Float32Array[];normals:Float32Array[];position:Float32Array;normal:Float32Array;
  positionAttribute:Float32BufferAttribute;normalAttribute:Float32BufferAttribute;key:string};

function blendInto(b:Blend,lo:number,hi:number,t:number) {
  const key=`${lo}:${hi}:${t.toFixed(4)}`;
  if(b.key===key) return;
  b.key=key;
  const p0=b.poses[lo]!,p1=b.poses[hi]!,n0=b.normals[lo]!,n1=b.normals[hi]!,s=1-t;
  for(let i=0;i<b.position.length;i++) {
    b.position[i]=p0[i]!*s+p1[i]!*t;
    b.normal[i]=n0[i]!*s+n1[i]!*t;
  }
  (b.positionAttribute as unknown as {needsUpdate:boolean}).needsUpdate=true;
  (b.normalAttribute as unknown as {needsUpdate:boolean}).needsUpdate=true;
}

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
  head.add(petals); mesh.add(head,anatomy.group);
  let worker=new Worker(new URL('./surface.worker.ts',import.meta.url),{type:'module'});
  let request=0, signature='', times:number[]=[], disposed=false, blend:Blend|null=null;
  const shapeSignature=()=>JSON.stringify(Object.fromEntries(Object.entries(settings).filter(([k])=>!k.startsWith('material') && !['animation','motionMode','wireframe','closedScale'].includes(k))));
  function prepare() {
    const next=shapeSignature(); if(signature===next) return;
    signature=next; document.body.dataset.preparing='true';
    if(request) {worker.terminate(); worker=new Worker(new URL('./surface.worker.ts',import.meta.url),{type:'module'});}
    worker.onmessage=receive;
    worker.postMessage({id:++request,settings:{...settings},open:bloomState(settings.animation/10,settings.closedScale).open,budget:vertexBudget()});
  }
  function receive(event: MessageEvent) {
    if(disposed || event.data.id!==request) return;
    if(event.data.error) { console.error(event.data.error); document.body.dataset.preparing='error'; return; }
    const result=event.data.result as PreparedSurface;
    // Normals are computed in the worker. Doing this here for twelve dense poses
    // blocked the main thread, which froze orbiting while a specimen loaded.
    const geometry=new BufferGeometry();
    geometry.setAttribute('uv',new Float32BufferAttribute(result.uv,2));
    geometry.setAttribute('petalId',new Float32BufferAttribute(result.ids,1));
    geometry.setAttribute('radialT',new Float32BufferAttribute(result.radial,1));
    geometry.setIndex(new Uint32BufferAttribute(result.indices,1));
    blend=null;
    if(event.data.complete && !PHONE) {
      geometry.setAttribute('position',new Float32BufferAttribute(result.poses[0]!,3));
      geometry.setAttribute('normal',new Float32BufferAttribute(result.normals[0]!,3));
      geometry.morphAttributes.position=result.poses.map(p=>new Float32BufferAttribute(p,3));
      geometry.morphAttributes.normal=result.normals.map(n=>new Float32BufferAttribute(n,3));
    } else if(event.data.complete) {
      // Phones: a plain mesh whose vertices are blended between the two nearest
      // poses whenever the bloom state changes. Mobile GPUs failed to show the
      // morph-target version of the bloom.
      // Float32BufferAttribute copies its input, so blend into the attribute's own array.
      const positionAttribute=new Float32BufferAttribute(result.poses[0]!,3), normalAttribute=new Float32BufferAttribute(result.normals[0]!,3);
      const position=(positionAttribute as unknown as {array:Float32Array}).array, normal=(normalAttribute as unknown as {array:Float32Array}).array;
      geometry.setAttribute('position',positionAttribute);
      geometry.setAttribute('normal',normalAttribute);
      blend={poses:result.poses,normals:result.normals,position,normal,positionAttribute,normalAttribute,key:''};
    } else {
      // The early preview is an ordinary static mesh at the current open state.
      // The full pose set replaces it once every pose is ready.
      const {position,normal}=blendPreview(result);
      geometry.setAttribute('position',new Float32BufferAttribute(position,3));
      geometry.setAttribute('normal',new Float32BufferAttribute(normal,3));
    }
    const previous=petals.geometry; petals.geometry=geometry;
    if(event.data.complete && !PHONE) petals.updateMorphTargets();
    else { (petals as {morphTargetInfluences?:number[]}).morphTargetInfluences=undefined; }
    previous.dispose();
    petals.visible=true;
    times=event.data.complete?result.times:[];
    document.body.dataset.preparing=event.data.complete?'false':'partial';
    if(event.data.complete) document.body.dataset.surfaceReport=JSON.stringify({milliseconds:Math.round(result.milliseconds),contacts:result.contacts,vertices:result.ids.length,poses:times.length});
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
    if(times.length) {
      const end=times.findIndex(t=>t>=state.open);
      const hi=end<0?times.length-1:end, lo=Math.max(0,hi-1);
      const t=hi===lo?0:(state.open-times[lo]!)/(times[hi]!-times[lo]!);
      if(blend) blendInto(blend,lo,hi,t);
      else if(petals.morphTargetInfluences) {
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
