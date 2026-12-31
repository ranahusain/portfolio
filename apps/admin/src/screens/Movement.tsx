import {
  Button,
  Group,
  Icon,
  Notice,
  Panel,
  Segments,
  SliderField,
  TextButton,
  Toggle,
  usePhone,
} from '@portfolio/admin-ui';
import picture from '@portfolio/site-ui/stack.webp';
import type { Layer, startStack } from '@portfolio/site-ui/stack3d';
import { Gauge, Leaf, MousePointer2, Pause, RotateCcw, Wind } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { itemsOf, single, useStore } from '../store/store.ts';
import type { Item } from '../store/types.ts';
import { Editor, ItemFoot, ItemStatus } from '../ui/Editor.tsx';
import { type Bound, bind } from '../ui/fields.tsx';
import { Saved } from '../ui/Layout.tsx';

type Data = Item<'movement'>['data'];

const amounts = [
  ['full', 'Full', 'Everything moves, including the 3D stack', Wind],
  ['gentle', 'Gentle', 'Short, small movements only', Leaf],
  ['off', 'Off', 'A still website', Pause],
] as const;

const leaf = 'absolute rounded-[10px_3px]';
const kinds: [path: keyof Data, name: string, text: string, drawing: ReactNode][] = [
  [
    'smoothScroll',
    'Smooth scrolling',
    'The page glides instead of jumping',
    <>
      <span className={`${leaf} top-2.5 left-[30px] h-[46px] w-11 bg-sage`} />
      <span className="absolute top-2 right-2.5 h-[50px] w-1 rounded bg-[#d5dccb]" />
      <span className="absolute top-5 right-2.5 h-[18px] w-1 rounded bg-forest" />
    </>,
  ],
  [
    'holdProjects',
    'Projects hold in place',
    'The screenshot rises while the text waits',
    <>
      <span className="absolute top-[18px] left-2.5 h-[7px] w-[34px] rounded bg-moss" />
      <span className={`${leaf} top-[26px] right-2.5 h-[46px] w-[42px] bg-sage`} />
      <span
        className={`${leaf} top-3 right-2.5 h-[46px] w-[42px] border-[1.5px] border-dashed border-moss`}
      />
    </>,
  ],
  [
    'drawStems',
    'Stem lines draw themselves',
    'In “How I work” and the timeline',
    <svg key="s" width="104" height="66" viewBox="0 0 104 66" fill="none" aria-hidden="true">
      <path d="M0 36c14 0 14-12 28-12s14 16 28 16 10-8 16-10" stroke="#4F6E4B" strokeWidth="3" />
      <path d="M72 30c10-4 20 0 32 4" stroke="#B4C4A4" strokeWidth="3" strokeDasharray="4 5" />
    </svg>,
  ],
  [
    'openPhotos',
    'Photos open full screen',
    'They grow from where you tapped',
    <>
      <span className="absolute top-9 left-3 h-5 w-6 rounded-[6px_2px] bg-sage" />
      <span className="absolute top-2 left-10 h-12 w-[54px] rounded-[12px_3px] border-[1.5px] border-dashed border-moss" />
    </>,
  ],
  [
    'hover',
    'Buttons react to the pointer',
    'A soft colour change',
    <>
      <span className="absolute top-5 left-[18px] h-[26px] w-[68px] rounded-[12px_3px] bg-moss" />
      <span className="absolute top-9 left-[70px] text-ink">
        <Icon of={MousePointer2} size={18} />
      </span>
    </>,
  ],
];

const speeds = [
  ['Fast', 'Opens quickly almost everywhere'],
  ['Good', 'Opens quickly on most phones'],
  ['Slow on older phones', 'The 3D stack is heavy on phones. Use the still picture.'],
] as const;
export const speedOf = ({ amount, stack }: Data) =>
  !stack.show || amount === 'off' ? 0 : stack.phones === '3d' ? 2 : 1;

function Speed({ b, data }: { b: Bound; data: Data }) {
  const level = speedOf(data);
  const [name, text] = speeds[level] ?? speeds[0];
  return (
    <Panel>
      <div className="flex items-center gap-3">
        <Icon of={Gauge} size={24} />
        <div className="flex-1" role="status">
          <div className="font-medium">{name}</div>
          <div className="small">{text}</div>
        </div>
      </div>
      <div className="flex gap-1">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className={`h-2 flex-1 rounded ${i < 3 - level ? 'bg-moss' : 'bg-[#e1e6d9]'}`}
          />
        ))}
      </div>
      {level === 2 && (
        <TextButton className="self-start" onClick={() => b.set('stack.phones', 'picture')}>
          Use the still picture on phones
        </TextButton>
      )}
    </Panel>
  );
}

/** The real 3D stack from the website. It opens each time you press "Play again". */
function StackPreview({ data }: { data: Data }) {
  const { draft } = useStore();
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const running = useRef<ReturnType<typeof startStack> | null>(null);
  const [state, setState] = useState<'still' | 'moving' | 'cannot'>('still');
  const { show, turn, open } = data.stack;
  const moving = show && data.amount !== 'off';
  const layers = JSON.stringify(
    itemsOf(draft, 'skill-layer').map(({ data: l }) => ({ colour: l.colour, surface: l.surface })),
  );
  useEffect(() => {
    if (!moving) return;
    let gone = false;
    const begin = async () => {
      try {
        const { startStack } = await import('@portfolio/site-ui/stack3d');
        if (gone || !canvas.current || !box.current) return;
        const made = startStack({
          canvas: canvas.current,
          layers: JSON.parse(layers) as Layer[],
          turn,
          open,
        });
        running.current = made;
        made.size(box.current.clientWidth);
        made.show(true);
        made.open(0, true);
        made.open(1);
        setState('moving');
      } catch {
        if (!gone) setState('cannot');
      }
    };
    begin();
    return () => {
      gone = true;
      running.current?.stop();
      running.current = null;
      setState('still');
    };
  }, [moving, layers, turn, open]);
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <span className="font-medium">Preview</span>
        <Button
          icon={RotateCcw}
          disabled={state !== 'moving'}
          onClick={() => {
            running.current?.open(0, true);
            setTimeout(() => running.current?.open(1), 250);
          }}
        >
          Play again
        </Button>
      </div>
      <div
        className="flex h-[360px] items-center justify-center rounded-[10px] bg-mist"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          running.current?.look(
            ((e.clientX - r.left) / r.width) * 2 - 1,
            ((e.clientY - r.top) / r.height) * 2 - 1,
          );
        }}
      >
        <div ref={box} className="relative w-[240px]">
          <img
            src={picture}
            alt="The 3D stack, five layers above each other"
            className={state === 'moving' ? 'invisible' : ''}
          />
          {/* biome-ignore lint/a11y/noAriaHiddenOnFocusable: a canvas without tabindex takes no focus */}
          <canvas
            key={`${turn}${open}${moving}${layers.length}`}
            ref={canvas}
            aria-hidden="true"
            className={`absolute inset-0 size-full ${state === 'moving' ? '' : 'invisible'}`}
          />
        </div>
      </div>
      {state === 'cannot' && (
        <Notice>
          You’re seeing the still picture. This browser can’t draw 3D. Visitors with the same
          problem see this picture too.
        </Notice>
      )}
    </>
  );
}

const opens = ['small', 'normal', 'wide'] as const;
function StackPanel({ b, data }: { b: Bound; data: Data }) {
  const off = data.amount === 'off';
  const { show, turn, open } = data.stack;
  return (
    <Panel title="3D stack">
      <Toggle {...b.flag('stack.show', 'Show the 3D stack')} disabled={off} />
      <SliderField
        label="Turns with the mouse"
        max={15}
        value={turn}
        words={turn ? `Up to ${turn} ${turn === 1 ? 'degree' : 'degrees'}` : 'Stays still'}
        disabled={off || !show}
        onChange={(v) => b.set('stack.turn', v)}
      />
      <SliderField
        label="Layers open"
        max={2}
        value={opens.indexOf(open)}
        words={{ small: 'A little', normal: 'Normal', wide: 'Wide' }[open]}
        disabled={off || !show}
        onChange={(v) => b.set('stack.open', opens[v])}
      />
      <Group label="On phones">
        <Segments
          name="On phones"
          wide
          options={[
            ['3d', '3D'],
            ['picture', 'Still picture'],
          ]}
          {...b.pick<Data['stack']['phones']>('stack.phones')}
        />
      </Group>
    </Panel>
  );
}

export function MovementScreen() {
  const { draft } = useStore();
  const phone = usePhone();
  const item = single(draft, 'movement');
  if (!item) return null;
  const b = bind(item as Item);
  const { data } = item;
  const off = data.amount === 'off';
  const speed = <Speed b={b} data={data} />;
  const stack = <StackPanel b={b} data={data} />;
  return (
    <Editor
      title="Movement"
      back="/more"
      right={<Saved />}
      form={
        <>
          <span className="flex">
            <ItemStatus item={item as Item} />
          </span>
          {phone && speed}
          <h2>How much should move?</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {amounts.map(([v, name, text, icon]) => (
              <button
                key={v}
                type="button"
                className="card p-4 text-left"
                aria-pressed={v === data.amount}
                onClick={() => b.set('amount', v)}
              >
                <Icon of={icon} size={24} />
                <h3>{name}</h3>
                <span className="small">{text}</span>
              </button>
            ))}
          </div>
          {off && (
            <Notice>
              The switches below are off for now. Your choices come back if you turn movement on
              again.
            </Notice>
          )}
          <div className={off ? 'opacity-50' : ''}>
            {kinds.map(([path, name, text, drawing]) => (
              <div key={path} className="border-b border-[#e4e8dc] py-2">
                <Toggle
                  {...b.flag(path, name, text)}
                  disabled={off}
                  before={
                    <span className="relative h-[66px] w-[104px] flex-none overflow-hidden rounded-lg bg-mist">
                      {drawing}
                    </span>
                  }
                />
              </div>
            ))}
          </div>
          {phone && stack}
          <Notice>
            Always on: if a visitor’s phone or computer is set to reduce motion, they get a still
            site. This can’t be turned off.
          </Notice>
          <ItemFoot item={item as Item} noun="movement" />
        </>
      }
      {...(!phone && {
        side: (
          <div className="flex w-[min(440px,38vw)] flex-col gap-4">
            {speed}
            <StackPreview data={data} />
            {stack}
          </div>
        ),
      })}
      {...(phone && { preview: { shown: {} } })}
    />
  );
}
