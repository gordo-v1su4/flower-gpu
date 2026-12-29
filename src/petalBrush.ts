import { DataTexture, LinearFilter, RGBAFormat, UnsignedByteType } from "three/webgpu";
import { uniform } from "three/tsl";
import { createBrushField } from "./brushField";

export const interaction = { enabled:true, strength:0.85, response:100 };
export const brushStrength = uniform(interaction.strength);
export const brushStem = { x: 0, z: 0 };
const field = createBrushField();
export const brushHead = field.head;
export const brushMap = new DataTexture(field.pixels,field.width,field.height,RGBAFormat,UnsignedByteType);
brushMap.magFilter=brushMap.minFilter=LinearFilter;
brushMap.needsUpdate=true;

export function trackPetalBrush(canvas:HTMLCanvasElement) {
  let x=0, y=0, last=-Infinity;
  function track(event:PointerEvent) {
    if (!event.isPrimary || !interaction.enabled) return;
    const rect=canvas.getBoundingClientRect();
    const nx=(event.clientX-rect.left)/rect.width;
    const ny=1-(event.clientY-rect.top)/rect.height;
    if(event.type==="pointermove" && event.timeStamp-last<180) {
      field.stroke(x,y,nx,ny,rect.width/rect.height);
    }
    x=nx;
    y=ny;
    last=event.timeStamp;
  }
  canvas.addEventListener("pointerenter",track);
  canvas.addEventListener("pointerdown",track);
  canvas.addEventListener("pointermove",track);
  return (dt:number) => {
    brushStrength.value=interaction.strength;
    const moved = field.step(dt,interaction.response,interaction.enabled);
    if(moved) brushMap.needsUpdate=true;
    return moved;
  };
}
