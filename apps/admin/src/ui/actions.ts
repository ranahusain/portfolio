import { useToast } from '@portfolio/admin-ui';
import type { Kind } from '@portfolio/content';
import { CircleCheck, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router';
import { count, nameFor, pathOf, titleOf, whatOf } from '../store/names.ts';
import {
  add,
  type Change,
  copy,
  find,
  freeSlug,
  getState,
  itemsOf,
  publish,
  remove,
  setItem,
  undo,
} from '../store/store.ts';
import type { Item } from '../store/types.ts';

/** Adds something new and opens it. */
export function useCreate() {
  const go = useNavigate();
  return (kind: 'project' | 'role' | 'milestone' | 'album' | 'award') => {
    const { draft } = getState();
    if (kind === 'project') return go('/projects/new');
    const more: Parameters<typeof add>[2] = {};
    if (kind === 'album') more.slug = freeSlug('album', 'new-album');
    if (kind === 'award') {
      const [group] = itemsOf(draft, 'award-group');
      more.parent_id = group?.id ?? add('award-group', { name: 'Awards' });
    }
    const id = add(kind as Kind, kind === 'album' ? { name: 'New album' } : {}, more);
    const made = find(getState().draft, id);
    if (made) go(pathOf(made));
  };
}

/** Copy, hide and delete, each with a message and a way back. */
export function useActions() {
  const toast = useToast();
  const go = useNavigate();
  return {
    copy(item: Item) {
      const id = copy(item.id);
      const made = find(getState().draft, id);
      if (made) go(pathOf(made));
      toast({ text: `A copy of “${titleOf(item, getState().draft)}” was made`, icon: CircleCheck });
    },
    hide(items: Item[], hidden: boolean) {
      for (const i of items) setItem(i.id, { hidden });
      const [first] = items;
      const name =
        items.length === 1 ? `“${titleOf(first, getState().draft)}”` : `${items.length} items`;
      toast({ text: hidden ? `${name} hidden from the website` : `${name} shown again` });
    },
    remove(items: Item[], then?: string) {
      const { draft } = getState();
      const [first] = items;
      const photos =
        first?.kind === 'album' ? draft.filter((i) => i.parent_id === first.id).length : 0;
      const name =
        items.length === 1
          ? `“${titleOf(first, draft)}”${photos ? ` and its ${count(photos, 'photo')}` : ''}`
          : `${items.length} items`;
      remove(
        items.map((i) => i.id),
        nameFor(draft),
      );
      if (then) go(then);
      toast({
        text: `${name} moved to trash. It stays there for 30 days.`,
        icon: Trash2,
        action: 'Undo',
        onAction: undo,
      });
    },
    async publish(changes: Change[], swap?: Map<string, Item>) {
      const { draft } = getState();
      const [first] = changes;
      const what =
        changes.length === 1 && first
          ? first.is === 'order'
            ? `${whatOf(first.now?.kind ?? 'page')} order`
            : titleOf(first.now ?? first.was, draft)
          : `${changes.length} changes`;
      // What went wrong is shown on the review screen.
      if (await publish(changes, what, swap)) toast({ text: 'Published. Visitors see it now.' });
      else go('/publish');
    },
  };
}
