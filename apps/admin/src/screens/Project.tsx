import {
  Button,
  Empty,
  Group,
  Icon,
  Notice,
  Panel,
  RichField,
  SelectField,
  Status,
  Tag,
  TextField,
  Toggle,
  usePhone,
} from '@portfolio/admin-ui';
import type { Content } from '@portfolio/content';
import {
  ChevronDown,
  ChevronUp,
  Circle,
  CircleCheck,
  FolderKanban,
  ImagePlus,
  Play,
  Plus,
} from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { linkText, slugFrom, titleOf } from '../store/names.ts';
import {
  add,
  change,
  copy,
  find,
  freeSlug,
  getState,
  itemsOf,
  setItem,
  useStore,
} from '../store/store.ts';
import type { Item } from '../store/types.ts';
import { checkLink, type Found } from '../ui/checkLink.ts';
import { Editor, ItemBar, ItemButtons, ItemFoot, ItemMore } from '../ui/Editor.tsx';
import {
  type Bound,
  bind,
  DateField,
  LinkField,
  MediaThumb,
  PhotoField,
  PhotoPicker,
  SmallList,
  TonePick,
  ToolsField,
} from '../ui/fields.tsx';
import { Screen } from '../ui/Layout.tsx';
import { drawings, PicturePick } from '../ui/pictures.tsx';
import { VideoAddress } from '../ui/sectionForms.tsx';
import { Forward } from './Pages.tsx';

type Data = Content<'project'>;
type Picture = NonNullable<Data['screenshot']>;

function PictureFields({ b, path, label }: { b: Bound; path: string; label: string }) {
  const now = b.get<Picture | null>(path);
  return (
    <>
      <PhotoField
        label={label}
        value={now?.file.media ?? null}
        onChange={(id) => b.set(path, id && { illustration: false, ...now, file: { media: id } })}
      />
      {now && (
        <Toggle
          {...b.flag(
            `${path}.illustration`,
            'This picture is an illustration',
            'Adds the words “Illustration, not a screenshot” under it.',
          )}
        />
      )}
    </>
  );
}

/** Asks whether a web address answers. */
export function CheckLink({ address }: { address: string }) {
  const [state, setState] = useState<'' | 'busy' | 'failed' | Found>('');
  return (
    <>
      <Button
        className="self-start"
        busy={state === 'busy'}
        onClick={async () => {
          setState('busy');
          setState(await checkLink(address).catch(() => 'failed' as const));
        }}
      >
        Check link
      </Button>
      {state === 'ok' && (
        <Notice is="good" action="Open it" onAction={() => open(address, '_blank', 'noreferrer')}>
          This link opens. Open it once to see that it is the right page.
        </Notice>
      )}
      {state === 'missing' && (
        <Notice is="wrong">This page says “not found”. Visitors would see an error.</Notice>
      )}
      {state === 'silent' && (
        <Notice is="warning">
          This address didn’t answer when we checked. Visitors may see an error.
        </Notice>
      )}
      {state === 'unsure' && (
        <Notice action="Open it" onAction={() => open(address, '_blank', 'noreferrer')}>
          This website answers, but doesn’t let us look. Open it to see for yourself.
        </Notice>
      )}
      {state === 'failed' && (
        <Notice is="warning">The link couldn’t be checked just now. Try again.</Notice>
      )}
    </>
  );
}

const uses = [
  ['live', 'Live site'],
  ['demo', 'Demo'],
  ['code', 'Code'],
  ['video', 'Video'],
  ['custom', 'Something else'],
] as const;

function parts(item: Item<'project'>): {
  name: string;
  sub: string;
  done: boolean;
  form: () => ReactNode;
}[] {
  const { data } = item;
  const b = bind(item as Item);
  const { draft, notes } = getState();
  const listed = (n: number, one: string) => (n ? `${n} ${one}${n > 1 ? 's' : ''}` : 'None yet');
  const pictures =
    Number(Boolean(data.screenshot)) + Number(Boolean(data.phoneScreenshot)) + data.pictures.length;
  const layouts = {
    'text-left': 'Text left',
    'text-right': 'Text right',
    wide: 'Wide',
    'side-by-side': 'Two side by side',
  };
  const section = itemsOf(draft, 'section').find(
    (s) => s.data.type === 'project' && s.data.project.item === item.id,
  );
  const tools = data.tools.map((t) => titleOf(find(draft, t.item), draft));
  return [
    {
      name: 'Basics',
      sub: 'Name, summary, type and dates',
      done: Boolean(data.name && data.summary && data.type),
      form: () => (
        <>
          <TextField {...b.text('name', 'Name')} />
          <TextField
            {...b.text('summary', 'One-line summary', 'Say in one line what it is.')}
            long
          />
          <RichField
            label="Description"
            value={data.description}
            limit={260}
            onChange={(v) => b.set('description', v)}
          />
          <TextField
            {...b.text('phoneDescription', 'Shorter text for phones')}
            long
            height={70}
            right="Optional"
          />
          <SelectField
            label="Type"
            value={data.type?.item ?? ''}
            choices={itemsOf(draft, 'project-type').map((t) => [t.id, t.data.name] as const)}
            wrong={data.type ? undefined : 'Choose a type before you publish.'}
            onChange={(id: string) => b.set('type', { item: id })}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <DateField label="Start" value={data.start} onChange={(v) => b.set('start', v)} />
            {data.end !== 'now' && (
              <DateField label="End" value={data.end} onChange={(v) => b.set('end', v)} />
            )}
          </div>
          <span className="small">
            Dates and team size are for you. Visitors don’t see them here.
          </span>
          <Toggle
            label="I still work on it"
            on={data.end === 'now'}
            onChange={(on) => b.set('end', on ? 'now' : null)}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Team size"
              type="number"
              right="Optional"
              value={data.team ? String(data.team) : ''}
              onChange={(v) => {
                const n = Math.round(Number(v));
                b.set('team', n >= 1 && n <= 100 ? n : null);
              }}
            />
            <Address item={item} />
          </div>
          <Forward owner={item as Item} base="/projects/" />
          <TextField {...b.text('part', 'My part')} long height={70} />
        </>
      ),
    },
    {
      name: 'Look',
      sub: layouts[data.layout],
      done: true,
      form: () => (
        <>
          <PicturePick
            label="Layout"
            {...b.pick<Data['layout']>('layout')}
            choices={[
              ['text-left', layouts['text-left'], drawings.left],
              ['text-right', layouts['text-right'], drawings.right],
              ['wide', layouts.wide, drawings.wide],
              ['side-by-side', layouts['side-by-side'], drawings.two],
            ]}
          />
          {section ? (
            <TonePick
              label="Background on the homepage"
              value={section.data.background}
              onChange={(t) => bind(section as Item).set('background', t)}
            />
          ) : (
            <span className="small">
              The background can be chosen when the project has its own place on the homepage.
            </span>
          )}
          <Colour b={b} value={data.colour} />
        </>
      ),
    },
    {
      name: 'Pictures',
      sub: listed(pictures, 'picture'),
      done: Boolean(data.screenshot),
      form: () => <Pictures item={item} b={b} />,
    },
    {
      name: 'Details',
      sub: `${data.details.length} of any number`,
      done: data.details.length > 0,
      form: () => (
        <SmallList
          bound={b}
          path="details"
          noun="title and text"
          most={12}
          make={() => ({ title: '', text: '' })}
          title={(d: Data['details'][number]) => d.title}
          sub={(d) => d.text}
        >
          {(_, path) => <TitleText b={b} path={path} />}
        </SmallList>
      ),
    },
    {
      name: 'Steps',
      sub: data.showSteps ? listed(data.steps.length, 'step') : 'Not used',
      done: data.showSteps && data.steps.length > 0,
      form: () => (
        <>
          <Toggle {...b.flag('showSteps', 'Show a row of steps')} />
          {data.showSteps && (
            <>
              <TextField {...b.text('stepsHeading', 'Heading')} right="Optional" />
              <SmallList
                bound={b}
                path="steps"
                noun="step"
                most={7}
                make={() => ({ title: '', text: '' })}
                title={(d: Data['steps'][number]) => d.title}
                sub={(d) => d.text}
              >
                {(_, path) => <TitleText b={b} path={path} />}
              </SmallList>
            </>
          )}
        </>
      ),
    },
    {
      name: 'Tools',
      sub: tools.length
        ? tools.length > 3
          ? `${tools.slice(0, 2).join(', ')} and ${tools.length - 2} more`
          : tools.join(', ')
        : 'None yet',
      done: tools.length > 0,
      form: () => (
        <ToolsField
          value={data.tools}
          addTool={(name) => add('tool', { name })}
          onChange={(v) => b.set('tools', v)}
        />
      ),
    },
    {
      name: 'Links',
      sub: data.links.map((l) => l.name).join(', ') || 'None yet',
      done: data.links.length > 0,
      form: () => <Links b={b} links={data.links} />,
    },
    {
      name: 'Results',
      sub: listed(data.results.length, 'result').replace('None yet', 'None yet, optional'),
      done: data.results.length > 0,
      form: () => (
        <>
          <Notice>Only add numbers you can explain in an interview.</Notice>
          <SmallList
            bound={b}
            path="results"
            noun="result"
            most={6}
            make={() => ({ number: '', label: '' })}
            title={(r: Data['results'][number]) => r.number}
            sub={(r) => r.label}
          >
            {(_, path) => (
              <div className="grid grid-cols-2 gap-4">
                <TextField {...b.text(`${path}.number`, 'Number')} placeholder="120" />
                <TextField {...b.text(`${path}.label`, 'What it counts')} placeholder="Students" />
              </div>
            )}
          </SmallList>
        </>
      ),
    },
    {
      name: 'Private notes',
      sub: 'Only you can see these',
      done: Boolean(notes[item.id]),
      form: () => (
        <TextField
          label="Notes"
          long
          height={92}
          value={notes[item.id] ?? ''}
          hint="Never shown on the website."
          onChange={(v) => change({ notes: { ...getState().notes, [item.id]: v } })}
        />
      ),
    },
  ];
}

const TitleText = ({ b, path }: { b: Bound; path: string }) => (
  <>
    <TextField {...b.text(`${path}.title`, 'Title')} />
    <TextField {...b.text(`${path}.text`, 'Text')} long height={70} />
  </>
);

function Address({ item }: { item: Item<'project'> }) {
  const { draft } = useStore();
  const [text, setText] = useState(item.slug ?? '');
  const slug = slugFrom(text);
  const taken = draft.some((i) => i.kind === 'project' && i.id !== item.id && i.slug === slug);
  return (
    <TextField
      label="Address"
      value={text}
      wrong={
        taken ? 'Another project uses this address.' : slug ? undefined : 'Write a short address.'
      }
      onChange={(v) => {
        setText(v);
        const next = slugFrom(v);
        const used = draft.some((i) => i.kind === 'project' && i.id !== item.id && i.slug === next);
        if (next && !used) setItem(item.id, { slug: next });
      }}
    />
  );
}

function Colour({ b, value }: { b: Bound; value: string | null }) {
  const [text, setText] = useState(value ?? '');
  const ok = /^#[0-9A-Fa-f]{6}$/.test(text);
  return (
    <Group label="Project’s own colour" right="Optional">
      <div className="flex items-center gap-3">
        <input
          type="color"
          aria-label="Choose a colour"
          className="swatch size-[46px]"
          value={ok ? text : '#b4c4a4'}
          onChange={(e) => {
            const next = e.target.value.toUpperCase();
            setText(next);
            b.set('colour', next);
          }}
        />
        <div className="flex-1">
          <TextField
            label="Colour code"
            hideLabel
            placeholder="#1F4431"
            value={text}
            wrong={text && !ok ? 'Use a code like #1F4431' : undefined}
            onChange={(v) => {
              setText(v);
              if (!v) b.set('colour', null);
              if (/^#[0-9A-Fa-f]{6}$/.test(v)) b.set('colour', v.toUpperCase());
            }}
          />
        </div>
      </div>
      <span className="small">Used behind the screenshots and on nothing else.</span>
    </Group>
  );
}

function Pictures({ item, b }: { item: Item<'project'>; b: Bound }) {
  const { media } = useStore();
  const { data } = item;
  const [adding, setAdding] = useState(false);
  const [video, setVideo] = useState(Boolean(data.video));
  return (
    <>
      <PictureFields b={b} path="screenshot" label="Main screenshot" />
      {!data.screenshot && (
        <span className="small">Until you add one, visitors see a plain colour here.</span>
      )}
      <PictureFields b={b} path="phoneScreenshot" label="Phone screenshot" />
      {data.pictures.length > 0 && (
        <span className="small">
          With no phone screenshot, visitors see the first of these beside the main one. The others
          wait here for the case study.
        </span>
      )}
      {data.pictures.length > 0 && (
        <SmallList
          bound={b}
          path="pictures"
          noun="picture"
          most={0}
          make={() => ({ file: { media: '' }, illustration: false })}
          title={(p: Picture) => media.find((m) => m.id === p.file.media)?.name ?? 'Picture'}
          before={(p) => <MediaThumb id={p.file.media} />}
        >
          {(_, path) => <PictureFields b={b} path={path} label="Picture" />}
        </SmallList>
      )}
      <div className="flex flex-wrap gap-2">
        <Button icon={ImagePlus} onClick={() => setAdding(true)}>
          Add a picture
        </Button>
        {!video && (
          <Button icon={Play} onClick={() => setVideo(true)}>
            Add a video link
          </Button>
        )}
      </div>
      {video && <VideoAddress b={b} path="video" />}
      {adding && (
        <PhotoPicker
          value={null}
          onClose={() => setAdding(false)}
          onPick={(id) => {
            b.set('pictures', [...data.pictures, { file: { media: id }, illustration: false }]);
            setAdding(false);
          }}
        />
      )}
    </>
  );
}

function Links({ b, links }: { b: Bound; links: Data['links'] }) {
  const store = useStore();
  const [making, setMaking] = useState(false);
  return (
    <>
      <SmallList
        bound={b}
        path="links"
        noun="link"
        most={0}
        make={() => links[0] as Data['links'][number]}
        title={(l: Data['links'][number]) => l.name}
        sub={(l) => linkText(l.link, store)}
      >
        {(l, path) => (
          <>
            <TextField {...b.text(`${path}.name`, 'Button text')} />
            <SelectField
              label="Use"
              choices={uses}
              {...b.pick<Data['links'][number]['use']>(`${path}.use`)}
            />
            <LinkField
              value={l.link}
              only={['web', 'page', 'file']}
              onChange={(v) => v && b.set(`${path}.link`, v)}
            />
            {l.link.to === 'web' && <CheckLink key={l.link.address} address={l.link.address} />}
            <Toggle {...b.flag(`${path}.hidden`, 'Hide this link')} />
          </>
        )}
      </SmallList>
      {making ? (
        <LinkField
          label="Where does the new link go?"
          value={null}
          only={['web', 'page', 'file']}
          onChange={(link) => {
            setMaking(false);
            if (link)
              b.set('links', [...links, { use: 'live', name: 'Live site', link, hidden: false }]);
          }}
        />
      ) : (
        <Button icon={Plus} className="self-start" onClick={() => setMaking(true)}>
          Add a link
        </Button>
      )}
    </>
  );
}

function Need({ item }: { item: Item<'project'> }) {
  const { data } = item;
  const needs = [
    !data.name && 'Add a name',
    !data.summary && 'Say in one line what it is',
    !data.type && 'Choose a type',
    data.links.some((l) => !l.name) && 'Name every link',
  ].filter((n): n is string => Boolean(n));
  const extra = [
    !data.screenshot && 'No picture yet',
    !data.start && 'No year yet',
    !data.links.length && 'No link yet',
    !data.results.length && 'No results added',
  ].filter((n): n is string => Boolean(n));
  return (
    <Panel title={needs.length ? 'Before you can publish' : 'Ready to publish'}>
      <div>
        {needs.map((n) => (
          <div key={n} className="line">
            <Icon of={Circle} />
            <span className="flex-1">{n}</span>
          </div>
        ))}
        {!needs.length && (
          <div className="line">
            <Icon of={CircleCheck} />
            <span className="flex-1">Everything needed is filled in</span>
          </div>
        )}
        {extra.map((n) => (
          <div key={n} className="line">
            <span className="flex-1">{n}</span>
            <Tag>Optional</Tag>
          </div>
        ))}
      </div>
    </Panel>
  );
}

export function ProjectScreen() {
  const { draft, live } = useStore();
  const { id } = useParams();
  const go = useNavigate();
  const phone = usePhone();
  const [open, setOpen] = useState<string[]>(['Basics', 'Look']);
  const item = find(draft, id) as Item<'project'> | undefined;
  if (item?.kind !== 'project') {
    return (
      <Screen title="Project" phone={{ back: '/projects' }}>
        <Empty icon={FolderKanban} title="This project isn’t here" text="It may be in the trash.">
          <Button onClick={() => go('/projects')}>See all projects</Button>
        </Empty>
      </Screen>
    );
  }
  const name = item.data.name || 'New project';
  const story = itemsOf(draft, 'case-study', item.id)[0];
  const home = itemsOf(draft, 'section').find(
    (s) =>
      (s.data.type === 'project' && s.data.project.item === item.id) ||
      (s.data.type === 'project-pair' && s.data.projects.some((p) => p.item === item.id)),
  );
  return (
    <Editor
      title={name}
      back="/projects"
      right={<ItemButtons item={item as Item} back="/projects" boxed />}
      phoneRight={<ItemMore item={item as Item} back="/projects" name={name} />}
      form={
        <>
          <ItemBar item={item as Item} back="/projects">
            <Link to={`/projects/${item.id}/case-study`} className="link">
              {story ? 'Edit case study' : 'Write a case study'}
            </Link>
          </ItemBar>
          {!item.hidden && story && (story.hidden || !live.some((i) => i.id === story.id)) && (
            <div className="card !flex-row flex-wrap items-center justify-between !gap-3">
              <span className="small min-w-0 flex-1">
                Visitors see the project, without a “Read the case study” button.
              </span>
              <Status is="draft">Case study draft</Status>
            </div>
          )}
          {parts(item).map((p) => {
            const on = open.includes(p.name);
            return (
              <section key={p.name} className={`panel ${on ? 'pt-3.5' : 'py-2'}`}>
                <div className="flex min-h-11 items-center gap-3">
                  <span className={p.done ? 'text-moss' : 'text-[#7d897f]'}>
                    <Icon of={p.done ? CircleCheck : Circle} size={22} />
                  </span>
                  <button
                    type="button"
                    className="min-w-0 flex-1 text-left"
                    aria-expanded={on}
                    onClick={() =>
                      setOpen(on ? open.filter((o) => o !== p.name) : [...open, p.name])
                    }
                  >
                    <h3>{p.name}</h3>
                    {!on && <span className="small">{p.sub}</span>}
                  </button>
                  <Icon of={on ? ChevronUp : ChevronDown} />
                </div>
                {on && p.form()}
              </section>
            );
          })}
          <ItemFoot item={item as Item} noun="project" />
        </>
      }
      preview={{
        shown: home
          ? { only: [home.id], look: home.data.type === 'project-pair' ? name : undefined }
          : { path: '/projects', look: name },
        width: 470,
        height: phone ? 480 : 460,
        note: home
          ? 'Shown on the homepage and at the top of the case study.'
          : 'Shown on the All projects page.',
      }}
      side={<Need item={item} />}
    />
  );
}

export function NewProject() {
  const { draft } = useStore();
  const go = useNavigate();
  const [name, setName] = useState('');
  const [copying, setCopying] = useState(false);
  const save = () => {
    const slug = freeSlug('project', slugFrom(name) || 'project');
    go(`/projects/${add('project', { name: name.trim() }, { slug })}`, { replace: true });
  };
  return (
    <Screen title="New project" phone={{ back: '/projects', tab: false }}>
      <div className="flex max-w-[560px] flex-col gap-5">
        <TextField
          label="Name"
          value={name}
          limit={40}
          autoFocus
          hint="Only the name is needed to save a draft."
          onChange={setName}
          onEnter={() => name.trim() && save()}
        />
        <div className="flex flex-wrap gap-3">
          <Button look="main" disabled={!name.trim()} onClick={save}>
            Save draft
          </Button>
          <Button look="quiet" onClick={() => setCopying(!copying)}>
            Copy from another project
          </Button>
        </div>
        {copying && (
          <SelectField
            label="Which project"
            value=""
            choices={itemsOf(draft, 'project').map((p) => [p.id, p.data.name] as const)}
            onChange={(id: string) => {
              const made = copy(id);
              if (made) go(`/projects/${made}`, { replace: true });
            }}
          />
        )}
      </div>
    </Screen>
  );
}
