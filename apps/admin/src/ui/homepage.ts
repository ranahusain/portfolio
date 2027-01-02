import { add, change, getState, itemsOf } from '../store/store.ts';
import type { Item } from '../store/types.ts';

type Sect = Item<'section'>;
const best = 5;
export const homeLimit = best;

const homeSections = (draft: Item[]): Sect[] => {
  const home = itemsOf(draft, 'page').find((p) => p.data.use === 'home');
  return home
    ? itemsOf(draft, 'section', home.id).filter(
        (s) => s.data.type === 'project' || s.data.type === 'project-pair',
      )
    : [];
};
const idsOf = (s: Sect) =>
  s.data.type === 'project'
    ? [s.data.project.item]
    : s.data.type === 'project-pair'
      ? s.data.projects.map((p) => p.item)
      : [];
/** The projects on the homepage, in the order visitors see them. */
export const onHome = (draft: Item[]): string[] => homeSections(draft).flatMap(idsOf);

/** Gives the places on the homepage to projects in a new order. The places keep their look. */
export function sortHome(ids: string[]) {
  const { draft } = getState();
  const next = [...ids];
  const filled = new Map(
    homeSections(draft).map((s) => {
      const mine = idsOf(s).map(() => ({ item: next.shift() ?? '' }));
      const data =
        s.data.type === 'project' ? { ...s.data, project: mine[0] } : { ...s.data, projects: mine };
      return [s.id, { ...s, data } as unknown as Item];
    }),
  );
  change({ draft: draft.map((i) => filled.get(i.id) ?? i) });
}
export function takeOffHome(ids: string[]) {
  const { draft } = getState();
  const next = draft.flatMap((i) => {
    if (i.kind !== 'section') return [i];
    const s = i as unknown as Sect;
    const mine = idsOf(s);
    if (!mine.some((id) => ids.includes(id))) return [i];
    const left = s.data.type === 'project-pair' ? mine.filter((id) => !ids.includes(id)) : [];
    if (!left.length) return [];
    return [
      { ...s, data: { ...s.data, projects: left.map((item) => ({ item })) } } as unknown as Item,
    ];
  });
  change({ draft: next });
}
export function putOnHome(id: string) {
  const { draft } = getState();
  const home = itemsOf(draft, 'page').find((p) => p.data.use === 'home');
  if (!home) return;
  const after = homeSections(draft).at(-1)?.id;
  add(
    'section',
    { type: 'project', project: { item: id } },
    { parent_id: home.id, ...(after && { after }) },
  );
}
