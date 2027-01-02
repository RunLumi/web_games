import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { IconPrinter, IconShare3, IconTrash, IconUserMinus, IconUserPlus } from '@tabler/icons-react';
import { shareResultLines } from '../../lib/game/share';
import { sets, type SetSize } from './rules';
import {
  cellOf,
  emptySheet,
  isBlank,
  lastHasWriting,
  leaders,
  MAX_NAME,
  MAX_NAMES,
  MIN_NAMES,
  parseSheet,
  SHEET_KEY,
  sheetTotals,
  stationsOf,
  withName,
  withPips,
  withoutPlayer,
  withPlayer,
  withSet,
  type Sheet,
} from './sheet';

type Props = {
  lang: string;
  ui: Record<string, string>;
  format: (value: number) => string;
};

export function Scorepad({ lang, ui, format }: Props) {
  const [sheet, setSheet] = useState<Sheet>(() => emptySheet());
  const [isReady, setReady] = useState(false);
  const [isClearing, setClearing] = useState(false);
  const [isRemoving, setRemoving] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    try {
      setSheet(parseSheet(window.localStorage.getItem(SHEET_KEY)));
    } catch {
      // Storage is optional.
    }
    setReady(true);
  }, []);

  function change(changed: Sheet) {
    setSheet(changed);
    setClearing(false);
    setRemoving(false);
    setNotice('');
    try {
      window.localStorage.setItem(SHEET_KEY, JSON.stringify(changed));
    } catch {
      // The sheet then lasts only as long as this page.
    }
  }

  const { set, names } = sheet;
  const totals = sheetTotals(sheet);
  const ahead = leaders(sheet);
  const nameOf = (player: number) => names[player].trim() || `${ui.player} ${format(player + 1)}`;
  const stationName = (station: number) => `${format(station)}-${format(station)}`;

  async function share() {
    const lines = [
      `${ui.gameName} · ${ui.sheetTab}`,
      ...totals.map((total, player) => `${nameOf(player)}: ${format(total)}`),
    ];
    setNotice(await shareResultLines(lines, ui));
  }

  return (
    <div className="mt-pad">
      <fieldset className="mt-choice" data-early-tap="ignore">
        <legend className="sr-only">{ui.tileSet}</legend>
        {sets.map((size) => (
          <button
            key={size}
            type="button"
            aria-pressed={set === size}
            onClick={() => set !== size && change(withSet(sheet, size as SetSize))}
          >
            {ui[`double${size}`]}
          </button>
        ))}
      </fieldset>
      <p className="mt-caption">
        {ui.sheetHint} {ui.lowestWins}.
      </p>
      <div className="mt-scroll">
        <table className="mt-table">
          <thead>
            <tr>
              <th scope="col">{ui.station}</th>
              {names.map((name, player) => (
                <th key={player} scope="col">
                  <input
                    type="text"
                    className="mt-input"
                    data-early-tap="ignore"
                    value={name}
                    maxLength={MAX_NAME}
                    placeholder={format(player + 1)}
                    aria-label={`${ui.playerName} ${format(player + 1)}`}
                    onChange={(event) => change(withName(sheet, player, event.target.value))}
                  />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {stationsOf(set).map((station) => (
              <tr key={station}>
                <th scope="row">
                  <bdi dir="ltr">{stationName(station)}</bdi>
                </th>
                {names.map((_, player) => (
                  <td key={player}>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      className="mt-input mt-number"
                      data-early-tap="ignore"
                      value={cellOf(sheet, station, player) ?? ''}
                      maxLength={3}
                      aria-label={`${nameOf(player)}, ${ui.station} ${stationName(station)}`}
                      onChange={(event) => change(withPips(sheet, station, player, event.target.value))}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">{ui.total}</th>
              {totals.map((total, player) => (
                <td key={player} className={ahead?.includes(player) ? 'is-leading' : undefined}>
                  {format(total)}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="mt-leads" role="status">
        {ahead ? `${ui.leads} ${ahead.map(nameOf).join(', ')}` : ''}
      </p>
      <div className="mt-actions">
        <button
          className="mt-button"
          type="button"
          data-early-tap="ignore"
          aria-disabled={names.length >= MAX_NAMES}
          onClick={() => change(withPlayer(sheet))}
        >
          <IconUserPlus size={20} aria-hidden="true" />
          {ui.addPlayer}
        </button>
        <button
          className={`mt-button${isRemoving ? ' mt-main' : ''}`}
          type="button"
          data-early-tap="ignore"
          aria-disabled={names.length <= MIN_NAMES}
          onClick={() => {
            if (names.length <= MIN_NAMES) return;
            // Somebody's scores are only taken away by a second tap on their name.
            if (isRemoving || !lastHasWriting(sheet)) change(withoutPlayer(sheet));
            else setRemoving(true);
          }}
        >
          <IconUserMinus size={20} aria-hidden="true" />
          {isRemoving ? `${ui.removePlayer}: ${nameOf(names.length - 1)}` : ui.removePlayer}
        </button>
        <button className="mt-button" type="button" onClick={() => window.print()}>
          <IconPrinter size={20} aria-hidden="true" />
          {ui.print}
        </button>
        <button className="mt-button" type="button" onClick={() => void share()}>
          <IconShare3 size={20} aria-hidden="true" />
          {ui.share}
        </button>
        <button
          className={`mt-button${isClearing ? ' mt-main' : ''}`}
          type="button"
          data-early-tap="ignore"
          aria-disabled={isBlank(sheet)}
          onClick={() => {
            if (isBlank(sheet)) return;
            if (isClearing) change(emptySheet(set, names.length));
            else setClearing(true);
          }}
        >
          <IconTrash size={20} aria-hidden="true" />
          {isClearing ? ui.clearSure : ui.clearSheet}
        </button>
      </div>
      {notice && (
        <p className="mt-notice" role="status">
          {notice}
        </p>
      )}
      {isReady && <PrintSheet sheet={sheet} lang={lang} ui={ui} format={format} nameOf={nameOf} />}
    </div>
  );
}

type PrintProps = Props & { sheet: Sheet; nameOf: (player: number) => string };

/** The sheet on paper, filled in as far as it is written. The screen never shows it. */
function PrintSheet({ sheet, lang, ui, format, nameOf }: PrintProps) {
  const totals = sheetTotals(sheet);
  const written = !isBlank(sheet);
  return createPortal(
    <div className="mt-sheets" lang={lang} aria-hidden="true">
      <h1 dir="auto">{`${ui.gameName} · ${ui.sheetTab}`}</h1>
      <table>
        <thead>
          <tr>
            <th>{ui.station}</th>
            {sheet.names.map((name, player) => (
              <th key={player} dir="auto">
                {name.trim() || (written ? nameOf(player) : '')}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {stationsOf(sheet.set).map((station) => (
            <tr key={station}>
              <th>
                <bdi dir="ltr">{`${format(station)}-${format(station)}`}</bdi>
              </th>
              {sheet.names.map((_, player) => {
                const pips = cellOf(sheet, station, player);
                return <td key={player}>{pips === null ? '' : format(pips)}</td>;
              })}
            </tr>
          ))}
          <tr>
            <th>{ui.total}</th>
            {totals.map((total, player) => (
              <td key={player}>{written ? format(total) : ''}</td>
            ))}
          </tr>
        </tbody>
      </table>
      <p dir="ltr">{`runlumi.app${window.location.pathname}`}</p>
    </div>,
    document.body,
  );
}
