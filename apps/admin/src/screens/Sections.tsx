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
  Row,
  Segments,
  SortList,
  TextButton,
  TextField,
  usePhone,
  useToast,
} from '@portfolio/admin-ui';
import type { Section, Tone } from '@portfolio/content';
import {
  ArrowUpDown,
  ArrowUpToLine,
  Copy,
  Eye,
  EyeOff,
  Files,
  MapPin,
  Pencil,
  Plus,
  Redo2,
  Settings2,
  SlidersHorizontal,
  Trash2,
  Undo2,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { count, sectionNames, sectionPlace, slugFrom, titleOf } from '../store/names.ts';
import {
  add,
  find,
  getState,
  hasResume,
  itemsOf,
  order,
  redo,
  setAt,
  setItem,
  undo,
  useChanges,
  useStore,
} from '../store/store.ts';
import type { Item } from '../store/types.ts';
import { useActions } from '../ui/actions.ts';
import { devices, PhonePreview } from '../ui/Editor.tsx';
import { bind, Dot, TonePick } from '../ui/fields.tsx';
import { Saved, Screen } from '../ui/Layout.tsx';
import { drawings, PicturePick } from '../ui/pictures.tsx';
import { type Device, SiteFrame, siteOf } from '../ui/SiteFrame.tsx';
import { addable, layoutsOf, SectionContent } from '../ui/sectionForms.tsx';
import { addressOf } from './Pages.tsx';

type Sect = Item<'section'>;
const dark = (tone: Tone) => tone === 'forest' || tone === 'moss';
const added = new Set(addable.map(([type]) => type));
/** The background a new section starts with, from the design. */
const startTone: Partial<Record<Section['type'], Tone>> = {
  'text-photo': 'mist',
  quote: 'sage-light',
  numbers: 'forest',
  list: 'mist',
  'code-link': 'mist',
  'button-strip': 'pollen',
  columns: 'stone',
};

/** The background visitors see. Contact is always dark, so it never shows in the theme colours. */
const toneOf = (s: Sect) => s.data.background;
/** Two dark sections that touch look like one. */
export function clash(sections: Sect[]): [Sect, Sect] | null {
  const shown = sections.filter((s) => !s.hidden);
  for (const [i, s] of shown.entries()) {
    const next = shown[i + 1];
    if (next && dark(toneOf(s)) && dark(toneOf(next))) return [s, next];
  }
  return null;
}

const editText = (s: Sect) => {
  if (s.data.type === 'project') return `/projects/${s.data.project.item}`;
  return sectionPlace[s.data.type];
};

function Settings({ item, onGone }: { item: Sect; onGone: () => void }) {
  const { draft, media, resumes } = useStore();
  const phone = usePhone();
  const act = useActions();
  const b = bind(item as Item);
  const { data } = item;
  const project =
    data.type === 'project' ? (find(draft, data.project.item) as Item<'project'>) : undefined;
  const text = editText(item);
  const drawn = siteOf(draft, media, hasResume({ resumes })).pages.some((p) =>
    p.sections.some((s) => s.key === item.id),
  );
  const choices = layoutsOf(data.type);
  const copy = () => {
    const id = add(
      'section',
      { ...data, linkName: '' },
      { parent_id: item.parent_id, after: item.id },
    );
    return id;
  };
  return (
    <>
      <div className="flex items-center justify-between">
        <h2>{phone ? 'Section settings' : titleOf(item as Item, draft)}</h2>
        <div className="flex">
          <IconButton icon={Copy} name="Make a copy" onClick={copy} />
          <IconButton
            icon={item.hidden ? EyeOff : Eye}
            name={item.hidden ? 'Show on the website' : 'Hide from the website'}
            onClick={() => act.hide([item as Item], !item.hidden)}
          />
          <IconButton
            icon={Trash2}
            name="Move to trash"
            onClick={() => {
              act.remove([item as Item]);
              onGone();
            }}
          />
        </div>
      </div>
      {text && (
        <Link to={text} className="link self-start">
          {project ? 'Edit this project’s text and pictures' : 'Edit the text and pictures'}
        </Link>
      )}
      {item.hidden && (
        <Notice
          action={`Show “${titleOf(item as Item, draft)}”`}
          onAction={() => setItem(item.id, { hidden: false })}
        >
          Hidden sections keep their content. Visitors never see them.
        </Notice>
      )}
      {!item.hidden && added.has(data.type) && !drawn && (
        <Notice>This section is not on the page yet. Fill in its main part and it appears.</Notice>
      )}
      <SectionContent key={item.id} item={item} />
      {project && (
        <PicturePick
          label="Layout"
          value={
            project.data.layout === 'text-right' || project.data.layout === 'wide'
              ? project.data.layout
              : 'text-left'
          }
          choices={[
            ['text-left', 'Text left', drawings.left],
            ['text-right', 'Text right', drawings.right],
            ['wide', 'Wide', drawings.wide],
          ]}
          onChange={(v) => setAt(project.id, 'layout', v)}
        />
      )}
      {choices && 'layout' in data && (
        <PicturePick label="Layout" choices={choices} {...b.pick<string>('layout')} />
      )}
      <TonePick value={data.background} onChange={(t) => b.set('background', t)} />
      <span className="small">
        You choose the background. The site picks the text colour that stays easy to read.
      </span>
      <Group label="Space above and below">
        <Segments
          name="Space above and below"
          wide
          options={[
            ['small', 'Small'],
            ['normal', 'Normal'],
            ['large', 'Large'],
          ]}
          {...b.pick<Section['space']>('space')}
        />
      </Group>
      <Group label="Show on">
        <Segments
          name="Show on"
          wide
          options={[
            ['everywhere', 'Everywhere'],
            ['phones', 'Phones'],
            ['computers', 'Computers'],
          ]}
          {...b.pick<Section['showOn']>('showOn')}
        />
      </Group>
      <TextField
        label="Link name"
        value={data.linkName}
        hint="A menu item can jump straight here."
        onChange={(v) => b.set('linkName', slugFrom(v.endsWith(' ') ? `${v}x` : v))}
      />
    </>
  );
}

function Picker({
  below,
  onAdd,
  onClose,
}: {
  below: string | null;
  onAdd: (type: Section['type']) => void;
  onClose: () => void;
}) {
  const phone = usePhone();
  const [type, setType] = useState<Section['type']>('text-photo');
  return (
    <Overlay as={phone ? 'sheet' : 'dialog'} name="Add a section" width={860} onClose={onClose}>
      <OverlayTitle onClose={onClose}>Add a section</OverlayTitle>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {addable.map(([t, , picture]) => (
          <button
            key={t}
            type="button"
            className="card gap-2.5"
            aria-pressed={t === type}
            onClick={() => setType(t)}
          >
            <span className="flex h-[58px] gap-1.5">{picture}</span>
            <span className="text-sm font-medium">{sectionNames[t]}</span>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="small">
          {below ? `Goes below “${below}”. ` : ''}You can move it afterwards.
        </span>
        <div className="flex gap-2">
          <Button look="quiet" onClick={onClose}>
            Cancel
          </Button>
          <Button look="main" onClick={() => onAdd(type)}>
            Add “{sectionNames[type]}”
          </Button>
        </div>
      </div>
    </Overlay>
  );
}

function MoveTo({ item, onClose }: { item: Sect; onClose: () => void }) {
  const { draft } = useStore();
  const phone = usePhone();
  const toast = useToast();
  const all = itemsOf(draft, 'section', item.parent_id);
  const now = all.findIndex((s) => s.id === item.id);
  const above = all[now - 1]?.id ?? 'top';
  const [below, setBelow] = useState(above);
  const name = (s: Sect | undefined) => titleOf(s as Item | undefined, draft);
  const rest = all.filter((s) => s.id !== item.id);
  const place = below === 'top' ? 0 : rest.findIndex((s) => s.id === below) + 1;
  const next = [...rest.slice(0, place), item, ...rest.slice(place)];
  const dual = below !== above && clash(next);
  const text =
    below === 'top'
      ? `${name(item)} goes to the top of the page.`
      : rest[place]
        ? `${name(item)} goes between “${name(rest[place - 1])}” and “${name(rest[place])}”.`
        : `${name(item)} goes to the end of the page.`;
  const line = (id: string, label: string, tone?: Tone) => (
    <label
      key={id}
      className={`flex min-h-[46px] items-center gap-3 rounded-lg px-3 ${below === id ? 'bg-sage-light font-medium' : ''}`}
    >
      <input
        type="radio"
        className="tick"
        name="below"
        checked={below === id}
        onChange={() => setBelow(id)}
      />
      {tone ? (
        <Dot tone={tone} />
      ) : (
        <span className="flex w-[26px] justify-center">
          <Icon of={ArrowUpToLine} size={18} />
        </span>
      )}
      <span className="flex-1">{label}</span>
      {id === above && <span className="small">{tone ? 'Now below this' : 'Now here'}</span>}
    </label>
  );
  return (
    <Overlay
      as={phone ? 'sheet' : 'dialog'}
      name={`Move “${name(item)}” below`}
      width={560}
      onClose={onClose}
    >
      <OverlayTitle onClose={onClose}>Move “{name(item)}” below</OverlayTitle>
      <div>
        {line('top', 'Top of the page')}
        {all.map((s) =>
          s.id === item.id ? (
            <div
              key={s.id}
              className="flex min-h-[46px] items-center gap-3 px-3 text-[var(--quiet)]"
            >
              <Icon of={MapPin} size={22} />
              <Dot tone={toneOf(s)} />
              <span className="flex-1">{name(s)}</span>
              <span className="small">Moving this one</span>
            </div>
          ) : (
            line(s.id, name(s), toneOf(s))
          ),
        )}
      </div>
      {dual ? (
        <Notice is="warning">
          {`“${name(dual[0])}” would touch “${name(dual[1])}”, and both are dark. You can still move it, and change a background afterwards.`}
        </Notice>
      ) : (
        below !== above && <Notice>{text}</Notice>
      )}
      <div className="flex justify-end gap-3 max-lg:[&>*]:flex-1">
        <Button look={phone ? 'second' : 'quiet'} onClick={onClose}>
          Cancel
        </Button>
        <Button
          look="main"
          disabled={below === above}
          onClick={() => {
            order(next.map((s) => s.id));
            onClose();
            toast({
              text:
                below === 'top'
                  ? `${name(item)} moved to the top`
                  : `${name(item)} moved below “${name(rest[place - 1])}”`,
              action: 'Undo',
              onAction: undo,
            });
          }}
        >
          Move it
        </Button>
      </div>
    </Overlay>
  );
}

export function Sections() {
  const { draft, canUndo, canRedo } = useStore();
  const changes = useChanges();
  const { page: pageId, section: id } = useParams();
  const phone = usePhone();
  const go = useNavigate();
  const act = useActions();
  const [device, setDevice] = useState<Device>('computer');
  const [adding, setAdding] = useState(false);
  const [moving, setMoving] = useState<Sect | null>(null);
  const [showing, setShowing] = useState(false);
  const [copying, setCopying] = useState(false);
  const page = find(draft, pageId) as Item<'page'> | undefined;
  if (!page) {
    return (
      <Screen title="Page" phone={{ back: '/pages', tab: 'More' }}>
        <Empty icon={Files} title="This page isn’t here" text="It may have been deleted.">
          <Button onClick={() => go('/pages')}>See all pages</Button>
        </Empty>
      </Screen>
    );
  }
  const base = `/pages/${page.id}`;
  const all = itemsOf(draft, 'section', page.id);
  const chosen = all.find((s) => s.id === id) ?? (phone ? undefined : all[0]);
  const path = addressOf(page as Item, draft);
  const special = page.data.use === 'not-found' ? ({ special: 'not-found' } as const) : { path };
  const dual = clash(all);
  const inside = new Set(all.map((s) => s.id));
  const mine = changes.filter((c) => inside.has(c.id) || c.id === `order:section:${page.id}`);
  const name = (s: Sect) => titleOf(s as Item, draft);

  const insert = (type: Section['type']) => {
    const made = add(
      'section',
      { type, background: startTone[type] ?? 'paper' },
      { parent_id: page.id, ...(chosen && { after: chosen.id }) },
    );
    setAdding(false);
    go(`${base}/${made}`);
  };
  const menu = (s: Sect) => (
    <More
      name={name(s)}
      actions={[
        Boolean(editText(s) || phone) && {
          icon: Pencil,
          text: 'Edit the text',
          onClick: () => go(editText(s) ?? `${base}/${s.id}`),
        },
        {
          icon: SlidersHorizontal,
          text: 'Layout and background',
          onClick: () => go(`${base}/${s.id}`),
        },
        { icon: ArrowUpDown, text: 'Move to…', onClick: () => setMoving(s) },
        {
          icon: Copy,
          text: 'Copy',
          onClick: () =>
            add('section', { ...s.data, linkName: '' }, { parent_id: page.id, after: s.id }),
        },
        {
          icon: s.hidden ? Eye : EyeOff,
          text: s.hidden ? 'Show' : 'Hide',
          onClick: () => act.hide([s as Item], !s.hidden),
        },
        {
          icon: Trash2,
          text: 'Move to trash',
          red: true,
          onClick: () => act.remove([s as Item]),
        },
      ]}
    />
  );
  const list = (
    <div className="flex flex-col gap-1.5">
      <SortList items={all} idOf={(s) => s.id} onMove={(next) => order(next.map((s) => s.id))}>
        {(s, place) => (
          <Row
            title={name(s)}
            low
            arrows={phone}
            place={place}
            hidden={s.hidden}
            on={!phone && s.id === chosen?.id}
            before={<Dot tone={toneOf(s)} />}
            onOpen={() => go(`${base}/${s.id}`)}
          >
            {s.hidden && <EyeOff size={18} aria-label="Hidden" />}
            {menu(s)}
          </Row>
        )}
      </SortList>
    </div>
  );
  const warning = dual && (
    <Notice
      is="warning"
      action={`Change ${name(dual[1])} to Mist`}
      onAction={() => setAt(dual[1].id, 'background', 'mist')}
    >
      {`“${name(dual[0])}” and “${name(dual[1])}” are both dark and now touch, so they look like one section. Put a light one between them, or change a background.`}
    </Notice>
  );
  const others = itemsOf(draft, 'page').filter(
    (p) => p.id !== page.id && itemsOf(draft, 'section', p.id).length,
  );
  const empty = (
    <Empty
      icon={Files}
      title={`${page.data.name} is empty`}
      text="Add a section to begin, or copy the arrangement of another page. Visitors can’t see a new page until you publish it."
    >
      <div className="flex flex-wrap justify-center gap-2">
        <Button look="main" icon={Plus} onClick={() => setAdding(true)}>
          Add a section
        </Button>
        <Button onClick={() => setCopying(true)}>Copy from a page</Button>
      </div>
    </Empty>
  );
  const boxes = (
    <>
      {adding && (
        <Picker
          below={chosen ? name(chosen) : all.length ? name(all.at(-1) as Sect) : null}
          onAdd={insert}
          onClose={() => setAdding(false)}
        />
      )}
      {moving && <MoveTo item={moving} onClose={() => setMoving(null)} />}
      {copying && (
        <Overlay name="Copy from a page" width={480} onClose={() => setCopying(false)}>
          <OverlayTitle onClose={() => setCopying(false)}>Copy from a page</OverlayTitle>
          {others.map((p) => (
            <Button
              key={p.id}
              onClick={() => {
                for (const s of itemsOf(getState().draft, 'section', p.id)) {
                  add('section', s.data, { parent_id: page.id, hidden: s.hidden });
                }
                setCopying(false);
              }}
            >
              {p.data.name}, {count(itemsOf(draft, 'section', p.id).length, 'section')}
            </Button>
          ))}
        </Overlay>
      )}
    </>
  );

  if (phone) {
    if (showing) {
      return <PhonePreview shown={{ ...special, look: id }} onClose={() => setShowing(false)} />;
    }
    if (chosen) {
      return (
        <Screen
          title={name(chosen)}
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
          <Settings item={chosen} onGone={() => go(base)} />
        </Screen>
      );
    }
    return (
      <Screen
        title={page.data.name}
        phone={{
          back: '/pages',
          tab: false,
          right: (
            <IconButton
              icon={Settings2}
              name="Page settings"
              onClick={() => go(`${base}/settings`)}
            />
          ),
          actions: (
            <>
              <Button onClick={() => setShowing(true)}>Preview</Button>
              <Button look="main" icon={Plus} onClick={() => setAdding(true)}>
                Add section
              </Button>
            </>
          ),
        }}
      >
        <div className="flex items-center justify-between">
          <Saved />
          {mine.length > 0 && (
            <TextButton onClick={() => go('/publish')}>
              Review {count(mine.length, 'change')}
            </TextButton>
          )}
        </div>
        {warning}
        {all.length ? list : empty}
        {boxes}
      </Screen>
    );
  }
  return (
    <Screen
      title={page.data.name}
      intro="Drag sections to move them. Visitors see changes after you publish."
      flush
      right={
        <>
          <IconButton icon={Undo2} name="Undo" boxed disabled={!canUndo} onClick={undo} />
          <IconButton icon={Redo2} name="Redo" boxed disabled={!canRedo} onClick={redo} />
          <Button icon={Settings2} onClick={() => go(`${base}/settings`)}>
            Page settings
          </Button>
        </>
      }
    >
      <div className="editor">
        <div className="editor-list" style={{ width: 270 }}>
          {all.length > 0 && list}
          <Button look="main" icon={Plus} wide onClick={() => setAdding(true)}>
            Add a section
          </Button>
        </div>
        <div className="editor-form editor-canvas">
          {warning}
          {all.length ? (
            <div className="sticky top-[88px] flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="small">Click a section to select it</span>
                <Segments
                  name="Screen size"
                  value={device}
                  options={devices}
                  onChange={setDevice}
                />
              </div>
              <div className={device === 'phone' ? 'mx-auto w-[340px] max-w-full' : ''}>
                <SiteFrame
                  device={device}
                  height="calc(100vh - 170px)"
                  shown={{ ...special, look: chosen?.id }}
                  onPick={(_, key) => key && inside.has(key) && go(`${base}/${key}`)}
                />
              </div>
            </div>
          ) : (
            empty
          )}
        </div>
        {chosen && (
          <div className="editor-side editor-settings" data-form>
            <Settings item={chosen} onGone={() => go(base)} />
          </div>
        )}
      </div>
      {boxes}
    </Screen>
  );
}
