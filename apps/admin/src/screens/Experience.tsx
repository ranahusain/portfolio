import {
  Button,
  Group,
  Icon,
  IconButton,
  Notice,
  Panel,
  RichField,
  Row,
  Segments,
  SelectField,
  SortList,
  Tabs,
  TextButton,
  TextField,
  Tick,
  Toggle,
  usePhone,
  useToast,
} from '@portfolio/admin-ui';
import { dateOrder, dateText, noteAt, rangeText } from '@portfolio/content';
import {
  ArrowLeftRight,
  Eye,
  EyeOff,
  ListChecks,
  type LucideIcon,
  Paperclip,
  Plus,
  Search,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { subOf } from '../store/names.ts';
import { add, find, itemsOf, order, useStore } from '../store/store.ts';
import type { Item } from '../store/types.ts';
import { useActions, useCreate } from '../ui/actions.ts';
import { Editor, ItemBar, ItemFoot, ItemMore } from '../ui/Editor.tsx';
import { bind, DateField, LinkField, PhotoField, ToolsField } from '../ui/fields.tsx';
import { useTab } from '../ui/useTab.ts';

const types = [
  ['work', 'Work'],
  ['freelance', 'Freelance'],
  ['teaching', 'Teaching'],
  ['leadership', 'Leadership'],
] as const;
const ways = [
  ['none', 'Not said'],
  ['on-site', 'On site'],
  ['remote', 'Remote'],
  ['both', 'Both'],
] as const;

/** Adds or removes the milestone that repeats something on the timeline. */
export function useOnTimeline() {
  const { draft } = useStore();
  const act = useActions();
  return (item: Item, title: string, on: boolean) => {
    const linked = itemsOf(draft, 'milestone').find((m) => m.data.from?.item === item.id);
    if (on && !linked) {
      const { start, date } = item.data as { start?: unknown; date?: unknown };
      const type = item.kind === 'role' ? 'work' : item.kind;
      add('milestone', { title, type, date: start ?? date ?? null, from: { item: item.id } });
    }
    if (!on && linked) act.remove([linked as Item]);
  };
}

function RoleForm({ role }: { role: Item<'role'> }) {
  const b = bind(role as Item);
  const { start, end } = role.data;
  const today = new Date();
  const endsNow =
    end && end !== 'now' && end.year === today.getFullYear() && end.month === today.getMonth() + 1;
  const backwards = start && end && end !== 'now' && dateOrder(end) < dateOrder(start);
  const onTimeline = useOnTimeline();
  const { draft } = useStore();
  const shown = itemsOf(draft, 'milestone').some((m) => m.data.from?.item === role.id);
  return (
    <>
      <TextField {...b.text('title', 'Title', 'Add a title. Visitors see it first.')} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField {...b.text('organisation', 'Organisation')} />
        <SelectField
          label="Type"
          choices={types}
          {...b.pick<Item<'role'>['data']['type']>('type')}
        />
        <TextField
          {...b.text('place', 'Place')}
          placeholder="City, or Remote"
          limit={undefined}
          right="Optional"
        />
        <SelectField
          label="How you worked"
          choices={ways}
          value={role.data.how ?? 'none'}
          onChange={(how) => b.set('how', how === 'none' ? null : how)}
        />
        <DateField
          label="Start"
          value={start}
          wrong={start ? undefined : 'Add a start. Visitors don’t see a date until you do.'}
          onChange={(v) => b.set('start', v)}
        />
        {end !== 'now' && (
          <DateField
            label="End"
            value={end}
            wrong={backwards ? 'This is before the start' : undefined}
            onChange={(v) => b.set('end', v)}
          />
        )}
      </div>
      {backwards && (
        <Button
          icon={ArrowLeftRight}
          className="self-start"
          onClick={() => {
            b.set('start', end);
            b.set('end', start);
          }}
        >
          Swap the dates
        </Button>
      )}
      {endsNow && !backwards && (
        <>
          <Notice>
            {`This role ends this month. Visitors read “${rangeText(start, end) || dateText(end)}”.`}
          </Notice>
          <Button
            className="self-start"
            onClick={() => document.querySelector<HTMLElement>('[aria-label^="End:"]')?.click()}
          >
            Extend the end date
          </Button>
        </>
      )}
      <Tick
        label="I still do this"
        hint="Shows “to now” instead of an end date"
        on={end === 'now'}
        onChange={(on) => b.set('end', on ? 'now' : null)}
      />
      <RichField
        label="Description"
        value={role.data.description}
        limit={noteAt('role', role.data, 'description').limit ?? 240}
        onChange={(v) => b.set('description', v)}
      />
      <ToolsField
        value={role.data.tools}
        addTool={(name) => add('tool', { name })}
        onChange={(v) => b.set('tools', v)}
      />
      <ProofField item={role as Item} />
      <LinkField
        label="Link"
        right="Optional"
        value={role.data.link}
        onChange={(v) => b.set('link', v)}
      />
      <Toggle
        label="Also show on the timeline"
        hint="Adds a leaf to “How it grew”"
        on={shown}
        onChange={(on) => onTimeline(role as Item, role.data.title, on)}
      />
    </>
  );
}

export function ProofField({ item, label = 'Proof file' }: { item: Item; label?: string }) {
  const b = bind(item);
  const proof = b.get<{ media: string } | null>('proof');
  const [open, setOpen] = useState(false);
  if (!proof && !open) {
    return (
      <Group label={label} right="Optional">
        <Button icon={Paperclip} className="self-start" onClick={() => setOpen(true)}>
          Add a certificate or letter
        </Button>
      </Group>
    );
  }
  return (
    <>
      <PhotoField
        label={label}
        optional
        value={proof?.media ?? null}
        onChange={(id) => b.set('proof', id && { media: id })}
      />
      {proof && (
        <Toggle
          {...b.flag(
            'proofPublic',
            item.kind === 'award' ? 'Show it to visitors' : 'Let visitors open this file',
          )}
        />
      )}
    </>
  );
}

function SectionForm({ section }: { section: Item<'section'> }) {
  const b = bind(section as Item);
  return (
    <>
      <Panel title="Order">
        <Segments
          name="Order"
          wide
          options={[
            ['mine', 'My order'],
            ['newest', 'Newest first'],
          ]}
          {...b.pick<'mine' | 'newest'>('order')}
        />
        <span className="small">In your order, development work comes first.</span>
      </Panel>
      <Panel title="Grouping">
        <Segments
          name="Grouping"
          wide
          value={b.get('grouped') ? 'type' : 'one'}
          options={[
            ['one', 'One list'],
            ['type', 'By type'],
          ]}
          onChange={(v) => b.set('grouped', v === 'type')}
        />
        {b.get('grouped') === true && (
          <span className="small">
            Freelance roles go under Work. Each role shows its title, place and dates.
          </span>
        )}
      </Panel>
      <Panel title="How many to show">
        <TextField
          label="Roles before “Show all”"
          type="number"
          value={String(b.get('showFirst'))}
          onChange={(v) =>
            b.set('showFirst', Math.min(50, Math.max(1, Math.round(Number(v)) || 1)))
          }
        />
      </Panel>
      <Panel title="Section text">
        <TextField {...b.text('heading', 'Heading')} />
      </Panel>
    </>
  );
}

/** Choose several items of a list, and hide, show or delete them together. */
export function SelectSeveral({
  items,
  more,
  onDone,
}: {
  items: Item[];
  /** One more thing to do with all of them. */
  more?: {
    text: string;
    icon: LucideIcon;
    can: (i: Item) => boolean;
    run: (chosen: Item[]) => void;
  };
  onDone: () => void;
}) {
  const [chosen, setChosen] = useState<string[]>([]);
  const act = useActions();
  const mine = items.filter((i) => chosen.includes(i.id));
  const run = (how: () => void) => () => {
    how();
    onDone();
  };
  const none = !mine.length;
  return (
    <div className="panel gap-2">
      <div className="flex items-center justify-between">
        <span className="font-medium">{mine.length} selected</span>
        <TextButton onClick={onDone}>Done</TextButton>
      </div>
      {items.map((i) => (
        <Tick
          key={i.id}
          label={
            (i.data as { title?: string; name?: string }).title ?? (i.data as { name: string }).name
          }
          on={chosen.includes(i.id)}
          onChange={(on) => setChosen(on ? [...chosen, i.id] : chosen.filter((c) => c !== i.id))}
        />
      ))}
      <div className="flex flex-wrap gap-2">
        <Button icon={EyeOff} disabled={none} onClick={run(() => act.hide(mine, true))}>
          Hide
        </Button>
        <Button icon={Eye} disabled={none} onClick={run(() => act.hide(mine, false))}>
          Show
        </Button>
        {more && (
          <Button
            icon={more.icon}
            disabled={!mine.some(more.can)}
            onClick={run(() => more.run(mine.filter(more.can)))}
          >
            {more.text}
          </Button>
        )}
        <Button look="delete" icon={Trash2} disabled={none} onClick={run(() => act.remove(mine))}>
          Delete
        </Button>
      </div>
    </div>
  );
}

export function Experience() {
  const { draft } = useStore();
  const { id } = useParams();
  const go = useNavigate();
  const create = useCreate();
  const toast = useToast();
  const phone = usePhone();
  const [tab, setTab] = useTab<'role' | 'section'>('role');
  const [text, setText] = useState('');
  const [several, setSeveral] = useState(false);
  const roles = itemsOf(draft, 'role');
  const role = (find(draft, id) as Item<'role'> | undefined) ?? roles[0];
  const section = draft.find(
    (i) => i.kind === 'section' && (i as Item<'section'>).data.type === 'experience',
  ) as Item<'section'> | undefined;
  const shown = roles.filter((r) =>
    `${r.data.title} ${r.data.organisation}`.toLowerCase().includes(text.toLowerCase()),
  );
  const undated = roles.filter((r) => !r.data.start);
  const row = (r: Item<'role'>, place?: Parameters<typeof Row>[0]['place']) => (
    <Row
      key={r.id}
      title={r.data.title || 'New role'}
      sub={subOf(r as Item)}
      place={place}
      hidden={r.hidden}
      on={r.id === role?.id && tab === 'role'}
      onOpen={() => go(`/experience/${r.id}`)}
    >
      {!r.data.start && (
        <span className="pr-2 text-[#7a5300]" title="Dates missing">
          <Icon of={TriangleAlert} size={18} />
        </span>
      )}
      {r.hidden && <Icon of={EyeOff} size={18} />}
      {!phone && <ItemMore item={r as Item} back="/experience" name={r.data.title || 'New role'} />}
    </Row>
  );
  const rows = (
    <div className="flex flex-col gap-2">
      {text ? (
        shown.map((r) => row(r))
      ) : (
        <SortList
          items={shown}
          idOf={(r) => r.id}
          onMove={(next) => {
            order(next.map((r) => r.id));
            toast({ text: 'New order kept in your draft' });
          }}
        >
          {(r, place) => row(r, place)}
        </SortList>
      )}
      {!shown.length && <p>{text ? 'No role has this name.' : 'No roles yet.'}</p>}
    </div>
  );
  const finder = (
    <TextField
      label="Find a role"
      hideLabel
      icon={Search}
      placeholder="Find a role"
      value={text}
      onChange={setText}
    />
  );
  const choosing = <SelectSeveral items={roles as Item[]} onDone={() => setSeveral(false)} />;
  return (
    <Editor
      title="Experience"
      open={Boolean(id)}
      right={
        section && (
          <Segments
            name="Order on the website"
            options={[
              ['newest', 'Newest first'],
              ['mine', 'My order'],
            ]}
            {...bind(section as Item).pick<'mine' | 'newest'>('order')}
          />
        )
      }
      back="/experience"
      phoneTitle={role?.data.title || 'New role'}
      phoneRight={
        id && role ? (
          <ItemMore item={role as Item} back="/experience" name={role.data.title} />
        ) : undefined
      }
      list={
        <>
          <div className="flex gap-2">
            <div className="min-w-0 flex-1">{finder}</div>
            <Button look="main" icon={Plus} onClick={() => create('role')}>
              Add
            </Button>
          </div>
          {several ? choosing : rows}
          {!several && (
            <Button look="quiet" icon={ListChecks} onClick={() => setSeveral(true)}>
              Select several
            </Button>
          )}
        </>
      }
      phoneList={
        <>
          <Segments
            name="Experience"
            wide
            value={tab}
            options={[
              ['role', 'Roles'],
              ['section', 'Section settings'],
            ]}
            onChange={setTab}
          />
          {tab === 'section' && section ? (
            <SectionForm section={section} />
          ) : (
            <>
              {undated[0] && (
                <Notice
                  is="warning"
                  action="Add dates"
                  onAction={() => go(`/experience/${undated[0]?.id}`)}
                >
                  {undated.length === 1
                    ? '1 role has no dates.'
                    : `${undated.length} roles have no dates.`}
                </Notice>
              )}
              <div className="flex gap-2">
                <div className="flex-1">{finder}</div>
                <IconButton
                  icon={ListChecks}
                  name="Select several"
                  boxed
                  onClick={() => setSeveral(!several)}
                />
              </div>
              {several ? choosing : rows}
              <Button look="main" icon={Plus} wide onClick={() => create('role')}>
                Add a role
              </Button>
            </>
          )}
        </>
      }
      form={
        <>
          <div className="hidden lg:block">
            <Tabs
              name="Experience"
              value={tab}
              tabs={[
                ['role', 'This role'],
                ['section', 'Section settings'],
              ]}
              onChange={setTab}
            />
          </div>
          {tab === 'section' && section ? (
            <SectionForm section={section} />
          ) : role ? (
            <>
              <ItemBar item={role as Item} back="/experience" />
              <RoleForm key={role.id} role={role} />
              <ItemFoot item={role as Item} noun="role" />
            </>
          ) : (
            <p>Add your first role to begin.</p>
          )}
        </>
      }
      preview={{
        shown: { only: ['experience'], look: tab === 'role' ? role?.data.title : undefined },
        width: 460,
        note: 'Click any text in the preview to jump to its field.',
        onPick: (picked) => {
          const other = roles.find((r) => picked.includes(r.data.title));
          if (other) go(`/experience/${other.id}`);
        },
      }}
    />
  );
}
