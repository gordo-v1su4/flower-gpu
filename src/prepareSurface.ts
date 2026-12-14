import { SURFACES, evaluateSpecimenSurface, unfold, usesRoundBud } from "./speciesSurfaces";
import { relaxContacts } from "./contacts";
import { edgeSample } from "./petalMesh";
import type { FlowerSettings } from "./settings";

type Preview = { positions: Float32Array; uv: Float32Array; ids: Float32Array; radial: Float32Array; indices: number[] };

export function prepareSurface(s: FlowerSettings, preview?: (pose: Preview) => void) {
  const definition=SURFACES[s.name];
  if(!definition) throw new Error(`Unknown specimen ${s.name}`);
  const started=performance.now(), roots=definition.layout(s), cache=new Map<string,number[]>();
  const rows=Math.max(12,Math.min(64,Math.round(s.segments)))+1;
  const columns=Math.max(8,Math.min(48,Math.round(s.widthSegments)))+1;
  const perPetal=rows*columns, uv:number[]=[], ids:number[]=[], radial:number[]=[];
  // Composite the lower layer before the upper one in the default view.
  // Keep the collision cage and all vertex data in attachment order.
  const drawOrder = roots.slice();
  if (s.name==='StargazerLily' || s.name==='GardenCosmos') drawOrder.sort((a,b)=>b.id%2-a.id%2);
  else if (s.name==='Sunflower' || s.name==='OxeyeDaisy') drawOrder.reverse();
  const gridIndices=(r:number,c:number,order=roots)=>{
    const ix:number[]=[];
    for(const a of order) for(let y=0;y<r-1;y++) for(let x=0;x<c-1;x++) {
      const i=a.id*r*c+y*c+x; ix.push(i,i+c,i+1,i+1,i+c,i+c+1);
    }
    return ix;
  };
  const indices=gridIndices(rows,columns,drawOrder);
  for(const a of roots) for(let row=0;row<rows;row++) for(let col=0;col<columns;col++) {
    uv.push(edgeSample(col/(columns-1)),edgeSample(row/(rows-1))); ids.push(a.id/roots.length); radial.push(a.t);
  }
  const poses:Float32Array[]=[], contacts:number[]=[];
  const times=roots.length >= 100 ? [0,0.17,0.33,0.5,0.67,0.83,1] : [0,0.08,0.16,0.25,0.35,0.45,0.55,0.65,0.75,0.85,0.93,1];
  // Contact cage is sampled from the same surface. Render tessellation can grow
  // independently; interpolate its bounded corrections onto the dense mesh.
  // A sector boundary is stronger than sampled point separation. Keep
  // relaxation for overlapping sheets, with a smaller cage for dense heads.
  const relax = !['SoftPeony','StargazerLily','PassionFlower','GardenCosmos'].includes(s.name);
  const cr=roots.length>=100?8:17,cc=roots.length>=100?5:9,ci=relax?gridIndices(cr,cc):[];
  // Round buds unfold towards a common mature surface. Reuse it before
  // applying per-pose contact corrections rather than rebuilding each spine.
  const mature = usesRoundBud(s.name) ? new Float32Array(roots.length*perPetal*3) : null;
  // Prepare the open pose first. Send a static mesh while the remaining
  // keyframes bake, retaining the same vertex buffer for the full sequence.
  for(let frame = times.length - 1; frame >= 0; frame--) {
    const time = times[frame]!;
    const cage=new Float32Array(relax?roots.length*cr*cc*3:0); let offset=0;
    if(relax) for(const a of roots) for(let row=0;row<cr;row++) for(let col=0;col<cc;col++) {
      cage.set(evaluateSpecimenSurface(s,a,col/(cc-1),row/(cr-1),time,cache),offset); offset+=3;
    }
    const original=cage.slice();
    // Peony uses separated nested shells; a generic near-contact correction
    // would pull those intentionally close sheets back across their neighbors.
    const report=relax?relaxContacts(cage,ci,cr*cc,cc,Math.max(0.003,s.petalClearance*0.24),2):{contacts:-1};
    const positions=new Float32Array(roots.length*perPetal*3); offset=0;
    for(const a of roots) for(let row=0;row<rows;row++) for(let col=0;col<columns;col++) {
      const u=edgeSample(col/(columns-1)),v=edgeSample(row/(rows-1));
      const point=mature && time<1
        ? unfold(s,a,u,v,time,[mature[offset]!,mature[offset+1]!,mature[offset+2]!])
        : evaluateSpecimenSurface(s,a,u,v,time,cache);
      if (mature && time===1) mature.set(point,offset);
      if (!relax) {positions.set(point,offset); offset+=3; continue;}
      const x=u*(cc-1),y=v*(cr-1),loX=Math.min(cc-2,Math.floor(x)),loY=Math.min(cr-2,Math.floor(y));
      for(let k=0;k<3;k++) {
        let correction=0;
        for(let dy=0;dy<2;dy++) for(let dx=0;dx<2;dx++) {
          const i=(a.id*cr*cc+(loY+dy)*cc+loX+dx)*3+k;
          correction+=(cage[i]!-original[i]!)*(dx?x-loX:1-x+loX)*(dy?y-loY:1-y+loY);
        }
        positions[offset++]=point[k]!+correction;
      }
    }
    contacts[frame] = report.contacts;
    poses[frame] = positions;
    if(time === 1 && s.animation === 10 && roots.length >= 20) {
      preview?.({positions, uv:new Float32Array(uv), ids:new Float32Array(ids), radial:new Float32Array(radial), indices});
    }
  }
  return {poses,times,uv:new Float32Array(uv),ids:new Float32Array(ids),radial:new Float32Array(radial),indices,contacts,milliseconds:performance.now()-started};
}
export type PreparedSurface=ReturnType<typeof prepareSurface>;
