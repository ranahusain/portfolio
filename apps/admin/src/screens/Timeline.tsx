import {
  Button,
  Group,
  Icon,
  IconButton,
  Notice,
  Segments,
  SelectField,
  Tabs,
  Tag,
  TextField,
  Toggle,
  usePhone,
} from '@portfolio/admin-ui';
import { type Content, dateOrder, dateText } from '@portfolio/content';
import { Link as Chain, ChevronDown, ChevronUp, Plus } from 'lucide-react';
import { useNavigate, useParams } from 'react-router';
import { pathOf, titleOf, whatOf } from '../store/names.ts';
import { find, itemsOf, order, useStore } from '../store/store.ts';
import type { Item } from '../store/types.ts';
import { useCreate } from '../ui/actions.ts';
import { Editor, ItemBar, ItemFoot, ItemMore } from '../ui/Editor.tsx';
import { bind, DateParts, LinkField, PhotoField, TonePick } from '../ui/fields.tsx';
import { ItemList } from '../ui/ItemList.tsx';
import { drawings, PicturePick } from '../ui/pictures.tsx';
import { useTab } from '../ui/useTab.ts';

type Milestone = Item<'milestone'>;
const types = [
  ['study', 'Study'],
  ['work', 'Work'],
  ['project', 'Project'],
  ['leadership', 'Leadership'],
  ['award', 'Award'],
  ['event', 'Event'],
] as const;

const now = new Date();
const isLater = (m: Milestone) =>
  m.data.date !== null &&
  dateOrder(m.data.date) > dateOrder({ year: now.getFullYear(), month: now.getMonth() + 1 });
const when = (m: Milestone) => (m.data.date ? dateOrder(m.data.date) : Number.POSITIVE_INFINITY);

function Form({ item, all }: { item: Milestone; all: Milestone[] }) {
  const { draft } = useStore();
  const go = useNavigate();
  const b = bind(item as Item);
  const { data } = item;
  const from = find(draft, data.from?.item);
  const twins = data.date ? all.filter((m) => when(m) === when(item)) : [];
  const move = (by: number) => {
    const ids = all.map((m) => m.id);
    const i = ids.indexOf(item.id);
    const [id] = ids.splice(i, 1);
    if (id) ids.splice(i + by, 0, id);
    order(ids);
  };
  const place = twins.findIndex((m) => m.id === item.id);
  return (
    <>
      {from && (
        <Notice action="Unlink" onAction={() => b.set('from', null)}>
          {`Linked to the ${whatOf(from.kind).toLowerCase()} ${titleOf(from, draft)}. ${
            data.title === titleOf(from, draft)
              ? 'The title changes together with it.'
              : 'You wrote your own title, so it stays as it is.'
          }`}
        </Notice>
      )}
      <Group label="Date">
        <DateParts
          key={item.id}
          value={data.date}
          wrong={data.date ? undefined : 'Add at least a year'}
          onChange={(v) => b.set('date', v)}
        />
        {!data.date && (
          <span className="small">This milestone stays hidden until it has a date.</span>
        )}
      </Group>
      {isLater(item) && (
        <div className="flex items-center gap-3">
          <span className="leaf size-[22px] border-[2.5px] border-moss bg-transparent" />
          <span className="small flex-1">Drawn as an outline leaf until the date arrives.</span>
          <Tag>In the future</Tag>
        </div>
      )}
      {twins.length > 1 && (
        <div className="flex items-center gap-2">
          <span className="small flex-1">
            {twins.length} milestones share this date, so you choose which comes first.
          </span>
          <IconButton
            icon={ChevronUp}
            name="Move earlier"
            disabled={place === 0}
            onClick={() => move(-1)}
          />
          <IconButton
            icon={ChevronDown}
            name="Move later"
            disabled={place === twins.length - 1}
            onClick={() => move(1)}
          />
        </div>
      )}
      <TextField {...b.text('title', 'Title', 'Add a title. Visitors see it first.')} />
      <TextField {...b.text('text', 'Short text')} right="Optional" long height={70} />
      <SelectField label="Type" choices={types} {...b.pick<Content<'milestone'>['type']>('type')} />
      <Toggle {...b.flag('key', 'Key moment', 'Stays visible when only key moments are shown')} />
      <PhotoField
        label="Photo"
        optional
        value={data.photo?.media ?? null}
        onChange={(id) => b.set('photo', id && { media: id })}
      />
      <span className="small">The photo shows when the timeline is grouped by year.</span>
      <LinkField
        label="Link"
        right="Optional"
        value={data.link}
        onChange={(v) => b.set('link', v)}
      />
      {from && (
        <Button look="quiet" className="self-start" onClick={() => go(pathOf(from))}>
          Open “{titleOf(from, draft)}”
        </Button>
      )}
    </>
  );
}

function Display({ section, shown }: { section: Item<'section'>; shown: number }) {
  const phone = usePhone();
  const b = bind(section as Item);
  const display = b.get<'sideways' | 'key-first' | 'by-year'>('display');
  return (
    <>
      <PicturePick
        label="How the timeline looks"
        columns={3}
        value={display}
        choices={[
          [
            'sideways',
            'Along a stem',
            drawings.stem,
            'More than 12 milestones start a second line',
          ],
          ['key-first', 'Key moments first', drawings.stem, 'A “Show all” button opens the rest'],
          ['by-year', 'Grouped by year', drawings.thirds, 'Best above 20 milestones'],
        ]}
        onChange={(v) => b.set('display', v)}
      />
      {display === 'by-year' && shown < 20 && (
        <Notice>{`You have ${shown} milestones. The stem shows them better for now.`}</Notice>
      )}
      <TextField {...b.text('heading', 'Heading')} />
      <TonePick
        names={!phone}
        value={section.data.background}
        onChange={(t) => b.set('background', t)}
      />
    </>
  );
}

export function Timeline() {
  const { draft } = useStore();
  const { id } = useParams();
  const go = useNavigate();
  const create = useCreate();
  const phone = usePhone();
  const [tab, setTab] = useTab<'milestones' | 'display'>('milestones');
  // Sorted by date. The ones with the same date keep your order.
  const all = itemsOf(draft, 'milestone').sort((a, b) => when(a) - when(b) || 0);
  const item = all.find((m) => m.id === id) ?? all[0];
  const section = itemsOf(draft, 'section').find((s) => s.data.type === 'timeline');
  const list = (
    <ItemList
      items={all}
      sorted={false}
      on={phone || tab === 'display' ? undefined : item?.id}
      pathOf={(m) => `/timeline/${m.id}`}
      back="/timeline"
      title={(m) => (m.data.date ? dateText(m.data.date, 'short') : 'No date yet')}
      sub={(m) => (
        <>
          {m.data.title || 'New milestone'}
          {m.data.from && (
            <span className="flex items-center gap-1 text-[#25502f]">
              <Icon of={Chain} size={13} />
              Linked
            </span>
          )}
        </>
      )}
      before={(m, i) => (
        <span
          className={`ml-1 size-[18px] flex-none rounded-[14px_3px] ${
            isLater(m) ? 'border-2 border-moss' : i % 2 ? 'bg-forest' : 'bg-moss'
          }`}
        />
      )}
    />
  );
  const addButton = (
    <Button look="main" icon={Plus} wide onClick={() => create('milestone')}>
      Add a milestone
    </Button>
  );
  const switcher = (
    <Segments
      name="Timeline"
      wide
      value={tab}
      options={[
        ['milestones', 'Milestones'],
        ['display', 'Display'],
      ]}
      onChange={setTab}
    />
  );
  return (
    <Editor
      title="Timeline"
      open={Boolean(id) || tab === 'display'}
      back={id ? '/timeline' : '/content'}
      phoneTitle={id ? item?.data.title || 'New milestone' : undefined}
      phoneRight={
        id && item ? (
          <ItemMore item={item as Item} back="/timeline" name={item.data.title} />
        ) : undefined
      }
      list={
        <>
          {addButton}
          {list}
        </>
      }
      phoneList={
        <>
          {switcher}
          {list}
          {addButton}
        </>
      }
      form={
        <>
          {phone ? (
            !id && switcher
          ) : (
            <Tabs
              name="Timeline"
              value={tab}
              tabs={[
                ['milestones', 'Milestones'],
                ['display', 'Display'],
              ]}
              onChange={setTab}
            />
          )}
          {tab === 'display' && section ? (
            <Display section={section} shown={all.filter((m) => m.data.date).length} />
          ) : item ? (
            <>
              <ItemBar item={item as Item} back="/timeline" />
              <Form key={item.id} item={item} all={all} />
              <ItemFoot item={item as Item} noun="milestone" />
            </>
          ) : (
            <p>Add your first milestone to begin.</p>
          )}
        </>
      }
      preview={{
        shown: {
          only: ['timeline'],
          look: tab === 'milestones' ? item?.data.title : undefined,
        },
        width: 470,
        height: 320,
        note: 'Sorted by date for you. Milestones that share a date can be moved in their form.',
        onPick: (text) => {
          const other = all.find((m) => m.data.title && text.includes(m.data.title));
          if (other) go(`/timeline/${other.id}`);
        },
      }}
    />
  );
}
