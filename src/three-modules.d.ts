declare module "three/webgpu" {
  export class Color {
    constructor(color?: string | number);
    set(color: string | number): this;
    lerp(color: Color, alpha: number): this;
    getHexString(): string;
  }

  export class Vector2 {
    constructor(x?: number, y?: number);
  }

  export class Vector3 {
    constructor(x?: number, y?: number, z?: number);
    x: number;
    y: number;
    z: number;
    set(x: number, y: number, z: number): this;
    setScalar(value: number): this;
    clone(): Vector3;
    copy(value: Vector3): this;
    add(value: Vector3): this;
    sub(value: Vector3): this;
    multiplyScalar(value: number): this;
    length(): number;
    normalize(): this;
  }

  export class Euler {
    constructor(x?: number, y?: number, z?: number, order?: string);
    x: number;
    y: number;
    z: number;
    set(x: number, y: number, z: number, order?: string): this;
  }

  export class Quaternion {
    setFromEuler(euler: Euler): this;
    setFromUnitVectors(from: Vector3, to: Vector3): this;
  }

  export class Matrix4 {
    elements: number[];
    compose(position: Vector3, quaternion: Quaternion, scale: Vector3): this;
  }

  export class BufferGeometry {
    morphTargetsRelative: boolean;
    morphAttributes: { position?: Float32BufferAttribute[]; normal?: Float32BufferAttribute[] };
    getAttribute(name: string): Float32BufferAttribute;
    setAttribute(name: string, attribute: Float32BufferAttribute | InterleavedBufferAttribute): this;
    setIndex(index: number[] | Uint32BufferAttribute): this;
    computeVertexNormals(): void;
    dispose(): void;
  }

  export class CylinderGeometry extends BufferGeometry {
    constructor(radiusTop: number, radiusBottom: number, height: number, radialSegments?: number, heightSegments?: number);
  }

  export class SphereGeometry extends BufferGeometry {
    constructor(radius: number, widthSegments?: number, heightSegments?: number);
  }

  export class BoxGeometry extends BufferGeometry {
    constructor(width?: number, height?: number, depth?: number);
  }

  export class TorusGeometry extends BufferGeometry {
    constructor(radius?: number, tube?: number, radialSegments?: number, tubularSegments?: number);
  }

  export class QuadraticBezierCurve3 {
    constructor(v0: Vector3, v1: Vector3, v2: Vector3);
  }
  export class CatmullRomCurve3 {
    constructor(points: Vector3[]);
  }

  export class TubeGeometry extends BufferGeometry {
    constructor(path: QuadraticBezierCurve3 | CatmullRomCurve3, tubularSegments?: number, radius?: number, radialSegments?: number, closed?: boolean);
  }

  export class LatheGeometry extends BufferGeometry {
    constructor(points: Vector2[], segments?: number);
  }

  export class Float32BufferAttribute {
    array: Float32Array;
    constructor(array: number[] | Float32Array, itemSize: number);
  }
  export class Uint32BufferAttribute {
    constructor(array: number[] | Uint32Array, itemSize: number);
  }
  export class InstancedBufferAttribute extends Float32BufferAttribute {
    constructor(array: Float32Array, itemSize: number);
  }
  export class InstancedInterleavedBuffer {
    constructor(array: Float32Array, stride: number);
    array: Float32Array;
    needsUpdate: boolean;
  }
  export class InterleavedBufferAttribute {
    constructor(buffer: InstancedInterleavedBuffer, itemSize: number, offset: number);
  }

  export class Object3D {
    position: Vector3;
    rotation: Euler;
    scale: Vector3;
    matrix: Matrix4;
    updateMatrix(): void;
  }

  export class Group {
    constructor();
    rotation: Euler;
    position: Vector3;
    scale: Vector3;
    visible: boolean;
    add(...objects: unknown[]): this;
    remove(...objects: unknown[]): this;
    traverse(callback: (object: unknown) => void): void;
  }

  export class Mesh extends Group {
    castShadow: boolean;
    receiveShadow: boolean;
    frustumCulled: boolean;
    morphTargetInfluences?: number[];
    updateMorphTargets(): void;
    constructor(geometry: BufferGeometry, material: MeshPhysicalNodeMaterial);
    geometry: BufferGeometry;
    material: MeshPhysicalNodeMaterial;
    quaternion: Quaternion;
  }

  export class MeshPhysicalNodeMaterial {
    dispose(): void;
    constructor(parameters?: { color?: string | number; roughness?: number; metalness?: number; side?: number });
    color: Color;
    roughness: number;
    sheen: number;
    metalness: number;
    positionNode: unknown;
    transparent: boolean;
    forceSinglePass: boolean;
    opacityNode: unknown;
    normalNode: unknown;
    colorNode: unknown;
    emissiveNode: unknown;
    roughnessNode: unknown;
    metalnessNode: unknown;
    iorNode: unknown;
    transmission: number;
    thickness: number;
    transmissionNode: unknown;
    thicknessNode: unknown;
    iridescenceNode: unknown;
    sheenNode: unknown;
    sheenRoughnessNode: unknown;
    sheenColorNode: unknown;
    clearcoatNode: unknown;
    clearcoatRoughnessNode: unknown;
    attenuationDistance: number;
    attenuationColor: Color;
    iridescenceIOR: number;
    iridescenceThicknessRange: [number, number];
    side: number;
    wireframe: boolean;
  }

  export class InstancedMesh {
    dispose(): void;
    constructor(geometry: BufferGeometry, material: MeshPhysicalNodeMaterial, count: number);
    geometry: BufferGeometry;
    count: number;
    visible: boolean;
    frustumCulled: boolean;
    castShadow: boolean;
    receiveShadow: boolean;
    instanceMatrix: { needsUpdate: boolean; array: ArrayLike<number> };
    setMatrixAt(index: number, matrix: Matrix4): void;
    setColorAt(index: number, color: Color): void;
    computeBoundingSphere(): void;
  }

  export class Scene {
    background: Color | null;
    environment: unknown;
    environmentIntensity: number;
    add(object: unknown): this;
  }

  export class PerspectiveCamera {
    constructor(fov: number, aspect: number, near: number, far: number);
    aspect: number;
    fov: number;
    position: Vector3;
    matrixWorld: Matrix4;
    updateProjectionMatrix(): void;
  }

  export class OrthographicCamera {
    zoom: number;
    constructor(left: number, right: number, top: number, bottom: number, near: number, far: number);
    left: number;
    right: number;
    top: number;
    bottom: number;
    position: Vector3;
    matrixWorld: Matrix4;
    lookAt(x: number, y: number, z: number): void;
    updateProjectionMatrix(): void;
  }

  export class HemisphereLight {
    intensity: number;
    constructor(sky: number, ground: number, intensity?: number);
  }

  export class DirectionalLight {
    constructor(color: number, intensity?: number);
    intensity: number;
    color: Color;
    position: Vector3;
    castShadow: boolean;
    shadow: {
      mapSize: { set(width: number, height: number): void };
      camera: {
        near: number;
        far: number;
        left: number;
        right: number;
        top: number;
        bottom: number;
      };
      bias: number;
      radius: number;
      normalBias: number;
    };
  }

  export class WebGPURenderer {
    shadowMap: { enabled: boolean; autoUpdate?: boolean; needsUpdate?: boolean };
    backend: { isWebGPUBackend: boolean };
    constructor(parameters?: { canvas?: HTMLCanvasElement; antialias?: boolean });
    toneMapping: number;
    toneMappingExposure: number;
    setPixelRatio(value: number): void;
    setSize(width: number, height: number): void;
    setAnimationLoop(callback: ((time: number) => void) | null): void;
    render(scene: Scene, camera: PerspectiveCamera | OrthographicCamera): void;
    init(): Promise<void>;
  }

  export class PMREMGenerator {
    constructor(renderer: WebGPURenderer);
    fromScene(scene: unknown, sigma?: number): { texture: unknown };
    fromEquirectangular(texture: { dispose(): void }): { texture: unknown };
    dispose(): void;
  }

  export const DoubleSide: number;
  export const ACESFilmicToneMapping: number;
  export const MathUtils: {
    lerp(start: number, end: number, t: number): number;
    smoothstep(x: number, min: number, max: number): number;
  };
}

declare module "three/tsl" {
  type Tsl = any;
  export function Fn(fn: Tsl): Tsl;
  export function uniform(value: unknown): Tsl;
  export function float(value: number): Tsl;
  export const frontFacing: Tsl;
  export function vec3(...args: unknown[]): Tsl;
  export function vec2(...args: unknown[]): Tsl;
  export function uv(): Tsl;
  export function varying(value: unknown): Tsl;
  export const positionGeometry: Tsl;
  export const positionLocal: Tsl;
  export const cameraProjectionMatrix: Tsl;
  export const modelViewMatrix: Tsl;
  export const normalLocal: Tsl;
  export const normalFlat: Tsl;
  export function attribute(name: string, type: string): Tsl;
  export const instanceIndex: Tsl;
  export function abs(value: unknown): Tsl;
  export function sin(value: unknown): Tsl;
  export function cos(value: unknown): Tsl;
  export function pow(value: unknown, power: unknown): Tsl;
  export function mix(a: unknown, b: unknown, t: unknown): Tsl;
  export function smoothstep(edge0: unknown, edge1: unknown, x: unknown): Tsl;
  export function clamp(value: unknown, min: unknown, max: unknown): Tsl;
  export function max(a: unknown, b: unknown): Tsl;
  export function dot(a: unknown, b: unknown): Tsl;
  export function cross(a: unknown, b: unknown): Tsl;
  export function dFdx(value: unknown): Tsl;
  export function dFdy(value: unknown): Tsl;
  export function exp(value: unknown): Tsl;
  export function buffer(value: unknown, bufferType: string, bufferCount?: number): Tsl;
  export function mat4(...args: unknown[]): Tsl;
  export function instancedDynamicBufferAttribute(array: unknown, type?: string | null, stride?: number, offset?: number): Tsl;
  export function transformNormal(normal: unknown, matrix?: unknown): Tsl;
  export function transformNormalToView(normal: unknown): Tsl;
  export function directionToFaceDirection(direction: unknown): Tsl;
  export const positionView: Tsl;
  export const normalView: Tsl;
  export const normalViewGeometry: Tsl;
  export const positionViewDirection: Tsl;
  export const normalWorld: Tsl;
}

declare module "three/addons/loaders/RGBELoader.js" {
  export class RGBELoader {
    loadAsync(url: string): Promise<{ dispose(): void }>;
  }
}

declare module "three/addons/environments/RoomEnvironment.js" {
  export class RoomEnvironment {
    constructor();
  }
}

declare module "three/addons/controls/OrbitControls.js" {
  export class OrbitControls {
    enabled: boolean;
    minZoom: number;
    maxZoom: number;
    constructor(camera: unknown, element?: HTMLElement);
    enableDamping: boolean;
    dampingFactor: number;
    autoRotate: boolean;
    target: { x: number; y: number; z: number; set(x: number, y: number, z: number): void };
    update(deltaTime?: number): void;
    addEventListener(type: "start" | "change" | "end", listener: () => void): void;
  }
}
declare module "three/addons/tsl/display/DepthOfFieldNode.js" {
  export function dof(...args: unknown[]): unknown;
}
declare module "three/webgpu" {
  export class RenderPipeline {
    constructor(renderer: WebGPURenderer);
    outputNode: unknown;
    render(): void;
  }
}
declare module "three/tsl" {
  export function pass(...args: unknown[]): any;
}
declare module "three/webgpu" {
 export class DataTexture {
  image: { data: Uint8Array };
  constructor(data:Uint8Array,width:number,height:number,format:number,type:number);
  magFilter:number;minFilter:number;generateMipmaps:boolean;needsUpdate:boolean;dispose():void;
 }
 export const LinearFilter:number,LinearMipmapLinearFilter:number,RGBAFormat:number,UnsignedByteType:number;
 export class MeshSSSNodeMaterial extends MeshPhysicalNodeMaterial {
  specularIntensityNode:unknown;
  thicknessColorNode:unknown;thicknessDistortionNode:unknown;thicknessAmbientNode:unknown;thicknessAttenuationNode:unknown;thicknessPowerNode:unknown;thicknessScaleNode:unknown;
 }
}
declare module "three/tsl" {
 export function texture(...args:unknown[]):any;
 export function normalMap(...args:unknown[]):any;
 export function vec4(...args:unknown[]):any;
}

declare module "three/addons/tsl/display/GTAONode.js" {
  export function ao(...args:unknown[]):any;
}
declare module "three/addons/tsl/display/DenoiseNode.js" {
  export function denoise(...args:unknown[]):any;
}
