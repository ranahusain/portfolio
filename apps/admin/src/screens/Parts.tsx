import {
  Arrows,
  Ask,
  Bone,
  Button,
  Chip,
  Chosen,
  Empty,
  IconButton,
  type Look,
  More,
  Notice,
  Panel,
  Progress,
  Radios,
  RichField,
  Row,
  Segments,
  SelectField,
  SliderField,
  SortList,
  Status,
  Tabs,
  Tag,
  TextField,
  Thumb,
  Tick,
  Toast,
  Toggle,
} from '@portfolio/admin-ui';
import type { When } from '@portfolio/content';
import {
  CircleCheck,
  CloudOff,
  Copy,
  Eye,
  EyeOff,
  Image,
  Images,
  Link as LinkIcon,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useStore } from '../store/store.ts';
import { DateField, PhotoField } from '../ui/fields.tsx';
import { Screen } from '../ui/Layout.tsx';

function Part({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-5 border-t border-[#d5dccb] pt-7 lg:flex-row lg:gap-12">
      <div className="flex flex-none flex-col gap-1.5 lg:w-[250px]">
        <h2>{title}</h2>
        <p className="small">{text}</p>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-5">{children}</div>
    </section>
  );
}

const colours = [
  ['Paper', '#FBFAF6'],
  ['White', '#FFFFFF'],
  ['Mist', '#EEF1E8'],
  ['Sage light, selected', '#DDE5D1'],
  ['Moss, on', '#4F6E4B'],
  ['Forest, main button', '#1F4431'],
  ['Deep, messages', '#15301F'],
  ['Pollen, unpublished', '#E9C25A'],
  ['Brick, delete', '#9A3422'],
] as const;
const buttons: [name: string, look: Look, text: string, busy: string][] = [
  ['Main', 'main', 'Publish', 'Publishing'],
  ['Secondary', 'second', 'Preview', 'Opening'],
  ['Quiet', 'quiet', 'Cancel', 'Cancelling'],
  ['Delete', 'delete', 'Delete', 'Deleting'],
];
const nothing = () => {};
const rows = [
  { id: 'jawab-aya', title: 'Jawab Aya?', sub: 'Own product, 2026', is: 'published' },
  { id: 'scholarmap', title: 'ScholarMap', sub: 'University, 2026', is: 'changed' },
  { id: 'example', title: 'Example project', sub: 'Hidden from visitors', is: 'hidden' },
] as const;

/** Everything the admin is built from, to try and to check. Nothing here is saved. */
export function Parts() {
  const [text, setText] = useState('Design Head');
  const [long, setLong] = useState(
    'A private job tracker that also shows which companies actually reply.',
  );
  const [rich, setRich] = useState(
    'Lead the creative direction for society events, and design the **social posts and promotions** that keep its look consistent.',
  );
  const [on, setOn] = useState(true);
  const [off, setOff] = useState(false);
  const [view, setView] = useState('list');
  const [tab, setTab] = useState('edit');
  const [card, setCard] = useState('left');
  const [many, setMany] = useState(8);
  const [type, setType] = useState('own');
  const [order, setOrder] = useState('newest');
  const [list, setList] = useState([...rows]);
  const [start, setStart] = useState<When | null>({ year: 2026, month: 10 });
  const [end, setEnd] = useState<When | null>(null);
  const { media } = useStore();
  const [photo, setPhoto] = useState<string | null>(() => media[0]?.id ?? null);
  const [none, setNone] = useState<string | null>(null);
  const [asks, setAsks] = useState(false);
  return (
    <Screen
      title="Admin parts"
      intro="Every admin screen is built from these. They follow the website’s look, but calmer and closer together, so any change feels quick and safe."
      phone={{ back: '/all-screens', tab: 'More' }}
    >
      <Part title="Colour" text="Pollen is used only for changes that visitors can’t see yet.">
        <div className="flex flex-wrap gap-3">
          {colours.map(([name, code]) => (
            <div key={name} className="flex w-[104px] flex-col gap-1.5">
              <span
                className="h-[60px] rounded-[14px_4px] border border-[#cdd5c3]"
                style={{ background: code }}
              />
              <span className="small !text-ink">{name}</span>
              <span className="small">{code}</span>
            </div>
          ))}
        </div>
      </Part>
      <Part
        title="Type"
        text="Hedvig Letters Serif for headings. Instrument Sans for everything you read or press."
      >
        <div className="flex flex-wrap gap-8">
          <div className="flex flex-col gap-1.5">
            <span className="serif text-[30px] leading-[38px]">Page title, 30</span>
            <span className="serif text-[21px] leading-7">Panel title, 21</span>
            <span className="serif text-lg">Small title, 18</span>
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="font-medium">Field label and button, 15 medium</span>
            <p>Normal text, 15 with a 22 line</p>
            <span className="small">Help text, 13. Nothing in the admin is smaller than 12.</span>
          </div>
        </div>
      </Part>
      <Part title="Buttons" text="44 px tall everywhere. Only the main button has the leaf cut.">
        {buttons.map(([name, look, word, busy]) => (
          <div key={name} className="flex flex-wrap items-center gap-3">
            <span className="w-[100px] font-medium">{name}</span>
            <Button look={look}>{word}</Button>
            <Button look={look} busy>
              {busy}
            </Button>
            <Button look={look} disabled>
              {word}
            </Button>
          </div>
        ))}
      </Part>
      <Part
        title="Text fields"
        text="The label always stays visible. Errors say how to fix the problem."
      >
        <div className="grid items-start gap-5 sm:grid-cols-2 xl:grid-cols-3">
          <TextField label="Job title" value={text} onChange={setText} />
          <TextField
            label="Project name"
            value=""
            placeholder="For example, ScholarMap"
            onChange={nothing}
          />
          <TextField
            label="Search"
            value=""
            icon={Search}
            placeholder="Find a role"
            onChange={nothing}
          />
          <TextField
            label="Live link"
            value="jawab-aya"
            wrong="Add the full address, starting with https://"
            onChange={nothing}
          />
          <TextField
            label="One-line summary"
            long
            height={92}
            limit={90}
            value={long}
            onChange={setLong}
          />
          <SelectField
            label="Type"
            value={type}
            choices={[
              ['own', 'Own product'],
              ['team', 'University'],
            ]}
            onChange={setType}
          />
        </div>
      </Part>
      <Part title="Dates" text="A month and year, “now”, or only a year.">
        <div className="grid items-start gap-5 sm:grid-cols-2 xl:grid-cols-3">
          <DateField label="Start" value={start} onChange={setStart} />
          <DateField label="End" value={end} hint="Empty until you choose one" onChange={setEnd} />
        </div>
      </Part>
      <Part
        title="Choices"
        text="Switches act at once. Tick boxes and cards wait for you to publish."
      >
        <div className="grid items-start gap-5 sm:grid-cols-2 xl:grid-cols-3">
          <div>
            <Toggle label="Show on the website" on={on} onChange={setOn} />
            <Toggle
              label="Also show on the timeline"
              hint="Adds a leaf to “How it grew”"
              on={off}
              onChange={setOff}
            />
          </div>
          <div>
            <Tick label="Required" on={on} onChange={setOn} />
            <Tick label="Hide on phones" on={off} onChange={setOff} />
            <Radios
              label="Order"
              value={order}
              choices={[
                ['newest', 'Newest first'],
                ['own', 'My own order'],
              ]}
              onChange={setOrder}
            />
          </div>
          <div className="flex flex-col gap-3">
            <Segments
              name="View"
              value={view}
              options={[
                ['list', 'List'],
                ['pictures', 'Pictures'],
              ]}
              onChange={setView}
            />
            <div className="flex gap-2">
              <Chip on={on} onClick={() => setOn(!on)}>
                All
              </Chip>
              <Chip on={off} onClick={() => setOff(!off)}>
                Drafts
              </Chip>
            </div>
          </div>
        </div>
        <SliderField
          label="Turns with the mouse"
          max={15}
          value={many}
          words={`Up to ${many} degrees`}
          onChange={setMany}
        />
        <div className="grid gap-3 sm:grid-cols-3">
          {(
            [
              ['left', 'Text left'],
              ['right', 'Text right'],
              ['wide', 'Wide picture'],
            ] as const
          ).map(([v, name]) => (
            <button
              key={v}
              type="button"
              className="card"
              aria-pressed={card === v}
              onClick={() => setCard(v)}
            >
              <span
                className={`flex h-16 gap-1.5 ${v === 'right' ? 'flex-row-reverse' : v === 'wide' ? 'flex-col' : ''}`}
              >
                <span className="flex flex-1 flex-col gap-1.5">
                  <span className="h-2 w-4/5 rounded bg-[#d5dccb]" />
                  <span className="h-1.5 rounded bg-[#d5dccb]" />
                </span>
                <span className="flex-[1.3] rounded-[10px_3px] bg-sage" />
              </span>
              <span className="flex items-center gap-2 font-medium">
                <Chosen on={card === v} />
                {name}
              </span>
            </button>
          ))}
        </div>
        <Tabs
          name="Tabs"
          value={tab}
          tabs={[
            ['edit', 'Edit'],
            ['preview', 'Preview'],
          ]}
          onChange={setTab}
        />
      </Part>
      <Part
        title="Text editor and photos"
        text="Only bold, italic, link and list, so pasted text can’t break the design."
      >
        <RichField label="Description" value={rich} limit={240} onChange={setRich} />
        <div className="grid items-start gap-5 xl:grid-cols-2">
          <PhotoField value={photo} describe={false} onChange={setPhoto} />
          <PhotoField label="Empty photo" value={none} describe={false} onChange={setNone} />
          <Panel>
            <div className="flex justify-between gap-3">
              <span className="font-medium">videography-team.jpg</span>
              <span className="small">64%</span>
            </div>
            <Progress done={64} name="Uploading videography-team.jpg" />
          </Panel>
        </div>
      </Part>
      <Part title="Lists" text="Drag the handle, or use the buttons. Both do the same thing.">
        <div className="flex flex-col gap-2">
          <SortList items={list} idOf={(x) => x.id} onMove={setList}>
            {(x, place) => (
              <Row
                title={x.title}
                sub={x.sub}
                place={place}
                on={x.is === 'changed'}
                hidden={x.is === 'hidden'}
                before={
                  <span className="hidden sm:block">
                    <Thumb icon={Image} />
                  </span>
                }
              >
                <Status is={x.is} />
                <span className="hidden sm:flex">
                  <Arrows name={x.title} place={place} />
                  <IconButton
                    icon={x.is === 'hidden' ? EyeOff : Eye}
                    name={`${x.is === 'hidden' ? 'Show' : 'Hide'} ${x.title}`}
                  />
                </span>
                <More
                  name={x.title}
                  actions={[
                    { icon: Pencil, text: 'Edit', onClick: nothing },
                    { icon: Copy, text: 'Make a copy', onClick: nothing },
                    { icon: EyeOff, text: 'Hide from the website', onClick: nothing },
                    { icon: Trash2, text: 'Move to trash', red: true, onClick: nothing },
                  ]}
                />
              </Row>
            )}
          </SortList>
        </div>
      </Part>
      <Part title="Status" text="Always a word and a shape, never only a colour.">
        <div className="flex flex-wrap gap-3">
          <Status is="published" />
          <Status is="draft" />
          <Status is="changed" />
          <Status is="hidden" />
          <Status is="scheduled">Goes live 4 Jan 2027</Status>
          <Status is="problem">Link doesn’t open</Status>
          <Tag>Own product</Tag>
          <Tag icon={LinkIcon}>Linked</Tag>
        </div>
      </Part>
      <Part
        title="Messages"
        text="Undo is offered instead of “Are you sure?” whenever something can be brought back."
      >
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <Toast icon={CircleCheck} text="Draft saved" />
          <Toast icon={Trash2} text="Milestone moved to trash" action="Undo" onAction={nothing} />
          <Toast
            icon={CloudOff}
            text="Couldn’t save. Trying again."
            action="Try now"
            onAction={nothing}
          />
          <Toast
            icon={CircleCheck}
            text="Published. Your site is up to date."
            action="View site"
            onAction={nothing}
          />
          <Notice is="warning" action="Add dates" onAction={nothing}>
            This role has no dates, so visitors won’t see when it happened.
          </Notice>
          <Notice is="wrong" action="Show them" onAction={nothing}>
            2 things must be fixed before you can publish.
          </Notice>
          <Notice is="good">Everything here is published.</Notice>
          <Notice>The homepage works best with up to 5 projects.</Notice>
        </div>
      </Part>
      <Part title="Boxes" text="Used only when something can’t be undone.">
        <div>
          <Button look="delete" onClick={() => setAsks(true)}>
            Delete forever
          </Button>
        </div>
        {asks && (
          <Ask
            title="Delete this photo forever?"
            text="It is used in 2 places. You can’t bring it back."
            no="Keep it"
            yes="Delete forever"
            sure
            onNo={() => setAsks(false)}
            onYes={() => setAsks(false)}
          />
        )}
      </Part>
      <Part title="Empty and loading" text="An empty screen says what to do next.">
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <Empty
            icon={Images}
            title="No albums yet"
            text="Add photos from your last event to start one."
          >
            <Button look="main" icon={Plus}>
              Add photos
            </Button>
          </Empty>
          <Panel>
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center gap-3">
                <Bone width="52px" height={44} />
                <div className="flex flex-1 flex-col gap-2">
                  <Bone width="60%" />
                  <Bone width="85%" height={10} />
                </div>
              </div>
            ))}
            <span className="small">Loading your projects</span>
          </Panel>
        </div>
      </Part>
    </Screen>
  );
}
