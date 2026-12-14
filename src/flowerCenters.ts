import { Color, CylinderGeometry, Group, InstancedMesh, Mesh, MeshPhysicalNodeMaterial, Object3D, SphereGeometry, TorusGeometry } from "three/webgpu";

const goldenAngle = Math.PI * (3 - Math.sqrt(5));
const matte = (color: string) => new MeshPhysicalNodeMaterial({color, roughness: 0.85});

/** The center is one continuous spiral. The younger buds towards the
 * middle are still closed, while those at the rim open into tiny cups. */
function sunflowerDisk() {
  const group=new Group();
  const radius=0.748, count=1680, closed=690;
  const base=new Mesh(new SphereGeometry(radius,64,20),matte("#301711"));
  base.position.y=0.105;
  base.scale.y=0.285;
  const florets=new InstancedMesh(new SphereGeometry(1,7,5),matte("#ffffff"),count);
  const tips=new InstancedMesh(new CylinderGeometry(0.004,0.011,0.014,5),matte("#ffffff"),closed);
  const cups=new InstancedMesh(new TorusGeometry(0.011,0.0037,4,7),matte("#ffffff"),count-closed);
  const pollen=new InstancedMesh(new SphereGeometry(1,5,4),matte("#ffffff"),count-closed);
  const bud=new Color("#69572a"), husk=new Color("#261213");
  const rim=new Color("#573127"), dust=new Color("#ffd667");
  const ochre=new Color("#ae7751");
  // Independent, repeatable imperfections avoid beats against the golden
  // angle. Keep the center precise and increase variation towards the rim.
  let state=7319;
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
    color.set("#69572a").lerp(husk,Math.min(1,t*2.7)).lerp(rim,random()*t**3);
    florets.setColorAt(i,color);
    const reach=distance+length*Math.sin(tilt);
    const height=h+length*Math.cos(tilt);
    part.position.set(x*reach,height,z*reach);
    if (i<closed) {
      part.scale.set(1,0.9+random()*0.2,1);
      part.updateMatrix();
      tips.setMatrixAt(i,part.matrix);
      color.set("#a59c3b").lerp(bud,Math.min(1,t*2.6)).lerp(husk,t*0.84);
      tips.setColorAt(i,color);
    } else {
      const index=i-closed;
      const opening=0.72+random()*0.48;
      part.rotation.set(tilt-Math.PI/2,angle,random()*Math.PI,"YXZ");
      part.scale.set(opening,opening*(0.82+0.26*random()),1);
      part.updateMatrix();
      cups.setMatrixAt(index,part.matrix);
      color.set("#563027").lerp(ochre,random()**2);
      cups.setColorAt(index,color);
      const size=0.002+0.005*random();
      part.position.set(x*reach+0.009*Math.sin(i),height+0.006,z*reach+0.009*Math.cos(i));
      part.scale.set(size,size,size*1.5);
      part.updateMatrix();
      pollen.setMatrixAt(index,part.matrix);
      color.set("#996945").lerp(dust,random()**3);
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

function anemoneCenter() {
  const center=new Group();
  const core=new Mesh(new SphereGeometry(0.235,32,16),matte("#170f2c"));
  core.scale.y=0.69;
  core.position.y=0.192;
  const filaments=new InstancedMesh(new CylinderGeometry(0.004,0.009,1,5),matte("#302044"),128);
  const anthers=new InstancedMesh(new SphereGeometry(1,7,5),matte("#291644"),filaments.count);
  const pollen=new InstancedMesh(new SphereGeometry(1,6,4),matte("#675282"),320);
  const part=new Object3D();
  for(let i=0;i<pollen.count;i++) {
    const t=Math.sqrt((i+0.5)/pollen.count), angle=i*goldenAngle;
    const x=Math.sin(angle),z=Math.cos(angle);
    const h=0.16*Math.sqrt(1-t*t);
    part.rotation.set(t*1.26,angle,0,"YXZ");
    part.position.set(x*t*0.232,0.195+h,z*t*0.232);
    part.scale.set(0.011,0.021+0.007*Math.sin(i*71),0.011);
    part.updateMatrix();
    pollen.setMatrixAt(i,part.matrix);
    if(i>=filaments.count) continue;
    const tilt=0.38+i*0.005, length=0.24+0.052*Math.sin(i*17.8);
    const r=Math.sin(tilt)*length, y=Math.cos(tilt)*length;
    part.rotation.set(tilt,angle,0,"YXZ");
    part.position.set(x*(0.17+r/2),0.166+y/2,z*(0.17+r/2));
    part.scale.set(1,length,1);
    part.updateMatrix();
    filaments.setMatrixAt(i,part.matrix);
    part.position.set(x*(0.17+r),0.166+y,z*(0.17+r));
    part.scale.set(0.014,0.032,0.019);
    part.updateMatrix();
    anthers.setMatrixAt(i,part.matrix);
  }
  center.add(core,pollen,filaments,anthers);
  return center;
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

export function createFlowerCenter(name: string) {
  switch (name) {
    case "BlueAnemone": return anemoneCenter();
    case "FieldPoppy": return poppyCenter();
    case "SacredLotus": return lotusCenter();
    case "Sunflower": return sunflowerDisk();
    case "OxeyeDaisy": return florets(0.36, 398);
    case "GardenCosmos": return florets(0.235, 128);
  }
}
