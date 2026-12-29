/** A screen-space grid of underdamped botanical springs. Pointer strokes inject
 * directional velocity so petals yield smoothly and rebound elastically. */
export function createBrushField(width=64, height=48) {
  const pixels = new Uint8Array(width*height*4).fill(128);
  const offset = new Float32Array(width*height*2);
  const velocity = new Float32Array(offset.length);
  let active=false;

  // Coordinates are normalized to the canvas. Distances use canvas height.
  function stroke(x:number,y:number,toX:number,toY:number,aspect:number) {
    const dx=(toX-x)*aspect, dy=toY-y;
    const distance=Math.hypot(dx,dy);
    if (!distance) return;
    const radius=0.27;
    const minX=Math.max(0,Math.floor((Math.min(x,toX)-radius/aspect)*width));
    const maxX=Math.min(width,Math.ceil((Math.max(x,toX)+radius/aspect)*width));
    const minY=Math.max(0,Math.floor((Math.min(y,toY)-radius)*height));
    const maxY=Math.min(height,Math.ceil((Math.max(y,toY)+radius)*height));
    const gain=46*Math.min(1,radius/distance);
    for(let j=minY;j<maxY;j++) for(let i=minX;i<maxX;i++) {
      const px=((i+0.5)/width-x)*aspect, py=(j+0.5)/height-y;
      const t=Math.max(0,Math.min(1,(px*dx+py*dy)/(distance*distance)));
      const d2=((px-t*dx)**2+(py-t*dy)**2)/(radius*radius);
      if(d2>=1) continue;
      const k=2*(i+j*width), weight=gain*(1-d2)**2.5;
      velocity[k]+=weight*dx;
      velocity[k+1]+=weight*dy;
    }
    active=true;
  }

  function step(dt:number, responseMs:number, enabled=true) {
    if(!active) return false;
    // Exact analytical underdamped harmonic oscillator: lively botanical rebound
    // that remains mathematically identical across any frame rate.
    const omega=1000/responseMs, zeta=0.68;
    const omegaD=omega*Math.sqrt(1-zeta*zeta);
    const decay=Math.exp(-zeta*omega*dt);
    const c=Math.cos(omegaD*dt), s=Math.sin(omegaD*dt);
    const invWd=1/omegaD;
    active=false;
    for(let i=0;i<offset.length;i++) {
      const x=offset[i]!, v=velocity[i]!;
      const next=decay*(x*c+(v+zeta*omega*x)*invWd*s);
      const speed=decay*(v*c-(omega*omega*x+zeta*omega*v)*invWd*s);
      const moving=enabled && (Math.abs(next)>0.001 || Math.abs(speed)>0.01);
      offset[i]=moving?next:0;
      velocity[i]=moving?speed:0;
      pixels[4*(i>>1)+(i%2)]=128+Math.round(127*Math.tanh(offset[i]!*2.4));
      active ||= moving;
    }
    return true;
  }
  return {pixels, width, height, stroke, step};
}
