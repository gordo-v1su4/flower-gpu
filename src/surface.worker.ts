import { prepareSurface } from "./prepareSurface";
import { relativeFrames } from "./bloom";

self.onmessage = event => {
  const {id,settings,open}=event.data;
  try {
    const result=prepareSurface(settings, preview => {
      self.postMessage({id, preview});
    }, open);
    relativeFrames(result.poses);
    relativeFrames(result.normals);
    const transfer = [...result.poses, ...result.normals, result.uv, result.ids, result.radial, result.ref, result.indices].map(p => p.buffer as ArrayBuffer);
    self.postMessage({id,result},{transfer});
  } catch(error) { self.postMessage({id,error:String(error)}); }
};
