import type { Point } from "./surface";
const sub = (a: Point,b: Point): Point => [a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const dot = (a: Point,b: Point) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross = (a: Point,b: Point): Point => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];

/** Signed distance to the plane only when its projection lies inside the triangle. */
export function triangleContact(p: Point,a: Point,b: Point,c: Point,padding: number): Point | null {
  const ab=sub(b,a), ac=sub(c,a), ap=sub(p,a), n=cross(ab,ac);
  const size=Math.sqrt(dot(n,n));
  if(size<1e-9) return null;
  const normal=n.map(v=>v/size) as Point;
  const d=dot(ap,normal);
  if(Math.abs(d)>=padding) return null;
  const aa=dot(ab,ab), bb=dot(ab,ac), cc=dot(ac,ac), pa=dot(ap,ab), pc=dot(ap,ac);
  const denom=aa*cc-bb*bb;
  if(denom<1e-12) return null;
  const u=(cc*pa-bb*pc)/denom, v=(aa*pc-bb*pa)/denom;
  if(u<0 || v<0 || u+v>1) return null;
  return normal.map(value=>value*(d<0?-1:1)*(padding-Math.abs(d))) as Point;
}

/** Spatial hash broad phase and point/triangle narrow phase. Corrections taper to zero
 * at roots, are bounded, and retain intended overlap. This is a sampled thin-surface
 * contact relaxation, not a certification of a continuously collision-free surface.
 *
 * The narrow phase is an allocation-free inline of `triangleContact` with the same
 * arithmetic in the same order, so results match it exactly. The old version built
 * string keys and small arrays for every test, which made dense dahlias take tens of
 * seconds to prepare. */
export function relaxContacts(positions: Float32Array, indices: ArrayLike<number>, perPetal: number, columns: number, padding=0.012, iterations=2) {
  const original=positions.slice(), cell=0.18;
  const triangles=indices.length/3, triOwner=new Int32Array(triangles);
  for(let t=0;t<triangles;t++) triOwner[t]=Math.floor(indices[t*3]!/perPetal);
  const TRI=23, table=new Float64Array(triangles*TRI), reach=padding*1.001+1e-7;
  const cellKey=(x:number,y:number,z:number)=>((x+2048)*4096+(y+2048))*4096+(z+2048);
  let contacts=0, adjusted=0;
  for(let pass=0;pass<iterations;pass++) {
    const bins=new Map<number,number[]>();
    for(let tri=0;tri<indices.length;tri+=3) {
      const ia=indices[tri]!*3, ib=indices[tri+1]!*3, ic=indices[tri+2]!*3;
      const lx=Math.floor((Math.min(positions[ia]!,positions[ib]!,positions[ic]!)-padding)/cell);
      const ly=Math.floor((Math.min(positions[ia+1]!,positions[ib+1]!,positions[ic+1]!)-padding)/cell);
      const lz=Math.floor((Math.min(positions[ia+2]!,positions[ib+2]!,positions[ic+2]!)-padding)/cell);
      const hx=Math.floor((Math.max(positions[ia]!,positions[ib]!,positions[ic]!)+padding)/cell);
      const hy=Math.floor((Math.max(positions[ia+1]!,positions[ib+1]!,positions[ic+1]!)+padding)/cell);
      const hz=Math.floor((Math.max(positions[ia+2]!,positions[ib+2]!,positions[ic+2]!)+padding)/cell);
      for(let x=lx;x<=hx;x++) for(let y=ly;y<=hy;y++) for(let z=lz;z<=hz;z++) {
        const key=cellKey(x,y,z); const bin=bins.get(key); if(bin) bin.push(tri); else bins.set(key,[tri]);
      }
    }
    // Only the vertex being visited moves, and vertices are visited petal by petal,
    // so a lower petal's triangles are final for the rest of this pass by the time
    // any later petal tests against them. Their plane data is computed once, from the
    // same values and in the same order as a live evaluation would use.
    const vertexCount=positions.length/3;
    let ready=0;
    const prepareThrough=(owner:number)=>{
      while(ready<triangles && triOwner[ready]!<owner) {
        const t=ready++, o=t*TRI, ia=indices[t*3]!*3, ib=indices[t*3+1]!*3, ic=indices[t*3+2]!*3;
        const ax=positions[ia]!, ay=positions[ia+1]!, az=positions[ia+2]!;
        const bx=positions[ib]!, by=positions[ib+1]!, bz=positions[ib+2]!;
        const cx=positions[ic]!, cy=positions[ic+1]!, cz=positions[ic+2]!;
        const abx=bx-ax, aby=by-ay, abz=bz-az, acx=cx-ax, acy=cy-ay, acz=cz-az;
        const n0=aby*acz-abz*acy, n1=abz*acx-abx*acz, n2=abx*acy-aby*acx;
        const size=Math.sqrt(n0*n0+n1*n1+n2*n2);
        const aa=abx*abx+aby*aby+abz*abz, bb=abx*acx+aby*acy+abz*acz, cc=acx*acx+acy*acy+acz*acz;
        table[o]=size<1e-9?0:1;
        table[o+1]=ax; table[o+2]=ay; table[o+3]=az;
        table[o+4]=abx; table[o+5]=aby; table[o+6]=abz; table[o+7]=acx; table[o+8]=acy; table[o+9]=acz;
        table[o+10]=n0/size; table[o+11]=n1/size; table[o+12]=n2/size;
        table[o+13]=aa; table[o+14]=bb; table[o+15]=cc; table[o+16]=aa*cc-bb*bb;
        table[o+17]=Math.min(ax,bx,cx)-reach; table[o+18]=Math.max(ax,bx,cx)+reach;
        table[o+19]=Math.min(ay,by,cy)-reach; table[o+20]=Math.max(ay,by,cy)+reach;
        table[o+21]=Math.min(az,bz,cz)-reach; table[o+22]=Math.max(az,bz,cz)+reach;
      }
    };
    for(let i=0;i<vertexCount;i++) {
      const v=Math.floor((i%perPetal)/columns)/(perPetal/columns-1);
      if(v<0.15 || v>0.98) continue;
      const px=positions[i*3]!, py=positions[i*3+1]!, pz=positions[i*3+2]!, owner=Math.floor(i/perPetal);
      const bin=bins.get(cellKey(Math.floor(px/cell),Math.floor(py/cell),Math.floor(pz/cell)));
      if(!bin) continue;
      prepareThrough(owner);
      for(const tri of bin) {
        const t=tri/3;
        if(triOwner[t]!>=owner) continue;
        const o=t*TRI;
        // A contact's point lies within padding of its projection inside the
        // triangle, so it must sit inside the padded bounds. `reach` is slightly
        // wider than padding, which keeps this rejection strictly conservative.
        if(px<table[o+17]! || px>table[o+18]! || py<table[o+19]! || py>table[o+20]! || pz<table[o+21]! || pz>table[o+22]!) continue;
        if(table[o]===0) continue;
        const apx=px-table[o+1]!, apy=py-table[o+2]!, apz=pz-table[o+3]!;
        const nx=table[o+10]!, ny=table[o+11]!, nz=table[o+12]!;
        const d=apx*nx+apy*ny+apz*nz;
        if(Math.abs(d)>=padding) continue;
        const abx=table[o+4]!, aby=table[o+5]!, abz=table[o+6]!, acx=table[o+7]!, acy=table[o+8]!, acz=table[o+9]!;
        const aa=table[o+13]!, bb=table[o+14]!, cc=table[o+15]!;
        const pa=apx*abx+apy*aby+apz*abz, pc=apx*acx+apy*acy+apz*acz;
        const denom=table[o+16]!;
        if(denom<1e-12) continue;
        const u=(cc*pa-bb*pc)/denom, w=(aa*pc-bb*pa)/denom;
        if(u<0 || w<0 || u+w>1) continue;
        const sign=d<0?-1:1, depth=padding-Math.abs(d);
        const delta0=nx*sign*depth, delta1=ny*sign*depth, delta2=nz*sign*depth;
        contacts++;
        const weight=Math.min(1,(v-0.15)/0.2);
        const q=i*3;
        positions[q]=Math.max(original[q]!-0.025,Math.min(original[q]!+0.025,positions[q]!+delta0*weight*0.65));
        positions[q+1]=Math.max(original[q+1]!-0.025,Math.min(original[q+1]!+0.025,positions[q+1]!+delta1*weight*0.65));
        positions[q+2]=Math.max(original[q+2]!-0.025,Math.min(original[q+2]!+0.025,positions[q+2]!+delta2*weight*0.65));
        adjusted++; break;
      }
    }
  }
  return {contacts,adjusted};
}
