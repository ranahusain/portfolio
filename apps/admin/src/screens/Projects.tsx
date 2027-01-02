import {
  Ask,
  Button,
  Empty,
  Icon,
  IconButton,
  More,
  Notice,
  Overlay,
  OverlayTitle,
  Radios,
  Row,
  Segments,
  SelectField,
  SortList,
  Tabs,
  Tag,
  TextField,
  usePhone,
  useToast,
} from '@portfolio/admin-ui';
import { dateText } from '@portfolio/content';
import {
  BookOpen,
  FolderKanban,
  Image,
  ImagePlus,
  LayoutGrid,
  List,
  ListChecks,
  Merge,
  Pencil,
  Plus,
  Search,
  SearchX,
  SlidersHorizontal,
  Star,
  StarOff,
  Tags,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { count, merged, titleOf } from '../store/names.ts';
import { add, change, getState, itemsOf, order, setAt, undo, useStore } from '../store/store.ts';
import type { Item } from '../store/types.ts';
import { useActions } from '../ui/actions.ts';
import { ItemStatus } from '../ui/Editor.tsx';
import { homeLimit, onHome, putOnHome, sortHome, takeOffHome } from '../ui/homepage.ts';
import { useRowActions } from '../ui/ItemList.tsx';
import { Screen } from '../ui/Layout.tsx';
import { useTab } from '../ui/useTab.ts';
import { SelectSeveral } from './Experience.tsx';

type Project = Item<'project'>;

export function Shot({ project, height }: { project: Project; height: number }) {
  const { media } = useStore();
  const file = media.find((m) => m.id === project.data.screenshot?.file.media);
  return (
    <span
      className="flex flex-none items-center justify-center rounded-[14px_4px] bg-stone text-moss"
      style={{
        height,
        width: height > 60 ? '100%' : height * 1.5,
        borderRadius: height > 60 ? '32px 6px' : undefined,
        ...(file && {
          background: `url("${file.sizes[0]?.path ?? file.path}") left top / cover`,
        }),
      }}
    >
      {!file && <Icon of={height > 60 ? ImagePlus : Image} size={height > 60 ? 28 : 20} />}
    </span>
  );
}

const nameOf = (id: string, draft: Item[]) =>
  titleOf(
    draft.find((i) => i.id === id),
    draft,
  );

function TypesAndTools({ onClose }: { onClose: () => void }) {
  const { draft } = useStore();
  const [tab, setTab] = useState<'types' | 'tools'>('types');
  const [open, setOpen] = useState<string | null>(null);
  const [merging, setMerging] = useState<string | null>(null);
  const act = useActions();
  const toast = useToast();
  const types = itemsOf(draft, 'project-type');
  const tools = itemsOf(draft, 'tool').sort((a, b) => a.data.name.localeCompare(b.data.name));
  const list = tab === 'types' ? types : tools;
  const projects = itemsOf(draft, 'project');
  const users = (id: string) =>
    projects.filter((p) => p.data.type?.item === id || p.data.tools.some((t) => t.item === id));
  const merge = (from: string, to: string) => {
    const name = nameOf(from, draft);
    change({ draft: merged(getState().draft, from, to) });
    setMerging(null);
    toast({ text: `“${name}” is now “${nameOf(to, draft)}”`, action: 'Undo', onAction: undo });
  };
  return (
    <Overlay as="side-panel" name="Types and tools" width={460} onClose={onClose}>
      <OverlayTitle onClose={onClose}>Types and tools</OverlayTitle>
      <Tabs
        name="Types and tools"
        value={tab}
        tabs={[
          ['types', `Types, ${types.length}`],
          ['tools', `Tools, ${tools.length}`],
        ]}
        onChange={(t) => {
          setTab(t);
          setOpen(null);
        }}
      />
      <div className="panel gap-0 px-4 py-1.5">
        {list.map((t) => (
          <div key={t.id} className="line flex-wrap">
            {open === t.id ? (
              <div className="flex-1">
                <TextField
                  label="Name"
                  hideLabel
                  value={t.data.name}
                  autoFocus
                  onChange={(v) => setAt(t.id, 'name', v)}
                  onEnter={() => setOpen(null)}
                />
              </div>
            ) : (
              <div className="min-w-0 flex-1">
                <div className="font-medium">{t.data.name || 'No name yet'}</div>
                <div className="small">{count(users(t.id).length, 'project')}</div>
              </div>
            )}
            <IconButton
              icon={Pencil}
              name={`Rename ${t.data.name}`}
              onClick={() => setOpen(open === t.id ? null : t.id)}
            />
            <IconButton
              icon={Merge}
              name={`Merge ${t.data.name} into another`}
              disabled={list.length < 2}
              onClick={() => setMerging(merging === t.id ? null : t.id)}
            />
            <IconButton
              icon={Trash2}
              name={`Delete ${t.data.name}`}
              disabled={users(t.id).length > 0}
              onClick={() => act.remove([t as Item])}
            />
            {merging === t.id && (
              <div className="w-full pb-2">
                <SelectField
                  label={`Merge “${t.data.name}” into`}
                  value=""
                  choices={list
                    .filter((o) => o.id !== t.id)
                    .map((o) => [o.id, o.data.name] as const)}
                  onChange={(to: string) => merge(t.id, to)}
                />
              </div>
            )}
          </div>
        ))}
      </div>
      <Button
        icon={Plus}
        wide
        onClick={() => setOpen(tab === 'types' ? add('project-type') : add('tool'))}
      >
        {tab === 'types' ? 'Add a type' : 'Add a tool'}
      </Button>
      <Notice>
        {tab === 'types'
          ? 'Merging moves all projects from one type into another. Nothing is lost.'
          : 'Something that projects use can’t be deleted. Merge it into another one instead.'}
      </Notice>
    </Overlay>
  );
}

export function Projects() {
  const { draft, live } = useStore();
  const phone = usePhone();
  const go = useNavigate();
  const toast = useToast();
  const actions = useRowActions();
  const [tab, setTab] = useTab<'home' | 'all'>('home');
  const [side, setSide] = useTab<'none' | 'types'>('none', 'show');
  const [view, setView] = useState<'list' | 'pictures'>('list');
  const [text, setText] = useState('');
  const [type, setType] = useState('');
  const [tool, setTool] = useState('');
  const [status, setStatus] = useState('');
  const [filters, setFilters] = useState(false);
  const [several, setSeveral] = useState(false);
  const [room, setRoom] = useState<string | null>(null);
  const [leaving, setLeaving] = useState('');

  const projects = itemsOf(draft, 'project');
  const home = onHome(draft);
  const homeList = home.flatMap((id) => projects.find((p) => p.id === id) ?? []);
  const base = tab === 'home' ? homeList : projects;
  const online = new Set(live.map((i) => i.id));
  const filtered = Boolean(text || type || tool || status);
  const shown = base.filter(
    (p) =>
      `${p.data.name} ${p.data.summary}`.toLowerCase().includes(text.toLowerCase()) &&
      (!type || p.data.type?.item === type) &&
      (!tool || p.data.tools.some((t) => t.item === tool)) &&
      (!status ||
        (status === 'hidden'
          ? p.hidden
          : status === 'draft'
            ? !online.has(p.id)
            : online.has(p.id) && !p.hidden)),
  );
  const clear = () => {
    setText('');
    setType('');
    setTool('');
    setStatus('');
  };
  const typeOf = (p: Project) => (p.data.type ? nameOf(p.data.type.item, draft) : 'No type');
  const yearOf = (p: Project) =>
    p.data.start ? dateText({ year: p.data.start.year }) : 'Year missing';
  const story = (p: Project) => itemsOf(draft, 'case-study', p.id)[0];

  const putOn = (id: string) => {
    if (home.length < homeLimit) {
      putOnHome(id);
      toast({ text: `“${nameOf(id, draft)}” is on the homepage`, action: 'Undo', onAction: undo });
      return;
    }
    setLeaving(home.at(-1) ?? '');
    setRoom(id);
  };
  const menu = (p: Project, place?: Parameters<typeof actions>[1]) => (
    <More
      name={p.data.name}
      actions={actions(p as Item, {
        ...place,
        first: [
          { icon: Pencil, text: 'Edit', onClick: () => go(`/projects/${p.id}`) },
          {
            icon: BookOpen,
            text: story(p) ? 'Edit case study' : 'Write a case study',
            onClick: () => go(`/projects/${p.id}/case-study`),
          },
          home.includes(p.id)
            ? {
                icon: StarOff,
                text: 'Take off the homepage',
                onClick: () => {
                  takeOffHome([p.id]);
                  toast({
                    text: `“${p.data.name}” is off the homepage`,
                    action: 'Undo',
                    onAction: undo,
                  });
                },
              }
            : { icon: Star, text: 'Put on the homepage', onClick: () => putOn(p.id) },
        ],
      })}
    />
  );
  const row = (p: Project, place?: Parameters<typeof Row>[0]['place']) => (
    <Row
      key={p.id}
      title={p.data.name || 'New project'}
      sub={phone ? `${typeOf(p)}, ${yearOf(p).toLowerCase()}` : p.data.summary}
      before={<Shot project={p} height={phone ? 44 : 56} />}
      place={place}
      hidden={p.hidden}
      arrows={!phone}
      onOpen={() => go(`/projects/${p.id}`)}
    >
      {phone ? null : (
        <>
          <span className="small w-[112px]">
            {typeOf(p)}
            <br />
            {yearOf(p)}
          </span>
          <span className="w-[172px]">
            <ItemStatus item={p as Item} />
          </span>
          <span className="small w-[112px] max-xl:hidden">
            {story(p) ? 'Has a case study' : 'No case study'}
          </span>
        </>
      )}
      {menu(p, { place })}
    </Row>
  );
  const choices = {
    type: itemsOf(draft, 'project-type').map((t) => [t.id, t.data.name] as const),
    tool: itemsOf(draft, 'tool').map((t) => [t.id, t.data.name] as const),
    status: [
      ['published', 'Published'],
      ['draft', 'Draft'],
      ['hidden', 'Hidden'],
    ] as const,
  };
  const any = <T extends string>(of: string, list: readonly (readonly [T, string])[]) =>
    [['any', `${of}: all`] as const, ...list] as readonly (readonly [string, string])[];
  const pick = (set: (v: string) => void) => (v: string) => set(v === 'any' ? '' : v);
  const selects = (
    <>
      <SelectField
        label="Type"
        hideLabel
        value={type || 'any'}
        choices={any('Type', choices.type)}
        onChange={pick(setType)}
      />
      <SelectField
        label="Tool"
        hideLabel
        value={tool || 'any'}
        choices={any('Tool', choices.tool)}
        onChange={pick(setTool)}
      />
      <SelectField
        label="Status"
        hideLabel
        value={status || 'any'}
        choices={any('Status', choices.status)}
        onChange={pick(setStatus)}
      />
    </>
  );
  const finder = (
    <TextField
      label="Find a project"
      hideLabel
      icon={Search}
      placeholder="Find a project"
      value={text}
      onChange={setText}
    />
  );
  const addButton = (
    <Button look="main" icon={Plus} wide={phone} onClick={() => go('/projects/new')}>
      Add a project
    </Button>
  );
  const move = (next: Project[]) => {
    const ids = next.map((p) => p.id);
    if (tab === 'home') sortHome(ids);
    else order(ids);
    toast({ text: 'New order kept in your draft', action: 'Undo', onAction: undo });
  };
  return (
    <Screen
      title="Projects"
      intro="Drag to change the order. The homepage and the All projects page each keep their own order."
      right={
        <>
          <Button icon={Tags} onClick={() => setSide('types')}>
            Types and tools
          </Button>
          {addButton}
        </>
      }
      phone={{
        back: '/content',
        right: <IconButton icon={Tags} name="Types and tools" onClick={() => setSide('types')} />,
      }}
    >
      {phone ? (
        <>
          <Segments
            name="Which projects"
            wide
            value={tab}
            options={[
              ['home', 'Homepage'],
              ['all', 'All projects'],
            ]}
            onChange={setTab}
          />
          <div className="flex gap-2">
            <div className="flex-1">{finder}</div>
            <IconButton
              icon={SlidersHorizontal}
              name="Filters"
              boxed
              aria-expanded={filters}
              onClick={() => setFilters(!filters)}
            />
            <IconButton
              icon={ListChecks}
              name="Select several"
              boxed
              onClick={() => setSeveral(!several)}
            />
          </div>
          {filters && selects}
        </>
      ) : (
        <>
          <Tabs
            name="Which projects"
            value={tab}
            tabs={[
              ['home', `On the homepage, ${homeList.length}`],
              ['all', `All projects page, ${projects.length}`],
            ]}
            onChange={setTab}
          />
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-[240px]">{finder}</div>
            {selects}
            <span className="flex-1" />
            <Button look="quiet" icon={ListChecks} onClick={() => setSeveral(!several)}>
              Select several
            </Button>
            <Segments
              name="View"
              value={view}
              options={[
                { value: 'list', text: 'List', icon: List },
                { value: 'pictures', text: 'Pictures', icon: LayoutGrid },
              ]}
              onChange={setView}
            />
          </div>
        </>
      )}
      {several ? (
        <SelectSeveral
          items={base as Item[]}
          more={{
            text: 'Take off the homepage',
            icon: StarOff,
            can: (i) => home.includes(i.id),
            run: (chosen) => {
              takeOffHome(chosen.map((i) => i.id));
              toast({
                text: `${count(chosen.length, 'project')} off the homepage`,
                action: 'Undo',
                onAction: undo,
              });
            },
          }}
          onDone={() => setSeveral(false)}
        />
      ) : !projects.length ? (
        <Empty
          icon={FolderKanban}
          title="Your projects will appear here"
          text="Start with the one you’d like recruiters to open first."
        >
          {addButton}
        </Empty>
      ) : !shown.length ? (
        <Empty icon={SearchX} title="Nothing matches" text="Take away a filter to see more.">
          <Button onClick={clear}>Clear filters</Button>
        </Empty>
      ) : view === 'pictures' && !phone ? (
        <div className="grid grid-cols-3 gap-4">
          {shown.map((p) => (
            <div key={p.id} className="panel gap-3 p-3">
              <button type="button" onClick={() => go(`/projects/${p.id}`)}>
                <Shot project={p} height={170} />
                <span className="sr-only">Open {p.data.name}</span>
              </button>
              <div className="flex items-start">
                <div className="min-w-0 flex-1">
                  <h3>{p.data.name}</h3>
                  <p className="small">{p.data.summary}</p>
                </div>
                {menu(p)}
              </div>
              <div className="flex flex-wrap gap-1.5">
                <ItemStatus item={p as Item} />
                <Tag>{typeOf(p)}</Tag>
              </div>
            </div>
          ))}
          <button
            type="button"
            className="empty justify-center"
            onClick={() => go('/projects/new')}
          >
            <Icon of={Plus} size={26} />
            <h3>Add a project</h3>
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {filtered ? (
            shown.map((p) => row(p))
          ) : (
            <SortList items={shown} idOf={(p) => p.id} onMove={move}>
              {(p, place) => row(p, place)}
            </SortList>
          )}
        </div>
      )}
      {!phone && tab === 'home' && homeList.length > 0 && (
        <Notice is={homeList.length > homeLimit ? 'warning' : 'info'}>
          {`The homepage works best with up to ${homeLimit} projects. You have ${homeList.length}.`}
        </Notice>
      )}
      {phone && projects.length > 0 && addButton}
      {side === 'types' && <TypesAndTools onClose={() => setSide('none')} />}
      {room && (
        <Ask
          title="Which project should make room?"
          text={`The homepage works best with up to ${homeLimit}. The one you choose stays on the All projects page.`}
          no={`Show all ${home.length + 1}`}
          yes={`Move ${nameOf(leaving, draft)}`}
          onNo={() => {
            putOnHome(room);
            setRoom(null);
          }}
          onYes={() => {
            sortHome(home.map((id) => (id === leaving ? room : id)));
            setRoom(null);
          }}
        >
          <Radios
            label="Projects on the homepage"
            value={leaving}
            choices={home.map((id) => [id, nameOf(id, draft)] as const)}
            onChange={setLeaving}
          />
        </Ask>
      )}
    </Screen>
  );
}
