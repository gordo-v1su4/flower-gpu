import { POSE_TIMES, bracketTimes, prepareSurface, type PreparedSurface } from "./prepareSurface";

const buffers=(result:PreparedSurface)=>[...result.poses,...result.normals].map(p=>p.buffer as ArrayBuffer);

/** A still flower needs only the poses around its current open state. Those are
 * sent first so the specimen appears quickly; the full bloom range follows. */
self.onmessage = event => {
  const {id,settings,open,budget}=event.data;
  try {
    const first=typeof open==='number'?bracketTimes(open):POSE_TIMES;
    const preview=prepareSurface(settings,first,budget);
    if(first.length===POSE_TIMES.length) {
      self.postMessage({id,result:preview,complete:true},{transfer:[...buffers(preview),preview.indices.buffer as ArrayBuffer]});
      return;
    }
    self.postMessage({id,result:preview,complete:false});
    const rest=prepareSurface(settings,POSE_TIMES.filter(t=>!first.includes(t)),budget);
    const pick=(t:number)=>{
      const i=first.indexOf(t);
      return i>=0?{pose:preview.poses[i]!,normal:preview.normals[i]!,contact:preview.contacts[i]!}
        :{pose:rest.poses[rest.times.indexOf(t)]!,normal:rest.normals[rest.times.indexOf(t)]!,contact:rest.contacts[rest.times.indexOf(t)]!};
    };
    const ordered=POSE_TIMES.map(pick);
    const result:PreparedSurface={...rest,times:[...POSE_TIMES],poses:ordered.map(o=>o.pose),normals:ordered.map(o=>o.normal),
      contacts:ordered.map(o=>o.contact),milliseconds:preview.milliseconds+rest.milliseconds};
    self.postMessage({id,result,complete:true},{transfer:[...buffers(result),result.indices.buffer as ArrayBuffer]});
  } catch(error) { self.postMessage({id,error:String(error)}); }
};
