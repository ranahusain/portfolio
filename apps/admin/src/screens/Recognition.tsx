import {
  Button,
  Empty,
  Group,
  IconButton,
  More,
  Notice,
  Panel,
  SelectField,
  TextField,
  Toggle,
  usePhone,
} from '@portfolio/admin-ui';
import { dateText, type Tone } from '@portfolio/content';
import {
  ArrowLeft,
  Award,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { subOf } from '../store/names.ts';
import { add, itemsOf, order, setItem, useStore } from '../store/store.ts';
import type { Item } from '../store/types.ts';
import { useActions, useCreate } from '../ui/actions.ts';
import { Editor, ItemBar, ItemFoot, ItemMore } from '../ui/Editor.tsx';
import { bind, DateField, LinkField, PhotoField, TonePick } from '../ui/fields.tsx';
import { ItemList } from '../ui/ItemList.tsx';
import { ProofField, useOnTimeline } from './Experience.tsx';

type AwardItem = Item<'award'>;

function Terms({ award }: { award: AwardItem }) {
  const b = bind(award as Item);
  const { terms } = award.data;
  return (
    <Group label="Semesters" right="Optional">
      {terms.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {terms.map((t, i) => (
            <span key={dateText(t)} className="chip pr-1">
              {dateText(t)}
              <IconButton
                icon={X}
                name={`Remove ${dateText(t)}`}
                size={16}
                onClick={() =>
                  b.set(
                    'terms',
                    terms.filter((_, n) => n !== i),
                  )
                }
              />
            </span>
          ))}
        </div>
      )}
      <DateField
        key={terms.length}
        label="Add a semester"
        value={null}
        hint="For something you received more than once."
        onChange={() => {}}
        onDone={(t) => b.set('terms', [...terms, t])}
      />
    </Group>
  );
}

function Highlight({ section }: { section: Item<'section'> }) {
  const { draft } = useStore();
  const b = bind(section as Item);
  if (section.data.type !== 'recognition') return null;
  const { show, award, photo } = section.data.highlight;
  const awards = itemsOf(draft, 'award');
  const chosen = awards.find((a) => a.id === award?.item);
  return (
    <Panel title="Main highlight">
      <Toggle {...b.flag('highlight.show', 'Show the large card')} />
      {show ? (
        <>
          <SelectField
            label="What it shows"
            value={award?.item ?? ''}
            choices={awards.map((a) => [a.id, a.data.title || 'New item'] as const)}
            onChange={(id: string) => {
              b.set('highlight.award', { item: id });
              const next = awards.find((a) => a.id === id);
              if (next) b.set('highlight.title', next.data.title);
            }}
          />
          <TextField {...b.text('highlight.title', 'Title')} />
          <TextField {...b.text('highlight.text', 'Text')} long height={70} />
          {chosen && <Terms award={chosen} />}
          <PhotoField
            label="Photo beside the card"
            optional
            value={photo?.media ?? null}
            onChange={(id) => b.set('highlight.photo', id && { media: id })}
          />
          <TonePick
            names={false}
            tones={['pollen', 'forest', 'sage-light', 'stone']}
            {...b.pick<Tone>('highlight.background')}
          />
        </>
      ) : (
        <span className="small">The list below moves up and uses the full width.</span>
      )}
    </Panel>
  );
}

function Groups() {
  const { draft } = useStore();
  const go = useNavigate();
  const act = useActions();
  const [naming, setNaming] = useState<string | null>(null);
  const groups = itemsOf(draft, 'award-group');
  const move = (i: number, by: number) => {
    const ids = groups.map((g) => g.id);
    const [id] = ids.splice(i, 1);
    if (id) ids.splice(i + by, 0, id);
    order(ids);
  };
  return (
    <>
      {groups.map((g, i) => {
        const awards = itemsOf(draft, 'award', g.id);
        const { name } = g.data;
        return (
          <section key={g.id} className="panel gap-2.5 px-4 pt-3 pb-4">
            <div className="flex items-center">
              <div className="min-w-0 flex-1">
                {naming === g.id ? (
                  <TextField
                    {...bind(g as Item).text('name', 'Group name')}
                    autoFocus
                    onEnter={() => setNaming(null)}
                  />
                ) : (
                  <h3>{name || 'New group'}</h3>
                )}
                {!awards.length && <span className="small">Empty, so visitors don’t see it</span>}
              </div>
              <IconButton
                icon={ChevronUp}
                name={`Move ${name} up`}
                disabled={!i}
                onClick={() => move(i, -1)}
              />
              <IconButton
                icon={ChevronDown}
                name={`Move ${name} down`}
                disabled={i === groups.length - 1}
                onClick={() => move(i, 1)}
              />
              <More
                name={name}
                actions={[
                  {
                    icon: Pencil,
                    text: naming === g.id ? 'Close the name' : 'Rename',
                    onClick: () => setNaming(naming === g.id ? null : g.id),
                  },
                  {
                    icon: g.hidden ? Eye : EyeOff,
                    text: g.hidden ? 'Show on the website' : 'Hide from the website',
                    onClick: () => act.hide([g as Item], !g.hidden),
                  },
                  {
                    icon: Trash2,
                    text: 'Move to trash',
                    red: true,
                    onClick: () => act.remove([g as Item]),
                  },
                ]}
              />
            </div>
            {awards.length > 0 && (
              <ItemList
                items={awards}
                pathOf={(a) => `/recognition/${a.id}`}
                back="/recognition"
                sub={(a) => subOf(a as Item)}
              />
            )}
            <Button
              icon={Plus}
              className="self-start"
              onClick={() => go(`/recognition/${add('award', {}, { parent_id: g.id })}`)}
            >
              Add to {name.toLowerCase()}
            </Button>
          </section>
        );
      })}
      <Button icon={Plus} className="lg:self-start" onClick={() => setNaming(add('award-group'))}>
        Add a group
      </Button>
    </>
  );
}

function AwardForm({ award }: { award: AwardItem }) {
  const { draft } = useStore();
  const onTimeline = useOnTimeline();
  const b = bind(award as Item);
  const { data } = award;
  const [expires, setExpires] = useState(Boolean(data.expires));
  const shown = itemsOf(draft, 'milestone').some((m) => m.data.from?.item === award.id);
  return (
    <>
      <TextField {...b.text('title', 'Title', 'Add a title. Visitors see it first.')} />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label="Group"
          value={award.parent_id ?? ''}
          choices={itemsOf(draft, 'award-group').map((g) => [g.id, g.data.name] as const)}
          onChange={(id: string) => setItem(award.id, { parent_id: id })}
        />
        <TextField {...b.text('by', 'Who gave it')} />
        <DateField label="Date" value={data.date} onChange={(v) => b.set('date', v)} />
        <TextField
          {...b.text('result', 'Result or place')}
          placeholder="For example, 2nd place"
          right="Optional"
        />
      </div>
      <Terms award={award} />
      <TextField {...b.text('text', 'A short text')} right="Optional" long />
      <LinkField
        label="Link to check it"
        right="Optional"
        only={['web']}
        value={data.link}
        onChange={(v) => b.set('link', v)}
      />
      <ProofField item={award as Item} label="Picture or PDF" />
      <Toggle
        label="It expires"
        on={expires}
        onChange={(on) => {
          setExpires(on);
          if (!on) b.set('expires', null);
        }}
      />
      {expires && (
        <>
          <DateField label="Expires" value={data.expires} onChange={(v) => b.set('expires', v)} />
          <Notice>
            After that month visitors don’t see it any more. It is never deleted, and the dashboard
            reminds you a month before.
          </Notice>
        </>
      )}
      <Toggle
        label="Also show on the timeline"
        on={shown}
        onChange={(on) => onTimeline(award as Item, data.title, on)}
      />
    </>
  );
}

export function Recognition() {
  const { draft } = useStore();
  const { id } = useParams();
  const go = useNavigate();
  const phone = usePhone();
  const create = useCreate();
  const award = itemsOf(draft, 'award').find((a) => a.id === id);
  const section = itemsOf(draft, 'section').find((s) => s.data.type === 'recognition');
  const addButton = (
    <Button look="main" icon={Plus} onClick={() => create('award')}>
      Add an item
    </Button>
  );
  const preview = {
    shown: { only: ['recognition'], look: award?.data.title },
    width: 540,
    height: 420,
    note: 'Empty groups never show on the website.',
  };
  if (award) {
    return (
      <Editor
        title="Recognition"
        back="/recognition"
        phoneTitle={award.data.title || 'New item'}
        phoneRight={
          <ItemMore
            item={award as Item}
            back="/recognition"
            name={award.data.title || 'New item'}
          />
        }
        form={
          <>
            {!phone && (
              <Button
                look="quiet"
                icon={ArrowLeft}
                className="self-start"
                onClick={() => go('/recognition')}
              >
                All recognition
              </Button>
            )}
            <ItemBar item={award as Item} back="/recognition" />
            <AwardForm key={award.id} award={award} />
            <ItemFoot item={award as Item} noun="item" />
          </>
        }
        preview={preview}
      />
    );
  }
  return (
    <Editor
      title="Recognition"
      right={addButton}
      tab="Content"
      form={
        <>
          {!itemsOf(draft, 'award').length && (
            <Empty
              icon={Award}
              title="Nothing to show yet"
              text="Add a certificate, a competition or an award. Small ones count too."
            >
              {addButton}
            </Empty>
          )}
          {section && <Highlight section={section} />}
          <Groups />
          {phone && addButton}
        </>
      }
      preview={preview}
    />
  );
}
