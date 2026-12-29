import { architectureFor, allocateWhorls } from "./architecture";
import { cubic, samplePetal, shapeFor, INNER_KEYS, OUTER_KEYS, HEIGHT_KEYS } from "./shape";
import { outline, ruffle } from "./petalMesh";
import { attachments, evaluateSurface, mix, smooth, type Attachment, type Point } from "./surface";
import type { FlowerSettings } from "./settings";

export type SurfaceDefinition={layout:(s:FlowerSettings)=>Attachment[];evaluate:typeof evaluateSurface};

function radialLayout(s:FlowerSettings):Attachment[] {
  const architecture=architectureFor(s.name),kind=architecture.kind;
  const count=kind==='lily'?6:kind==='passion'?10:Math.max(1,Math.min(300,Math.round(s.instanceCount)));
  const counts=kind==='peony'?Array.from({length:16},(_,i)=>Math.floor(count/16)+(i<count%16?1:0)):allocateWhorls(count,architecture),result:Attachment[]=[];
  for(let ring=0;ring<counts.length;ring++) for(let j=0;j<counts[ring]!;j++) {
    const id=result.length;
    const variation=(Math.sin(id*127.1+s.variationSeed*31.7)*43758.5453)%1;
    const lengthVariation=1+variation*s.petalRandomness;
    const widthVariation=1+Math.sin(id*73.17+s.variationSeed)*s.petalRandomness*0.8;
    const spiral=kind==='chrysanthemum';
    const layer=spiral?id/Math.max(1,count-1):counts.length>1?ring/(counts.length-1):id/Math.max(1,count-1);
    const t=kind==='lily' ? (j%2===0 ? 0.15 : 0.66)
      : kind==='peony'?Math.max(0,Math.min(1,layer+Math.sin(id*4.71+s.variationSeed)*0.035)):layer;
    result.push({id,ring,count:counts[ring]!,t,
      angle:spiral?id*s.phyllotaxisAngle*Math.PI/180:kind==='peony'?j/counts[ring]!*Math.PI*2+ring*2.39996+0.09*Math.sin(id*7.31+s.variationSeed):j/counts[ring]!*Math.PI*2+ring*2.39996,
      radius:['lily','passion'].includes(kind)?0.035+s.radialSpan*t:s.phyllotaxisStartRadius+s.radialSpan*t+ring*0.012,
      height:s.indexYOffset+cubic(HEIGHT_KEYS.map(k=>s[k]),t)+(kind==='peony'?Math.sin(id*9.13+s.variationSeed)*0.035:0),
      scale:mix(s.indexScaleMin,s.indexScaleMax,t**s.indexScalePower),
      width:mix(s.indexWidthMin,s.indexWidthMax,t**s.indexWidthPower)*widthVariation,
      length:mix(s.indexLengthMin,s.indexLengthMax,t**s.indexLengthPower)*lengthVariation,
    });
  }
  return result;
}

type Patch={width:number;length:number;curveT?:number;wrap?:number;ruffle?:number;cup?:number;delay?:number;scallop?:boolean;blade?:number};
/** Shared optional patch primitive. Species choose their layout, proportions,
 * families and articulation separately; no matching topology between specimens. */
function patch(s:FlowerSettings,a:Attachment,u:number,v:number,p:number,o:Patch,cache?:Map<string,number[]>):Point {
  if(v===0) return [Math.sin(a.angle)*a.radius,a.height,Math.cos(a.angle)*a.radius];
  const signed=u*2-1,t=o.curveT??a.t;
  const key=`${a.id}:${v}`; let spine=cache?.get(key);
  if(!spine) {
    const angles=INNER_KEYS.map((k,i)=>mix(s[k],s[OUTER_KEYS[i]!],t));
    const [r,h]=samplePetal(angles,v,24); spine=[r,h,cubic(angles,v)]; cache?.set(key,spine);
  }
  const [r,h,theta]=spine as [number,number,number];
  const length=s.length*a.scale*a.length*o.length;
  const width=s.width*a.scale*a.width*o.width;
  const base=mix(s.baseWidth,1,smooth(v/0.25));
  const shape=o.blade ?? (o.scallop ? Math.sin(v*Math.PI*0.5)**0.65*(1-0.16*smooth((v-0.65)/0.35)) : outline(s.petalProfile,v));
  const edgeVariation=o.scallop?1+0.018*Math.sin(v*5+signed*3):ruffle(s.petalProfile,v,signed);
  // Each cupped peony petal occupies one angular slot. Unbounded rectangular
  // sheets wrapped around the small inner radius folded across their neighbors.
  const slotWidth=o.scallop?Math.min(width,Math.max(0.03,a.radius+r*length)*2*Math.PI/a.count*1.08)*(1+0.5*Math.sin(v*Math.PI))*(1+Math.sin(a.id*13.17+s.variationSeed)*s.petalRandomness):width;
  const x=signed*slotWidth*0.5*shape*base*edgeVariation;
  const cup=signed*signed*slotWidth*s.petalCup*(o.cup??0.4)*Math.sin(v*Math.PI*(o.scallop?0.5:1));
  let radius=a.radius+r*length-cup*Math.cos(theta);
  if(o.scallop) radius+=signed*0.035*Math.sin(v*Math.PI*0.5);
  const wrap=o.wrap??0,angle=Math.max(-1.45,Math.min(1.45,x/Math.max(0.12,Math.abs(radius))));
  const ox=mix(x,Math.sin(angle)*Math.abs(radius),wrap);
  radius=mix(radius,Math.cos(angle)*radius,wrap);
  const rim=o.scallop ? smooth((v-0.55)/0.45)*(0.18*signed*signed+0.018*(1+Math.cos(signed*Math.PI*4))) : 0;
  const oy=a.height+h*length+cup*Math.sin(theta)+Math.abs(signed)**3*Math.sin(v*18+a.id)*v**4*(o.ruffle??0)-rim*length*Math.cos(theta);
  radius-=rim*length*Math.sin(theta);
  const delay=(o.delay??0.25)*(1-a.t),bloom=smooth((p-delay)/(1-delay));
  const budR=mix(a.radius,0.035,v)+Math.sin(v*Math.PI)*s.length*mix(0.24,0.38,a.t);
  const budAngle=Math.max(-1.4,Math.min(1.4,x/Math.max(0.08,budR)));
  const lx=mix(Math.sin(budAngle)*budR,ox,bloom);
  const ly=mix(a.height*(1-v)+v*s.length*1.02,oy,bloom);
  const lz=mix(Math.cos(budAngle)*budR,radius,bloom);
  const azimuth=a.angle+(o.scallop?Math.sin(a.id*3.71+s.variationSeed)*0.065*v:0);
  return [lx*Math.cos(azimuth)+lz*Math.sin(azimuth),ly,lz*Math.cos(azimuth)-lx*Math.sin(azimuth)];
}

// Species defaults are constant per name. The peony evaluator runs millions of
// times while preparing poses, so it reads one shared copy instead of rebuilding it.
const baseShapes=new Map<string,ReturnType<typeof shapeFor>>();
function baseShape(name:string) {
  let shape=baseShapes.get(name);
  if(!shape) { shape=shapeFor(name); baseShapes.set(name,shape); }
  return shape;
}

// Nested spheres tangent at a common bottom pivot. Changing shell radius scales
// the complete petal from that pivot, rather than translating equal-size sheets.
// Within each shell, angular slots stay disjoint; alternating shells fill gaps.
const peony:SurfaceDefinition={layout:radialLayout,evaluate:(s,a,u,v,p)=>{
  const q=u*2-1,base=baseShape(s.name),bloom=smooth(p);
  const layer=a.ring/15;
  const radialGrowth=Math.expm1(layer*1.1)/Math.expm1(1.1);
  const shell=s.length*(0.37+0.37*radialGrowth+Math.sin(a.id*9.17+s.variationSeed)*s.petalRandomness*0.065);
  const sizeControl=mix(s.indexScaleMin/0.42,s.indexScaleMax,layer);
  const radius=shell*sizeControl;
  const tip=mix(Math.PI,2.29,bloom);
  // Round off the corners of each spherical sector into a broad petal rim.
  const rim=(0.19*(1-Math.sqrt(Math.max(0,1-q*q)))+0.024*(1+Math.cos(q*Math.PI*4))
    +0.012*(1+Math.sin(q*23)))*v**4;
  const along=v-rim;
  const c0=mix(s.curveBase-base.curveBase,s.outerBase-base.outerBase,layer);
  const c1=mix(s.curveShoulder-base.curveShoulder,s.outerShoulder-base.outerShoulder,layer);
  const c2=mix(s.curveBend-base.curveBend,s.outerBend-base.outerBend,layer);
  const c3=mix(s.curveTip-base.curveTip,s.outerTip-base.outerTip,layer);
  const iv=1-v;
  const curveVal=iv*iv*iv*c0+3*iv*iv*v*c1+3*iv*v*v*c2+v*v*v*c3;
  const phi=Math.max(0,tip*along+curveVal*v*0.2);
  const halfSlot=Math.PI/a.count*Math.min(0.98,0.95*s.width/1.3);
  const spread=smooth(v/0.22)*(1-0.15*v**5);
  const angle=q*halfSlot*spread;
  // Opening is a root-pivot rotation of the SAME spherical petal template.
  // Never replace its outline or stretch its center into a different tip.
  const release=(smooth((layer-0.32)/0.68)*1.07+Math.sin(a.id*4.13+s.variationSeed)*s.petalRandomness*0.42)
    *smooth(p + (layer-0.5)*p*(1-p)*0.9);
  const sr=radius*Math.sin(phi),sy=radius*(1-Math.cos(phi));
  const x=sr*Math.sin(angle),z=sr*Math.cos(angle);
  const r=z*Math.cos(release)+sy*Math.sin(release);
  const height=sy*Math.cos(release)-z*Math.sin(release);
  const lean=Math.sin(a.id*8.19+s.variationSeed)*s.petalRandomness*0.45*bloom;
  const px=x*Math.cos(lean)-height*Math.sin(lean),py=height*Math.cos(lean)+x*Math.sin(lean);
  const il=1-layer;
  const heightEdit=(il*il*il*(s.heightCenter-base.heightCenter)+3*il*il*layer*(s.heightShoulder-base.heightShoulder)+3*il*layer*layer*(s.heightRim-base.heightRim)+layer*layer*layer*(s.heightEdge-base.heightEdge))*smooth(v/0.25);
  const cosA=Math.cos(a.angle), sinA=Math.sin(a.angle);
  return [px*cosA+r*sinA,py+heightEdit,r*cosA-px*sinA];
}};
// Alternate the two whorls by half a slot. Wide poppy petals fold into
// opposing pairs, while the composites spread out around the pollen disk.
function meadowLayout(s: FlowerSettings) {
  const rows = radialLayout(s);
  const count = rows.length;
  const inner = s.name === "GardenCosmos" ? count : Math.ceil(count / 2);
  for (const a of rows) {
    const outer = a.id >= inner;
    a.ring = Number(outer);
    a.count = outer ? count - inner : inner;
    a.t = inner === count ? 0.5 : a.ring;
    const slot = outer ? a.id - inner + 0.5 : a.id;
    a.angle = 0.32 + slot * Math.PI * 2 / a.count + Math.sin(a.id * 5.7 + s.variationSeed) * s.angularJitter;
    a.radius = s.phyllotaxisStartRadius + s.radialSpan * a.t;
    const tierOffset = inner === count ? 0 : (outer ? -0.012 : 0.014);
    const shingle = ((a.id % 2) * 2 - 1) * 0.006;
    a.height = s.indexYOffset + cubic(HEIGHT_KEYS.map(k => s[k]), a.t) + tierOffset + shingle;
  }
  return rows;
}

/** Full-length staggered rays with a broad shoulder, tapered tip and
 * shallow longitudinal folds. The two rows clear each other in height. */
const sunflower: SurfaceDefinition = {
  layout: meadowLayout,
  evaluate(s,a,u,v,p,cache) {
    const q = u*2-1, phase = a.id*7.19+s.variationSeed;
    const front = a.ring===0;
    const blade = s.petalProfile==="pointed"
      ? Math.sin(Math.PI*v**1.71)**0.92
      : outline(s.petalProfile,v);
    const point = patch(s,a,u,v,p,{
      blade, width:(front?1:0.95)*(1+0.05*Math.sin(phase*1.7)), length:(front?1.0:0.985)*(1+0.035*Math.cos(phase*1.3)),
      cup:0.32, delay:0,
    },cache);
    const crease = Math.cos(q*9.3+0.38*Math.sin(v*5+phase));
    const bend = v*v*(0.025*Math.sin(phase)+0.014*Math.sin(phase+4*v));
    // Cohesive 3D collar arch emerging cleanly from beneath the disk rim:
    // both rows sweep outward together with tight shingle clearance.
    const pastRim = smooth((v - 0.26) / 0.74);
    const arch = Math.sin(pastRim * Math.PI) * (front ? 0.048 : 0.022) - v * v * (front ? 0.018 : 0.042);
    point[0]+=bend*Math.cos(a.angle);
    point[2]-=bend*Math.sin(a.angle);
    point[1]+=arch + blade*(0.009*crease+0.009*q*Math.sin(phase))+0.038*v**3*Math.cos(phase);
    return point;
  },
};

const meadow: SurfaceDefinition = {
  layout: meadowLayout,
  evaluate(s, a, u, v, p, cache) {
    const poppy = s.name === "FieldPoppy" || s.name === "TigerMallow", cosmos = s.name === "GardenCosmos";
    const daisy = s.name === "OxeyeDaisy";
    const q = u * 2 - 1, phase = a.id * 11.73 + s.variationSeed;
    const pleat = Math.cos(q * (poppy ? 22 : 9.42) + Math.sin(v * 5 + phase) * 0.55);
    const rim = poppy ? 0.21 * q ** 2 + 0.02 * pleat + 0.03 * Math.sin(9*q + phase)
      : cosmos ? 0.14 * q ** 4 + 0.056 * (1 - pleat) : 0;
    const opening = p + p*(1-p)*(0.47*(a.t-0.5) + 0.21*Math.sin(phase) - 0.38*(v-0.5));
    const point = patch(s, a, u, v, opening, {
      width: daisy ? 0.62 : 0.46 + 0.65 * v + 0.54 * (1 - smooth(v / 0.55)),
      length: 1 - rim * v ** 3, wrap: poppy ? 0.48 : 0, cup: poppy ? 0.34 : 0.52,
      delay: 0,
    }, cache);
    // Corrugation across the blade and a slight twist towards the margin.
    const ripple = pleat * (poppy ? 0.036 : 0.009) + q * Math.sin(phase) * (poppy ? 0.16 : 0.05);
    point[1] += opening * v ** 1.6 * (ripple + 0.09 * Math.cos(phase)
      + (poppy ? 0.052 * Math.sin(12*q + phase + 4*v) : 0));
    if (daisy) {
      const sweep = opening * v ** 2 * (0.072 * Math.sin(phase + 4 * v) + 0.04 * Math.sin(phase));
      point[0] += sweep * Math.cos(a.angle);
      point[2] -= sweep * Math.sin(a.angle);
    }
    return point;
  },
};

const chrysanthemum:SurfaceDefinition={layout:radialLayout,evaluate:(s,a,u,v,p,c)=>patch(s,a,u,v,p,{width:0.72,length:mix(0.52,1.12,a.t),curveT:a.t**3,ruffle:0.006,cup:0.7,delay:0.38},c)};
const anemone:SurfaceDefinition={
  layout:meadowLayout,
  evaluate(s,a,u,v,p,cache) {
    const q=2*u-1, phase=a.id*9.71+s.variationSeed;
    const pleat=Math.sin(15*q+2*v+phase);
    const rim=0.17*q*q + 0.022*pleat + 0.025*Math.sin(7*q+phase);
    const point=patch(s,a,u,v,p,{
      width:0.72+0.38*v, length:1-rim*v**3, wrap:0.48, cup:0.31, ruffle:0.023,
    },cache);
    point[1]+=v*v*(0.036*pleat+0.103*q*Math.sin(phase)+0.042*Math.cos(phase));
    return point;
  },
};
const lily:SurfaceDefinition={layout:radialLayout,evaluate:(s,a,u,v,p,c)=>patch(s,a,u,v,p,{
  width:(a.id%2?0.8:1.14)*(1.13-0.24*v*v),length:a.id%2?1.18:1.26,cup:0.32,ruffle:0.04,delay:0.08},c)};
const passion:SurfaceDefinition={layout:radialLayout,evaluate:(s,a,u,v,p,c)=>patch(s,a,u,v,p,{
  width:(a.id%2?0.86:1.04)*(0.83+v*0.49),length:1,cup:0.32,ruffle:0.027,delay:0.04},c)};


/** Rolled rays on a cactus dahlia, or tightly fluted petals on a pompon. */
const rolled: SurfaceDefinition = {
  layout: s => s.name === "SunburstDahlia" ? attachments(s) : radialLayout(s),
  evaluate(s,a,u,v,p,cache) {
    const pompon = s.name === "PomponChrysanthemum";
    const t = pompon ? Math.sqrt(a.t) : a.ring / 8;
    const q = 2*u - 1, phase = a.id*4.13 + s.variationSeed;
    const progress = smooth(p + p*(1-p)*((t-0.5)*s.animationSpread*1.34 + 0.38*(0.52-v)));
    const key = `roll:${a.id}:${v}`;
    let row = cache?.get(key);
    if (!row) {
      const angles = INNER_KEYS.map((k,i) => mix(s[k],s[OUTER_KEYS[i]!],t));
      const [r,h] = samplePetal(angles,v,12);
      const theta = pompon ? t*1.84 : 0.09 + t*1.56;
      const radius = pompon ? Math.sin(theta)*0.89 : 0.045 + t*0.94;
      const height = pompon ? 0.31 + Math.cos(theta)*0.65 : 0.66 - 0.58*t*t;
      const size = pompon ? a.scale*(1.57-0.61*t) : (0.52 + a.scale*0.48);
      const reach = s.length * size * (1 + Math.sin(phase)*s.petalRandomness*(pompon?0.54:0.85));
      const bend = Math.sin(v*Math.PI);
      const radial = a.radius*(1-v) + reach*(radius*v + 0.1*r - bend*(pompon?0.16:0.075)*t);
      const y = a.height*(1-v) + reach*(height*v + h*0.07 + bend*0.12*t)
        + cubic(HEIGHT_KEYS.map(k=>s[k]),t)*0.1*v;
      const budR = a.radius*(1-v) + s.length*(0.14+0.22*t)*Math.sin(Math.PI*v**0.86) + v*0.04*t;
      const budY = a.height*(1-v) + v*s.length*(0.81+0.2*t);
      const blade = pompon ? Math.sin(v*1.78)**1.24*(1-0.38*smooth((v-0.81)/0.19)) : Math.sin(v*Math.PI)**0.58;
      const width = s.width * a.width * blade * (pompon ? 0.46 : 0.24) * (0.5+0.5*t);
      row = [radial,y,budR,budY,width,theta];
      cache?.set(key,row);
    }
    const [r,y,br,by,w,theta]=row;
    const turn = q * (1.14+s.petalCup*0.88);
    const curl = w * (1-Math.cos(turn)) * 0.81;
    const fold = (pompon ? 0.106 : 0.03)*q*q*v**5;
    const sweep = pompon ? 0.017 : 0.09;
    const x = w*Math.sin(turn)*mix(0.26,1,progress) + progress*v*v*sweep*Math.sin(v*4+phase);
    const recurved = curl + (pompon ? 0.085*v**6 : 0);
    const radial = mix(br,r-recurved*Math.cos(theta)-fold*Math.sin(theta),progress);
    const height = mix(by,y+recurved*Math.sin(theta)-fold*Math.cos(theta),progress);
    return [Math.sin(a.angle)*radial+Math.cos(a.angle)*x,height,Math.cos(a.angle)*radial-Math.sin(a.angle)*x];
  },
};

const lotus: SurfaceDefinition = {
  layout(s) {
    const petals = radialLayout(s);
    for (const a of petals) a.angle = (a.id + a.ring*0.48) * 2*Math.PI/a.count;
    return petals;
  },
  evaluate(s,a,u,v,p,cache) {
    const q = u*2-1;
    const point = patch(s,a,u,v,p,{width:1.18-0.54*v**3,length:1-0.065*q*q*v**4,cup:0.52,delay:0.21},cache);
    point[1]+=p*v**3*(0.075*(1-Math.abs(q)) + 0.035*Math.sin(a.id*4.7));
    return point;
  },
};

const starWhorl: SurfaceDefinition = {
  layout: meadowLayout,
  evaluate(s, a, u, v, p, cache) {
    const q = u * 2 - 1, phase = a.id * 8.31 + s.variationSeed;
    const amaryllis = s.name === "AutumnAmaryllis";
    const blade = amaryllis
      ? Math.sin(Math.PI * Math.pow(v, 0.72)) ** 0.62 * (1 - 0.14 * smooth((v - 0.82) / 0.18))
      : Math.sin(Math.PI * Math.pow(v, 0.96)) ** 0.78;
    const point = patch(s, a, u, v, p, {
      blade, width: (a.ring === 0 ? 1.05 : 0.99) * (1 + 0.03 * Math.sin(phase)),
      length: (a.ring === 0 ? 1.0 : 0.97) * (1 + 0.025 * Math.cos(phase * 1.4)),
      cup: amaryllis ? 0.28 : 0.22, ruffle: amaryllis ? 0.014 : 0.024, delay: 0.05,
    }, cache);
    const wave = Math.sin(q * 7 + phase) * 0.022 * v * v;
    const arch = Math.sin(v * Math.PI) * (a.ring === 0 ? 0.075 : 0.036) - v * v * (a.ring === 0 ? 0.025 : 0.055);
    point[1] += wave + arch + (a.ring === 0 ? 0.032 : -0.015) * smooth(v / 0.35);
    return point;
  },
};

export const SURFACES:Record<string,SurfaceDefinition>={
  SacredLotus:lotus,
  FieldPoppy:meadow,TigerMallow:meadow,OxeyeDaisy:meadow,GardenCosmos:meadow,
  Sunflower:sunflower,ObsidianSunflower:sunflower,FrostAster:sunflower,
  CoralGerbera:sunflower,ChampagneDaisy:sunflower,CrimsonGerbera:sunflower,
  MidnightClematis:starWhorl,AutumnAmaryllis:starWhorl,
  CopperRose:{layout:attachments,evaluate:evaluateSurface},
  TwilightRose:{layout:attachments,evaluate:evaluateSurface},
  VelvetDahlia:{layout:attachments,evaluate:evaluateSurface},
  SunburstDahlia:rolled, PomponChrysanthemum:rolled,
  SoftPeony:peony,PlumPeony:peony,EmberLotus:peony,
  GardenChrysanthemum:chrysanthemum,AbyssalDahlia:chrysanthemum,
  BlueAnemone:anemone,VelvetAnemone:anemone,
  StargazerLily:lily,PassionFlower:passion,
};

/** Bind every blade to the receptacle, including through wind and scrubbing. */
export function attachmentSocket(s:FlowerSettings,a:Attachment):Point {
  const radius=0.055+0.1*a.t;
  return [Math.sin(a.angle)*radius,0.025+(1-a.t)*0.025,Math.cos(a.angle)*radius];
}

/** Curved basal claw arc along the receptacle rim so petals attach with real
 * botanical width instead of pinching to a single 0-width point. At u=0.5 this
 * matches attachmentSocket(s, a) identically. */
function basalAttachment(s:FlowerSettings,a:Attachment,u:number):Point {
  const radius=0.055+0.1*a.t;
  const slots=Math.max(3,a.count);
  const maxSpan=Math.min(Math.PI/slots*0.76,0.44);
  const angle=a.angle+(u-0.5)*maxSpan;
  const y=0.025+(1-a.t)*0.025;
  return [Math.sin(angle)*radius,y,Math.cos(angle)*radius];
}

const SECTOR_SPECIES = new Set([
  "Sunflower", "ObsidianSunflower", "FrostAster", "CoralGerbera", "ChampagneDaisy", "CrimsonGerbera",
  "GardenCosmos", "StargazerLily", "PassionFlower", "SacredLotus",
]);

export function hasPetalSectors(name:string) {
  return SECTOR_SPECIES.has(name);
}

/** Each petal grows around a nested spherical shell. Narrow the margins
 * towards both poles, leaving the most room for the outermost whorl. */
export function unfold(s:FlowerSettings,a:Attachment,u:number,v:number,p:number,point:Point):Point {
  if(v===0) return point;
  const dahlia = s.name === "SunburstDahlia" || s.name === "VelvetDahlia";
  const spiral = s.name === "CopperRose" || s.name === "TwilightRose" || s.name === "AbyssalDahlia" || s.name.endsWith("Chrysanthemum");
  const single = s.name === "GardenCosmos" || s.name === "StargazerLily" || s.name === "PassionFlower";
  const layered = s.name === "StargazerLily" || s.name === "GardenCosmos";
  const layer = dahlia ? a.ring / (s.name === "SunburstDahlia" ? 8 : 9)
    : single ? 1 - ((a.id + Number(layered)) % 2)*0.09 : a.t;
  const size = spiral || dahlia ? 0.26 + 0.74 * layer ** 0.74 : 0.78 + 0.22 * layer;
  const radius = s.length * 0.405 * size;
  const slots = spiral ? Math.max(5,Math.sqrt(s.instanceCount)*0.86) : Math.max(2,a.count);
  const q = 2*u-1;
  const theta = v * (Math.PI - 0.065 - 0.18 * (1-layer) - 0.13*q*q);
  const span = layered ? 1.11 : 0.97;
  const basalSpan = Math.min(Math.PI / Math.max(3, a.count) * 0.38, 0.22);
  const angle = a.angle + q * mix(basalSpan, Math.PI / slots * (span-s.petalClearance), smooth(v/0.24));
  const root = 1-smooth(v/0.32);
  const crease = 1-0.045*q*q + 0.014*Math.sin(a.id*7.17+v*4);
  const r = radius*Math.sin(theta)*crease+(0.055+0.1*a.t)*root;
  const h = radius*(1-Math.cos(theta)) + 0.025+(1-a.t)*0.025;
  const delay = s.animationSpread * ((1-layer)**s.animationOrder - 0.38);
  const bias = 0.57*(0.52-v) - delay + 3*s.animationJitter*Math.sin(a.id*7.7+s.variationSeed);
  const phase = p + p*(1-p)*Math.max(-0.96,Math.min(0.96,bias));
  const t = mix(phase, smooth(phase), 1-s.animationDuration*0.45);
  // Lift the tip on the way out, before it falls back into its final curve.
  const arch = s.length * (0.12 + 0.15*layer) * Math.sin(Math.PI*t) * v*v;
  return [mix(Math.sin(angle)*r,point[0],t),mix(h,point[1],t)+arch,mix(Math.cos(angle)*r,point[2],t)];
}

export function usesRoundBud(name:string) {
  return name !== "SoftPeony" && name !== "PlumPeony" && name !== "EmberLotus";
}

export function evaluateSpecimenSurface(s:FlowerSettings,a:Attachment,u:number,v:number,p:number,cache?:Map<string,number[]>):Point {
  const definition=SURFACES[s.name]!;
  if (v === 0) return basalAttachment(s,a,u);
  const slotted = hasPetalSectors(s.name);
  const lily = s.name === "StargazerLily", cosmos = s.name === "GardenCosmos";
  const layered = lily || (cosmos && a.count % 2 === 0);
  const spherical = usesRoundBud(s.name);
  const point=definition.evaluate(s,a,u,v,spherical ? 1 : p,cache);
  if (v < 0.27) {
    const originalRoot=definition.evaluate(s,a,0.5,0,p,cache);
    const root=basalAttachment(s,a,u);
    const weight=1-smooth(v/0.27);
    for(let k=0;k<3;k++) point[k]+=(root[k]!-originalRoot[k]!)*weight;
  }
  if (slotted && a.count >= 3) {
    const sin=Math.sin(a.angle), cos=Math.cos(a.angle);
    const r=Math.max(0.016,point[0]*sin+point[2]*cos);
    const x=(point[0]*cos-point[2]*sin)*(cosmos ? 1.11 : 1);
    // Adjacent blades may overlap in projection, but share a common
    // funnel at the junction with alternating raised and lowered rims.
    const limit=r*Math.tan(Math.PI/a.count)*((layered?1.32:0.985)-s.petalClearance);
    const width=x / (1+(x/limit)**8)**0.125;
    if (layered) {
      const distance=Math.hypot(r,width);
      const d=distance/s.length;
      const bowl=lily ? 0.025+s.length*(0.92*d-0.57*d*d) : 0.035+distance*(0.09+0.19*d);
      const raised=a.id%2===0;
      const level=(raised?1:-1)*(lily?0.056:0.035)*smooth(distance/0.57);
      const margin=smooth((Math.abs(width)/r/Math.tan(Math.PI/a.count)-0.4)/0.55);
      const overlap=smooth(v/0.19)*margin;
      point[1]=mix(point[1],bowl,overlap)+level*smooth(v/0.18);
    }
    point[0]=r*sin+width*cos;
    point[2]=r*cos-width*sin;
  }
  return spherical && p<1 ? unfold(s,a,u,v,p,point) : point;
}
