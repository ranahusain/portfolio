import {
  Button,
  Empty,
  Group,
  Icon,
  IconButton,
  More,
  Notice,
  Overlay,
  OverlayTitle,
  RichField,
  Row,
  Segments,
  SelectField,
  SortList,
  TextButton,
  TextField,
  Toggle,
  usePhone,
  useToast,
} from '@portfolio/admin-ui';
import { type Block, type Content, schemas } from '@portfolio/content';
import {
  AlignLeft,
  Bookmark,
  BookOpen,
  ChevronRight,
  Code,
  Columns2,
  Columns3,
  Copy,
  Eye,
  EyeOff,
  File,
  FileText,
  FolderKanban,
  Footprints,
  Hash,
  Heading,
  Image,
  ImagePlus,
  List,
  type LucideIcon,
  Network,
  Play,
  Plus,
  Puzzle,
  Quote,
  RectangleHorizontal,
  Settings2,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { count, linkText, titleOf } from '../store/names.ts';
import {
  add,
  change,
  edit,
  find,
  getState,
  itemsOf,
  setItem,
  undo,
  useChanges,
  useStore,
} from '../store/store.ts';
import type { Item } from '../store/types.ts';
import { devices, PhonePreview } from '../ui/Editor.tsx';
import {
  type Bound,
  ButtonFields,
  bind,
  MediaThumb,
  PhotoField,
  PhotoPicker,
  plainButton,
  SmallList,
  TonePick,
} from '../ui/fields.tsx';
import { Saved, Screen } from '../ui/Layout.tsx';
import { drawings, PicturePick } from '../ui/pictures.tsx';
import { type Device, SiteFrame } from '../ui/SiteFrame.tsx';
import { VideoAddress } from '../ui/sectionForms.tsx';
import { PageSettings } from './Pages.tsx';

type Type = Block['type'];
const types: Record<Type, [name: string, icon: LucideIcon]> = {
  heading: ['Heading', Heading],
  text: ['Text', AlignLeft],
  'big-picture': ['Big picture', Image],
  'two-pictures': ['Two pictures', Columns2],
  'phone-pictures': ['Phone pictures', Smartphone],
  facts: ['Facts list', List],
  quote: ['Quote', Quote],
  steps: ['Steps', Footprints],
  decisions: ['Decisions', Columns3],
  diagram: ['System diagram', Network],
  'problem-solution': ['Problem and solution', Puzzle],
  results: ['Results', Hash],
  code: ['Code sample', Code],
  video: ['Video', Play],
  buttons: ['Buttons', RectangleHorizontal],
  'next-project': ['Next project', ChevronRight],
};
const pic = drawings;
const layouts: Record<Type, readonly (readonly [string, string, ReactNode])[]> = {
  heading: [
    ['left', 'Left', pic.none],
    ['centred', 'Centred', pic.middle],
  ],
  text: [
    ['beside', 'Beside', pic.columns],
    ['swapped', 'Swapped', pic.columns],
    ['one-column', 'One column', pic.text],
  ],
  'big-picture': [
    ['normal', 'Normal', pic.wide],
    ['wide', 'Edge to edge', pic.full],
    ['small', 'Smaller', pic.small],
  ],
  'two-pictures': [
    ['overlap', 'Phone on top', pic.overlap],
    ['same', 'Side by side', pic.two],
    ['stacked', 'Stacked', pic.stacked],
  ],
  'phone-pictures': [
    ['row', 'In a row', pic.three],
    ['steps', 'Up and down', pic.uneven],
  ],
  facts: [
    ['beside', 'Beside', pic.columns],
    ['columns', 'Columns', pic.thirds],
  ],
  quote: [
    ['large', 'Left', pic.text],
    ['centred', 'Centred', pic.middle],
  ],
  steps: [
    ['down', 'Going down', pic.down],
    ['across', 'Going across', pic.stem],
  ],
  decisions: [
    ['columns', 'Columns', pic.thirds],
    ['list', 'List', pic.text],
  ],
  diagram: [
    ['row', 'In a row', pic.stem],
    ['column', 'In a column', pic.down],
    ['circle', 'In a circle', pic.ring],
  ],
  'problem-solution': [
    ['beside', 'Beside', pic.columns],
    ['stacked', 'Stacked', pic.text],
  ],
  results: [
    ['under', 'Numbers under', pic.thirds],
    ['beside', 'Numbers beside', pic.columns],
  ],
  code: [
    ['under', 'Under the heading', pic.wide],
    ['beside', 'Beside it', pic.left],
  ],
  video: [
    ['button', 'A button', pic.none],
    ['player', 'In the page', pic.wide],
  ],
  buttons: [
    ['left', 'Left', pic.none],
    ['centred', 'Centred', pic.middle],
  ],
  'next-project': [
    ['line', 'A line', pic.none],
    ['card', 'A card', pic.small],
  ],
};
const nameOf = (b: Block) => ('heading' in b && b.heading) || types[b.type][0];
const make = (parts: object[]): Block[] => schemas['case-study'].parse({ blocks: parts }).blocks;

const standard = [
  { type: 'heading' },
  { type: 'text', heading: 'The problem' },
  { type: 'text', heading: 'My part' },
  { type: 'big-picture' },
  { type: 'diagram', heading: 'How it works' },
  { type: 'decisions', heading: 'Decisions' },
  { type: 'problem-solution' },
  { type: 'results', heading: 'Results' },
  { type: 'next-project' },
];
const short = [
  { type: 'heading' },
  { type: 'text', heading: 'The problem' },
  { type: 'big-picture' },
  { type: 'results', heading: 'Result' },
];
/** The kinds of blocks and their order, without words and pictures. */
const outline = (blocks: Block[]) =>
  blocks.map((b) => ({
    type: b.type,
    background: b.background,
    layout: b.layout,
  }));
type Template = { name: string; blocks: object[] };
const templateOf = (prefs: Record<string, string | boolean>): Template | null =>
  typeof prefs.template === 'string' ? JSON.parse(prefs.template) : null;

/** What is still missing in a block, in words. */
function lacking(b: Block): string | null {
  const words = JSON.stringify({ ...b, type: '', background: '', layout: '' });
  if (b.type === 'big-picture') return b.picture ? null : 'has no picture';
  if (b.type === 'two-pictures' || b.type === 'phone-pictures')
    return b.pictures.length ? null : 'has no pictures';
  if (b.type === 'next-project') return null;
  if (b.type === 'results' && !b.text && !b.numbers.length) return 'has no text';
  if ('text' in b && b.type === 'text' && !b.text) return 'has no text';
  if ('boxes' in b && !b.boxes.length) return 'has no boxes';
  if ('decisions' in b && !b.decisions.length) return 'has no decisions';
  if ('problem' in b && (!b.problem || !b.solution)) return 'is not finished';
  return /"[^"]+":"[^"]+"/.test(words) ? null : 'is empty';
}
const minutes = (blocks: Block[]) =>
  Math.max(
    1,
    Math.round(JSON.stringify(blocks.filter((b) => !b.hidden)).split(/\s+/).length / 180),
  );

function Pairs({ b, path, noun, most }: { b: Bound; path: string; noun: string; most: number }) {
  return (
    <SmallList
      bound={b}
      path={path}
      noun={noun}
      most={most}
      make={() => ({ title: '', text: '' })}
      title={(x) => x.title}
      sub={(x) => x.text}
    >
      {(_, at) => (
        <>
          <TextField {...b.text(`${at}.title`, 'Title')} />
          <TextField {...b.text(`${at}.text`, 'Text')} long height={70} />
        </>
      )}
    </SmallList>
  );
}

function PictureField({ b, path, label }: { b: Bound; path: string; label: string }) {
  const now = b.get<{ file: { media: string }; illustration: boolean } | null>(path);
  return (
    <>
      <PhotoField
        label={label}
        value={now?.file.media ?? null}
        onChange={(id) => b.set(path, id && { illustration: false, ...now, file: { media: id } })}
      />
      {now && <Toggle {...b.flag(`${path}.illustration`, 'This picture is an illustration')} />}
    </>
  );
}

function PictureList({ b, path, most }: { b: Bound; path: string; most: number }) {
  const { media } = useStore();
  const list = b.get<{ file: { media: string }; illustration: boolean }[]>(path);
  const [adding, setAdding] = useState(false);
  return (
    <Group label="Pictures" right={`${list.length} of ${most}`}>
      <SmallList
        bound={b}
        path={path}
        noun="picture"
        most={0}
        make={() => ({ file: { media: '' }, illustration: false })}
        title={(p) => media.find((m) => m.id === p.file.media)?.name ?? 'Picture'}
        before={(p) => <MediaThumb id={p.file.media} />}
      >
        {(_, at) => <PictureField b={b} path={at} label="Picture" />}
      </SmallList>
      {list.length < most && (
        <Button icon={ImagePlus} className="self-start" onClick={() => setAdding(true)}>
          Add a picture
        </Button>
      )}
      {adding && (
        <PhotoPicker
          value={null}
          onClose={() => setAdding(false)}
          onPick={(id) => {
            b.set(path, [...list, { file: { media: id }, illustration: false }]);
            setAdding(false);
          }}
        />
      )}
    </Group>
  );
}

function Fields({ b, block, at }: { b: Bound; block: Block; at: string }) {
  const store = useStore();
  const p = (key: string) => `${at}.${key}`;
  const heading = 'heading' in block && <TextField {...b.text(p('heading'), 'Heading')} />;
  const caption = 'caption' in block && <TextField {...b.text(p('caption'), 'Caption')} />;
  const long = (key: string, label: string, height = 92) => (
    <TextField {...b.text(p(key), label)} long height={height} />
  );
  switch (block.type) {
    case 'heading':
      return (
        <>
          {heading}
          {long('lead', 'Lead text')}
        </>
      );
    case 'text':
      return (
        <>
          {heading}
          <RichField
            label="Text"
            value={block.text}
            limit={1200}
            onChange={(v) => b.set(p('text'), v)}
          />
          <TextField {...b.text(p('note'), 'Small note')} right="Optional" />
          <PictureField b={b} path={p('picture')} label="Picture beside it" />
        </>
      );
    case 'big-picture':
      return (
        <>
          <PictureField b={b} path={p('picture')} label="Picture" />
          {caption}
        </>
      );
    case 'two-pictures':
    case 'phone-pictures':
      return (
        <>
          <PictureList b={b} path={p('pictures')} most={block.type === 'two-pictures' ? 2 : 4} />
          {caption}
        </>
      );
    case 'facts':
      return (
        <>
          {heading}
          <Pairs b={b} path={p('facts')} noun="fact" most={12} />
        </>
      );
    case 'quote':
      return (
        <>
          {long('quote', 'Quote')}
          <TextField {...b.text(p('name'), 'Who said it')} />
          <TextField {...b.text(p('role'), 'Their role')} />
        </>
      );
    case 'steps':
      return (
        <>
          {heading}
          <Pairs b={b} path={p('steps')} noun="step" most={7} />
        </>
      );
    case 'decisions':
      return (
        <>
          {heading}
          <Pairs b={b} path={p('decisions')} noun="decision" most={3} />
        </>
      );
    case 'diagram':
      return (
        <>
          {heading}
          {long('intro', 'Intro', 70)}
          <Group label="Boxes, joined in this order">
            <Pairs b={b} path={p('boxes')} noun="box" most={7} />
          </Group>
          <TextField {...b.text(p('note'), 'Small note')} right="Optional" />
        </>
      );
    case 'problem-solution':
      return (
        <>
          {long('problem', 'The problem')}
          {long('solution', 'What I did')}
        </>
      );
    case 'results':
      return (
        <>
          {heading}
          {long('text', 'Text')}
          {!block.numbers.length && (
            <Notice>
              No numbers yet? Write what changed for the people who use it. Only add numbers you can
              explain in an interview.
            </Notice>
          )}
          <SmallList
            bound={b}
            path={p('numbers')}
            noun="number"
            most={6}
            make={() => ({ number: '', label: '' })}
            title={(x: { number: string; label: string }) => x.number}
            sub={(x) => x.label}
          >
            {(_, path) => (
              <>
                <TextField {...b.text(`${path}.number`, 'Number')} />
                <TextField {...b.text(`${path}.label`, 'What it counts')} />
              </>
            )}
          </SmallList>
        </>
      );
    case 'code':
      return (
        <>
          {heading}
          {long('code', 'Code', 200)}
          <TextField {...b.text(p('language'), 'Language')} right="Optional" />
        </>
      );
    case 'video':
      return (
        <>
          <TextField {...b.text(p('title'), 'Title')} />
          <VideoAddress b={b} path={p('address')} />
        </>
      );
    case 'buttons':
      return (
        <>
          {heading}
          <SmallList
            bound={b}
            path={p('buttons')}
            noun="button"
            most={3}
            make={plainButton}
            title={(x) => x.text}
            sub={(x) => linkText(x.link, store)}
          >
            {(_, path) => <ButtonFields bound={b} path={path} />}
          </SmallList>
        </>
      );
    case 'next-project':
      return (
        <SelectField
          label="Which project"
          value={block.project?.item ?? 'next'}
          choices={[
            ['next', 'The next one in your order'],
            ...itemsOf(store.draft, 'project').map((x) => [x.id, x.data.name] as const),
          ]}
          onChange={(id: string) => b.set(p('project'), id === 'next' ? null : { item: id })}
        />
      );
    default:
      return null;
  }
}

function Start({ project }: { project: Item<'project'> }) {
  const { prefs } = useStore();
  const go = useNavigate();
  const saved = templateOf(prefs);
  const [kind, setKind] = useState('standard');
  const cards = [
    [
      'standard',
      'The standard story',
      'Problem, my part, how it works, decisions, problems, results',
      BookOpen,
    ],
    ['short', 'A short story', 'Problem, one picture, result', FileText],
    [
      'template',
      'My saved template',
      saved ? saved.name : 'Save one from another case study first',
      Bookmark,
    ],
    ['blank', 'Blank', 'Add your own blocks', File],
  ] as const;
  const blocks =
    { standard, short, template: saved?.blocks ?? [], blank: [] as object[] }[kind] ?? [];
  const begin = () => add('case-study', { blocks: make(blocks) }, { parent_id: project.id });
  const buttons = (
    <>
      <Button look="quiet" onClick={() => go(`/projects/${project.id}`)}>
        Cancel
      </Button>
      <Button look="main" onClick={begin}>
        Start writing
      </Button>
    </>
  );
  return (
    <Screen
      title={`${project.data.name} case study`}
      phone={{ back: `/projects/${project.id}`, tab: false, actions: buttons }}
    >
      <p>How would you like to begin? You can change everything later.</p>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(([v, title, text, icon]) => (
          <button
            key={v}
            type="button"
            className="card gap-3 p-5 lg:min-h-[210px]"
            aria-pressed={v === kind}
            disabled={v === 'template' && !saved}
            onClick={() => setKind(v)}
          >
            <Icon of={icon} size={26} />
            <h3>{title}</h3>
            <p>{text}</p>
          </button>
        ))}
      </div>
      <div className="flex justify-end gap-3 max-lg:hidden">{buttons}</div>
    </Screen>
  );
}

export function CaseStudy() {
  const { draft, prefs } = useStore();
  const { id, block: blockAt } = useParams();
  const phone = usePhone();
  const waiting = useChanges().length;
  const go = useNavigate();
  const toast = useToast();
  const [device, setDevice] = useState<Device>('computer');
  const [box, setBox] = useState<'add' | 'template' | 'settings' | null>(null);
  const [showing, setShowing] = useState(false);
  const [template, setTemplate] = useState('Product story');
  const project = find(draft, id) as Item<'project'> | undefined;
  if (project?.kind !== 'project') {
    return (
      <Screen title="Case study" phone={{ back: '/projects' }}>
        <Empty icon={FolderKanban} title="This project isn’t here" text="It may be in the trash." />
      </Screen>
    );
  }
  const item = itemsOf(draft, 'case-study', project.id)[0];
  if (!item) return <Start project={project} />;

  const base = `/projects/${project.id}/case-study`;
  const { blocks } = item.data;
  const at = blockAt === undefined ? (phone ? -1 : 0) : Number(blockAt);
  const chosen = blocks[at];
  const b = bind(item as Item);
  const set = (next: Block[]) =>
    edit<'case-study'>(item.id, (d: Content<'case-study'>) => ({ ...d, blocks: next }));
  // A hidden story can still be looked at here.
  const shown = {
    path: `/projects/${project.slug}`,
    ...((item.hidden || project.hidden) && {
      items: draft.map((i) =>
        i.id === item.id || i.id === project.id ? { ...i, hidden: false } : i,
      ),
    }),
  };
  const switchStory = () => setItem(item.id, { hidden: !item.hidden });
  const story = item.hidden && (
    <Notice action="Show the story" onAction={switchStory}>
      Visitors see the project, without a “Read the case study” button.
    </Notice>
  );
  const remove = (i: number) => {
    set(blocks.filter((_, n) => n !== i));
    go(base);
    toast({
      text: `“${nameOf(blocks[i] as Block)}” removed`,
      icon: Trash2,
      action: 'Undo',
      onAction: undo,
    });
  };
  const copyOf = (i: number) => {
    const one = blocks[i];
    if (!one) return;
    set([...blocks.slice(0, i + 1), one, ...blocks.slice(i + 1)]);
    go(`${base}/${i + 1}`);
  };
  const hide = (i: number) => {
    set(blocks.map((x, n) => (n === i ? { ...x, hidden: !x.hidden } : x)));
  };
  const insert = (type: Type) => {
    const place = chosen ? at + 1 : blocks.length;
    set([...blocks.slice(0, place), ...make([{ type }]), ...blocks.slice(place)]);
    setBox(null);
    go(`${base}/${place}`);
  };

  const list = (
    <div className="flex flex-col gap-1.5">
      <SortList
        items={blocks}
        idOf={(_, i) => `${i}`}
        onMove={(next) => {
          set(next);
          if (chosen) go(`${base}/${next.indexOf(chosen)}`, { replace: true });
        }}
      >
        {(one, place, i) => (
          <Row
            title={nameOf(one)}
            low
            arrows={phone}
            place={place}
            hidden={one.hidden}
            on={!phone && i === at}
            before={<Icon of={types[one.type][1]} size={18} />}
            onOpen={() => go(`${base}/${i}`)}
          >
            {one.hidden && <EyeOff size={18} aria-label="Hidden" />}
            {!phone && (
              <More
                name={nameOf(one)}
                actions={[
                  { icon: Copy, text: 'Make a copy', onClick: () => copyOf(i) },
                  {
                    icon: one.hidden ? Eye : EyeOff,
                    text: one.hidden ? 'Show' : 'Hide',
                    onClick: () => hide(i),
                  },
                  { icon: Trash2, text: 'Remove', red: true, onClick: () => remove(i) },
                ]}
              />
            )}
          </Row>
        )}
      </SortList>
    </div>
  );
  const missing = chosen && !chosen.hidden && lacking(chosen);
  // The first heading is the title of the page, with its own place. Without a picture there is nothing to swap.
  const picks =
    chosen &&
    !(at === 0 && chosen.type === 'heading') &&
    layouts[chosen.type].filter(
      ([v]) => v !== 'swapped' || (chosen.type === 'text' && chosen.picture),
    );
  const settings = chosen && (
    <>
      <div className="flex items-center justify-between">
        <h2>{phone ? 'Block settings' : nameOf(chosen)}</h2>
        <div className="flex">
          <IconButton icon={Copy} name="Make a copy" onClick={() => copyOf(at)} />
          <IconButton
            icon={chosen.hidden ? EyeOff : Eye}
            name={chosen.hidden ? 'Show this block' : 'Hide this block'}
            onClick={() => hide(at)}
          />
          <IconButton icon={Trash2} name="Remove this block" onClick={() => remove(at)} />
        </div>
      </div>
      {missing && (
        <Notice is="warning" action="Hide this block" onAction={() => hide(at)}>
          {`“${nameOf(chosen)}” ${missing}. Fill it in, or hide it before publishing.`}
        </Notice>
      )}
      <Fields key={at} b={b} block={chosen} at={`blocks.${at}`} />
      {picks && (
        <PicturePick label="Layout" choices={picks} {...b.pick<string>(`blocks.${at}.layout`)} />
      )}
      <TonePick value={chosen.background} onChange={(t) => b.set(`blocks.${at}.background`, t)} />
    </>
  );
  const boxes = (
    <>
      {box === 'add' && (
        <Overlay
          as={phone ? 'sheet' : 'dialog'}
          name="Add a block"
          width={720}
          onClose={() => setBox(null)}
        >
          <OverlayTitle onClose={() => setBox(null)}>Add a block</OverlayTitle>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {(Object.keys(types) as Type[]).map((t) => (
              <button key={t} type="button" className="card gap-2.5" onClick={() => insert(t)}>
                <Icon of={types[t][1]} size={22} />
                <span className="text-sm font-medium">{types[t][0]}</span>
              </button>
            ))}
          </div>
        </Overlay>
      )}
      {box === 'template' && (
        <Overlay name="Save as a template" width={520} onClose={() => setBox(null)}>
          <h2 className="dialog-title">Save as a template</h2>
          <p>Keeps the blocks and their order. Your text and pictures are left out.</p>
          <TextField label="Template name" value={template} onChange={setTemplate} />
          {templateOf(prefs) && <span className="small">This replaces your saved template.</span>}
          <div className="flex justify-end gap-3">
            <Button look="quiet" onClick={() => setBox(null)}>
              Cancel
            </Button>
            <Button
              look="main"
              disabled={!template.trim()}
              onClick={() => {
                const saved: Template = { name: template.trim(), blocks: outline(blocks) };
                change({ prefs: { ...getState().prefs, template: JSON.stringify(saved) } });
                setBox(null);
                toast({ text: `Template “${saved.name}” saved` });
              }}
            >
              Save template
            </Button>
          </div>
        </Overlay>
      )}
      {box === 'settings' && (
        <Overlay
          as={phone ? 'sheet' : 'side-panel'}
          name="Case study settings"
          width={520}
          onClose={() => setBox(null)}
        >
          <OverlayTitle onClose={() => setBox(null)}>Page settings</OverlayTitle>
          <PageSettings item={item} />
          <div className="mt-auto flex justify-end pt-3">
            <Button look="main" onClick={() => setBox(null)}>
              Done
            </Button>
          </div>
        </Overlay>
      )}
    </>
  );
  const empty = (
    <Empty icon={BookOpen} title="This story is empty" text="Add your first block to begin.">
      <Button look="main" icon={Plus} onClick={() => setBox('add')}>
        Add a block
      </Button>
    </Empty>
  );
  const time = `About ${minutes(blocks)} ${minutes(blocks) === 1 ? 'minute' : 'minutes'} to read`;

  if (phone) {
    if (showing) return <PhonePreview shown={shown} onClose={() => setShowing(false)} />;
    if (chosen) {
      return (
        <Screen
          title={nameOf(chosen)}
          phone={{
            back: base,
            tab: false,
            actions: (
              <>
                <Button onClick={() => setShowing(true)}>Preview</Button>
                <Button look="main" onClick={() => go(base)}>
                  Done
                </Button>
              </>
            ),
          }}
        >
          {settings}
        </Screen>
      );
    }
    return (
      <Screen
        title={project.data.name}
        phone={{
          back: `/projects/${project.id}`,
          tab: false,
          right: (
            <More
              name="Case study"
              actions={[
                { icon: Settings2, text: 'Page settings', onClick: () => setBox('settings') },
                { icon: Bookmark, text: 'Save as a template', onClick: () => setBox('template') },
                {
                  icon: item.hidden ? Eye : EyeOff,
                  text: item.hidden ? 'Show the story' : 'Hide the story',
                  onClick: switchStory,
                },
              ]}
            />
          ),
          actions: (
            <>
              <Button onClick={() => setShowing(true)}>Preview</Button>
              <Button look="main" icon={Plus} onClick={() => setBox('add')}>
                Add block
              </Button>
            </>
          ),
        }}
      >
        <div className="flex items-center justify-between">
          <span className="small">Case study. {time}</span>
          <Saved />
        </div>
        {waiting > 0 && (
          <TextButton className="self-start" onClick={() => go('/publish')}>
            Review {count(waiting, 'change')}
          </TextButton>
        )}
        {story}
        {blocks.length ? list : empty}
        {boxes}
      </Screen>
    );
  }
  return (
    <Screen
      title={`${titleOf(project as Item, draft)} case study`}
      intro="The full story page for this project."
      flush
      right={
        <>
          <Button icon={item.hidden ? Eye : EyeOff} onClick={switchStory}>
            {item.hidden ? 'Show the story' : 'Hide the story'}
          </Button>
          <Button icon={Bookmark} onClick={() => setBox('template')}>
            Save as a template
          </Button>
          <Button icon={Settings2} onClick={() => setBox('settings')}>
            Page settings
          </Button>
        </>
      }
    >
      <div className="editor">
        <div className="editor-list" style={{ width: 270 }}>
          {blocks.length > 0 && list}
          <Button look="main" icon={Plus} wide onClick={() => setBox('add')}>
            Add a block
          </Button>
        </div>
        <div className="editor-form editor-canvas">
          {story}
          <div className="sticky top-[88px] flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="small">{time}</span>
              <Segments name="Screen size" value={device} options={devices} onChange={setDevice} />
            </div>
            {blocks.length ? (
              <div className={device === 'phone' ? 'mx-auto w-[340px] max-w-full' : ''}>
                <SiteFrame
                  device={device}
                  height="calc(100vh - 170px)"
                  shown={{ ...shown, look: chosen && 'heading' in chosen ? chosen.heading : '' }}
                  onPick={(text) => {
                    const found = blocks.findIndex(
                      (x) => text.length > 3 && JSON.stringify(x).includes(text),
                    );
                    if (found >= 0) go(`${base}/${found}`);
                  }}
                />
              </div>
            ) : (
              empty
            )}
          </div>
        </div>
        {chosen && (
          <div className="editor-side editor-settings" data-form>
            {settings}
          </div>
        )}
      </div>
      {boxes}
    </Screen>
  );
}
