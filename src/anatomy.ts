import {
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  LatheGeometry,
  Mesh,
  MeshPhysicalNodeMaterial,
  Object3D,
  SphereGeometry,
  Vector2,
} from "three/webgpu";
import { abs, float, mix, positionLocal, sin, smoothstep, uniform, uv, vec3 } from "three/tsl";
import type { Wind } from "./wind";
import { architectureFor } from "./architecture";
import { createPassionAnatomy } from "./passionflower";
import { createFlowerCenter } from "./flowerCenters";
import { createPetalGeometry } from "./petalMesh";
import type { FlowerSettings } from "./settings";

export type FlowerAnatomy = {
  group: Group;
  head: Group;
  update: () => void;
  rebuild: () => void;
  setBloom: (value: number) => void;
  setSway: (time: number, strength: number) => void;
  setWind: (wind: Wind) => void;
  setWireframe: (enabled: boolean) => void;
};

function solid(color: string, roughness = 0.65): MeshPhysicalNodeMaterial {
  return new MeshPhysicalNodeMaterial({ color, roughness, metalness: 0 });
}

function createPeonyStamens(): Group {
  const group = new Group();
  const count = 114;
  const filaments = new InstancedMesh(
    new CylinderGeometry(0.007, 0.009, 0.2, 6),
    solid("#e8b84c", 0.65),
    count,
  );
  const anthers = new InstancedMesh(
    new SphereGeometry(0.021, 10, 7),
    solid("#d99625", 0.58),
    count,
  );
  const dummy = new Object3D();
  for (let index = 0; index < count; index += 1) {
    const angle = index * 2.399963229728653;
    const radius = 0.015 + 0.27 * Math.sqrt((index + 0.5) / count);
    const height = 0.19 + (1 - radius / 0.3) * 0.12 + Math.sin(index * 7.31) * 0.034;
    dummy.position.set(Math.sin(angle) * radius, 0.16 + height * 0.5, Math.cos(angle) * radius);
    dummy.rotation.set(Math.cos(angle) * 0.13, angle, -Math.sin(angle) * 0.13);
    dummy.scale.set(1, height / 0.2, 1);
    dummy.updateMatrix();
    filaments.setMatrixAt(index, dummy.matrix);
    dummy.position.y = 0.16 + height;
    dummy.scale.set(0.8, 1.35, 0.8);
    dummy.updateMatrix();
    anthers.setMatrixAt(index, dummy.matrix);
  }
  filaments.instanceMatrix.needsUpdate = true;
  anthers.instanceMatrix.needsUpdate = true;
  group.add(filaments, anthers);
  return group;
}

export function createAnatomy(settings: FlowerSettings): FlowerAnatomy {
  const group = new Group();
  const head = new Group();
  group.add(head);
  const stemMaterial = solid("#274f3b", 0.82);
  const leafMaterial = solid("#356a48", 0.72);
  leafMaterial.side = DoubleSide;
  const leafUv=uv(),leafAcross=abs(leafUv.x.sub(0.5));
  const midrib=float(1).sub(smoothstep(0.006,0.025,leafAcross));
  const branches=float(1).sub(smoothstep(0.03,0.14,abs(sin(leafUv.y.mul(46).sub(leafAcross.mul(22))))));
  const veins=midrib.mul(0.65).add(branches.mul(0.2));
  leafMaterial.colorNode=mix(uniform(new Color("#244b31")),uniform(new Color("#6b8850")),veins);
  const centerMaterial = solid(settings.materialColorBottom, 0.78);
  const filamentMaterial = solid("#f3d9b0", 0.56);
  const antherMaterial = solid("#b86528", 0.7);

  const bendX = uniform(0), bendZ = uniform(0);
  const stemHeight = positionLocal.y.div(2.7).add(0.5);
  const stalk = solid("#274f3b", 0.82);
  stalk.positionNode = positionLocal.add(vec3(bendX, 0, bendZ).mul(stemHeight.mul(stemHeight)));
  const stem = new Mesh(new CylinderGeometry(0.028, 0.044, 2.76, 12, 24), stalk);
  stem.position.y = -1.35;
  group.add(stem);

  // Smooth high-segment organic receptacle cup pivoted at y=0 (stem top).
  // Swells up to r=0.215 around y=0.05..0.11 so every petal's broad basal claw
  // seats physically into the fleshy green receptacle with zero gap from below.
  const hipProfile = [
    new Vector2(0.028, -0.09),
    new Vector2(0.032, -0.06),
    new Vector2(0.046, -0.035),
    new Vector2(0.078, -0.012),
    new Vector2(0.124, 0.008),
    new Vector2(0.168, 0.026),
    new Vector2(0.200, 0.046),
    new Vector2(0.214, 0.066),
    new Vector2(0.212, 0.084),
    new Vector2(0.194, 0.100),
    new Vector2(0.154, 0.112),
    new Vector2(0.092, 0.118),
    new Vector2(0.001, 0.120),
  ];
  const calyx = new Mesh(new LatheGeometry(hipProfile, 36), stemMaterial);
  head.add(calyx);
  const sepals = new Group();
  const sepalGeometry = createPetalGeometry({...settings, segments: 20, widthSegments: 10, petalProfile: "pointed", length: 0.48, width: 0.24, baseWidth: 0.78, tipWidth: 0.12, bloomRootRoundness: 0.2});
  for (let i = 0; i < 5; i++) {
    const angle = i * Math.PI * 2 / 5;
    const sepal = new Mesh(sepalGeometry, leafMaterial);
    // Seat sepals along the outer calyx shoulder so they cup the petal bases cleanly.
    sepal.position.set(Math.sin(angle) * 0.145, 0.048, Math.cos(angle) * 0.145);
    sepal.rotation.set(1.62, angle, 0, "YXZ");
    sepals.add(sepal);
  }
  head.add(sepals);

  const leafSettings: FlowerSettings = {
    ...settings,
    segments: 20,
    widthSegments: 10,
    length: 0.92,
    width: 0.38,
    petalProfile: "pointed",
    baseWidth: 0.08,
    tipWidth: 0.12,
    bloomRootRoundness: 0.16,
    rootLength: 0.24,
  };
  let leafGeometry = createPetalGeometry(leafSettings);
  const leftLeaf = new Mesh(leafGeometry, leafMaterial);
  leftLeaf.position.set(-0.015, -1.45, 0);
  leftLeaf.rotation.set(-0.35, -0.35, 1.06);
  const rightLeaf = new Mesh(leafGeometry, leafMaterial);
  rightLeaf.position.set(0.015, -0.94, 0.01);
  rightLeaf.rotation.set(0.42, 2.7, -1.12);
  rightLeaf.scale.setScalar(0.82);
  group.add(leftLeaf, rightLeaf);

  const center = new Mesh(new SphereGeometry(0.2, 24, 14), centerMaterial);
  center.scale.set(1, 0.46, 1);
  center.position.y = 0.075;
  head.add(center);
  const flowerCenter = createFlowerCenter(settings.name);
  if (flowerCenter) head.add(flowerCenter);

  const initialKind = architectureFor(settings.name).kind;
  let stamens: Group | null = null;
  if (initialKind === "lily") {
    stamens = new Group();
    const filGeo = new CylinderGeometry(0.011, 0.014, 0.54, 8);
    const antGeo = new SphereGeometry(0.055, 12, 8);
    for (let index = 0; index < 6; index += 1) {
      const angle = index * Math.PI / 3 + 0.25;
      const filament = new Mesh(filGeo, filamentMaterial);
      filament.position.set(Math.sin(angle) * 0.11, 0.31, Math.cos(angle) * 0.11);
      filament.rotation.set(Math.cos(angle) * 0.2, 0, -Math.sin(angle) * 0.2);
      const anther = new Mesh(antGeo, antherMaterial);
      anther.scale.set(0.65, 1.45, 0.65);
      anther.position.set(Math.sin(angle) * 0.16, 0.59, Math.cos(angle) * 0.16);
      anther.rotation.y = angle;
      stamens.add(filament, anther);
    }
    head.add(stamens);
  }

  const peonyStamens = (initialKind === "peony" || initialKind === "lotus") ? createPeonyStamens() : null;
  if (peonyStamens) head.add(peonyStamens);
  const passion = initialKind === "passion" ? createPassionAnatomy() : null;
  if (passion) head.add(passion.group);

  const update = (): void => {
    const architecture = architectureFor(settings.name);
    centerMaterial.color.set(settings.materialColorBottom);
    center.visible = !flowerCenter && architecture.centerScale > 0 && architecture.kind !== "passion";
    center.position.y = 0.075;
    center.scale.set(architecture.centerScale, architecture.centerScale * 0.46, architecture.centerScale);
    if (stamens) stamens.visible = architecture.kind === "lily";
    if (peonyStamens) peonyStamens.visible = architecture.kind === "peony" || architecture.kind === "lotus";
    if (passion) passion.group.visible = architecture.kind === "passion";
  };

  const rebuild = (): void => {
    const previousLeaf = leafGeometry;
    leafGeometry = createPetalGeometry(leafSettings);
    leftLeaf.geometry = leafGeometry;
    rightLeaf.geometry = leafGeometry;
    previousLeaf.dispose();
  };

  const setBloom = (value: number): void => {
    passion?.setBloom(value);
    const open = Math.max(0, Math.min(1, value));
    flowerCenter?.scale.setScalar(0.23 + 0.77 * open);
    stamens?.scale.setScalar(0.15 + open * 0.85);
    peonyStamens?.scale.setScalar(0.1 + open * 0.9);
  };
  const setSway = (time: number, strength: number): void => {
    passion?.setSway(time, strength);
  };
  const setWind = ({ x, z, twist, flutter, time }: Wind): void => {
    bendX.value = x;
    bendZ.value = z;
    head.position.set(x, 0, z);
    head.rotation.set(z * 0.86, twist, -x * 0.86);
    // Attach each leaf to the same quadratic used in the stem shader.
    const lower = (1 - 1.45 / 2.7) ** 2, upper = (1 - 0.94 / 2.7) ** 2;
    leftLeaf.position.set(-0.015 + x * lower, -1.45, z * lower);
    rightLeaf.position.set(0.015 + x * upper, -0.94, 0.01 + z * upper);
    leftLeaf.rotation.z = 1.06 - x * 0.36 + flutter * 0.09 * Math.sin(time * 4.7);
    rightLeaf.rotation.z = -1.12 - x * 0.48 + flutter * 0.08 * Math.sin(time * 5.1 + 1);
    setSway(time, flutter);
  };
  const setWireframe = (enabled: boolean): void => {
    group.traverse((object) => {
      if (object instanceof Mesh) {
        const material = object.material as MeshPhysicalNodeMaterial;
        material.wireframe = enabled;
      }
    });
    passion?.setWireframe(enabled);
  };

  update();
  return { group, head, update, rebuild, setBloom, setSway, setWind, setWireframe };
}
