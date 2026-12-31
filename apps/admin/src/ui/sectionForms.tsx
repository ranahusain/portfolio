import {
  Notice,
  Panel,
  RichField,
  Segments,
  SelectField,
  TextField,
  Toggle,
} from '@portfolio/admin-ui';
import type { Section } from '@portfolio/content';
import {
  AlignLeft,
  Code,
  Columns3,
  Footprints,
  Hash,
  Images,
  LayoutGrid,
  List,
  type LucideIcon,
  PanelRight,
  Play,
  Quote,
  RectangleHorizontal,
} from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { linkText } from '../store/names.ts';
import { itemsOf, useStore } from '../store/store.ts';
import type { Item } from '../store/types.ts';
import {
  type Bound,
  ButtonFields,
  bind,
  LinkField,
  PhotoField,
  plainButton,
  SmallList,
} from './fields.tsx';
import { drawings } from './pictures.tsx';

type Type = Section['type'];
/** The 12 sections that can be added to any page. */
export const addable: [type: Type, icon: LucideIcon, picture: ReactNode][] = [
  ['text', AlignLeft, drawings.text],
  ['text-photo', PanelRight, drawings.left],
  ['photo-row', Images, drawings.three],
  ['quote', Quote, <Icon2 key="q" of={Quote} />],
  [
    'numbers',
    Hash,
    <span key="n" className="serif flex flex-1 items-center justify-around text-[26px]">
      <span>7</span>
      <span>2</span>
      <span>4</span>
    </span>,
  ],
  ['steps', Footprints, drawings.stem],
  ['list', List, drawings.down],
  ['cards', LayoutGrid, drawings.two],
  ['video', Play, <Icon2 key="v" of={Play} dark />],
  ['code-link', Code, <Icon2 key="c" of={Code} />],
  [
    'button-strip',
    RectangleHorizontal,
    <span key="b" className="flex flex-1 items-center justify-center gap-1.5">
      <span className="h-5 w-[42%] rounded-[9px_3px] bg-forest" />
      <span className="h-5 w-[42%] rounded-[9px_3px] border-[1.5px] border-forest" />
    </span>,
  ],
  ['columns', Columns3, drawings.thirds],
];
function Icon2({ of: Of, dark = false }: { of: LucideIcon; dark?: boolean }) {
  return (
    <span
      className={`flex flex-1 items-center justify-center rounded-md ${dark ? 'bg-forest text-white' : 'bg-mist'}`}
    >
      <Of size={24} aria-hidden />
    </span>
  );
}

const layouts: Partial<Record<Type, readonly (readonly [string, string, ReactNode])[]>> = {
  text: [
    ['beside', 'Beside', drawings.columns],
    ['one-column', 'One column', drawings.text],
  ],
  'text-photo': [
    ['photo-right', 'Photo right', drawings.left],
    ['photo-left', 'Photo left', drawings.right],
    ['photo-above', 'Photo above', drawings.wide],
  ],
  'photo-row': [
    ['first-larger', 'First larger', drawings.first],
    ['same', 'Same size', drawings.three],
    ['one-tall', 'One tall', drawings.tall],
  ],
  quote: [
    ['large', 'Large', drawings.text],
    ['with-photo', 'With photo', drawings.right],
  ],
  numbers: [
    ['side-by-side', 'Side by side', drawings.thirds],
    ['stacked', 'Stacked', drawings.down],
  ],
  steps: [
    ['stem-across', 'Stem across', drawings.stem],
    ['stem-down', 'Stem down', drawings.down],
    ['blocks', 'Blocks', drawings.three],
  ],
  list: [
    ['beside', 'Beside', drawings.columns],
    ['two-columns', 'Two columns', drawings.columns],
  ],
  cards: [
    ['first-wider', 'First wider', drawings.first],
    ['rows', 'Rows', drawings.wide],
  ],
  video: [
    ['wide', 'Wide', drawings.wide],
    ['beside', 'Beside text', drawings.left],
  ],
  'code-link': [
    ['panel', 'Panel', drawings.wide],
    ['row', 'Row', drawings.left],
  ],
  'button-strip': [
    ['one-line', 'One line', drawings.two],
    ['centred', 'Centred', drawings.none],
  ],
  columns: [
    ['equal', 'Equal', drawings.thirds],
    ['first-wider', 'First wider', drawings.columns],
  ],
};
export const layoutsOf = (type: Type) => layouts[type];

const TitleText = ({ b, path }: { b: Bound; path: string }) => (
  <>
    <TextField {...b.text(`${path}.title`, 'Title')} />
    <TextField {...b.text(`${path}.text`, 'Text')} long height={70} />
  </>
);
const titled = () => ({ title: '', text: '' });
const titleOf = (x: { title: string }) => x.title;
const textOf = (x: { text: string }) => x.text;
const File = ({
  b,
  path = 'photo',
  label = 'Photo',
}: {
  b: Bound;
  path?: string;
  label?: string;
}) => (
  <PhotoField
    label={label}
    value={b.get<{ media: string } | null>(path)?.media ?? null}
    onChange={(id) => b.set(path, id && { media: id })}
  />
);
const Rich = ({
  b,
  path,
  label,
  limit,
}: {
  b: Bound;
  path: string;
  label: string;
  limit: number;
}) => (
  <RichField label={label} value={b.get(path)} limit={limit} onChange={(v) => b.set(path, v)} />
);

/** The words and pictures of a section that has no editor of its own. */
export function SectionContent({ item }: { item: Item<'section'> }) {
  const store = useStore();
  const b = bind(item as Item);
  const { data } = item;
  const heading = <TextField {...b.text('heading', 'Heading')} />;
  const intro = <TextField {...b.text('intro', 'Intro')} long height={70} />;
  switch (data.type) {
    case 'projects-heading':
    case 'all-projects':
    case 'albums':
    case 'skills':
      return (
        <>
          {heading}
          {intro}
        </>
      );
    case 'how-i-work':
    case 'experience':
    case 'timeline':
    case 'recognition':
    case 'gallery':
      return heading;
    case 'project':
      return (
        <SelectField
          label="Project"
          value={data.project.item}
          choices={itemsOf(store.draft, 'project').map((p) => [p.id, p.data.name] as const)}
          onChange={(id: string) => b.set('project', { item: id })}
        />
      );
    case 'project-pair':
      return (
        <>
          {[0, 1].map((n) => (
            <SelectField
              key={n}
              label={n ? 'Second project' : 'First project'}
              value={data.projects[n]?.item ?? ''}
              choices={itemsOf(store.draft, 'project').map((p) => [p.id, p.data.name] as const)}
              onChange={(id: string) => {
                const next = [...data.projects];
                next[n] = { item: id };
                b.set('projects', next.filter(Boolean));
              }}
            />
          ))}
        </>
      );
    case 'text':
      return (
        <>
          {heading}
          <Panel title="Paragraphs">
            <SmallList
              bound={{
                ...b,
                get: <T,>() => data.paragraphs.map((text) => ({ text })) as T,
                set: (_, list) => b.set('paragraphs', (list as { text: string }[]).map(textOf)),
              }}
              path="paragraphs"
              noun="paragraph"
              make={() => ({ text: '' })}
              title={textOf}
            >
              {(_, path) => <Rich b={b} path={path} label="Paragraph" limit={400} />}
            </SmallList>
          </Panel>
        </>
      );
    case 'text-photo':
      return (
        <>
          {heading}
          <Rich b={b} path="text" label="Text" limit={400} />
          <File b={b} />
          <Toggle
            label="Show a button"
            on={Boolean(data.button)}
            onChange={(on) => b.set('button', on ? plainButton() : null)}
          />
          {data.button && <ButtonFields bound={b} path="button" />}
        </>
      );
    case 'photo-row':
      return (
        <>
          {heading}
          <PhotoField
            key={data.photos.length}
            label="Add a photo"
            describe={false}
            value={null}
            onChange={(id) =>
              id && b.set('photos', [...data.photos, { file: { media: id }, caption: '' }])
            }
          />
          {data.photos.length > 0 && (
            <SmallList
              bound={b}
              path="photos"
              noun="photo"
              most={0}
              make={() => ({ file: { media: '' }, caption: '' })}
              title={(p) =>
                p.caption || (store.media.find((m) => m.id === p.file.media)?.name ?? 'Photo')
              }
            >
              {(_, path) => (
                <>
                  <File b={b} path={`${path}.file`} />
                  <TextField {...b.text(`${path}.caption`, 'Caption')} />
                </>
              )}
            </SmallList>
          )}
        </>
      );
    case 'quote':
      return (
        <>
          <TextField {...b.text('quote', 'Quote')} long height={92} />
          <TextField {...b.text('name', 'Who said it')} />
          <TextField {...b.text('role', 'Their role')} />
          {data.layout === 'with-photo' && <File b={b} />}
          <Notice>Use words someone really said, and ask them first.</Notice>
        </>
      );
    case 'numbers':
      return (
        <>
          {heading}
          <SmallList
            bound={b}
            path="numbers"
            noun="number"
            most={6}
            make={() => ({ number: '', label: '' })}
            title={(x) => x.number}
            sub={(x) => x.label}
          >
            {(_, path) => (
              <>
                <TextField {...b.text(`${path}.number`, 'Number')} />
                <TextField {...b.text(`${path}.label`, 'What it counts')} />
              </>
            )}
          </SmallList>
          <Notice>Only add numbers you can explain in an interview.</Notice>
        </>
      );
    case 'steps':
    case 'list':
    case 'columns': {
      const [path, noun, most] = (
        {
          steps: ['steps', 'step', 7],
          list: ['items', 'item', 20],
          columns: ['columns', 'column', 3],
        } as const
      )[data.type];
      return (
        <>
          {heading}
          <SmallList
            bound={b}
            path={path}
            noun={noun}
            most={most}
            make={titled}
            title={titleOf}
            sub={(x) => x.text}
          >
            {(_, at) => <TitleText b={b} path={at} />}
          </SmallList>
        </>
      );
    }
    case 'cards':
      return (
        <>
          {heading}
          <SmallList
            bound={b}
            path="cards"
            noun="card"
            most={9}
            make={() => ({ ...titled(), button: null })}
            title={titleOf}
            sub={(x) => x.text}
          >
            {(_, path) => {
              const button = b.get<object | null>(`${path}.button`);
              return (
                <>
                  <TitleText b={b} path={path} />
                  <Toggle
                    label="Show a button"
                    on={Boolean(button)}
                    onChange={(on) => b.set(`${path}.button`, on ? plainButton() : null)}
                  />
                  {button && <ButtonFields bound={b} path={`${path}.button`} />}
                </>
              );
            }}
          </SmallList>
        </>
      );
    case 'video':
      return (
        <>
          <TextField {...b.text('title', 'Title')} />
          <TextField {...b.text('text', 'Text')} long height={70} />
          <VideoAddress b={b} path="address" />
          <File b={b} path="cover" label="Cover picture" />
        </>
      );
    case 'code-link':
      return (
        <>
          {heading}
          <TextField {...b.text('text', 'Text')} long height={70} />
          <LinkField value={data.link} only={['web']} onChange={(link) => b.set('link', link)} />
        </>
      );
    case 'button-strip':
      return (
        <>
          {heading}
          <SmallList
            bound={b}
            path="buttons"
            noun="button"
            most={3}
            make={plainButton}
            title={(x) => x.text}
            sub={(x) => linkText(x.link, store)}
          >
            {(_, path) => (
              <>
                <ButtonFields bound={b} path={path} />
                <Segments
                  name="Look of the button"
                  options={[
                    ['main', 'Main'],
                    ['second', 'Second'],
                  ]}
                  {...b.pick<'main' | 'second'>(`${path}.look`)}
                />
              </>
            )}
          </SmallList>
        </>
      );
    default:
      return null;
  }
}

/** Only complete https addresses can be saved. */
export function VideoAddress({ b, path }: { b: Bound; path: string }) {
  const { draft } = useStore();
  const saved = b.get<string | null>(path);
  const [text, setText] = useDraftText(saved ?? '', draft);
  const ok = /^https:\/\/[^\s/]+\.[^\s]+$/.test(text);
  return (
    <TextField
      label="Video link"
      value={text}
      placeholder="https://"
      wrong={text && !ok ? 'Add the full address, starting with https://' : undefined}
      onChange={(v) => {
        setText(v);
        b.set(path, /^https:\/\/[^\s/]+\.[^\s]+$/.test(v) ? v : null);
      }}
    />
  );
}
/** Text that may be unfinished, while only finished text is saved. */
function useDraftText(saved: string, changed: unknown) {
  const [text, setText] = useState(saved);
  useEffect(() => {
    if (saved) setText(saved);
  }, [saved, changed]);
  return [text, setText] as const;
}
