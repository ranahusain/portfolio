import {
  Button,
  IconButton,
  Notice,
  Panel,
  RichField,
  Tabs,
  TextField,
  Toggle,
} from '@portfolio/admin-ui';
import type { Content } from '@portfolio/content';
import { ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react';
import { add, itemsOf, order, single, useStore } from '../store/store.ts';
import type { Item } from '../store/types.ts';
import { useActions } from '../ui/actions.ts';
import { Editor } from '../ui/Editor.tsx';
import { bind, PhotoField, SmallList, TonePick, useColours } from '../ui/fields.tsx';
import { Saved } from '../ui/Layout.tsx';
import { useTab } from '../ui/useTab.ts';

type About = Content<'about'>;

function Main({ item }: { item: Item<'about'> }) {
  const b = bind(item as Item);
  const { data } = item;
  return (
    <>
      <TextField {...b.text('heading', 'Heading')} />
      <RichField
        label="Lead text"
        value={data.lead}
        limit={220}
        onChange={(v) => b.set('lead', v)}
      />
      <Panel title="Paragraphs">
        <SmallList
          bound={{
            ...b,
            get: <T,>() => data.paragraphs.map((text) => ({ text })) as T,
            set: (_, list) =>
              b.set(
                'paragraphs',
                (list as { text: string }[]).map((p) => p.text),
              ),
          }}
          path="paragraphs"
          noun="paragraph"
          make={() => ({ text: '' })}
          title={(p) => p.text}
          sub={(p) => `${p.text.length} letters`}
        >
          {(p, path) => (
            <>
              <RichField
                label="Paragraph"
                value={p.text}
                limit={400}
                onChange={(v) => b.set(path, v)}
              />
              {!p.text && (
                <div className="field-note" data-wrong>
                  Write something, or remove this paragraph.
                </div>
              )}
            </>
          )}
        </SmallList>
      </Panel>
      <Panel title="Quick facts">
        <Toggle
          {...b.flag('showFacts', 'Show quick facts')}
          {...(!data.showFacts && { hint: 'Your facts are kept for later.' })}
        />
        {data.showFacts && (
          <SmallList
            bound={b}
            path="facts"
            noun="fact"
            most={10}
            make={() => ({ name: '', value: '' })}
            title={(f: About['facts'][number]) => f.value || f.name}
            sub={(f) => f.name}
          >
            {(_, path) => (
              <>
                <TextField {...b.text(`${path}.name`, 'Name')} placeholder="Based in" />
                <TextField {...b.text(`${path}.value`, 'Fact')} />
              </>
            )}
          </SmallList>
        )}
      </Panel>
      <PhotoField
        label="Photo"
        optional
        value={data.photo?.media ?? null}
        onChange={(id) => b.set('photo', id && { media: id })}
      />
    </>
  );
}

function HowIWork() {
  const { draft } = useStore();
  const act = useActions();
  const [open, setOpen] = useTab<string>('', 'step');
  const colours = useColours();
  const steps = itemsOf(draft, 'step');
  const section = itemsOf(draft, 'section').find((s) => s.data.type === 'how-i-work');
  const shown = steps.filter((s) => !s.hidden);
  const move = (i: number, by: number) => {
    const ids = steps.map((s) => s.id);
    const [id] = ids.splice(i, 1);
    if (id) ids.splice(i + by, 0, id);
    order(ids);
  };
  return (
    <>
      {section && <TextField {...bind(section as Item).text('heading', 'Heading')} />}
      <div className="flex flex-col gap-2">
        {steps.map((step, i) => {
          const b = bind(step as Item);
          const on = open === step.id;
          return (
            <div
              key={step.id}
              className={`row flex-col items-stretch gap-3.5 p-3 ${on ? '' : 'py-2'}`}
              data-on={on || undefined}
              data-hidden={step.hidden || undefined}
            >
              <div className="flex items-center gap-2.5">
                <span
                  className="size-[26px] flex-none rounded-[20px_4px]"
                  style={{ background: colours?.[step.data.leaf] }}
                />
                <button
                  type="button"
                  className="min-w-0 flex-1 text-left"
                  aria-expanded={on}
                  onClick={() => setOpen(on ? '' : step.id)}
                >
                  <span className="block font-medium">
                    {on ? `Step ${i + 1}` : step.data.title || 'New step'}
                  </span>
                  {!on && <span className="small block">{step.data.text}</span>}
                </button>
                <span className="flex">
                  <IconButton
                    icon={ChevronUp}
                    name={`Move step ${i + 1} up`}
                    disabled={!i}
                    onClick={() => move(i, -1)}
                  />
                  <IconButton
                    icon={ChevronDown}
                    name={`Move step ${i + 1} down`}
                    disabled={i === steps.length - 1}
                    onClick={() => move(i, 1)}
                  />
                  {on && (
                    <IconButton
                      icon={Trash2}
                      name={`Move step ${i + 1} to trash`}
                      onClick={() => act.remove([step as Item])}
                    />
                  )}
                </span>
              </div>
              {on && (
                <>
                  <TextField {...b.text('title', 'Title')} />
                  <TextField {...b.text('text', 'Text')} long height={70} />
                  <TonePick
                    label="Leaf colour"
                    names={false}
                    tones={['sage', 'moss', 'forest', 'pollen']}
                    value={step.data.leaf}
                    onChange={(t) => b.set('leaf', t)}
                  />
                </>
              )}
            </div>
          );
        })}
      </div>
      <Button
        icon={Plus}
        className="self-start max-lg:self-stretch"
        onClick={() => setOpen(add('step'))}
      >
        Add a step
      </Button>
      {shown.length > 5 ? (
        <Notice is="warning">
          {shown.length} steps are hard to read in one row. Join two of them, or hide one.
        </Notice>
      ) : shown.length < 3 ? (
        <Notice is="warning">
          With {shown.length} steps the stem line looks empty. Add one more.
        </Notice>
      ) : (
        <Notice>{`${shown.length} steps. The section looks best with 3 to 5.`}</Notice>
      )}
    </>
  );
}

export function AboutScreen() {
  const { draft } = useStore();
  const [tab, setTab] = useTab<'about' | 'how-i-work'>('about');
  const item = single(draft, 'about');
  if (!item) return null;
  return (
    <Editor
      title="About"
      right={<Saved />}
      form={
        <>
          <Tabs
            name="About"
            value={tab}
            tabs={[
              ['about', 'About'],
              ['how-i-work', 'How I work'],
            ]}
            onChange={setTab}
          />
          {tab === 'about' ? <Main item={item} /> : <HowIWork />}
        </>
      }
      preview={{ shown: { only: [tab] }, width: 560, height: 480 }}
    />
  );
}
