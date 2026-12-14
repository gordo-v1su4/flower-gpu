import { Vector3 } from "three/webgpu";
import { uniform } from "three/tsl";

// Coordinates are screen-centered, in units of half the canvas height.
// A short wake catches petals between two samples of a fast swipe.
export const brush = uniform(new Vector3(0, 0, 0));
export const wake = uniform(new Vector3(0, 0, 0));
export const aspect = uniform(1);
export const interaction = { enabled: true };

export function trackPetalBrush(canvas: HTMLCanvasElement) {
  let x = 0, y = 0, last = -Infinity, energy = 0;
  canvas.addEventListener("pointermove", event => {
    if (!event.isPrimary || !interaction.enabled) return;
    const rect = canvas.getBoundingClientRect();
    const nx = (2 * (event.clientX - rect.left) - rect.width) / rect.height;
    const ny = 1 - 2 * (event.clientY - rect.top) / rect.height;
    const dt = event.timeStamp - last;
    if (dt > 120) {
      x = nx;
      y = ny;
    }
    const dx = nx - x, dy = ny - y;
    const speed = Math.hypot(dx, dy) * 1000 / Math.max(8, dt);
    energy = Math.max(energy, Math.min(1, speed * 0.52));
    wake.value.set(dx, dy, wake.value.z);
    x = nx;
    y = ny;
    last = event.timeStamp;
  });
  return (dt: number) => {
    aspect.value = canvas.clientWidth / canvas.clientHeight;
    energy = interaction.enabled ? energy * Math.exp(-dt * 4.8) : 0;
    if (energy < 0.005) energy = 0;
    if (energy) wake.value.z = (wake.value.z + dt * 19) % (Math.PI * 2);
    brush.value.set(x, y, energy);
  };
}
