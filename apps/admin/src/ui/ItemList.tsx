import { type Action, More, Row, SortList, useToast } from '@portfolio/admin-ui';
import type { Kind } from '@portfolio/content';
import { ChevronDown, ChevronUp, Copy, Eye, EyeOff, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { titleOf } from '../store/names.ts';
import { getState, order } from '../store/store.ts';
import type { Item } from '../store/types.ts';
import { useActions } from './actions.ts';

type Moves = { up: (() => void) | undefined; down: (() => void) | undefined };
/** What you can do with one row of a list. */
export function useRowActions() {
  const act = useActions();
  return (
    item: Item,
    {
      place,
      back,
      first = [],
      copy = true,
    }: { place?: Moves | undefined; back?: string; first?: Action[]; copy?: boolean } = {},
  ): Action[] => [
    ...first,
    place && { icon: ChevronUp, text: 'Move up', disabled: !place.up, onClick: () => place.up?.() },
    place && {
      icon: ChevronDown,
      text: 'Move down',
      disabled: !place.down,
      onClick: () => place.down?.(),
    },
    copy && { icon: Copy, text: 'Make a copy', onClick: () => act.copy(item) },
    {
      icon: item.hidden ? Eye : EyeOff,
      text: item.hidden ? 'Show on the website' : 'Hide from the website',
      onClick: () => act.hide([item], !item.hidden),
    },
    { icon: Trash2, text: 'Move to trash', red: true, onClick: () => act.remove([item], back) },
  ];
}

/** A list of items beside a form. It can be sorted, and every row has a menu. */
export function ItemList<K extends Kind>({
  items,
  on,
  pathOf,
  back,
  title,
  sub,
  before,
  after,
  first,
  sorted = true,
  low = false,
  copy = true,
  arrows = false,
}: {
  items: Item<K>[];
  on?: string | undefined;
  pathOf: (item: Item<K>) => string;
  /** Where to go when the open item is deleted. */
  back: string;
  title?: (item: Item<K>) => string;
  sub?: (item: Item<K>) => ReactNode;
  before?: (item: Item<K>, i: number) => ReactNode;
  after?: (item: Item<K>) => ReactNode;
  first?: (item: Item<K>) => Action[];
  sorted?: boolean;
  low?: boolean;
  copy?: boolean;
  arrows?: boolean;
}) {
  const go = useNavigate();
  const toast = useToast();
  const actions = useRowActions();
  const row = (item: Item<K>, i: number, place?: Parameters<typeof Row>[0]['place']) => {
    const one = item as unknown as Item;
    const name = title?.(item) || titleOf(one, getState().draft);
    return (
      <Row
        key={item.id}
        title={name}
        sub={sub?.(item)}
        before={before?.(item, i)}
        place={place}
        arrows={arrows}
        low={low}
        on={item.id === on}
        hidden={item.hidden}
        onOpen={() => go(pathOf(item))}
      >
        {after?.(item)}
        {item.hidden && <EyeOff size={18} aria-label="Hidden" />}
        <More
          name={name}
          actions={actions(one, {
            place,
            copy,
            ...(item.id === on && { back }),
            ...(first && { first: first(item) }),
          })}
        />
      </Row>
    );
  };
  return (
    <div className="flex flex-col gap-2">
      {sorted ? (
        <SortList
          items={items}
          idOf={(i) => i.id}
          onMove={(next) => {
            order(next.map((i) => i.id));
            toast({ text: 'New order kept in your draft' });
          }}
        >
          {(item, place, i) => row(item, i, place)}
        </SortList>
      ) : (
        items.map((item, i) => row(item, i))
      )}
    </div>
  );
}
