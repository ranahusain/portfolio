import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  arrayMove,
  rectSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable';
import { ChevronDown, ChevronUp, GripVertical } from 'lucide-react';
import { type CSSProperties, type HTMLAttributes, type ReactNode, useId } from 'react';
import { Icon, IconButton } from './parts.tsx';

export type Place = {
  /** For the element that moves. */
  box: { ref: (node: HTMLElement | null) => void; style: CSSProperties; dragging: boolean };
  /** For the dots you drag. */
  handle: HTMLAttributes<HTMLElement>;
  /** Moves one place. Missing at the ends of the list. */
  up: (() => void) | undefined;
  down: (() => void) | undefined;
};

function Sortable({
  id,
  up,
  down,
  children,
}: Pick<Place, 'up' | 'down'> & { id: string; children: (place: Place) => ReactNode }) {
  const s = useSortable({ id });
  const move = s.transform && `translate(${s.transform.x}px, ${s.transform.y}px)`;
  const style = { transform: move ?? undefined, transition: s.transition };
  return children({
    box: { ref: s.setNodeRef, style, dragging: s.isDragging },
    handle: { ...s.attributes, ...s.listeners },
    up,
    down,
  });
}

/** A list that can be dragged. Every row also gets "up" and "down", for buttons. */
export function SortList<T>({
  items,
  idOf,
  onMove,
  children,
}: {
  items: T[];
  idOf: (item: T, i: number) => string;
  onMove: (items: T[]) => void;
  children: (item: T, place: Place, i: number) => ReactNode;
}) {
  const name = useId();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const ids = items.map(idOf);
  const go = (from: number, to: number) => () => onMove(arrayMove(items, from, to));
  return (
    <DndContext
      id={name}
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={({ active, over }) => {
        const from = ids.indexOf(String(active.id));
        const to = over ? ids.indexOf(String(over.id)) : -1;
        if (from !== to && to >= 0) go(from, to)();
      }}
    >
      <SortableContext items={ids} strategy={rectSortingStrategy}>
        {items.map((item, i) => (
          <Sortable
            key={ids[i]}
            id={ids[i] ?? ''}
            up={i > 0 ? go(i, i - 1) : undefined}
            down={i < items.length - 1 ? go(i, i + 1) : undefined}
          >
            {(place) => children(item, place, i)}
          </Sortable>
        ))}
      </SortableContext>
    </DndContext>
  );
}

export function Arrows({ name, place }: { name: string; place: Pick<Place, 'up' | 'down'> }) {
  return (
    <span className="flex">
      <IconButton
        icon={ChevronUp}
        name={`Move ${name} up`}
        disabled={!place.up}
        onClick={place.up}
      />
      <IconButton
        icon={ChevronDown}
        name={`Move ${name} down`}
        disabled={!place.down}
        onClick={place.down}
      />
    </span>
  );
}

export function Grab({ name, place }: { name: string; place: Place }) {
  return (
    <button type="button" {...place.handle} className="grab" aria-label={`Drag ${name}`}>
      <Icon of={GripVertical} size={18} />
    </button>
  );
}

export function Row({
  title,
  sub,
  place,
  arrows = false,
  before,
  on = false,
  hidden = false,
  low = false,
  onOpen,
  children,
}: {
  title: string;
  sub?: ReactNode;
  place?: Place | undefined;
  arrows?: boolean;
  before?: ReactNode;
  on?: boolean;
  hidden?: boolean;
  low?: boolean;
  onOpen?: (() => void) | undefined;
  children?: ReactNode;
}) {
  const text = (
    <>
      <span className="block">{title}</span>
      {sub && <span className="small block">{sub}</span>}
    </>
  );
  return (
    <div
      ref={place?.box.ref}
      style={place?.box.style}
      className={`row ${low ? 'row-low' : ''}`}
      data-on={on || undefined}
      data-hidden={hidden || undefined}
      data-dragging={place?.box.dragging || undefined}
    >
      {place ? <Grab name={title} place={place} /> : <span className="w-1.5" />}
      {before}
      {onOpen ? (
        <button
          type="button"
          className="row-text min-h-11"
          aria-current={on || undefined}
          onClick={onOpen}
        >
          {text}
        </button>
      ) : (
        <div className="row-text">{text}</div>
      )}
      {children}
      {arrows && place && <Arrows name={title} place={place} />}
    </div>
  );
}
