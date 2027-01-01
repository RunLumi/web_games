import type { Meta } from '../../lib/model';

export default {
  kind: 'game',
  published: true,
  translationStatus: 'machine-draft',
  playableIn: ['vi'],
  dailyIn: ['vi'],
  category: 'daily',
  tags: ['daily-word', 'vietnamese', 'word-guess', 'short-round', 'no-backend'],
  order: 1005,
  icon: 'calendar',
} satisfies Meta;
