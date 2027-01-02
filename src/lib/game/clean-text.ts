// Control characters, line separators and characters that turn the direction of the text around them.
const unsafe = /[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/;

/** Typed text without the characters that `cleanText` refuses, such as the direction marks that
 * names copied from a contact list can carry. */
export const stripUnsafe = (text: string) => text.replace(new RegExp(unsafe, 'g'), '');

/** One line of typed text as it is kept, or null when it is empty, too long or cannot be kept. */
export function cleanText(text: unknown, most: number): string | null {
  if (typeof text !== 'string') return null;
  // Lists copied from a sheet bring tabs with them.
  const spaced = text.replace(/\t/g, ' ');
  if (unsafe.test(spaced)) return null;
  const line = spaced.replace(/\s+/g, ' ').trim();
  return line && [...line].length <= most ? line : null;
}
