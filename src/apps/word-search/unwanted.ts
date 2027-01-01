import type { Line } from './rules.ts';

/**
 * Letters are filled in at random, and teachers print these boards. Rude words that are short enough
 * to appear by accident are therefore filled again, in the languages with the most players.
 * They are stored backwards, so that a search in the repository does not stumble over them.
 */
const backwards =
  'KCUF TIHS TNUC KCID KCOC REGGIN GAF TULS EROHW EPAR IZAN TSIPAR ' +
  'ATUP ADREIM OÑOC REDOJ ACIRAM ' +
  'EßIEHCS ESSIEHCS EZTOF ERUH KCIF ' +
  'EDREM ETUP NIATUP ' +
  'AHLARAC ADOF ATECUB ' +
  'OZZAC ACIF AZNORTS ' +
  'TUK LUL ' +
  'AWRUK JUH ' +
  'ЙУХ АДЗИП ТАБЕ ЬДЯЛБ';
const words = new Set(backwards.split(' ').map((word) => [...word].reverse().join('')));
const lengths = [...new Set([...words].map((word) => word.length))];
const steps = [
  [0, 1],
  [1, 0],
  [1, 1],
  [-1, 1],
  [0, -1],
  [-1, 0],
  [-1, -1],
  [1, -1],
] as const;
const starts = new Set([...words].map((word) => word[0]));

/** The places of rude words on a board, in any direction. */
export function unwantedAt(size: number, cells: readonly string[]): Line[] {
  const places: Line[] = [];
  for (let from = 0; from < cells.length; from++) {
    if (!starts.has(cells[from])) continue;
    for (const [down, along] of steps) {
      const step = down * size + along;
      for (const length of lengths) {
        const row = Math.floor(from / size) + down * (length - 1);
        const column = (from % size) + along * (length - 1);
        if (row < 0 || column < 0 || row >= size || column >= size) continue;
        let text = '';
        for (let index = 0; index < length; index++) text += cells[from + step * index];
        if (words.has(text)) places.push([from, from + step * (length - 1)]);
      }
    }
  }
  return places;
}
