import {
  Ask,
  Button,
  Group,
  Icon,
  IconButton,
  Notice,
  Overlay,
  OverlayTitle,
  Radios,
  Row,
  Segments,
  SelectField,
  SortList,
  TextButton,
  TextField,
  Thumb,
  Toggle,
  useToast,
} from '@portfolio/admin-ui';
import {
  type Content,
  dateText,
  type Kind,
  type Link,
  link as linkRule,
  noteAt,
  review,
  type Tone,
  type When,
} from '@portfolio/content';
import {
  Calendar,
  ChevronDown,
  Crosshair,
  FileText,
  Image as ImageIcon,
  ImagePlus,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { type PointerEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { linkText, titleOf } from '../store/names.ts';
import { at } from '../store/paths.ts';
import { change, find, getState, itemsOf, setAt, useStore } from '../store/store.ts';
import type { Item, Media } from '../store/types.ts';
import { readFiles } from './upload.ts';

/** Connects fields to one item. Limits and problems come from the rules of its kind. */
export function bind(item: Item<never> | Item) {
  const { id, kind, data } = item as Item;
  const problems = review(kind, data as never);
  const get = <T,>(path: string) => at(data, path) as T;
  const set = (path: string, value: unknown) => setAt(id, path, value);
  return {
    id,
    get,
    set,
    /** For text fields. */
    text: (path: string, label: string, wrong?: string) => {
      const note = noteAt(kind, data, path);
      const problem = problems.find((p) => p.path === path && p.stops);
      return {
        label,
        value: get<string>(path) ?? '',
        onChange: (value: string) => set(path, value),
        ...(note.limit !== undefined && { limit: note.limit }),
        wrong:
          problem?.problem === 'empty'
            ? (wrong ?? 'Fill this in before you publish.')
            : problem?.problem === 'brackets'
              ? 'Write the real text in place of the [brackets].'
              : undefined,
      };
    },
    /** For switches. */
    flag: (path: string, label: string, hint?: string) => ({
      label,
      ...(hint && { hint }),
      on: Boolean(get(path)),
      onChange: (on: boolean) => set(path, on),
    }),
    /** For choices: selects, segments and cards. */
    pick: <T extends string>(path: string) => ({
      value: get<T>(path),
      onChange: (value: T) => set(path, value),
    }),
  };
}
export type Bound = ReturnType<typeof bind>;

/* Colours ----------------------------------------------------------------- */

const toneNames: Record<Tone, string> = {
  paper: 'Paper',
  mist: 'Mist',
  'sage-light': 'Sage light',
  stone: 'Stone',
  sage: 'Sage',
  moss: 'Moss',
  forest: 'Forest',
  pollen: 'Pollen',
};
const sectionTones: Tone[] = ['paper', 'mist', 'sage-light', 'stone', 'forest', 'pollen'];
export const useColours = () => {
  const { draft } = useStore();
  const all = itemsOf(draft, 'theme');
  return (all.find((t) => t.data.inUse) ?? all[0])?.data.colours;
};
export function TonePick({
  label = 'Background',
  value,
  tones = sectionTones,
  names = true,
  onChange,
}: {
  label?: string;
  value: Tone;
  tones?: readonly Tone[];
  names?: boolean;
  onChange: (tone: Tone) => void;
}) {
  const colours = useColours();
  return (
    <Group label={label}>
      <div className="flex flex-wrap gap-1">
        {tones.map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={t === value}
            aria-label={toneNames[t]}
            title={toneNames[t]}
            className={`group flex w-[58px] flex-col items-center gap-1 ${names ? 'min-h-[62px]' : 'min-h-11 justify-center'}`}
            onClick={() => onChange(t)}
          >
            <span
              className="h-9 w-11 rounded-[12px_4px] border border-[#a9b79f] group-aria-pressed:border-[3px] group-aria-pressed:border-[#2c6bb3]"
              style={{ background: colours?.[t] }}
            />
            {names && (
              <span className="text-xs text-[var(--quiet)] group-aria-pressed:font-semibold group-aria-pressed:text-ink">
                {toneNames[t]}
              </span>
            )}
          </button>
        ))}
      </div>
    </Group>
  );
}
export function Dot({ tone, size = 26 }: { tone: Tone; size?: number }) {
  const colours = useColours();
  return (
    <span
      className="flex-none rounded-[9px_3px] border border-[#a9b79f]"
      style={{ background: colours?.[tone], width: size, height: size }}
    />
  );
}

/* Dates ------------------------------------------------------------------- */

const months =
  'January February March April May June July August September October November December'.split(
    ' ',
  );
const seasons = ['spring', 'summer', 'autumn', 'winter'] as const;
const thisYear = new Date().getFullYear();
const years = Array.from({ length: 24 }, (_, i) => String(thisYear + 4 - i)).map(
  (y) => [y, y] as const,
);

/** A date as exact as it is known: a month, a season, or only a year. */
export function DateParts({
  value,
  onChange,
  wrong,
}: {
  value: When | null;
  onChange: (value: When) => void;
  wrong?: string | undefined;
}) {
  const [picked, setPicked] = useState<'month' | 'season' | 'year' | null>(null);
  const kind = picked ?? (value?.season ? 'season' : value && !value.month ? 'year' : 'month');
  const year = value?.year ?? thisYear;
  return (
    <>
      <Segments
        name="How exact"
        wide
        value={kind}
        options={[
          ['month', 'Month'],
          ['season', 'Season'],
          ['year', 'Year only'],
        ]}
        onChange={(k) => {
          setPicked(k);
          if (k === 'year' && value) onChange({ year });
        }}
      />
      <div className={kind === 'year' ? '' : 'grid grid-cols-2 gap-4'}>
        {kind === 'month' && (
          <SelectField
            label="Month"
            value={value?.month ? String(value.month) : ''}
            choices={months.map((m, i) => [String(i + 1), m] as const)}
            onChange={(m) => onChange({ year, month: Number(m) })}
          />
        )}
        {kind === 'season' && (
          <SelectField
            label="Season"
            value={value?.season ?? ''}
            choices={seasons.map((s) => [s, `${s[0]?.toUpperCase()}${s.slice(1)}`] as const)}
            onChange={(season) => onChange({ year, season })}
          />
        )}
        <SelectField
          label="Year"
          value={value ? String(value.year) : ''}
          choices={years}
          wrong={wrong}
          onChange={(y) => onChange({ ...value, year: Number(y) })}
        />
      </div>
    </>
  );
}

export function DateField({
  label,
  value,
  onChange,
  wrong,
  hint,
  right,
  onDone,
}: {
  label: string;
  value: When | null;
  onChange: (value: When | null) => void;
  /** Hands the date over once, when "Done" is pressed. For adding to a list. */
  onDone?: (value: When) => void;
  wrong?: string | undefined;
  hint?: string;
  right?: string;
}) {
  const [open, setOpen] = useState(false);
  const [fresh, setFresh] = useState<When | null>(null);
  return (
    <Group label={label} right={right}>
      <button
        type="button"
        className="input w-full text-left"
        data-wrong={wrong ? true : undefined}
        aria-label={`${label}: ${value ? dateText(value, 'short') : 'Month, year'}`}
        onClick={() => setOpen(true)}
      >
        <Icon of={Calendar} />
        <span className={`min-w-0 flex-1 truncate ${value ? '' : 'text-[#66736a]'}`}>
          {value ? dateText(value, 'short') : 'Month, year'}
        </span>
        <Icon of={ChevronDown} size={18} />
      </button>
      {wrong && (
        <div className="field-note" data-wrong>
          {wrong}
        </div>
      )}
      {hint && <div className="small">{hint}</div>}
      {open && (
        <Overlay name={label} onClose={() => setOpen(false)} width={420}>
          <OverlayTitle onClose={() => setOpen(false)}>{label}</OverlayTitle>
          <DateParts value={onDone ? fresh : value} onChange={onDone ? setFresh : onChange} />
          <div className="flex justify-end gap-3">
            <Button
              look="quiet"
              disabled={!value}
              onClick={() => {
                onChange(null);
                setOpen(false);
              }}
            >
              Clear
            </Button>
            <Button
              look="main"
              onClick={() => {
                if (onDone && fresh) onDone(fresh);
                setOpen(false);
              }}
            >
              Done
            </Button>
          </div>
        </Overlay>
      )}
    </Group>
  );
}

/* Links ------------------------------------------------------------------- */

type To = Link['to'];
const kindsOfLink = [
  ['page', 'A page', 'All projects, Gallery, a case study'],
  ['section', 'A section', 'Jumps to a part of a page'],
  ['project', 'A project', 'Opens its case study, or its place on the homepage'],
  ['file', 'A file', 'Such as your resume'],
  ['email', 'An email address', ''],
  ['web', 'A web address', 'Opens in a new tab'],
] as const satisfies readonly (readonly [To, string, string])[];

function LinkDialog({
  value,
  only,
  onDone,
  onClose,
}: {
  value: Link | null;
  only?: readonly To[];
  onDone: (link: Link | null) => void;
  onClose: () => void;
}) {
  const { draft, media } = useStore();
  const [to, setTo] = useState<To>(value?.to ?? only?.[0] ?? 'page');
  const start =
    value?.to === 'web' || value?.to === 'email'
      ? value.address
      : value?.to === 'page'
        ? value.page.item
        : value?.to === 'section'
          ? value.section.item
          : value?.to === 'project'
            ? value.project.item
            : value?.to === 'file'
              ? typeof value.file === 'string'
                ? value.file
                : value.file.media
              : '';
  const [goal, setGoal] = useState(start);
  const pages = itemsOf(draft, 'page');
  const lists: Partial<Record<To, (readonly [string, string])[]>> = {
    page: pages.filter((p) => p.data.use !== 'not-found').map((p) => [p.id, p.data.name]),
    section: pages.flatMap((p) =>
      itemsOf(draft, 'section', p.id)
        .filter((s) => s.data.linkName)
        .map((s) => [s.id, `${p.data.name}: ${titleOf(s as Item, draft)}`] as const),
    ),
    project: itemsOf(draft, 'project').map((p) => [p.id, p.data.name]),
    file: [
      ['open-resume', 'Resume, to read it'],
      ['main-resume', 'Resume, to download it'],
      ...media.map((m) => [m.id, m.name] as const),
    ],
  };
  const typed = goal.trim();
  const made: unknown =
    to === 'web' || to === 'email'
      ? { to, address: typed }
      : to === 'file'
        ? { to, file: goal.endsWith('-resume') ? goal : { media: goal } }
        : { to, [to]: { item: goal } };
  const read = linkRule.safeParse(made);
  const wrong =
    typed && !read.success
      ? to === 'web'
        ? 'Add the full address, starting with https://'
        : to === 'email'
          ? 'This doesn’t look like an email address.'
          : undefined
      : undefined;
  return (
    <Overlay name="Where does it go?" onClose={onClose} width={520}>
      <OverlayTitle onClose={onClose}>Where does it go?</OverlayTitle>
      <Radios
        label="Kind of place"
        value={to}
        choices={kindsOfLink.filter(([k]) => !only || only.includes(k))}
        onChange={(t) => {
          setTo(t);
          setGoal(t === value?.to ? start : '');
        }}
      />
      {lists[to] ? (
        <SelectField
          label="Which one"
          value={goal}
          choices={lists[to]}
          onChange={(v: string) => setGoal(v)}
        />
      ) : (
        <TextField
          label={to === 'web' ? 'Web address' : 'Email address'}
          value={goal}
          placeholder={to === 'web' ? 'https://' : 'name@example.com'}
          wrong={wrong}
          onChange={setGoal}
        />
      )}
      <div className="flex flex-wrap justify-end gap-3">
        {value && (
          <Button look="delete" className="mr-auto" onClick={() => onDone(null)}>
            Remove the link
          </Button>
        )}
        <Button look="main" disabled={!read.success} onClick={() => read.data && onDone(read.data)}>
          Done
        </Button>
      </div>
    </Overlay>
  );
}

/** Addresses that gave no answer in the last check of all links. */
export const badLinks = new Set<string>();
const brokenAtNight = (address: string) =>
  getState().links.some(
    (l) => l.address === address && (l.found === 'missing' || l.found === 'silent'),
  );

export function LinkField({
  label = 'Goes to',
  value,
  only,
  right,
  wrong,
  onChange,
}: {
  label?: string;
  value: Link | null;
  only?: readonly To[];
  right?: string;
  wrong?: string | undefined;
  onChange: (value: Link | null) => void;
}) {
  const store = useStore();
  const [open, setOpen] = useState(false);
  const dead = value?.to === 'web' && (badLinks.has(value.address) || brokenAtNight(value.address));
  return (
    <Group label={label} right={right}>
      <button type="button" className="input w-full text-left" onClick={() => setOpen(true)}>
        <span className={`min-w-0 flex-1 truncate ${value ? '' : 'text-[#66736a]'}`}>
          {value ? linkText(value, store) : 'Choose where it goes'}
        </span>
        <Icon of={Pencil} size={16} />
      </button>
      {wrong && (
        <div className="field-note" data-wrong>
          {wrong}
        </div>
      )}
      {dead && !wrong && (
        <div className="field-note" data-wrong>
          This address didn’t open when we checked. Check it, or keep it anyway.
        </div>
      )}
      {open && (
        <LinkDialog
          value={value}
          {...(only && { only })}
          onClose={() => setOpen(false)}
          onDone={(link) => {
            onChange(link);
            setOpen(false);
          }}
        />
      )}
    </Group>
  );
}

/* Photos ------------------------------------------------------------------ */

export const smallOf = (m: Media) => m.sizes[0]?.path ?? m.path;
export function Pic({ media, height }: { media: Media; height: number }) {
  const isPicture = media.type !== 'file';
  return (
    <span
      className="flex items-center justify-center rounded-lg bg-mist text-moss"
      style={{
        height,
        ...(isPicture && {
          background: `var(--color-mist) url("${smallOf(media)}") ${media.focus_x * 100}% ${media.focus_y * 100}% / cover`,
        }),
      }}
    >
      {!isPicture && <Icon of={FileText} size={28} />}
    </span>
  );
}
export const MediaThumb = ({ id }: { id: string | null | undefined }) => {
  const { media } = useStore();
  const m = media.find((x) => x.id === id);
  return <Thumb src={m && m.type !== 'file' ? smallOf(m) : undefined} icon={ImageIcon} />;
};
export const setMedia = (id: string, more: Partial<Media>) =>
  change({ media: getState().media.map((m) => (m.id === id ? { ...m, ...more } : m)) });

/** A button that opens the files of this device. */
export function UploadButton({
  look = 'second',
  children,
  wide = false,
  icon = Upload,
  camera = false,
  accept,
  // Named one by one, because an iPhone then turns its HEIC photos into JPG by itself.
  types = 'image/jpeg,image/png,image/webp,image/svg+xml',
  onFiles,
}: {
  look?: 'main' | 'second';
  children: ReactNode;
  wide?: boolean;
  icon?: typeof Upload;
  camera?: boolean;
  /** Only one file, of this type. */
  accept?: string;
  /** Several files, of these types. */
  types?: string;
  onFiles: (files: File[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button look={look} icon={icon} wide={wide} onClick={() => input.current?.click()}>
        {children}
      </Button>
      <input
        ref={input}
        type="file"
        hidden
        multiple={!accept}
        accept={accept ?? types}
        {...(camera && { capture: 'environment' as const })}
        onChange={(e) => {
          onFiles([...(e.target.files ?? [])]);
          e.target.value = '';
        }}
      />
    </>
  );
}

export function PhotoPicker({
  value,
  least = 0,
  onPick,
  onClose,
}: {
  value: string | null;
  /** The width in pixels that this place needs. */
  least?: number;
  onPick: (id: string) => void;
  onClose: () => void;
}) {
  const { media } = useStore();
  const [text, setText] = useState('');
  const [chosen, setChosen] = useState(value);
  const toast = useToast();
  const [busy, setBusy] = useState('');
  const shown = media.filter(
    (m) => m.type !== 'file' && m.name.toLowerCase().includes(text.toLowerCase()),
  );
  const now = media.find((m) => m.id === chosen);
  return (
    <Overlay name="Choose a photo" onClose={onClose} width={920}>
      <OverlayTitle onClose={onClose}>Choose a photo</OverlayTitle>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="w-[280px] max-w-full">
          <TextField
            label="Find a photo"
            hideLabel
            icon={Search}
            placeholder="Find a photo"
            value={text}
            onChange={setText}
          />
        </div>
        <UploadButton
          onFiles={async (files) => {
            const { made, problems } = await readFiles(files, ({ state, part }) =>
              setBusy(
                state === 'shrinking'
                  ? 'Making it smaller'
                  : `Uploading, ${Math.round(part * 100)}%`,
              ),
            );
            setBusy('');
            if (made[0]) setChosen(made[0].id);
            if (problems[0]) toast({ text: problems[0] });
          }}
        >
          Upload new
        </UploadButton>
      </div>
      <div className="grid grid-cols-2 items-start gap-3 sm:grid-cols-5">
        {shown.map((m) => (
          <button
            key={m.id}
            type="button"
            className="card"
            aria-pressed={m.id === chosen}
            onClick={() => setChosen(m.id)}
          >
            <Pic media={m} height={96} />
            <span className="text-sm font-medium break-words">{m.name}</span>
            <span className="small">
              {m.width} by {m.height}
            </span>
          </button>
        ))}
      </div>
      {!shown.length && <p>No photo has this name.</p>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="small">
          {busy || now?.width === undefined
            ? busy
            : now.width < least
              ? `${now.name} is small for this space.`
              : ''}
        </span>
        <div className="flex gap-2">
          <Button look="quiet" onClick={onClose}>
            Cancel
          </Button>
          <Button look="main" disabled={!chosen} onClick={() => chosen && onPick(chosen)}>
            Use this photo
          </Button>
        </div>
      </div>
    </Overlay>
  );
}

const cornerStyle = { leaf: '30% 3%', soft: '6%', square: '0' };
/** The part of a photo that stays in view when it is cropped, and its corners. */
export function FocusDialog({
  media,
  corners,
  onCorners,
  onClose,
}: {
  media: Media;
  corners?: 'leaf' | 'soft' | 'square';
  onCorners?: (corners: 'leaf' | 'soft' | 'square') => void;
  onClose: () => void;
}) {
  const [spot, setSpot] = useState({ x: media.focus_x, y: media.focus_y });
  const [shape, setShape] = useState(corners ?? 'square');
  const drag = (e: PointerEvent<HTMLElement>) => {
    if (e.type === 'pointerdown') e.currentTarget.setPointerCapture(e.pointerId);
    else if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const box = e.currentTarget.getBoundingClientRect();
    const part = (v: number) => Math.min(1, Math.max(0, Math.round(v * 100) / 100));
    setSpot({
      x: part((e.clientX - box.left) / box.width),
      y: part((e.clientY - box.top) / box.height),
    });
  };
  const nudge = (key: string) => {
    const [x, y] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[
      key
    ] ?? [0, 0];
    const move = (v: number, by: number) => Math.min(1, Math.max(0, v + by * 0.02));
    setSpot({ x: move(spot.x, x ?? 0), y: move(spot.y, y ?? 0) });
    return x || y;
  };
  const cut = (width: number, height: number) => ({
    width,
    height,
    background: `url("${media.path}") ${spot.x * 100}% ${spot.y * 100}% / cover`,
    borderRadius: cornerStyle[shape],
  });
  return (
    <Overlay name="Focus and shape" onClose={onClose} width={780}>
      <OverlayTitle onClose={onClose}>{corners ? 'Focus and shape' : 'Focus point'}</OverlayTitle>
      <div className="flex flex-wrap items-start gap-6">
        <button
          type="button"
          aria-label="The part that stays in view. Use the arrow keys to move it."
          className="relative block max-w-full flex-none cursor-crosshair touch-none"
          onPointerDown={drag}
          onPointerMove={drag}
          onKeyDown={(e) => nudge(e.key) && e.preventDefault()}
        >
          <img
            src={media.path}
            alt=""
            draggable={false}
            className="max-h-[440px] w-auto max-w-[min(334px,100%)]"
          />
          <span
            className="absolute -mt-7 -ml-7 size-14 rounded-full border-[3px] border-white shadow-[0_0_0_2px_rgb(18_30_23/0.6)]"
            style={{ left: `${spot.x * 100}%`, top: `${spot.y * 100}%` }}
          />
        </button>
        <div className="flex min-w-[240px] flex-1 flex-col gap-4">
          <p>
            Drag the circle to the part that must stay in view when the photo is cropped, such as a
            face.
          </p>
          {corners && (
            <Radios
              label="Corner shape"
              value={shape}
              choices={[
                ['leaf', 'Leaf cut'],
                ['soft', 'Soft'],
                ['square', 'Square'],
              ]}
              onChange={setShape}
            />
          )}
          <div className="flex items-start gap-3">
            {(
              [
                ['Computer', 96, 126],
                ['Phone', 90, 102],
                ['Small', 80, 80],
              ] as const
            ).map(([name, w, h]) => (
              <span key={name} className="small flex flex-col gap-1.5">
                <span style={cut(w, h)} />
                {name}
              </span>
            ))}
          </div>
        </div>
      </div>
      <div className="flex justify-end gap-3">
        <Button look="quiet" onClick={onClose}>
          Cancel
        </Button>
        <Button
          look="main"
          onClick={() => {
            setMedia(media.id, { focus_x: spot.x, focus_y: spot.y });
            onCorners?.(shape);
            onClose();
          }}
        >
          Use this
        </Button>
      </div>
    </Overlay>
  );
}

/** One photo: choose, replace, describe, and set what stays in view. */
export function PhotoField({
  label = 'Photo',
  value,
  least,
  optional = false,
  describe = true,
  corners,
  onCorners,
  onChange,
}: {
  label?: string;
  value: string | null;
  least?: number;
  optional?: boolean;
  describe?: boolean;
  corners?: 'leaf' | 'soft' | 'square';
  onCorners?: (corners: 'leaf' | 'soft' | 'square') => void;
  onChange: (id: string | null) => void;
}) {
  const { media } = useStore();
  const [open, setOpen] = useState<'pick' | 'focus' | null>(null);
  const now = media.find((m) => m.id === value);
  return (
    <>
      <Group label={label} right={optional ? 'Optional' : undefined}>
        {now ? (
          <div className="card gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <span className="w-[84px] flex-none">
                <Pic media={now} height={64} />
              </span>
              <div className="min-w-[140px] flex-1">
                <div className="font-medium break-words">{now.name}</div>
                <div className="small">
                  {now.width} by {now.height} px
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <Button onClick={() => setOpen('pick')}>Replace</Button>
                <IconButton
                  icon={Crosshair}
                  name={corners ? 'Focus and shape' : 'Focus point'}
                  onClick={() => setOpen('focus')}
                />
                <IconButton
                  icon={Trash2}
                  name={`Take away ${label.toLowerCase()}`}
                  onClick={() => onChange(null)}
                />
              </div>
            </div>
            {least && now.width < least ? (
              <Notice is="warning">
                This photo is {now.width} px wide. Use at least {least} px so it stays sharp.
              </Notice>
            ) : null}
          </div>
        ) : (
          <div className="flex items-center gap-3 rounded-lg border-[1.5px] border-dashed border-[#8a9a85] bg-white p-3.5">
            <Thumb icon={ImagePlus} />
            <div className="min-w-0 flex-1">
              <div className="font-medium">No picture yet</div>
              <div className="small">Choose one from Media, or upload it.</div>
            </div>
            <Button onClick={() => setOpen('pick')}>Choose</Button>
          </div>
        )}
      </Group>
      {now && describe && (
        <TextField
          label="Description of the photo"
          value={now.description}
          limit={125}
          warning={now.description ? undefined : 'Describe it for people who can’t see it.'}
          onChange={(description) => setMedia(now.id, { description })}
        />
      )}
      {open === 'pick' && (
        <PhotoPicker
          value={value}
          {...(least && { least })}
          onClose={() => setOpen(null)}
          onPick={(id) => {
            onChange(id);
            setOpen(null);
          }}
        />
      )}
      {open === 'focus' && now && (
        <FocusDialog
          media={now}
          {...(corners && { corners })}
          {...(onCorners && { onCorners })}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}

/* Lists inside an item ---------------------------------------------------- */

/** Steps, facts, buttons and other small lists. One is open, the others are one line. */
export function SmallList<T extends object>({
  bound,
  path,
  noun,
  make,
  title,
  sub,
  before,
  after,
  most = 200,
  children,
}: {
  bound: Bound;
  path: string;
  /** "step", for "Add a step". */
  noun: string;
  make: () => T;
  title: (one: T) => string;
  sub?: (one: T) => ReactNode;
  before?: (one: T) => ReactNode;
  after?: (one: T, path: string) => ReactNode;
  most?: number;
  children: (one: T, path: string) => ReactNode;
}) {
  const list = bound.get<T[]>(path) ?? [];
  const [open, setOpen] = useState<number | null>(null);
  const toast = useToast();
  const vowel = /^[aeiou]/.test(noun) ? 'an' : 'a';
  return (
    <div className="flex flex-col gap-2">
      <SortList
        items={list}
        idOf={(_, i) => `${i}`}
        onMove={(next) => {
          setOpen(null);
          bound.set(path, next);
        }}
      >
        {(one, place, i) => (
          <div>
            <Row
              title={title(one) || `New ${noun}`}
              sub={sub?.(one)}
              before={before?.(one)}
              place={place}
              arrows={open === i}
              on={open === i}
              hidden={'hidden' in one && Boolean(one.hidden)}
              onOpen={() => setOpen(open === i ? null : i)}
            >
              {after?.(one, `${path}.${i}`)}
              <IconButton
                icon={Trash2}
                name={`Remove ${title(one) || noun}`}
                size={18}
                onClick={() => {
                  setOpen(null);
                  bound.set(
                    path,
                    list.filter((_, n) => n !== i),
                  );
                  toast({
                    text: `“${title(one) || noun}” removed`,
                    icon: Trash2,
                    action: 'Undo',
                    onAction: () => bound.set(path, list),
                  });
                }}
              />
            </Row>
            {open === i && (
              <div className="mx-1 flex flex-col gap-4 rounded-b-[10px] border border-t-0 border-moss bg-white p-4">
                {children(one, `${path}.${i}`)}
              </div>
            )}
          </div>
        )}
      </SortList>
      {list.length < most && (
        <Button
          icon={Plus}
          className="self-start"
          onClick={() => {
            bound.set(path, [...list, make()]);
            setOpen(list.length);
          }}
        >
          Add {vowel} {noun}
        </Button>
      )}
    </div>
  );
}

export const plainButton = (): Content<'hero'>['buttons'][number] => ({
  text: '',
  link: null,
  look: 'second',
  hidden: false,
});
export function ButtonFields({ bound, path }: { bound: Bound; path: string }) {
  return (
    <>
      <TextField {...bound.text(`${path}.text`, 'Button text')} />
      <LinkField
        value={bound.get(`${path}.link`)}
        onChange={(link) => bound.set(`${path}.link`, link)}
      />
      <Toggle {...bound.flag(`${path}.hidden`, 'Hide this button')} />
    </>
  );
}

/* Tools ------------------------------------------------------------------- */

export const slim = 'chip pr-1';
/** Chips that can be taken away, and a field to add one. */
export function ChipList({
  label,
  items,
  suggestions,
  placeholder,
  onAdd,
  onRemove,
}: {
  label: string;
  items: { id: string; name: string }[];
  suggestions?: string[];
  placeholder: string;
  onAdd: (name: string) => void;
  onRemove: (id: string) => void;
}) {
  const [text, setText] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const listId = `${label.replaceAll(' ', '-')}-list`;
  useEffect(() => {
    box.current?.querySelector('input')?.setAttribute('list', listId);
  }, [listId]);
  const add = () => {
    if (!text.trim()) return;
    onAdd(text.trim());
    setText('');
  };
  return (
    <Group label={label} right={String(items.length)}>
      <div className="flex flex-wrap gap-2">
        {items.map((t) => (
          <span key={t.id} className={slim}>
            {t.name}
            <button
              type="button"
              aria-label={`Remove ${t.name}`}
              className="flex size-9 items-center justify-center rounded-full hover:bg-mist"
              onClick={() => onRemove(t.id)}
            >
              <Icon of={X} size={16} />
            </button>
          </span>
        ))}
      </div>
      <div ref={box} className="flex gap-2">
        <div className="flex-1">
          <TextField
            label={placeholder}
            hideLabel
            icon={Plus}
            placeholder={placeholder}
            value={text}
            onChange={setText}
            onEnter={add}
          />
        </div>
        <Button disabled={!text.trim()} onClick={add}>
          Add
        </Button>
        <datalist id={listId}>
          {suggestions?.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      </div>
    </Group>
  );
}
/** The tools of a project or role. A new name becomes a tool that is not in a layer yet. */
export function ToolsField({
  value,
  label = 'Tools used',
  addTool,
  onChange,
}: {
  value: { item: string }[];
  label?: string;
  addTool: (name: string) => string;
  onChange: (value: { item: string }[]) => void;
}) {
  const { draft } = useStore();
  const all = itemsOf(draft, 'tool');
  const chosen = value.flatMap((v) => {
    const t = find(draft, v.item) as Item<'tool'> | undefined;
    return t ? [{ id: t.id, name: t.data.name }] : [];
  });
  return (
    <ChipList
      label={label}
      items={chosen}
      placeholder="Add a tool"
      suggestions={all.filter((t) => !value.some((v) => v.item === t.id)).map((t) => t.data.name)}
      onAdd={(name) => {
        const known = all.find((t) => t.data.name.toLowerCase() === name.toLowerCase());
        const item = known?.id ?? addTool(name);
        if (!value.some((v) => v.item === item)) onChange([...value, { item }]);
      }}
      onRemove={(id) => onChange(value.filter((v) => v.item !== id))}
    />
  );
}

/** Asks before something that can't be undone. */
export function useSure() {
  const [asked, setAsked] = useState<{
    title: string;
    text: string;
    yes: string;
    no?: string;
    act: () => void;
  } | null>(null);
  const box = asked && (
    <Ask
      title={asked.title}
      text={asked.text}
      yes={asked.yes}
      no={asked.no ?? 'Keep it'}
      sure
      onNo={() => setAsked(null)}
      onYes={() => {
        asked.act();
        setAsked(null);
      }}
    />
  );
  return [box, setAsked] as const;
}
export type { Kind };
export { TextButton };
