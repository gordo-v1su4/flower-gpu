const smooth = (value: number) => { const t = Math.max(0, Math.min(1, value)); return t * t * (3 - 2 * t); };

/** Absolute targets erase the wind displacement on WebGPU because the
 * GPU blends the poses after positionNode. Keep the last (open) frame as
 * the base and convert preceding positions and normals to offsets in place. */
export function relativeFrames(frames: Float32Array[]) {
  const rest = frames[frames.length - 1]!;
  for (let i = 0; i < frames.length - 1; i++) {
    const frame = frames[i]!;
    for (let j = 0; j < frame.length; j++) frame[j] -= rest[j]!;
  }
}

/** The bud unfurls as it fills out. Both motions taper into the open pose. */
export function bloomState(progress: number, closedScale = 0.59) {
  const p = Math.max(0, Math.min(1, progress));
  return {
    open: p * 0.64 + smooth(p) * 0.36,
    scale: closedScale + (1 - closedScale) * smooth(p),
  };
}
