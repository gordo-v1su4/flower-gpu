import { prepareSurface } from "./prepareSurface";
import { relativeFrames } from "./bloom";
import { BufferGeometry, Float32BufferAttribute } from "three/webgpu";

self.onmessage = event => {
  try {
    const result=prepareSurface(event.data.settings, preview => {
      self.postMessage({id:event.data.id, preview});
    });
    // Compute all morph normals off the render thread with one shared index.
    const mesh = new BufferGeometry();
    mesh.setIndex(result.indices);
    const normals = result.poses.map(positions => {
      mesh.setAttribute("position", new Float32BufferAttribute(positions, 3));
      mesh.computeVertexNormals();
      return mesh.getAttribute("normal").array.slice();
    });
    mesh.dispose();
    relativeFrames(result.poses);
    relativeFrames(normals);
    const transfer = [...result.poses, ...normals, result.uv, result.ids, result.radial].map(p => p.buffer);
    self.postMessage({id:event.data.id,result,normals},{transfer});
  } catch(error) { self.postMessage({id:event.data.id,error:String(error)}); }
};
