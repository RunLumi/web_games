/** The dark moment before the first light, long enough to see that the last tap was right. */
export const LEAD_MS = 900;
const GAP_MS = 160;

/** Long sequences run a little faster. It never reaches three flashes a second (WCAG 2.3.1). */
const lightMs = (length: number) => Math.max(260, 470 - 10 * length);
export const stepMs = (length: number) => lightMs(length) + GAP_MS;
export const playbackMs = (length: number) => LEAD_MS + length * stepMs(length);

/** Which step is lit at a time after the start of the playback. */
export function frameAt(length: number, ms: number): { step: number | null; done: boolean } {
  if (ms >= playbackMs(length)) return { step: null, done: true };
  const since = ms - LEAD_MS;
  if (since < 0) return { step: null, done: false };
  const step = Math.floor(since / stepMs(length));
  return { step: since - step * stepMs(length) < lightMs(length) ? step : null, done: false };
}
