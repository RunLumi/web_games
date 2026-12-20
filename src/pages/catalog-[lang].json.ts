import { activeLocales, card, gamesForLocale } from '../lib/catalog';
import type { LocaleId } from '../lib/model';

export const getStaticPaths = () => activeLocales.map((lang) => ({ params: { lang } }));

export function GET({ params }: { params: { lang: LocaleId } }) {
  return Response.json(gamesForLocale(params.lang).map((game) => card(game, params.lang)));
}
