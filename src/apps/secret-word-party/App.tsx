import { useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  IconArrowsMaximize,
  IconArrowsMinimize,
  IconCards,
  IconEye,
  IconEyeOff,
  IconMasksTheater,
  IconMessageCircle,
  IconRefresh,
  IconUsers,
  IconX,
} from '@tabler/icons-react';
import { PassAndPlay } from '../../lib/game/pass-and-play';
import { useEarlyTaps } from '../../lib/game/early-taps';
import { NextGames } from '../../lib/game/next-games';
import { platform } from '../../lib/game/platform';
import { useGameFullscreen } from '../../lib/game/use-game-fullscreen';
import { widestPart } from '../../lib/game/word-size';
import { gameNumberFormatter } from '../../lib/i18n/format';
import type { AppProps } from '../../lib/model';
import {
  createDeal,
  getPlayerCard,
  imposterModes,
  MAX_PLAYERS,
  MIN_PLAYERS,
  recordPlayedPair,
  revealDeal,
  type Deal,
  type ImposterMode,
  type PlayerCard,
  type WordPair,
} from './rules';
import './game.css';

declare global {
  interface Window {
    render_game_to_text?: () => string;
    advanceTime?: (milliseconds: number) => void;
  }
}

type Screen = 'setup' | 'handoff' | 'private' | 'discussion' | 'revealed';
const modeLabels: Record<ImposterMode, string> = {
  similar: 'modeSimilar',
  hint: 'modeHint',
  none: 'modeNone',
};
type WordPack = { default: { wordPairs: WordPair[] } };

const wordPackLoaders = import.meta.glob<WordPack>('./locales/*.json');
/** More pairs for large languages. A locale without a file plays with its four base pairs. */
const extraPairLoaders = import.meta.glob<{ default: WordPair[] }>('./word-packs/*.json');

async function loadWordPairs(loadBase: () => Promise<WordPack>, lang: string): Promise<WordPair[]> {
  const loadExtra = extraPairLoaders[`./word-packs/${lang}.json`];
  const [base, extra] = await Promise.all([
    loadBase(),
    // The base pairs are enough to play, so a failed extra download must not stop the round.
    loadExtra ? loadExtra().catch(() => ({ default: [] })) : { default: [] },
  ]);
  const pairs = base.default.wordPairs;
  if (!Array.isArray(pairs) || pairs.length === 0) throw new Error('Word pack is empty.');
  return [...pairs, ...extra.default];
}

function newSeed() {
  const values = new Uint32Array(1);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(values);
  else values[0] = Date.now() >>> 0;
  return values[0];
}

export default function App({
  lang,
  ui,
  next,
}: AppProps<Record<string, string>, Record<string, string>>) {
  const fullScreen = useGameFullscreen();
  useEarlyTaps();
  const [screen, setScreen] = useState<Screen>('setup');
  const [playerCount, setPlayerCount] = useState(4);
  const [imposterMode, setImposterMode] = useState<ImposterMode>('similar');
  const [deal, setDeal] = useState<Deal | null>(null);
  const [playerIndex, setPlayerIndex] = useState(0);
  const [privateCard, setPrivateCard] = useState<PlayerCard | null>(null);
  const [wordPairs, setWordPairs] = useState<WordPair[]>([]);
  const [pairError, setPairError] = useState(false);
  const playedPairsRef = useRef<readonly number[]>([]);
  const number = gameNumberFormatter(lang);
  const stateRef = useRef({
    screen,
    playerCount,
    imposterMode,
    deal,
    playerIndex,
    privateCard,
    wordPairs,
    fullScreen: fullScreen.active,
  });

  useEffect(() => {
    const loader = wordPackLoaders[`./locales/${lang}.json`];
    if (!loader) {
      setPairError(true);
      return;
    }
    let disposed = false;
    void loadWordPairs(loader, lang)
      .then((pairs) => {
        if (!disposed) setWordPairs(pairs);
      })
      .catch(() => {
        if (!disposed) setPairError(true);
      });
    return () => {
      disposed = true;
    };
  }, [lang]);

  useEffect(() => {
    void platform.gameReady();
    return () => {
      void platform.gameplayStop();
      delete window.render_game_to_text;
      delete window.advanceTime;
    };
  }, []);

  useEffect(() => {
    const hidePrivateCard = () => {
      if (document.visibilityState !== 'visible' && screen === 'private') {
        setPrivateCard(null);
        setScreen('handoff');
      }
    };
    document.addEventListener('visibilitychange', hidePrivateCard);
    return () => document.removeEventListener('visibilitychange', hidePrivateCard);
  }, [screen]);

  useEffect(() => {
    stateRef.current = {
      screen,
      playerCount,
      imposterMode,
      deal,
      playerIndex,
      privateCard,
      wordPairs,
      fullScreen: fullScreen.active,
    };
    window.render_game_to_text = () => {
      const current = stateRef.current;
      const visibleCards =
        current.screen === 'revealed' && current.deal
          ? revealDeal(current.deal, current.wordPairs)
          : undefined;
      return JSON.stringify({
        mode: current.screen,
        playerCount: current.playerCount,
        imposterMode: current.imposterMode,
        currentPlayerNumber:
          current.screen === 'handoff' || current.screen === 'private' ? current.playerIndex + 1 : null,
        privateWord: current.screen === 'private' ? current.privateCard?.word : undefined,
        cards: visibleCards,
        fullScreen: current.fullScreen,
      });
    };
    window.advanceTime = () => undefined;
    return () => {
      delete window.render_game_to_text;
      delete window.advanceTime;
    };
  }, [screen, playerCount, imposterMode, deal, playerIndex, privateCard, wordPairs, fullScreen.active]);

  function startRound() {
    if (wordPairs.length === 0) {
      setPairError(true);
      return;
    }
    const nextDeal = createDeal(
      newSeed(),
      playerCount,
      wordPairs.length,
      playedPairsRef.current,
      imposterMode,
    );
    playedPairsRef.current = recordPlayedPair(
      playedPairsRef.current,
      nextDeal.pairIndex,
      wordPairs.length,
    );
    setDeal(nextDeal);
    setPlayerIndex(0);
    setPrivateCard(null);
    setScreen('handoff');
    void platform.gameplayStart();
  }

  function revealCurrentWord() {
    if (!deal) return;
    setPrivateCard(getPlayerCard(deal, playerIndex + 1, wordPairs));
    setScreen('private');
  }

  function hideAndPass() {
    if (!deal) return;
    setPrivateCard(null);
    if (playerIndex + 1 < deal.playerCount) {
      setPlayerIndex(playerIndex + 1);
      setScreen('handoff');
    } else {
      setScreen('discussion');
    }
  }

  function revealAllCards() {
    setPrivateCard(null);
    setScreen('revealed');
    void platform.gameplayStop();
  }

  function newRound() {
    setDeal(null);
    setPrivateCard(null);
    setPlayerIndex(0);
    setScreen('setup');
  }

  // In a round with a similar word the player must not learn that they are the odd one out.
  const isToldRole = privateCard?.role === 'undercover' && deal?.imposterMode !== 'similar';

  return (
    <section
      ref={fullScreen.ref}
      className={`secret-game${fullScreen.fallback ? ' game-fullscreen-fallback' : ''}`}
      aria-label={ui.gameName}
    >
      <header className="secret-topbar">
        <span className="secret-mark" aria-hidden="true">
          <IconCards size={22} stroke={1.8} />
        </span>
        <span className="secret-game-name">{ui.gameName}</span>
        <button
          className="secret-icon-button"
          type="button"
          data-fullscreen-toggle
          aria-label={ui.fullscreen}
          title={ui.fullscreen}
          aria-pressed={fullScreen.active}
          onClick={() => void fullScreen.toggle()}
        >
          {fullScreen.active ? (
            <IconArrowsMinimize size={20} aria-hidden="true" />
          ) : (
            <IconArrowsMaximize size={20} aria-hidden="true" />
          )}
        </button>
      </header>

      {screen === 'setup' && (
        <div className="secret-setup">
          <div className="secret-hero-icon" aria-hidden="true">
            <IconEyeOff size={34} stroke={1.7} />
          </div>
          <h2>{imposterMode === 'similar' ? ui.summary : ui.stepStart}</h2>
          <div
            className="secret-player-count"
            role="group"
            aria-label={ui.player}
            data-early-tap="repeat"
          >
            <button
              type="button"
              aria-label={`${ui.player} −`}
              disabled={playerCount <= MIN_PLAYERS}
              onClick={() => setPlayerCount((count) => Math.max(MIN_PLAYERS, count - 1))}
            >
              −
            </button>
            <div>
              <strong>{number.format(playerCount)}</strong>
              <span>{ui.player}</span>
            </div>
            <button
              type="button"
              aria-label={`${ui.player} +`}
              disabled={playerCount >= MAX_PLAYERS}
              onClick={() => setPlayerCount((count) => Math.min(MAX_PLAYERS, count + 1))}
            >
              +
            </button>
          </div>
          <fieldset className="secret-modes" data-early-tap="repeat">
            <legend>{ui.imposterSees}</legend>
            {imposterModes.map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={imposterMode === mode}
                onClick={() => setImposterMode(mode)}
              >
                {ui[modeLabels[mode]]}
              </button>
            ))}
          </fieldset>
          <button
            className="secret-primary"
            type="button"
            disabled={wordPairs.length === 0}
            onClick={startRound}
          >
            <IconUsers size={19} aria-hidden="true" />
            {ui.start}
          </button>
          {pairError && (
            <p className="secret-error" role="alert">
              {ui.pairPackError}
            </p>
          )}
        </div>
      )}

      {(screen === 'handoff' || screen === 'private') && deal && (
        <PassAndPlay
          className="secret-handoff"
          mode={screen === 'private' ? 'reveal' : 'handoff'}
          playerLabel={`${ui.player} ${number.format(playerIndex + 1)}`}
          handoffIcon={<IconEyeOff size={32} aria-hidden="true" />}
          revealLabel={ui.tapToReveal}
          hideLabel={ui.hideAndPass}
          onReveal={revealCurrentWord}
          onHide={hideAndPass}
        >
          {isToldRole ? (
            <div className="secret-private-card secret-told">
              <IconMasksTheater size={22} aria-hidden="true" />
              <strong>{ui.youAreImposter}</strong>
              {privateCard?.word && (
                <p>
                  {ui.modeHint}: <b>{privateCard.word}</b>
                </p>
              )}
            </div>
          ) : (
            <div className="secret-private-card">
              <IconEye size={22} aria-hidden="true" />
              <strong style={{ '--letters': widestPart(privateCard?.word ?? '') } as CSSProperties}>
                {privateCard?.word}
              </strong>
            </div>
          )}
        </PassAndPlay>
      )}

      {screen === 'discussion' && (
        <div className="secret-discussion">
          <div className="secret-hero-icon" aria-hidden="true">
            <IconMessageCircle size={34} stroke={1.7} />
          </div>
          <p>{ui.stepDiscuss}</p>
          <button className="secret-primary" type="button" onClick={revealAllCards}>
            <IconEye size={19} aria-hidden="true" />
            {ui.revealRoles}
          </button>
        </div>
      )}

      {screen === 'revealed' && deal && (
        <div className="secret-results">
          <div className="secret-result-heading">
            <IconEye size={28} aria-hidden="true" />
            <h2>{ui.revealRoles}</h2>
          </div>
          <div className="secret-card-list" aria-live="polite">
            {revealDeal(deal, wordPairs).map((card) => (
              <article
                className={`secret-result-card${card.role === 'undercover' ? ' secret-undercover' : ''}`}
                key={card.playerNumber}
              >
                <div>
                  <strong>
                    {ui.player} {number.format(card.playerNumber)}
                  </strong>
                  {card.role === 'undercover' && (
                    <span>{deal.imposterMode === 'similar' ? ui.undercover : ui.imposter}</span>
                  )}
                </div>
                {card.word && (
                  <b>
                    {card.role === 'undercover' && deal.imposterMode === 'hint' && `${ui.modeHint}: `}
                    {card.word}
                  </b>
                )}
                {card.role === 'undercover' && <IconX size={20} aria-hidden="true" />}
              </article>
            ))}
          </div>
          <button className="secret-secondary" type="button" onClick={newRound}>
            <IconRefresh size={18} aria-hidden="true" />
            {ui.newGame}
          </button>
          <NextGames label={ui.relatedGames} games={next} />
        </div>
      )}
    </section>
  );
}
