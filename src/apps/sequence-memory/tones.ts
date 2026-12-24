import type { Board } from './rules.ts';

const C4 = 261.63;
/** Semitones above C4. Any two notes of these scales sound well together. */
const SCALES: Record<Board, readonly number[]> = {
  4: [0, 4, 7, 12],
  9: [0, 2, 4, 7, 9, 12, 14, 16, 19],
  16: [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33, 36],
};

let context: AudioContext | null = null;

/** Call from a tap: browsers keep a page silent until then. */
export function wakeTones() {
  try {
    context ??= new AudioContext();
    void context.resume().catch(() => {});
  } catch {
    // No sound in this browser; the lights are enough to play.
  }
}

/** One soft note for a light. */
export function playTone(board: Board, tile: number) {
  if (!context || context.state !== 'running') return;
  const now = context.currentTime;
  const oscillator = context.createOscillator();
  const volume = context.createGain();
  oscillator.type = 'triangle';
  oscillator.frequency.value = C4 * 2 ** (SCALES[board][tile] / 12);
  volume.gain.setValueAtTime(0, now);
  volume.gain.linearRampToValueAtTime(0.22, now + 0.015);
  volume.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
  oscillator.connect(volume).connect(context.destination);
  oscillator.start(now);
  oscillator.stop(now + 0.34);
}
