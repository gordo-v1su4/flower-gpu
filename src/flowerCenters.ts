import { Color, CylinderGeometry, Group, InstancedMesh, Mesh, MeshPhysicalNodeMaterial, Object3D, SphereGeometry, TorusGeometry } from "three/webgpu";

const goldenAngle = Math.PI * (3 - Math.sqrt(5));
const matte = (color: string) => new MeshPhysicalNodeMaterial({color, roughness: 0.85});

type DiskOptions = {
  radius: number;
  count: number;
  closed: number;
  baseHex: string;
  centerHex: string;
  huskHex: string;
  rimHex: string;
  tipHex: string;
  cupBaseHex: string;
  ochreHex: string;
  pollenBaseHex: string;
  dustHex: string;
  seed?: number;
};

/** The center is one continuous spiral. The younger buds towards the
 * middle are still closed, while those at the rim open into tiny cups. */
function sunflowerDisk(opts: DiskOptions = {
  radius: 0.748, count: 1680, closed: 690,
  baseHex: "#301711", centerHex: "#69572a", huskHex: "#261213",
  rimHex: "#573127", tipHex: "#a59c3b", cupBaseHex: "#563027",
  ochreHex: "#ae7751", pollenBaseHex: "#996945", dustHex: "#ffd667",
}) {
  const group=new Group();
  const { radius, count, closed } = opts;
  const base=new Mesh(new SphereGeometry(radius,36,16),matte(opts.baseHex));
  base.position.y=0.105;
  base.scale.y=0.285;
  const florets=new InstancedMesh(new SphereGeometry(1,7,5),matte("#ffffff"),count);
  const tips=new InstancedMesh(new CylinderGeometry(0.004,0.011,0.014,5),matte("#ffffff"),closed);
  const cups=new InstancedMesh(new TorusGeometry(0.011,0.0037,4,7),matte("#ffffff"),count-closed);
  const pollen=new InstancedMesh(new SphereGeometry(1,5,4),matte("#ffffff"),count-closed);
  const bud=new Color(opts.centerHex), husk=new Color(opts.huskHex);
  const rim=new Color(opts.rimHex), dust=new Color(opts.dustHex);
  const ochre=new Color(opts.ochreHex);
  // Independent, repeatable imperfections avoid beats against the golden
  // angle. Keep the center precise and increase variation towards the rim.
  let state=opts.seed ?? 7319;
  const random=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296);
  const color=new Color(), part=new Object3D();
  for(let i=0;i<count;i++) {
    const t=Math.sqrt((i+0.5)/count);
    const fringe=Math.max(0,Math.min(1,(t-0.49)/0.23));
    const angle=i*goldenAngle+fringe*(random()-0.5)*0.026;
    const distance=radius*t+fringe*(random()-0.5)*0.016;
    const x=Math.sin(angle), z=Math.cos(angle);
    const tilt=t**3*0.74+fringe*(random()-0.5)*0.36;
    const h=0.105+radius*0.285*Math.sqrt(1-t*t);
    const length=0.022+t**5*0.019+(random()-0.5)*(0.004+0.015*fringe);
    const spread=0.011+Math.min(1,t*3)*0.005+fringe*(random()-0.5)*0.005;
    part.rotation.set(tilt,angle,0,"YXZ");
    part.position.set(x*distance,h,z*distance);
    part.scale.set(spread,length,spread);
    part.updateMatrix();
    florets.setMatrixAt(i,part.matrix);
    color.set(opts.centerHex).lerp(husk,Math.min(1,t*2.7)).lerp(rim,random()*t**3);
    florets.setColorAt(i,color);
    const reach=distance+length*Math.sin(tilt);
    const height=h+length*Math.cos(tilt);
    part.position.set(x*reach,height,z*reach);
    if (i<closed) {
      part.scale.set(1,0.9+random()*0.2,1);
      part.updateMatrix();
      tips.setMatrixAt(i,part.matrix);
      color.set(opts.tipHex).lerp(bud,Math.min(1,t*2.6)).lerp(husk,t*0.84);
      tips.setColorAt(i,color);
    } else {
      const index=i-closed;
      const opening=0.72+random()*0.48;
      part.rotation.set(tilt-Math.PI/2,angle,random()*Math.PI,"YXZ");
      part.scale.set(opening,opening*(0.82+0.26*random()),1);
      part.updateMatrix();
      cups.setMatrixAt(index,part.matrix);
      color.set(opts.cupBaseHex).lerp(ochre,random()**2);
      cups.setColorAt(index,color);
      const size=0.002+0.005*random();
      part.position.set(x*reach+0.009*Math.sin(i),height+0.006,z*reach+0.009*Math.cos(i));
      part.scale.set(size,size,size*1.5);
      part.updateMatrix();
      pollen.setMatrixAt(index,part.matrix);
      color.set(opts.pollenBaseHex).lerp(dust,random()**3);
      pollen.setColorAt(index,color);
    }
  }
  group.add(base,florets,tips,cups,pollen);
  return group;
}

function florets(radius: number, count: number) {
  const group = new Group();
  const height = radius * 0.39;
  const disk = new Mesh(new SphereGeometry(radius, 48, 20), matte("#c36900"));
  disk.scale.y = height / radius;
  disk.position.y = 0.084;
  const seeds = new InstancedMesh(new SphereGeometry(1, 7, 5), matte("#ffffff"), count);
  const tips = new InstancedMesh(new CylinderGeometry(0.56, 1, 1, 6), matte("#ffffff"), count);
  const part = new Object3D();
  const size = radius / Math.sqrt(count);
  const palette = ["#d17b00", "#eda002", "#ffbd07", "#ffcf26", "#ffde54"].map(hex => new Color(hex));
  for (let i = 0; i < count; i++) {
    const t = Math.sqrt((i + 0.5) / count), theta = i * goldenAngle;
    const x = Math.sin(theta), z = Math.cos(theta);
    const jitter = Math.sin(i * 32.1);
    const y = 0.084 + height * Math.sqrt(1 - t*t);
    const length = size * (1.2 + 0.24 * jitter + t ** 6);
    const index = Math.min(4, Math.floor(4.9 * t ** 3 + 0.45 * (1 + jitter)));
    part.rotation.set(t ** 3 * 0.92, theta, 0, "YXZ");
    part.scale.set(size * 0.94, length, size * 0.94);
    part.position.set(x * radius * t, y, z * radius * t);
    part.updateMatrix();
    seeds.setMatrixAt(i, part.matrix);
    seeds.setColorAt(i, palette[index]!);
    part.scale.set(size * 0.54, size * 0.82, size * 0.54);
    const reach = radius * t + Math.sin(part.rotation.x) * length;
    part.position.set(x * reach, y + length * Math.cos(part.rotation.x), z * reach);
    part.updateMatrix();
    tips.setMatrixAt(i, part.matrix);
    tips.setColorAt(i, palette[Math.min(4, index + (i % 3 === 0 ? 1 : 0))]!);
  }
  group.add(disk, seeds, tips);
  return group;
}

function anemoneCenter(opts = {
  coreHex: "#170f2c",
  filamentHex: "#302044",
  antherHex: "#291644",
  pollenHex: "#675282",
  scale: 1,
}) {
  const center=new Group();
  const s = opts.scale;
  const core=new Mesh(new SphereGeometry(0.235*s,28,14),matte(opts.coreHex));
  core.scale.y=0.69;
  core.position.y=0.192*s;
  const filaments=new InstancedMesh(new CylinderGeometry(0.004*s,0.009*s,1,5),matte(opts.filamentHex),128);
  const anthers=new InstancedMesh(new SphereGeometry(1,7,5),matte(opts.antherHex),filaments.count);
  const pollen=new InstancedMesh(new SphereGeometry(1,6,4),matte(opts.pollenHex),320);
  const part=new Object3D();
  for(let i=0;i<pollen.count;i++) {
    const t=Math.sqrt((i+0.5)/pollen.count), angle=i*goldenAngle;
    const x=Math.sin(angle),z=Math.cos(angle);
    const h=0.16*s*Math.sqrt(1-t*t);
    part.rotation.set(t*1.26,angle,0,"YXZ");
    part.position.set(x*t*0.232*s,0.195*s+h,z*t*0.232*s);
    part.scale.set(0.011*s,(0.021+0.007*Math.sin(i*71))*s,0.011*s);
    part.updateMatrix();
    pollen.setMatrixAt(i,part.matrix);
    if(i>=filaments.count) continue;
    const tilt=0.38+i*0.005, length=(0.24+0.052*Math.sin(i*17.8))*s;
    const r=Math.sin(tilt)*length, y=Math.cos(tilt)*length;
    part.rotation.set(tilt,angle,0,"YXZ");
    part.position.set(x*(0.17*s+r/2),0.166*s+y/2,z*(0.17*s+r/2));
    part.scale.set(1,length,1);
    part.updateMatrix();
    filaments.setMatrixAt(i,part.matrix);
    part.position.set(x*(0.17*s+r),0.166*s+y,z*(0.17*s+r));
    part.scale.set(0.014*s,0.032*s,0.019*s);
    part.updateMatrix();
    anthers.setMatrixAt(i,part.matrix);
  }
  center.add(core,pollen,filaments,anthers);
  return center;
}

function clematisCenter() {
  const group = new Group();
  const boss = new Mesh(new SphereGeometry(0.16, 24, 14), matte("#5c362c"));
  boss.scale.y = 0.62;
  boss.position.y = 0.14;
  const rays = new InstancedMesh(new CylinderGeometry(0.004, 0.014, 1, 5), matte("#6d3a46"), 72);
  const tips = new InstancedMesh(new SphereGeometry(1, 6, 4), matte("#c89e64"), 72);
  const part = new Object3D();
  for (let i = 0; i < 72; i++) {
    const t = (i % 3) / 2;
    const angle = i * goldenAngle;
    const tilt = 0.68 + t * 0.56;
    const length = 0.28 + t * 0.22 + Math.sin(i * 13.7) * 0.04;
    const x = Math.sin(angle), z = Math.cos(angle);
    const dr = Math.sin(tilt) * length, dy = Math.cos(tilt) * length;
    part.rotation.set(tilt, angle, 0, "YXZ");
    part.position.set(x * (0.11 + dr * 0.5), 0.12 + dy * 0.5, z * (0.11 + dr * 0.5));
    part.scale.set(1, length, 1);
    part.updateMatrix();
    rays.setMatrixAt(i, part.matrix);
    part.position.set(x * (0.11 + dr), 0.12 + dy, z * (0.11 + dr));
    part.scale.set(0.012, 0.024, 0.012);
    part.updateMatrix();
    tips.setMatrixAt(i, part.matrix);
  }
  group.add(boss, rays, tips);
  return group;
}

function amaryllisCenter() {
  const group = new Group();
  const throat = new Mesh(new SphereGeometry(0.12, 20, 12), matte("#38100a"));
  throat.scale.y = 0.55;
  throat.position.y = 0.11;
  const filaments = new InstancedMesh(new CylinderGeometry(0.006, 0.01, 1, 6), matte("#9e4420"), 6);
  const anthers = new InstancedMesh(new SphereGeometry(1, 8, 6), matte("#dfb256"), 6);
  const part = new Object3D();
  for (let i = 0; i < 6; i++) {
    const angle = i * Math.PI / 3 + 0.35;
    const tilt = 0.42 + (i % 2) * 0.12;
    const length = 0.34;
    const x = Math.sin(angle), z = Math.cos(angle);
    const dr = Math.sin(tilt) * length, dy = Math.cos(tilt) * length;
    part.rotation.set(tilt, angle, 0, "YXZ");
    part.position.set(x * (0.04 + dr * 0.5), 0.1 + dy * 0.5, z * (0.04 + dr * 0.5));
    part.scale.set(1, length, 1);
    part.updateMatrix();
    filaments.setMatrixAt(i, part.matrix);
    part.position.set(x * (0.04 + dr), 0.1 + dy, z * (0.04 + dr));
    part.scale.set(0.018, 0.036, 0.016);
    part.updateMatrix();
    anthers.setMatrixAt(i, part.matrix);
  }
  group.add(throat, filaments, anthers);
  return group;
}

function poppyCenter() {
  const group = new Group();
  const capsule = new Mesh(new SphereGeometry(0.15, 32, 20), matte("#82944e"));
  capsule.position.y = 0.19;
  const ribs = new InstancedMesh(new SphereGeometry(1, 8, 6), matte("#465022"), 12);
  const part = new Object3D();
  for (let i = 0; i < 12; i++) {
    const angle = i * Math.PI / 6;
    part.rotation.set(0.32, angle, 0, "YXZ");
    part.position.set(0.07 * Math.sin(angle), 0.332, 0.07 * Math.cos(angle));
    part.scale.set(0.012, 0.012, 0.078);
    part.updateMatrix();
    ribs.setMatrixAt(i, part.matrix);
  }
  const filaments = new InstancedMesh(new CylinderGeometry(0.005, 0.008, 1, 6), matte("#321023"), 106);
  const pollen = new InstancedMesh(new SphereGeometry(1, 8, 6), matte("#201629"), 106);
  for (let i = 0; i < filaments.count; i++) {
    const angle = i * goldenAngle, length = 0.25 + Math.sin(i*53) * 0.036;
    const tilt = 0.32 + i * 0.006;
    const dr = Math.sin(tilt) * length, dy = Math.cos(tilt) * length;
    const x = Math.sin(angle), z = Math.cos(angle);
    part.rotation.set(tilt, angle, 0, "YXZ");
    part.position.set(x*(0.1+dr/2), 0.06+dy/2, z*(0.1+dr/2));
    part.scale.set(1, length, 1);
    part.updateMatrix();
    filaments.setMatrixAt(i, part.matrix);
    part.position.set(x*(0.1+dr), 0.06+dy, z*(0.1+dr));
    part.scale.set(0.015, 0.035, 0.018);
    part.updateMatrix();
    pollen.setMatrixAt(i, part.matrix);
  }
  group.add(capsule, ribs, filaments, pollen);
  return group;
}

function lotusCenter() {
  const group = new Group();
  const seedHead = new Mesh(new CylinderGeometry(0.195, 0.089, 0.32, 48), matte("#e5a520"));
  seedHead.position.y = 0.247;
  const seeds = new InstancedMesh(new SphereGeometry(0.024, 12, 8), matte("#838631"), 19);
  const part = new Object3D();
  part.scale.y = 0.53;
  for (let i=0; i<seeds.count; i++) {
    const r = 0.16 * Math.sqrt(i/18), angle = i * goldenAngle;
    part.position.set(r*Math.sin(angle), 0.408, r*Math.cos(angle));
    part.updateMatrix();
    seeds.setMatrixAt(i, part.matrix);
  }
  group.add(seedHead, seeds);
  return group;
}

function mallowCenter() {
  const group = new Group();
  const cushion = new Mesh(new SphereGeometry(0.175, 24, 14), matte("#261214"));
  cushion.scale.y = 0.44;
  cushion.position.y = 0.095;
  const column = new Mesh(new CylinderGeometry(0.022, 0.036, 0.22, 10), matte("#5c281c"));
  column.position.y = 0.19;
  const filaments = new InstancedMesh(new CylinderGeometry(0.004, 0.007, 1, 5), matte("#7c3d22"), 42);
  const anthers = new InstancedMesh(new SphereGeometry(1, 6, 4), matte("#e2a854"), 42);
  const part = new Object3D();
  for (let i = 0; i < 42; i++) {
    const t = (i + 0.5) / 42;
    const angle = i * goldenAngle;
    const tilt = 0.48 + t * 0.72;
    const length = 0.14 + (1 - t) * 0.09 + Math.sin(i * 11.3) * 0.02;
    const x = Math.sin(angle), z = Math.cos(angle);
    const baseR = 0.03 + t * 0.06;
    const baseY = 0.14 + (1 - t) * 0.12;
    const dr = Math.sin(tilt) * length, dy = Math.cos(tilt) * length;
    part.rotation.set(tilt, angle, 0, "YXZ");
    part.position.set(x * (baseR + dr * 0.5), baseY + dy * 0.5, z * (baseR + dr * 0.5));
    part.scale.set(1, length, 1);
    part.updateMatrix();
    filaments.setMatrixAt(i, part.matrix);
    part.position.set(x * (baseR + dr), baseY + dy, z * (baseR + dr));
    part.scale.set(0.013, 0.022, 0.013);
    part.updateMatrix();
    anthers.setMatrixAt(i, part.matrix);
  }
  group.add(cushion, column, filaments, anthers);
  return group;
}

export function createFlowerCenter(name: string) {
  switch (name) {
    case "BlueAnemone": return anemoneCenter();
    case "VelvetAnemone": return anemoneCenter({
      coreHex: "#2d1417", filamentHex: "#6e2c22", antherHex: "#c98034", pollenHex: "#8c4a2e", scale: 1.15,
    });
    case "MidnightClematis": return clematisCenter();
    case "AutumnAmaryllis": return amaryllisCenter();
    case "TigerMallow": return mallowCenter();
    case "FieldPoppy": return poppyCenter();
    case "SacredLotus": return lotusCenter();
    case "Sunflower": return sunflowerDisk();
    case "ObsidianSunflower": return sunflowerDisk({
      radius: 0.72, count: 1380, closed: 640,
      baseHex: "#0a090d", centerHex: "#252940", huskHex: "#0d0c12",
      rimHex: "#2a1e18", tipHex: "#3a4060", cupBaseHex: "#141114",
      ochreHex: "#4d3624", pollenBaseHex: "#5c4a38", dustHex: "#e6d8b4", seed: 4109,
    });
    case "FrostAster": return sunflowerDisk({
      radius: 0.58, count: 1080, closed: 520,
      baseHex: "#0c131b", centerHex: "#243442", huskHex: "#101822",
      rimHex: "#2b3a4a", tipHex: "#3a4e60", cupBaseHex: "#1b2634",
      ochreHex: "#5a6c7a", pollenBaseHex: "#6e5832", dustHex: "#e8b44c", seed: 5231,
    });
    case "CoralGerbera": return sunflowerDisk({
      radius: 0.64, count: 1220, closed: 540,
      baseHex: "#1c0805", centerHex: "#38120c", huskHex: "#1e0906",
      rimHex: "#4c1c12", tipHex: "#4e1b10", cupBaseHex: "#36120a",
      ochreHex: "#7c301c", pollenBaseHex: "#6e2816", dustHex: "#cf744c", seed: 6197,
    });
    case "ChampagneDaisy": return sunflowerDisk({
      radius: 0.56, count: 1040, closed: 480,
      baseHex: "#211410", centerHex: "#624840", huskHex: "#2e1d18",
      rimHex: "#8c6b5c", tipHex: "#9e7f74", cupBaseHex: "#4a322a",
      ochreHex: "#b89078", pollenBaseHex: "#8a6858", dustHex: "#e4cdc0", seed: 8011,
    });
    case "CrimsonGerbera": return sunflowerDisk({
      radius: 0.44, count: 820, closed: 340,
      baseHex: "#1a040a", centerHex: "#4c0d22", huskHex: "#240610",
      rimHex: "#7c1838", tipHex: "#6a122e", cupBaseHex: "#580e26",
      ochreHex: "#b82852", pollenBaseHex: "#8c1e40", dustHex: "#e85c84", seed: 9127,
    });
    case "OxeyeDaisy": return florets(0.36, 398);
    case "GardenCosmos": return florets(0.235, 128);
  }
}
