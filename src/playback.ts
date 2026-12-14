/** Progress stays linear here. bloomState eases growth and opening separately.
 * Keep direction and endpoint holds across pauses, but rebase after scrubbing. */
export function createBloomPlayback() {
  let progress = 10, closing = true, hold = 0;
  return (current: number, seconds: number) => {
    if (current !== progress) {
      progress = current;
      closing = current >= 10;
      hold = 0;
    }
    const advance = Math.max(0, seconds - hold);
    hold = Math.max(0, hold - seconds);
    if (!advance) return progress;
    progress += advance * (closing ? -2.4 : 1.85);
    if (progress <= 0 || progress >= 10) {
      progress = closing ? 0 : 10;
      hold = closing ? 0.48 : 1.65;
      closing = !closing;
    }
    return progress;
  };
}
