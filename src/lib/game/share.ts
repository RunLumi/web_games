export type ShareOutcome = 'shared' | 'copied' | 'cancelled' | 'unavailable';

/** The parts of `navigator` that sharing needs. Either can be missing. */
export type ShareHost = {
  share?: (data: { text: string }) => Promise<void>;
  clipboard?: { writeText(text: string): Promise<void> };
};

/**
 * Put the result first and a link to the game last. The page's own query and
 * fragment are dropped, so a shared result never carries tracking values, and
 * carries game state only when the game passes a public challenge `fragment`.
 */
export function buildShareMessage(lines: readonly string[], pageUrl: string, fragment = ''): string {
  const { origin, pathname } = new URL(pageUrl);
  return [...lines, `${origin}${pathname}${fragment}`].join('\n');
}

function isCancel(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

/**
 * Open the system share sheet, or copy the message when there is none or it fails.
 * The link stays inside the text because some share targets drop a separate URL.
 */
export async function shareMessage(
  text: string,
  host: ShareHost = navigator as ShareHost,
): Promise<ShareOutcome> {
  if (host.share) {
    try {
      await host.share({ text });
      return 'shared';
    } catch (error) {
      if (isCancel(error)) return 'cancelled';
      // A blocked share sheet still leaves copying as an option.
    }
  }
  try {
    if (!host.clipboard) return 'unavailable';
    await host.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'unavailable';
  }
}

/** Share a result and return the localized notice to show, or '' after a cancel. */
export async function shareResultLines(
  lines: readonly string[],
  ui: Record<string, string>,
  fragment = '',
): Promise<string> {
  const outcome = await shareMessage(buildShareMessage(lines, window.location.href, fragment));
  if (outcome === 'cancelled') return '';
  return outcome === 'unavailable' ? ui.shareUnavailable : ui.resultShared;
}
