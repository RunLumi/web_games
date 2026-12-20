export type SchemaApplicationCategory = 'GameApplication';

type RawCategory = {
  id: string;
  order: number;
  icon: string;
  schemaCategory: SchemaApplicationCategory;
};

/** Twelve focused game categories for the scored idea registry. */
export const categoryList = [
  { id: 'logic', order: 10, icon: 'puzzle', schemaCategory: 'GameApplication' },
  { id: 'two-player', order: 20, icon: 'users', schemaCategory: 'GameApplication' },
  { id: 'skill-tests', order: 30, icon: 'target', schemaCategory: 'GameApplication' },
  { id: 'word', order: 40, icon: 'book', schemaCategory: 'GameApplication' },
  { id: 'party', order: 50, icon: 'confetti', schemaCategory: 'GameApplication' },
  { id: 'arcade', order: 60, icon: 'device-gamepad-2', schemaCategory: 'GameApplication' },
  { id: 'daily', order: 70, icon: 'calendar', schemaCategory: 'GameApplication' },
  { id: 'solitaire', order: 80, icon: 'cards', schemaCategory: 'GameApplication' },
  { id: 'idle', order: 90, icon: 'clock', schemaCategory: 'GameApplication' },
  { id: 'sorting', order: 100, icon: 'arrows-sort', schemaCategory: 'GameApplication' },
  { id: 'board', order: 110, icon: 'chess', schemaCategory: 'GameApplication' },
  { id: 'challenges', order: 120, icon: 'link', schemaCategory: 'GameApplication' },
] as const satisfies readonly RawCategory[];

export type CategoryId = (typeof categoryList)[number]['id'];

export type CategoryDefinition = Omit<RawCategory, 'id'> & { id: CategoryId };

export const categoryIds = categoryList.map((c) => c.id) as readonly CategoryId[];

export const categoryMap: ReadonlyMap<string, CategoryDefinition> = new Map(
  categoryList.map((c) => [c.id, c]),
);

export function isCategoryId(value: string): value is CategoryId {
  return categoryMap.has(value);
}

export function getCategory(id: CategoryId): CategoryDefinition {
  const found = categoryMap.get(id);
  if (!found) throw new Error('Unknown category: ' + id);
  return found;
}
