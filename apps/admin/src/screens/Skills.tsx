import {
  Button,
  Group,
  Icon,
  IconButton,
  Notice,
  Panel,
  SelectField,
  Tabs,
  TextField,
  usePhone,
  useToast,
} from '@portfolio/admin-ui';
import type { Content, Tone } from '@portfolio/content';
import {
  AppWindow,
  Check,
  CircleDot,
  Database,
  Eye,
  EyeOff,
  Plus,
  Spline,
  Square,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { count, titleOf } from '../store/names.ts';
import {
  add,
  change,
  edit,
  find,
  getState,
  itemsOf,
  setItem,
  undo,
  useStore,
} from '../store/store.ts';
import type { Item } from '../store/types.ts';
import { useActions } from '../ui/actions.ts';
import { Editor, ItemBar, ItemFoot, ItemMore } from '../ui/Editor.tsx';
import { bind, TonePick, ToolsField, useColours, useSure } from '../ui/fields.tsx';
import { ItemList } from '../ui/ItemList.tsx';
import { useTab } from '../ui/useTab.ts';

type Layer = Item<'skill-layer'>;
const most = 7;
const surfaces = [
  ['screen', 'Screen', AppWindow],
  ['pipes', 'Pipes', Spline],
  ['ring', 'Ring', CircleDot],
  ['discs', 'Discs', Database],
  ['plain', 'Plain', Square],
] as const;
const tones: Tone[] = ['paper', 'sage', 'moss', 'forest', 'stone'];

function Slab({ tone }: { tone: Tone }) {
  const colours = useColours();
  return (
    <span
      className="block h-5 w-[34px] flex-none rounded-[10px_3px] border border-[#8a9a85]"
      style={{ background: colours?.[tone] }}
    />
  );
}

/** The layers from above, with the one you're editing marked. */
export function StackDrawing({ layers, on }: { layers: Layer[]; on?: string | undefined }) {
  const colours = useColours();
  const height = 74 + layers.length * 38;
  return (
    <div className="flex justify-center rounded-[10px] bg-mist p-5">
      <svg
        viewBox={`0 0 ${on ? 330 : 240} ${height}`}
        className={`block w-full ${on ? 'max-w-[330px]' : 'max-w-[240px]'}`}
        role="img"
      >
        <title>{`${layers.length} layers: ${layers.map((l) => l.data.name).join(', ')}`}</title>
        {[...layers].reverse().map((l, r) => {
          const y = 10 + (layers.length - 1 - r) * 38;
          return (
            <g key={l.id}>
              <path
                d={`M20 ${y + 38}l100 34 100-34v12l-100 34-100-34z`}
                fill="#15301F"
                opacity=".35"
              />
              <path
                d={`M120 ${y}L220 ${y + 38} 120 ${y + 72} 20 ${y + 38}z`}
                fill={colours?.[l.data.colour]}
                stroke={l.id === on ? '#2C6BB3' : '#8A9A85'}
                strokeWidth={l.id === on ? 4 : 1}
              />
              {l.id === on && (
                <>
                  <path d={`M220 ${y + 38}h16`} stroke="#2C6BB3" strokeWidth="2" />
                  <text x="242" y={y + 43} fontSize="14" fontWeight="600" fill="#17251D">
                    {l.data.name.slice(0, 11)}
                  </text>
                </>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function ToolPanel({ tool, onClose }: { tool: Item<'tool'>; onClose: () => void }) {
  const { draft } = useStore();
  const go = useNavigate();
  const layers = itemsOf(draft, 'skill-layer');
  const projects = itemsOf(draft, 'project');
  const uses = (p: Item<'project'>) => p.data.tools.some((t) => t.item === tool.id);
  const used = projects.filter(uses);
  const flip = (p: Item<'project'>) =>
    edit<'project'>(p.id, (d) => ({
      ...d,
      tools: uses(p) ? d.tools.filter((t) => t.item !== tool.id) : [...d.tools, { item: tool.id }],
    }));
  return (
    <Panel
      title={tool.data.name}
      right={<IconButton icon={X} name="Close this tool" onClick={onClose} />}
    >
      <TextField {...bind(tool as Item).text('name', 'Name')} />
      <SelectField
        label="Layer"
        value={tool.parent_id ?? ''}
        empty="Not in a layer"
        choices={layers.map((l) => [l.id, l.data.name] as const)}
        onChange={(id: string) => setItem(tool.id, { parent_id: id })}
      />
      <Group label="Used in">
        <div className="flex flex-wrap gap-2">
          {projects.map((p) => (
            <button
              key={p.id}
              type="button"
              className="chip"
              aria-pressed={uses(p)}
              onClick={() => flip(p)}
            >
              {uses(p) && <Icon of={Check} size={16} />}
              {p.data.name}
            </button>
          ))}
        </div>
      </Group>
      {!used.length && (
        <Notice is="warning">
          Recruiters may ask where you used this. Link it to a project, or hide it.
        </Notice>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          icon={tool.hidden ? Eye : EyeOff}
          onClick={() => setItem(tool.id, { hidden: !tool.hidden })}
        >
          {tool.hidden ? 'Show on the website' : 'Hide from the website'}
        </Button>
        {used[0] && (
          <Button look="quiet" onClick={() => go(`/projects/${used[0]?.id}`)}>
            Open {used[0].data.name}
          </Button>
        )}
      </div>
    </Panel>
  );
}

function LayerForm({ layer }: { layer: Layer }) {
  const { draft } = useStore();
  const act = useActions();
  const toast = useToast();
  const [open, setOpen] = useState<string | null>(null);
  const [sure, ask] = useSure();
  const b = bind(layer as Item);
  const tools = itemsOf(draft, 'tool', layer.id);
  const tool = tools.find((t) => t.id === open);
  const drop = (id: string) => {
    const one = tools.find((t) => t.id === id);
    if (!one) return;
    const users = getState().draft.filter(
      (i) =>
        (i.kind === 'project' || i.kind === 'role') &&
        (i as Item<'role'>).data.tools.some((t) => t.item === id),
    );
    if (!users.length) return act.remove([one as Item]);
    ask({
      title: `Delete “${one.data.name}”?`,
      text: `These use it: ${users.map((u) => titleOf(u, draft)).join(', ')}. It will be removed from them too.`,
      yes: 'Delete from everywhere',
      act: () => {
        change({
          draft: getState().draft.flatMap((i) => {
            if (i.id === id) return [];
            if (!users.includes(i)) return [i];
            const { data } = i as Item<'role'>;
            const left = data.tools.filter((t) => t.item !== id);
            return [{ ...i, data: { ...data, tools: left } } as Item];
          }),
        });
        toast({ text: `“${one.data.name}” deleted`, action: 'Undo', onAction: undo });
      },
    });
  };
  return (
    <>
      <TextField {...b.text('name', 'Layer name')} />
      <ToolsField
        label="Tools"
        value={tools.map((t) => ({ item: t.id }))}
        addTool={(name) => add('tool', { name }, { parent_id: layer.id })}
        onChange={(next) => {
          const now = new Set(next.map((t) => t.item));
          const gone = tools.find((t) => !now.has(t.id));
          if (gone) return drop(gone.id);
          for (const { item } of next) {
            if (find(getState().draft, item)?.parent_id !== layer.id) {
              setItem(item, { parent_id: layer.id });
            }
          }
        }}
      />
      <SelectField
        label="Look at one tool"
        value={open ?? ''}
        choices={tools.map((t) => [t.id, t.data.name] as const)}
        onChange={(id: string) => setOpen(id)}
      />
      {tool && <ToolPanel key={tool.id} tool={tool} onClose={() => setOpen(null)} />}
      <TonePick label="Colour" names={false} tones={tones} {...b.pick<Tone>('colour')} />
      <Group label="3D surface">
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {surfaces.map(([v, text, icon]) => (
            <button
              key={v}
              type="button"
              className="card items-center px-1 py-2.5"
              aria-pressed={v === layer.data.surface}
              onClick={() => b.set('surface', v satisfies Content<'skill-layer'>['surface'])}
            >
              <Icon of={icon} size={22} />
              <span className="text-[13px] leading-[18px] font-medium">{text}</span>
            </button>
          ))}
        </div>
      </Group>
      {sure}
    </>
  );
}

function Languages() {
  const { draft } = useStore();
  const [name, setName] = useState('');
  const languages = itemsOf(draft, 'language');
  const save = () => {
    if (!name.trim()) return;
    add('language', { name: name.trim() });
    setName('');
  };
  return (
    <>
      <p>Shown as one line under the layers.</p>
      <ItemList
        items={languages}
        copy={false}
        low
        pathOf={() => '?tab=languages'}
        back="?tab=languages"
      />
      <div className="flex items-end gap-2">
        <div className="flex-1">
          <TextField
            label="New language"
            value={name}
            limit={24}
            onChange={setName}
            onEnter={save}
          />
        </div>
        <Button icon={Plus} disabled={!name.trim()} onClick={save}>
          Add a language
        </Button>
      </div>
    </>
  );
}

export function Skills() {
  const { draft } = useStore();
  const { id } = useParams();
  const phone = usePhone();
  const go = useNavigate();
  const act = useActions();
  const [tab, setTab] = useTab<'layers' | 'languages' | 'text'>('layers');
  const layers = itemsOf(draft, 'skill-layer');
  const layer = layers.find((l) => l.id === id) ?? layers[0];
  const section = itemsOf(draft, 'section').find((s) => s.data.type === 'skills');
  const full = layers.length >= most;
  const s = section && bind(section as Item);
  const list = (
    <>
      <ItemList
        items={layers}
        low
        on={phone || tab !== 'layers' ? undefined : layer?.id}
        pathOf={(l) => `/skills/${l.id}`}
        back="/skills"
        copy={false}
        before={(l) => <Slab tone={l.data.colour} />}
        sub={(l) => count(itemsOf(draft, 'tool', l.id).length, 'tool')}
      />
      {full && (
        <Notice is="warning">
          The stack can hold 7 layers. Move these tools into another layer first.
        </Notice>
      )}
      <Button
        icon={Plus}
        wide
        disabled={full}
        onClick={() => go(`/skills/${add('skill-layer', { name: 'New layer' })}`)}
      >
        Add a layer
      </Button>
      <span className="small">{count(layers.length, 'layer')}. You can have 3 to 7.</span>
    </>
  );
  const tabs = (
    <Tabs
      name="Skills"
      value={tab}
      tabs={[
        ['layers', 'Layers'],
        ['languages', 'Languages'],
        ['text', phone ? 'Text' : 'Section text'],
      ]}
      onChange={(t) => {
        if (phone && id) go(t === 'layers' ? '/skills' : `/skills?tab=${t}`);
        else setTab(t);
      }}
    />
  );
  const words = s && (
    <>
      <TextField {...s.text('heading', 'Heading')} />
      <TextField {...s.text('intro', 'Intro')} long height={92} />
    </>
  );
  return (
    <Editor
      title="Skills"
      open={Boolean(id) || tab !== 'layers'}
      back={id || tab !== 'layers' ? '/skills' : '/content'}
      phoneTitle={id ? layer?.data.name : undefined}
      phoneRight={
        id && layer ? (
          <ItemMore item={layer as Item} back="/skills" name={layer.data.name} />
        ) : undefined
      }
      list={list}
      phoneList={
        <>
          <StackDrawing layers={layers.filter((l) => !l.hidden)} />
          {tabs}
          {list}
        </>
      }
      {...(id &&
        layer && {
          phoneActions: (
            <>
              <Button look="delete" onClick={() => act.remove([layer as Item], '/skills')}>
                Delete layer
              </Button>
              <Button look="main" onClick={() => go('/skills')}>
                Done
              </Button>
            </>
          ),
        })}
      form={
        <>
          {(!phone || !id) && tabs}
          {tab === 'languages' ? (
            <Languages />
          ) : tab === 'text' ? (
            words
          ) : layer ? (
            <>
              {phone && <StackDrawing layers={layers} on={layer.id} />}
              <ItemBar item={layer as Item} back="/skills" />
              <LayerForm key={layer.id} layer={layer} />
              <ItemFoot item={layer as Item} noun="layer" />
            </>
          ) : null}
        </>
      }
      preview={{
        shown: { only: ['skills'], look: tab === 'layers' ? layer?.data.name : undefined },
        width: 440,
        height: 330,
        note: 'Drag the stack to turn it.',
      }}
      side={
        !phone && tab === 'layers' ? (
          <>
            <StackDrawing layers={layers.filter((l) => !l.hidden)} on={layer?.id} />
            <span className="small">The layer you’re editing is marked.</span>
          </>
        ) : undefined
      }
    />
  );
}
