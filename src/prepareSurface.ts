import { SURFACES, evaluateSpecimenSurface, unfold, usesRoundBud } from "./speciesSurfaces";
import { relaxContacts } from "./contacts";
import { edgeSample } from "./petalMesh";
import type { FlowerSettings } from "./settings";

/** Every morph pose the bloom interpolates between, from closed (0) to open (1). */
export const POSE_TIMES=[0,0.08,0.16,0.25,0.35,0.45,0.55,0.65,0.75,0.85,0.93,1];

/** The poses either side of an open fraction, which is all a still flower needs. */
export function bracketTimes(open:number, times=POSE_TIMES):number[] {
  const end=times.findIndex(t=>t>=open);
  const hi=end<0?times.length-1:end, lo=Math.max(0,hi-1);
  return times[hi]===open||hi===lo?[times[hi]!]:[times[lo]!,times[hi]!];
}

/** Area-weighted vertex normals, matching BufferGeometry.computeVertexNormals. */
export function vertexNormals(positions:Float32Array,indices:Uint32Array):Float32Array {
  const normals=new Float32Array(positions.length);
  for(let i=0;i<indices.length;i+=3) {
    const a=indices[i]!*3,b=indices[i+1]!*3,c=indices[i+2]!*3;
    const cbx=positions[c]!-positions[b]!,cby=positions[c+1]!-positions[b+1]!,cbz=positions[c+2]!-positions[b+2]!;
    const abx=positions[a]!-positions[b]!,aby=positions[a+1]!-positions[b+1]!,abz=positions[a+2]!-positions[b+2]!;
    const nx=cby*abz-cbz*aby,ny=cbz*abx-cbx*abz,nz=cbx*aby-cby*abx;
    normals[a]+=nx;normals[a+1]+=ny;normals[a+2]+=nz;
    normals[b]+=nx;normals[b+1]+=ny;normals[b+2]+=nz;
    normals[c]+=nx;normals[c+1]+=ny;normals[c+2]+=nz;
  }
  for(let i=0;i<normals.length;i+=3) {
    const length=Math.hypot(normals[i]!,normals[i+1]!,normals[i+2]!)||1;
    normals[i]/=length;normals[i+1]/=length;normals[i+2]/=length;
  }
  return normals;
}

const REVERSE_DRAW_ORDER = new Set([
  "Sunflower", "OxeyeDaisy", "ObsidianSunflower", "FrostAster",
  "CoralGerbera", "ChampagneDaisy", "CrimsonGerbera", "VelvetAnemone",
]);
const SKIP_RELAX = new Set([
  "SoftPeony", "PlumPeony", "EmberLotus",
  "StargazerLily", "PassionFlower", "GardenCosmos",
  "Sunflower", "ObsidianSunflower", "FrostAster", "CoralGerbera", "ChampagneDaisy", "CrimsonGerbera",
  "MidnightClematis", "AutumnAmaryllis",
]);

type Preview = {positions:Float32Array; normal:Float32Array; uv:Float32Array; ids:Float32Array; radial:Float32Array; ref:Float32Array; indices:Uint32Array};
export function prepareSurface(s: FlowerSettings, preview?: (pose:Preview)=>void, open=1) {
  const definition=SURFACES[s.name];
  if(!definition) throw new Error(`Unknown specimen ${s.name}`);
  const started=performance.now(), roots=definition.layout(s), cache=new Map<string,number[]>();
  const rows=Math.max(12,Math.min(64,Math.round(s.segments)))+1;
  const columns=Math.max(8,Math.min(48,Math.round(s.widthSegments)))+1;
  const perPetal=rows*columns, totalVerts=roots.length*perPetal;
  // Composite the lower layer before the upper one in the default view.
  // Keep the collision cage and all vertex data in attachment order.
  const drawOrder = roots.slice();
  if (s.name==='StargazerLily' || s.name==='GardenCosmos') drawOrder.sort((a,b)=>b.id%2-a.id%2);
  else if (REVERSE_DRAW_ORDER.has(s.name)) drawOrder.reverse();
  const gridIndices=(r:number,c:number,order=roots):Uint32Array=>{
    const ix=new Uint32Array(order.length*(r-1)*(c-1)*6);
    let ptr=0;
    for(let p=0;p<order.length;p++) {
      const base=order[p]!.id*r*c;
      for(let y=0;y<r-1;y++) for(let x=0;x<c-1;x++) {
        const i=base+y*c+x;
        ix[ptr++]=i; ix[ptr++]=i+c; ix[ptr++]=i+1;
        ix[ptr++]=i+1; ix[ptr++]=i+c; ix[ptr++]=i+c+1;
      }
    }
    return ix;
  };
  const triangles=gridIndices(rows,columns,drawOrder);
  const uTable=new Float32Array(columns), vTable=new Float32Array(rows);
  for(let col=0;col<columns;col++) uTable[col]=edgeSample(col/(columns-1));
  for(let row=0;row<rows;row++) vTable[row]=edgeSample(row/(rows-1));

  const uv=new Float32Array(totalVerts*2), ids=new Float32Array(totalVerts), radial=new Float32Array(totalVerts);
  let uvPtr=0, idPtr=0;
  const invCount=1/roots.length;
  for(let p=0;p<roots.length;p++) {
    const a=roots[p]!, pid=a.id*invCount, rt=a.t;
    for(let row=0;row<rows;row++) {
      const v=vTable[row]!;
      for(let col=0;col<columns;col++) {
        uv[uvPtr++]=uTable[col]!; uv[uvPtr++]=v;
        ids[idPtr]=pid; radial[idPtr]=rt; idPtr++;
      }
    }
  }
  const times=roots.length >= 100 ? [0,0.17,0.33,0.5,0.67,0.83,1] : POSE_TIMES;
  const poses:Float32Array[]=[], normals:Float32Array[]=[], contacts:number[]=[];
  // Contact cage is sampled from the same surface. Render tessellation can grow
  // independently; interpolate its bounded corrections onto the dense mesh.
  // A sector boundary is stronger than sampled point separation. Keep
  // relaxation for overlapping sheets, with a smaller cage for dense heads.
  const relax = !SKIP_RELAX.has(s.name);
  const cr=roots.length>=100?8:17, cc=roots.length>=100?5:9;
  const ci=relax?gridIndices(cr,cc):new Uint32Array(0);
  const colLo=new Int32Array(columns), colFrac=new Float32Array(columns);
  const rowLo=new Int32Array(rows), rowFrac=new Float32Array(rows);
  for(let col=0;col<columns;col++) {
    const x=uTable[col]!*(cc-1), lo=Math.min(cc-2,Math.floor(x));
    colLo[col]=lo; colFrac[col]=x-lo;
  }
  for(let row=0;row<rows;row++) {
    const y=vTable[row]!*(cr-1), lo=Math.min(cr-2,Math.floor(y));
    rowLo[row]=lo; rowFrac[row]=y-lo;
  }
  // Round buds unfold towards a common mature surface. Reuse it before
  // applying per-pose contact corrections rather than rebuilding each spine.
  const mature = usesRoundBud(s.name) ? new Float32Array(totalVerts*3) : null;
  // Prioritize the current pose, then bake the rest without repeating work.
  const first=bracketTimes(open,times).map(t=>times.indexOf(t));
  const order=[...first,...times.map((_,i)=>i).reverse().filter(i=>!first.includes(i))];
  const ref=new Float32Array(totalVerts*3);
  const midRow=Math.min(rows-1,Math.round((rows-1)*0.62));
  const midCol=Math.min(columns-1,Math.round((columns-1)*0.5));
  const writePetalRef=(src:Float32Array, dst:Float32Array)=>{
    for(let p=0;p<roots.length;p++) {
      const base=roots[p]!.id*perPetal;
      const midIdx=(base+midRow*columns+midCol)*3;
      const rx=src[midIdx]!, ry=src[midIdx+1]!, rz=src[midIdx+2]!;
      let ptr=base*3;
      for(let k=0;k<perPetal;k++) { dst[ptr++]=rx; dst[ptr++]=ry; dst[ptr++]=rz; }
    }
  };
  const attributes={uv,ids,radial,ref,indices:triangles};
  const padding=Math.max(0.003,s.petalClearance*0.24);
  const cageU=new Float32Array(cc), cageV=new Float32Array(cr);
  for(let col=0;col<cc;col++) cageU[col]=col/(cc-1);
  for(let row=0;row<cr;row++) cageV[row]=row/(cr-1);

  for (const frame of order) {
    const time = times[frame]!;
    let cageDelta: Float32Array | null = null;
    let contactCount = -1;
    if(relax) {
      const cage=new Float32Array(roots.length*cr*cc*3); let offset=0;
      for(let p=0;p<roots.length;p++) {
        const a=roots[p]!;
        for(let row=0;row<cr;row++) {
          const v=cageV[row]!;
          for(let col=0;col<cc;col++) {
            const pt=evaluateSpecimenSurface(s,a,cageU[col]!,v,time,cache);
            cage[offset++]=pt[0]; cage[offset++]=pt[1]; cage[offset++]=pt[2];
          }
        }
      }
      const original=cage.slice();
      const report=relaxContacts(cage,ci,cr*cc,cc,padding,2);
      contactCount=report.contacts;
      if(report.adjusted>0) {
        cageDelta=new Float32Array(cage.length);
        for(let k=0;k<cage.length;k++) cageDelta[k]=cage[k]!-original[k]!;
      }
    }
    const positions=new Float32Array(totalVerts*3);
    const hasMature=Boolean(mature && poses[times.length-1]);
    let offset=0;
    for(let p=0;p<roots.length;p++) {
      const a=roots[p]!;
      const petalCageBase=a.id*cr*cc;
      for(let row=0;row<rows;row++) {
        const v=vTable[row]!;
        const loY=rowLo[row]!, fy=rowFrac[row]!, invFy=1-fy;
        const r0=petalCageBase+loY*cc, r1=r0+cc;
        for(let col=0;col<columns;col++) {
          const u=uTable[col]!;
          const point=hasMature
            ? unfold(s,a,u,v,time,[mature![offset]!,mature![offset+1]!,mature![offset+2]!])
            : evaluateSpecimenSurface(s,a,u,v,time,cache);
          if (mature && time===1) {
            mature[offset]=point[0]; mature[offset+1]=point[1]; mature[offset+2]=point[2];
          }
          if (!cageDelta) {
            positions[offset++]=point[0]; positions[offset++]=point[1]; positions[offset++]=point[2];
            continue;
          }
          const loX=colLo[col]!, fx=colFrac[col]!, invFx=1-fx;
          const w00=invFx*invFy, w10=fx*invFy, w01=invFx*fy, w11=fx*fy;
          const i00=(r0+loX)*3, i10=i00+3, i01=(r1+loX)*3, i11=i01+3;
          positions[offset++]=point[0]+cageDelta[i00]!*w00+cageDelta[i10]!*w10+cageDelta[i01]!*w01+cageDelta[i11]!*w11;
          positions[offset++]=point[1]+cageDelta[i00+1]!*w00+cageDelta[i10+1]!*w10+cageDelta[i01+1]!*w01+cageDelta[i11+1]!*w11;
          positions[offset++]=point[2]+cageDelta[i00+2]!*w00+cageDelta[i10+2]!*w10+cageDelta[i01+2]!*w01+cageDelta[i11+2]!*w11;
        }
      }
    }
    contacts[frame] = contactCount;
    poses[frame] = positions;
    normals[frame] = vertexNormals(positions,triangles);
    if (time === 1) writePetalRef(positions, ref);
    if(preview && frame===first.at(-1)) {
      const lo=first[0]!;
      function blend(frames:Float32Array[]) {
        if(lo===frame) return frames[frame]!;
        const t=(open-times[lo]!)/(time-times[lo]!);
        const invT=1-t, a=frames[lo]!, b=frames[frame]!, out=new Float32Array(a.length);
        for(let i=0;i<a.length;i++) out[i]=a[i]!*invT+b[i]!*t;
        return out;
      }
      const previewPos = blend(poses);
      const previewRef = time === 1 ? ref : new Float32Array(totalVerts * 3);
      if (time !== 1) writePetalRef(previewPos, previewRef);
      preview({...attributes,ref:previewRef,positions:previewPos,normal:blend(normals)});
    }
  }
  return {poses,normals,times:[...times],...attributes,contacts,milliseconds:performance.now()-started};
}
export type PreparedSurface=ReturnType<typeof prepareSurface>;
