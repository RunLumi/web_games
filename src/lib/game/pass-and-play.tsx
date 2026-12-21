import type { ReactNode } from 'react';

export type PassAndPlayProps = {
  mode: 'handoff' | 'reveal';
  playerLabel: string;
  handoffIcon?: ReactNode;
  revealLabel: string;
  hideLabel: string;
  className?: string;
  onReveal: () => void;
  onHide: () => void;
  children: ReactNode;
};

/** Renders private content only after the current player chooses to reveal it. */
export function PassAndPlay({
  mode,
  playerLabel,
  handoffIcon,
  revealLabel,
  hideLabel,
  className = '',
  onReveal,
  onHide,
  children,
}: PassAndPlayProps) {
  return (
    <section className={`pass-and-play ${className}`} aria-live="polite">
      {mode === 'handoff' ? (
        <div className="pass-handoff">
          {handoffIcon}
          <strong>{playerLabel}</strong>
          <button type="button" onClick={onReveal}>
            {revealLabel}
          </button>
        </div>
      ) : (
        <div className="pass-private">
          {children}
          <button type="button" onClick={onHide}>
            {hideLabel}
          </button>
        </div>
      )}
    </section>
  );
}
