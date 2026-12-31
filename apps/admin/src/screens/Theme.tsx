import {
  Ask,
  Button,
  Chosen,
  Group,
  Icon,
  IconButton,
  Notice,
  Overlay,
  OverlayTitle,
  Panel,
  Segments,
  SliderField,
  Status,
  Tabs,
  TextField,
  usePhone,
  useToast,
} from '@portfolio/admin-ui';
import { schemas } from '@portfolio/content';
import {
  Bookmark,
  CircleCheck,
  Copy,
  Monitor,
  Palette,
  Pencil,
  Smartphone,
  Trash2,
  Undo2,
} from 'lucide-react';
import { type PointerEvent, useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  type ColourName,
  type Colours,
  closest,
  colourNames,
  contrast,
  enough,
  fromHsv,
  onForest,
  toHsv,
  unreadable,
} from '../store/contrast.ts';
import { themes } from '../store/fromSite.ts';
import { dayText } from '../store/names.ts';
import { add, edit, getState, itemsOf, setAt, today, undo, useStore } from '../store/store.ts';
import type { Item } from '../store/types.ts';
import { useActions } from '../ui/actions.ts';
import { Editor, ItemFoot, ItemStatus, PhonePreview } from '../ui/Editor.tsx';
import { Saved } from '../ui/Layout.tsx';
import { type Device, SiteFrame } from '../ui/SiteFrame.tsx';
import { useTab } from '../ui/useTab.ts';

type Theme = Item<'theme'>;
type Data = Theme['data'];
const about: Record<string, string> = {
  'Natural Modern': 'The original look',
  River: 'Cool and quiet',
  Clay: 'Warm and earthy',
  'Night garden': 'Dark background',
};
const same = (a: Colours, b: Colours) => colourNames.every(([n]) => a[n] === b[n]);

/** Every theme is saved here before it goes away, so a look is never lost. */
function keepAsMine(data: Data, name = data.name) {
  const mine = itemsOf(getState().draft, 'theme').filter((t) => !t.data.inUse);
  const has = mine.some(
    (t) =>
      JSON.stringify({ ...t.data, name: '' }) ===
      JSON.stringify({ ...data, name: '', inUse: false }),
  );
  if (!has) {
    const id = add('theme', { ...data, name, inUse: false });
    edit(id, (d) => d);
  }
}

const Stripe = ({ of, height = 46 }: { of: string[]; height?: number }) => (
  <span className="flex overflow-hidden rounded-[14px_4px]" style={{ height }}>
    {of.map((c, i) => (
      <span key={i} className="flex-1" style={{ background: c }} />
    ))}
  </span>
);
const five = (c: Colours) => [c.paper, c['sage-light'], c.moss, c.forest, c.pollen];

function Themes({ now }: { now: Theme }) {
  const { draft, edited } = useStore();
  const act = useActions();
  const toast = useToast();
  const [naming, setNaming] = useState('');
  const mine = itemsOf(draft, 'theme').filter((t) => !t.data.inUse);
  const use = (data: object, name: string) => {
    edit<'theme'>(now.id, () => schemas.theme.parse({ ...data, inUse: true }));
    toast({ text: `“${name}” is in your draft`, action: 'Undo', onAction: undo });
  };
  return (
    <>
      <p>Pick a starting point. Your words, photos and layout stay the same.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {themes.map((t) => {
          const on = same(t.colours, now.data.colours);
          return (
            <button
              key={t.name}
              type="button"
              className="card gap-2.5"
              aria-pressed={on}
              onClick={() => on || use(t, t.name)}
            >
              <Stripe of={five(t.colours)} />
              <span className="flex items-center gap-2">
                <span className="flex-1 text-left">
                  <span className="block font-medium">{t.name}</span>
                  <span className="small block">{on ? 'Used now' : about[t.name]}</span>
                </span>
                {on && <Icon of={CircleCheck} />}
              </span>
            </button>
          );
        })}
      </div>
      <Panel title="My themes">
        {!mine.length && (
          <p className="-mt-2">Change some colours, then save the look here to use it again.</p>
        )}
        {mine.map((t) => (
          <div key={t.id} className="flex flex-wrap items-center gap-3">
            <span className="w-[84px] flex-none">
              <Stripe of={five(t.data.colours)} height={36} />
            </span>
            <div className="min-w-[120px] flex-1">
              {naming === t.id ? (
                <TextField
                  label="Name of this theme"
                  hideLabel
                  autoFocus
                  value={t.data.name}
                  limit={30}
                  onChange={(name) => setAt(t.id, 'name', name)}
                  onEnter={() => setNaming('')}
                />
              ) : (
                <div className="font-medium">{t.data.name || 'Without a name'}</div>
              )}
              <div className="small">Saved {dayText(edited[t.id] ?? today())}</div>
            </div>
            <Button onClick={() => use(t.data, t.data.name)}>Use</Button>
            <span className="flex">
              <IconButton
                icon={Pencil}
                name={`Rename ${t.data.name}`}
                onClick={() => setNaming(naming === t.id ? '' : t.id)}
              />
              <IconButton
                icon={Copy}
                name={`Copy ${t.data.name}`}
                onClick={() => {
                  const id = add('theme', { ...t.data, name: `${t.data.name} copy`.slice(0, 30) });
                  edit(id, (d) => d);
                }}
              />
              <IconButton
                icon={Trash2}
                name={`Move ${t.data.name} to trash`}
                onClick={() => act.remove([t as Item])}
              />
            </span>
          </div>
        ))}
      </Panel>
    </>
  );
}

/** Drag in the square for strength and brightness, and on the bar for the colour itself. */
function Picker({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  const [hsv, setHsv] = useState(() => toHsv(value));
  const [code, setCode] = useState(value);
  // Black and grey have no hue, so the bar keeps the last one unless the colour came from outside.
  if (fromHsv(...hsv) !== value && toHsv(value).some((v, i) => Math.abs(v - (hsv[i] ?? 0)) > 2)) {
    setHsv(toHsv(value));
  }
  useEffect(() => setCode(value), [value]);
  const [h, s, v] = hsv;
  const go = (next: [number, number, number]) => {
    setHsv(next);
    onChange(fromHsv(...next));
  };
  const drag = (e: PointerEvent<HTMLElement>) => {
    if (e.type === 'pointerdown') e.currentTarget.setPointerCapture(e.pointerId);
    else if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const box = e.currentTarget.getBoundingClientRect();
    const part = (n: number) => Math.min(1, Math.max(0, n));
    go([h, part((e.clientX - box.left) / box.width), 1 - part((e.clientY - box.top) / box.height)]);
  };
  const right = /^#[0-9a-f]{6}$/i.test(code);
  return (
    <>
      <button
        type="button"
        aria-label="Strength and brightness. Use the arrow keys."
        className="relative block h-[150px] w-full cursor-crosshair touch-none rounded-[10px]"
        style={{
          background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${h} 100% 50%))`,
        }}
        onPointerDown={drag}
        onPointerMove={drag}
        onKeyDown={(e) => {
          const way = {
            ArrowLeft: [-1, 0],
            ArrowRight: [1, 0],
            ArrowUp: [0, 1],
            ArrowDown: [0, -1],
          }[e.key];
          if (!way) return;
          e.preventDefault();
          const step = (n: number, by = 0) => Math.min(1, Math.max(0, n + by * 0.02));
          go([h, step(s, way[0]), step(v, way[1])]);
        }}
      >
        <span
          className="absolute -mt-3 -ml-3 size-6 rounded-full border-[3px] border-white shadow-[0_0_0_1px_#17251d]"
          style={{ left: `${s * 100}%`, top: `${(1 - v) * 100}%`, background: value }}
        />
      </button>
      <input
        type="range"
        min={0}
        max={359}
        value={Math.round(h)}
        aria-label="Colour"
        className="slider"
        style={{
          background:
            'linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00) center / 100% 14px no-repeat',
        }}
        onChange={(e) => go([Number(e.target.value), s, v])}
      />
      <TextField
        label="Colour code"
        value={code}
        wrong={right ? undefined : 'Write six letters or numbers after #, such as #1F4431.'}
        onChange={(text) => {
          const next = `#${text.replace(/[^0-9a-f]/gi, '').slice(0, 6)}`.toUpperCase();
          setCode(next);
          if (next.length === 7) onChange(next);
        }}
      />
    </>
  );
}

function ColourProblem({ theme }: { theme: Theme }) {
  const [first] = unreadable(theme.data.colours);
  if (!first) return null;
  const now = theme.data.colours[first.name];
  const better = closest(now, first.beside);
  const asText = ['ink', 'body', 'moss'].includes(first.name);
  const show = (colour: string) => (
    <span
      className="block rounded-[18px_5px] p-5 text-lg"
      style={
        asText
          ? { background: first.beside, color: colour }
          : { background: colour, color: first.beside }
      }
    >
      View projects
    </span>
  );
  return (
    <Panel>
      <Notice is="wrong">
        {first.text} is hard to read. The theme can’t be published until it is fixed.
      </Notice>
      <div className="grid gap-4 sm:grid-cols-2">
        <span className="flex flex-col gap-2">
          <span className="small">Your colour</span>
          {show(now)}
        </span>
        <span className="flex flex-col gap-2">
          <span className="small">Closest one that works</span>
          {show(better)}
        </span>
      </div>
      <Button
        look="main"
        className="self-start"
        onClick={() => setAt(theme.id, `colours.${first.name}`, better)}
      >
        Fix it for me
      </Button>
    </Panel>
  );
}

function ColourList({ theme }: { theme: Theme }) {
  const { colours } = theme.data;
  const phone = usePhone();
  const [open, setOpen] = useTab<ColourName | ''>('', 'colour');
  const wrong = unreadable(colours);
  const checked = ['forest', 'deep', 'pollen', 'ink', 'body', 'moss'];
  return (
    <div>
      {colourNames.map(([name, text, use]) => {
        const problem = wrong.find((u) => u.name === name);
        return (
          <div key={name} className="line flex-wrap">
            <span
              className="size-11 flex-none rounded-[14px_4px] border border-[#a9b79f]"
              style={{ background: colours[name] }}
            />
            <div className="min-w-0 flex-1">
              <div className="font-medium">{text}</div>
              <div className="small">{use}</div>
            </div>
            {problem ? (
              <Status is="problem">Hard to read</Status>
            ) : (
              checked.includes(name) &&
              !phone && (
                <span className="small flex items-center gap-1 text-[#25502f]">
                  <Icon of={CircleCheck} size={15} />
                  Easy to read
                </span>
              )
            )}
            <IconButton
              icon={Pencil}
              name={open === name ? `Close ${text}` : `Change ${text}`}
              aria-expanded={open === name}
              onClick={() => setOpen(open === name ? '' : name)}
            />
            {open === name && (
              <div className="flex w-full flex-col gap-3 pb-3">
                <Picker
                  value={colours[name]}
                  onChange={(hex) => setAt(theme.id, `colours.${name}`, hex)}
                />
                {problem ? (
                  <Notice is="wrong">
                    {problem.text}: too close to each other. Text needs more difference.
                  </Notice>
                ) : (
                  (name === 'forest' || name === 'deep') &&
                  contrast(colours[name], onForest(colours)) >= enough && (
                    <Notice is="good">Text on {text}: easy to read.</Notice>
                  )
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

const pairs = [
  ['hedvig-instrument', 'Hedvig Letters Serif and Instrument Sans', 'The original pair'],
  ['fraunces-figtree', 'Fraunces and Figtree', 'Rounder, more playful'],
  ['newsreader-public', 'Newsreader and Public Sans', 'Quieter, like a book'],
] as const;
const cuts = [
  ['leaf', 'Leaf cut', '20px 5px'],
  ['soft', 'Soft', '14px'],
  ['square', 'Square', '2px'],
] as const;
const strengths = ['small', 'medium', 'large'] as const;

function Shape({ theme }: { theme: Theme }) {
  const { data } = theme;
  const set = (path: keyof Data) => (value: string) => setAt(theme.id, path, value);
  const strength = strengths.indexOf(data.cornerStrength);
  return (
    <>
      <Group label="Font pair">
        <div className="flex flex-col gap-2">
          {pairs.map(([v, name, text]) => (
            <button
              key={v}
              type="button"
              className="card flex-row items-center text-left"
              aria-pressed={v === data.fonts}
              onClick={() => set('fonts')(v)}
            >
              <Chosen on={v === data.fonts} />
              <span className="flex-1">
                <span className="block font-medium">{name}</span>
                <span className="small block">{v === data.fonts ? 'Used now' : text}</span>
              </span>
            </button>
          ))}
        </div>
      </Group>
      <Group label="Text size">
        <Segments
          name="Text size"
          wide
          value={data.size}
          options={[
            ['smaller', 'Smaller'],
            ['normal', 'Normal'],
            ['larger', 'Larger'],
          ]}
          onChange={set('size')}
        />
      </Group>
      <Group label="Corners">
        <div className="grid grid-cols-3 gap-2">
          {cuts.map(([v, name, radius]) => (
            <button
              key={v}
              type="button"
              className="card p-2.5"
              aria-pressed={v === data.corners}
              onClick={() => set('corners')(v)}
            >
              <span className="h-[46px] w-full bg-sage" style={{ borderRadius: radius }} />
              <span className="text-sm font-medium">{name}</span>
            </button>
          ))}
        </div>
      </Group>
      <SliderField
        label="How strong"
        max={2}
        value={strength}
        words={{ small: 'Small', medium: 'Medium', large: 'Large' }[data.cornerStrength]}
        disabled={data.corners !== 'leaf'}
        onChange={(n) => set('cornerStrength')(strengths[n] ?? 'medium')}
      />
      <Group label="Shadow">
        <Segments
          name="Shadow"
          wide
          value={data.shadow}
          options={[
            ['none', 'None'],
            ['soft', 'Soft'],
            ['stronger', 'Stronger'],
          ]}
          onChange={set('shadow')}
        />
      </Group>
      <Group label="Space between sections">
        <Segments
          name="Space between sections"
          wide
          value={data.space}
          options={[
            ['tighter', 'Tighter'],
            ['normal', 'Normal'],
            ['wider', 'Wider'],
          ]}
          onChange={set('space')}
        />
      </Group>
    </>
  );
}

const versions = [
  ['now', 'Now'],
  ['mine', 'With my changes'],
] as const;
function Before() {
  const [which, setWhich] = useState<'now' | 'mine'>('mine');
  const [device, setDevice] = useState<Device>('computer');
  return (
    <div className="flex w-[min(600px,40vw)] flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segments name="Which look" value={which} options={versions} onChange={setWhich} />
        <Segments
          name="Screen size"
          value={device}
          options={[
            { value: 'computer', text: 'Computer', icon: Monitor, iconOnly: true },
            { value: 'phone', text: 'Phone', icon: Smartphone, iconOnly: true },
          ]}
          onChange={setDevice}
        />
      </div>
      <div className={device === 'phone' ? 'mx-auto w-[340px] max-w-full' : ''}>
        <SiteFrame device={device} height={760} shown={{ live: which === 'now' }} />
      </div>
    </div>
  );
}
/** On phones, both looks under each other. */
function Compare({ onClose }: { onClose: () => void }) {
  return (
    <Overlay as="sheet" name="Before and after" onClose={onClose}>
      <OverlayTitle onClose={onClose}>Before and after</OverlayTitle>
      {versions.map(([v, text]) => (
        <div key={v} className="flex flex-col gap-2">
          <span className="font-medium">{text}</span>
          <SiteFrame device="phone" height={300} shown={{ live: v === 'now' }} name={text} />
        </div>
      ))}
    </Overlay>
  );
}

export function ThemeScreen() {
  const { draft } = useStore();
  const [tab, setTab] = useTab<'themes' | 'colours' | 'shape'>('themes');
  const [doing, setDoing] = useState<'back' | 'save' | 'compare' | 'preview' | null>(null);
  const [name, setName] = useState('');
  const phone = usePhone();
  const go = useNavigate();
  const toast = useToast();
  const all = itemsOf(draft, 'theme');
  const theme = all.find((t) => t.data.inUse) ?? all[0];
  if (!theme) return null;
  const [original] = themes;
  const wrong = unreadable(theme.data.colours).length > 0;
  if (doing === 'preview') return <PhonePreview shown={{}} onClose={() => setDoing(null)} />;
  const back = (
    <Button look="quiet" icon={Undo2} wide={phone} onClick={() => setDoing('back')}>
      Back to the original
    </Button>
  );
  const save = (
    <Button
      icon={Bookmark}
      wide={phone}
      onClick={() => {
        setName('');
        setDoing('save');
      }}
    >
      Save as my theme
    </Button>
  );
  return (
    <>
      <Editor
        title="Theme"
        back="/more"
        right={
          <>
            {back}
            {save}
          </>
        }
        phoneRight={
          <IconButton icon={Monitor} name="Preview" onClick={() => setDoing('preview')} />
        }
        phoneActions={
          <>
            <Button onClick={() => setDoing('compare')}>Compare</Button>
            <Button look="main" onClick={() => go('/publish')}>
              Publish
            </Button>
          </>
        }
        form={
          <>
            {phone && (
              <div className="-mx-4 -mt-[18px]">
                <SiteFrame device="phone" height={220} />
              </div>
            )}
            <Tabs
              name="Theme"
              value={tab}
              tabs={[
                ['themes', 'Themes'],
                ['colours', 'Colours'],
                ['shape', 'Type and shape'],
              ]}
              onChange={setTab}
            />
            <div className="flex flex-wrap items-center gap-2">
              <ItemStatus item={theme as Item} />
              <Saved />
            </div>
            {wrong && <ColourProblem theme={theme} />}
            {tab === 'themes' && <Themes now={theme} />}
            {tab === 'colours' && <ColourList theme={theme} />}
            {tab === 'shape' && <Shape theme={theme} />}
            <ItemFoot item={theme as Item} noun="theme" />
            {phone && (
              <>
                {save}
                {back}
              </>
            )}
          </>
        }
        {...(!phone && { side: <Before /> })}
      />
      {doing === 'compare' && <Compare onClose={() => setDoing(null)} />}
      {doing === 'back' && (
        <Ask
          title="Go back to the original look?"
          text={`Colours, fonts and shapes return to ${original.name}. Your current look is saved in My themes first.`}
          yes="Go back"
          onNo={() => setDoing(null)}
          onYes={() => {
            keepAsMine(theme.data, `My look, ${dayText(today())}`);
            edit<'theme'>(theme.id, () => schemas.theme.parse({ ...original, inUse: true }));
            setDoing(null);
            toast({ text: 'The original look is back in your draft', icon: Palette });
          }}
        />
      )}
      {doing === 'save' && (
        <Ask
          title="Save as my theme"
          text="Colours, fonts and shapes, to use again later."
          yes="Save"
          ready={Boolean(name.trim())}
          onNo={() => setDoing(null)}
          onYes={() => {
            keepAsMine(theme.data, name.trim());
            setDoing(null);
            setTab('themes');
            toast({ text: `“${name.trim()}” saved to My themes`, icon: Bookmark });
          }}
        >
          <TextField
            label="Name"
            value={name}
            limit={30}
            autoFocus
            placeholder="For example, Brighter green"
            onChange={setName}
          />
        </Ask>
      )}
    </>
  );
}
