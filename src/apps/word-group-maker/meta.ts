import type { Meta } from '../../lib/model';

export default {
  kind: 'game',
  published: true,
  translationStatus: 'machine-draft',
  dailyIn: ['en', 'de', 'es-419', 'es-es', 'pt-br', 'pt-pt', 'fr', 'it', 'tr', 'nl', 'pl', 'sv', 'ru'],
  category: 'challenges',
  tags: ['custom-puzzle', 'word-groups', 'link-challenge', 'no-backend'],
  order: 1002,
  icon: 'layout-grid',
} satisfies Meta;
