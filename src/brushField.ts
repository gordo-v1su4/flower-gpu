/** A screen-space grid of underdamped botanical springs. Pointer strokes inject
 * directional velocity so petals yield smoothly and rebound elastically. */
export function createBrushField(width=64, height=48) {
  const pixels = new Uint8Array(width*height*4).fill(128);
  const offset = new Float32Array(width*height*2);
  const velocity = new Float32Array(offset.length);
  const head = { x: 0, y: 0 };
  let headVx = 0, headVy = 0;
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
    // Impart a gentle global impulse to the flexible stem & flower head when
    // brushing across the central bloom region.
    const midX = (x + toX) * 0.5 - 0.5, midY = (y + toY) * 0.5 - 0.5;
    const distFromCenter = Math.hypot(midX * aspect, midY);
    const centerWeight = Math.max(0, 1 - distFromCenter / 0.55);
    if (centerWeight > 0) {
      const stemImpulse = 12 * centerWeight * Math.min(1, 0.18 / distance);
      headVx += dx * stemImpulse;
      headVy += dy * stemImpulse;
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
    // Heavier stem spring so the whole flower leans with a brush stroke and sways back.
    const hOmega = 6.8, hZeta = 0.62;
    const hOmegaD = hOmega * Math.sqrt(1 - hZeta * hZeta);
    const hDecay = Math.exp(-hZeta * hOmega * dt);
    const hc = Math.cos(hOmegaD * dt), hs = Math.sin(hOmegaD * dt), hInv = 1 / hOmegaD;
    const nx = hDecay * (head.x * hc + (headVx + hZeta * hOmega * head.x) * hInv * hs);
    const nvx = hDecay * (headVx * hc - (hOmega * hOmega * head.x + hZeta * hOmega * headVx) * hInv * hs);
    const ny = hDecay * (head.y * hc + (headVy + hZeta * hOmega * head.y) * hInv * hs);
    const nvy = hDecay * (headVy * hc - (hOmega * hOmega * head.y + hZeta * hOmega * headVy) * hInv * hs);
    const hMoving = enabled && (Math.hypot(nx, ny) > 0.001 || Math.hypot(nvx, nvy) > 0.008);
    head.x = hMoving ? nx : 0;
    head.y = hMoving ? ny : 0;
    headVx = hMoving ? nvx : 0;
    headVy = hMoving ? nvy : 0;
    active ||= hMoving;
    return true;
  }
  return {pixels, width, height, head, stroke, step};
}
