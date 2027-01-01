import {
  Ask,
  Button,
  Chosen,
  Empty,
  Icon,
  IconButton,
  Line,
  More,
  Notice,
  Overlay,
  Panel,
  Progress,
  Radios,
  Segments,
  SelectField,
  Status,
  Tabs,
  TextButton,
  TextField,
  Tick,
  Toggle,
  usePhone,
  useToast,
} from '@portfolio/admin-ui';
import {
  ArrowLeft,
  CircleCheck,
  Copy,
  Eye,
  History as HistoryIcon,
  LoaderCircle,
  Pencil,
  Undo2,
} from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import {
  changeName,
  differencesOf,
  labelOf,
  photosWithoutWords,
  placeOfChange,
} from '../store/differences.ts';
import { count, dayText, pathOf, timeText, titleOf, whatOf } from '../store/names.ts';
import {
  bringBack,
  type Change,
  change,
  compare,
  forgetFailure,
  getState,
  needed,
  openVersion,
  setLink,
  stopping,
  throwAway,
  useChanges,
  useStore,
  without,
} from '../store/store.ts';
import type { Item, Version } from '../store/types.ts';
import { useActions } from '../ui/actions.ts';
import { devices, momentOf, WhenFields } from '../ui/Editor.tsx';
import { useSure } from '../ui/fields.tsx';
import { Screen, useOnline } from '../ui/Layout.tsx';
import { type Device, SiteFrame } from '../ui/SiteFrame.tsx';
import { addressOf } from './Pages.tsx';
import { findable, lastLinks } from './Sharing.tsx';

function Both({ now }: { now: 'changes' | 'versions' }) {
  const go = useNavigate();
  const phone = usePhone();
  const open = (v: string) => go(v === 'changes' ? '/publish' : '/history');
  return phone ? (
    <Segments
      name="History"
      wide
      value={now}
      options={[
        ['changes', 'Changes'],
        ['versions', 'Versions'],
      ]}
      onChange={open}
    />
  ) : (
    <Tabs
      name="History"
      value={now}
      tabs={[
        ['changes', 'Unpublished changes'],
        ['versions', 'Published versions'],
      ]}
      onChange={open}
    />
  );
}

/* The whole site, before it goes online ------------------------------------ */

function WholePreview({ onClose, publish }: { onClose: () => void; publish: ReactNode }) {
  const { draft } = useStore();
  const phone = usePhone();
  const [device, setDevice] = useState<Device>(phone ? 'phone' : 'computer');
  const [which, setWhich] = useState<'now' | 'mine'>('mine');
  const [path, setPath] = useState('/');
  const choose = (
    <Segments
      name="Which version"
      value={which}
      options={[
        ['now', 'Now'],
        ['mine', phone ? 'Changes' : 'With changes'],
      ]}
      onChange={setWhich}
    />
  );
  const shown = { path, live: which === 'now' };
  if (phone) {
    return (
      <Screen
        title="Preview"
        flush
        phone={{
          back: onClose,
          close: true,
          tab: false,
          right: choose,
          actions: (
            <>
              <Button onClick={onClose}>Back</Button>
              {publish}
            </>
          ),
        }}
      >
        <SiteFrame device="phone" height="calc(100dvh - 180px)" shown={shown} />
      </Screen>
    );
  }
  const width = { computer: '1060px', tablet: '640px', phone: '390px' }[device];
  return (
    <main className="flex flex-1 flex-col">
      <h1 className="sr-only">Preview the site</h1>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] px-6 py-3.5">
        <Button look="quiet" icon={ArrowLeft} onClick={onClose}>
          Back to review
        </Button>
        <div className="flex items-center gap-3">
          <div className="w-[200px]">
            <SelectField
              label="Page"
              hideLabel
              value={path}
              choices={findable(draft).map((p) => {
                const project = draft.find((i) => i.id === p.parent_id);
                return [
                  addressOf(p as Item, draft),
                  project ? titleOf(project, draft) : (p as Item<'page'>).data.name,
                ] as const;
              })}
              onChange={setPath}
            />
          </div>
          <Segments
            name="Screen size"
            value={device}
            options={devices.map((d) => ({ ...d, iconOnly: false }))}
            onChange={setDevice}
          />
        </div>
        {choose}
      </div>
      <div className="flex flex-1 justify-center bg-mist p-7">
        <div className="w-full" style={{ maxWidth: width }}>
          <SiteFrame device={device} height="max(560px, calc(100dvh - 240px))" shown={shown} />
        </div>
      </div>
    </main>
  );
}

/* One change --------------------------------------------------------------- */

const openChange = (c: Change) => (c.now ? pathOf(c.now) : '/trash-and-backup');
/** The first thing that has to be fixed, as a sentence. */
function problemOf(c: Change, items: Item[]): string | null {
  const [first] = stopping(c);
  if (!first) return null;
  const field = labelOf(first.path);
  const name = titleOf(c.now, items);
  if (first.problem === 'brackets') return `“${field}” in ${name} still has text in [brackets].`;
  if (first.problem === 'only-here') {
    return `The photo “${first.path}” in ${name} is only on this device. Upload it again in Media, then choose it there.`;
  }
  if (first.problem === 'unreadable') return `The theme has text that is hard to read.`;
  return `“${field}” in ${name} is empty.`;
}

function ChangeCard({
  c,
  on,
  onTick,
  onThrow,
  lacks,
}: {
  c: Change;
  on: boolean;
  onTick: (on: boolean) => void;
  onThrow: () => void;
  /** Something this change links to that is not online and not chosen. */
  lacks: { name: string; choose: () => void } | undefined;
}) {
  const store = useStore();
  const phone = usePhone();
  const go = useNavigate();
  const items = [...store.draft, ...store.live];
  const problem = problemOf(c, items);
  const name = changeName(c, items);
  const all = differencesOf(c, store);
  const [more, setMore] = useState(false);
  const shown = more ? all : all.slice(0, 2);
  const later = store.schedule[c.id];
  return (
    <div className="panel !gap-3 !p-4">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <Tick label={name} on={on} disabled={Boolean(problem)} onChange={onTick} />
          {problem && <div className="small pl-9 !text-[#8f2f1e]">{problem}</div>}
          {later && (
            <div className="pl-9">
              <Status is="scheduled">Goes live {timeText(later)}</Status>
            </div>
          )}
        </div>
        {phone ? (
          <More
            name={name}
            actions={[
              { icon: Pencil, text: 'Edit', onClick: () => go(openChange(c)) },
              { icon: Undo2, text: 'Throw away', red: true, onClick: onThrow },
            ]}
          />
        ) : (
          <>
            {c.now && (
              <Button look="quiet" onClick={() => go(openChange(c))}>
                Edit
              </Button>
            )}
            <Button look="quiet" icon={Undo2} onClick={onThrow}>
              Throw away
            </Button>
          </>
        )}
      </div>
      {shown.map((d) => (
        <div key={d.label} className="flex flex-col gap-1.5">
          {d.label && <span className="small">{d.label}</span>}
          <div className="grid gap-2 text-sm lg:grid-cols-2">
            <div className="rounded-lg bg-[#f7ece8] p-3">
              <div className="small !text-[#7a2a1b]">Before</div>
              <div className="line-clamp-6 break-words">{d.before}</div>
            </div>
            <div className="rounded-lg bg-[#e8efde] p-3">
              <div className="small !text-[#25502f]">After</div>
              <div className="line-clamp-6 break-words">{d.after}</div>
            </div>
          </div>
        </div>
      ))}
      {all.length > 2 && (
        <TextButton className="self-start" onClick={() => setMore(!more)}>
          {more ? 'Show less' : `Show ${count(all.length - 2, 'more difference')}`}
        </TextButton>
      )}
      {on && lacks && (
        <Notice is="warning" action="Choose that one too" onAction={lacks.choose}>
          Links to “{lacks.name}”, which isn’t online yet.
        </Notice>
      )}
    </div>
  );
}

/* A change that needs another one ------------------------------------------ */

type Way = 'both' | 'without' | 'later';
/** Adds everything the chosen changes link to, or sit in, that is not online yet. */
function closed(chosen: Change[], all: Change[]): Change[] {
  const store = getState();
  const online = new Set(store.live.map((i) => i.id));
  const found = new Map(chosen.map((c) => [c.id, c]));
  for (let size = -1; size !== found.size; ) {
    size = found.size;
    const list = [...found.values()];
    const wanted = [
      ...needed(list, store).map((n) => n.other.id),
      ...list.flatMap((c) => c.now?.parent_id ?? []),
    ];
    for (const id of wanted) {
      const other = all.find((c) => c.id === id);
      if (other && !online.has(id)) found.set(id, other);
    }
  }
  return [...found.values()];
}

function Needs({
  chosen,
  onClose,
  onDone,
}: {
  chosen: Change[];
  onClose: () => void;
  onDone: (changes: Change[], swap?: Map<string, Item>) => void;
}) {
  const store = useStore();
  const changes = useChanges();
  const go = useNavigate();
  const phone = usePhone();
  const missing = needed(chosen, store);
  const [first] = missing;
  const both = closed(chosen, changes);
  const chosenIds = new Set(chosen.map((c) => c.id));
  const stuck = both.find((c) => !chosenIds.has(c.id) && stopping(c).length);
  const [way, setWay] = useState<Way>(stuck ? 'without' : 'both');
  if (!first) return null;
  const from = titleOf(first.change.now, store.draft);
  const other = titleOf(first.other, store.draft);
  const what = whatOf(first.other.kind).toLowerCase();
  const waiting = new Set(missing.map((m) => m.change.id));
  const rest = chosen.filter((c) => !waiting.has(c.id));
  const ways: [Way, string, string][] = [
    ['both', 'Publish both', `It goes online together with the ${what}.`],
    ['without', 'Publish without the link', 'It goes online. The link waits in your draft.'],
    [
      'later',
      'Leave this change for later',
      rest.length ? 'Your other changes are still published.' : 'Nothing is published now.',
    ],
  ];
  const publish = () => {
    if (way === 'both') onDone(both);
    else if (way === 'later') onDone(rest);
    else {
      const swap = new Map<string, Item>();
      for (const m of missing) {
        const item = swap.get(m.change.id) ?? m.change.now;
        if (item) swap.set(m.change.id, without(item, m.path));
      }
      onDone(chosen, swap);
    }
  };
  const title = 'This change needs one more';
  return (
    <Overlay as={phone ? 'sheet' : 'dialog'} name={title} width={580} onClose={onClose}>
      <h2 className="dialog-title">{title}</h2>
      <p>
        “{from}” links to “{other}”. That {what} isn’t online yet, so the link would open “This page
        isn’t here”.
      </p>
      {stuck && (
        <Notice is="wrong" action="Fix it" onAction={() => go(openChange(stuck))}>
          “{titleOf(stuck.now, store.draft)}” can’t be published yet.
        </Notice>
      )}
      <div className="flex flex-col gap-2">
        {ways.map(([v, name, text]) => (
          <button
            key={v}
            type="button"
            className="card flex-row items-start gap-3 text-left"
            aria-pressed={v === way}
            disabled={v === 'both' && Boolean(stuck)}
            onClick={() => setWay(v)}
          >
            <Chosen on={v === way} />
            <span className="flex-1">
              <span className="block font-medium">{name}</span>
              <span className="small block">{text}</span>
            </span>
          </button>
        ))}
      </div>
      <div className="flex justify-end gap-3">
        <Button look="quiet" onClick={onClose}>
          Cancel
        </Button>
        <Button look="main" onClick={publish}>
          {way === 'both' ? 'Publish both' : way === 'without' ? 'Publish' : 'Leave it'}
        </Button>
      </div>
    </Overlay>
  );
}

/* The side ----------------------------------------------------------------- */

function Checks({ changes }: { changes: Change[] }) {
  const store = useStore();
  const go = useNavigate();
  const items = [...store.draft, ...store.live];
  const stopped = changes.flatMap((c) => {
    const text = problemOf(c, items);
    return text ? [{ c, text }] : [];
  });
  const silent = photosWithoutWords(store).length;
  const bad = lastLinks()?.bad ?? [];
  return (
    <Panel title="Checks">
      {stopped.map(({ c, text }) => (
        <Notice key={c.id} is="wrong" action="Fix it" onAction={() => go(openChange(c))}>
          {text} It can’t be published yet.
        </Notice>
      ))}
      {silent > 0 && (
        <Notice is="warning" action="Add them" onAction={() => go('/media?show=silent')}>
          {count(silent, 'photo has', 'photos have')} no description.
        </Notice>
      )}
      {bad.map((l) => (
        <Notice
          key={l.address}
          is="warning"
          action="Change the link"
          onAction={() => go(pathOf(l.item))}
        >
          {l.address.replace(/^https?:\/\//, '')} doesn’t answer.
        </Notice>
      ))}
      {!stopped.length && (
        <div className="flex items-center gap-2 text-[#25502f]">
          <Icon of={CircleCheck} size={18} />
          All required text is there
        </div>
      )}
    </Panel>
  );
}

function PreviewLink() {
  const { link } = useStore();
  const online = useOnline();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const address = link ? `${location.origin}/p/${link.code}` : '';
  return (
    <Panel title="Private preview link">
      <Toggle
        label="Let friends preview the changes"
        on={Boolean(link)}
        disabled={busy || !online}
        onChange={async (on) => {
          setBusy(true);
          await setLink(on).catch(() => toast({ text: 'That didn’t work. Try again.' }));
          setBusy(false);
        }}
      />
      {link && (
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <TextField label="Preview link" hideLabel fixed value={address} onChange={() => {}} />
          </div>
          <IconButton
            boxed
            icon={Copy}
            name="Copy the preview link"
            onClick={async () => {
              await navigator.clipboard.writeText(address);
              toast({ text: 'Link copied' });
            }}
          />
        </div>
      )}
      <span className="small">
        {link
          ? `Works until ${timeText(link.until)}. Anyone with the link sees your draft. Search engines don’t.`
          : 'The link shows your draft for 7 days. You can turn it off at any time.'}
      </span>
    </Panel>
  );
}

/** Publishing while it runs, and what to do when it stopped. */
function Running() {
  const { publishing, publishFailed } = useStore();
  if (publishing) {
    return (
      <Panel>
        <div className="flex items-center gap-3" role="status">
          <LoaderCircle className="animate-spin text-forest" aria-hidden="true" />
          <div className="flex-1">
            <div className="font-medium">Publishing {count(publishing.count, 'change')}</div>
            <div className="small">About 20 seconds. Keep this page open.</div>
          </div>
        </div>
        <Progress name="Publishing" done={publishing.done} />
      </Panel>
    );
  }
  if (!publishFailed) return null;
  if (publishFailed === 'new_code') {
    return (
      <Notice is="warning" action="Reload" onAction={() => location.reload()}>
        The admin was updated. Reload this page, then publish. Your draft is safe.
      </Notice>
    );
  }
  const text =
    publishFailed === 'not_saved'
      ? 'Your last edits aren’t saved yet, so nothing was published. Check your internet.'
      : publishFailed === 'address_taken'
        ? 'Two things would have the same address. Change one of them first.'
        : publishFailed.includes(' ')
          ? `${publishFailed}. Your old site is still online.`
          : 'Publishing didn’t work. Your old site is still online, and your changes are safe.';
  return (
    <Notice is="wrong" action="Close" onAction={forgetFailure}>
      {text}
    </Notice>
  );
}

const tomorrow = () => new Date(Date.now() + 86_400_000).toLocaleDateString('en-CA');

/* The review --------------------------------------------------------------- */

export function Publish() {
  const store = useStore();
  const changes = useChanges();
  const phone = usePhone();
  const online = useOnline();
  const act = useActions();
  const go = useNavigate();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [sure, ask] = useSure();
  const [off, setOff] = useState<ReadonlySet<string>>(new Set());
  const [when, setWhen] = useState<'now' | 'later'>('now');
  const [date, setDate] = useState(tomorrow);
  const [time, setTime] = useState('09:00');
  const [needs, setNeeds] = useState(false);
  const items = [...store.draft, ...store.live];
  const ready = changes.filter((c) => !stopping(c).length);
  const chosen = ready.filter((c) => !off.has(c.id));
  const missing = needed(chosen, store);
  const tick = (id: string, on: boolean) => {
    const next = new Set(off);
    if (on) next.delete(id);
    else next.add(id);
    setOff(next);
  };
  const moment = momentOf(date, time);
  const late = when === 'later' && (!moment || moment <= new Date().toISOString());
  const finish = (list: Change[], swap?: Map<string, Item>) => {
    setNeeds(false);
    if (!list.length) return;
    if (when === 'later' && moment) {
      const more = Object.fromEntries(list.map((c) => [c.id, moment]));
      change({ schedule: { ...getState().schedule, ...more } });
      toast({
        text: `${count(list.length, 'change goes', 'changes go')} live ${timeText(moment)}`,
      });
      return;
    }
    // Changes that sit in something new go online together with it.
    act.publish(closed(list, changes), swap);
    setParams({}, { replace: true });
  };
  const start = () => (missing.length ? setNeeds(true) : finish(chosen));
  const word = when === 'later' ? 'Schedule' : 'Publish';
  const publish = (
    <Button
      look="main"
      disabled={!chosen.length || !online || late || Boolean(store.publishing)}
      onClick={start}
    >
      {chosen.length ? `${word} ${chosen.length}${phone ? '' : ' chosen'}` : word}
    </Button>
  );
  const box = needs && <Needs chosen={chosen} onClose={() => setNeeds(false)} onDone={finish} />;
  if (params.get('show') === 'site') {
    return (
      <>
        <WholePreview publish={publish} onClose={() => setParams({}, { replace: true })} />
        {box}
      </>
    );
  }
  const state = params.get('state');
  const special = {
    publishing: (
      <Panel>
        <div className="flex items-center gap-3" role="status">
          <LoaderCircle className="animate-spin text-forest" aria-hidden="true" />
          <div className="flex-1">
            <div className="font-medium">Publishing 2 changes</div>
            <div className="small">About 20 seconds. You can keep working.</div>
          </div>
        </div>
        <Progress name="Publishing" done={55} />
      </Panel>
    ),
    failed: (
      <Notice is="wrong" action="Try again" onAction={() => setParams({}, { replace: true })}>
        Publishing didn’t work. Your old site is still online, and your changes are safe.
      </Notice>
    ),
    closed: (
      <Panel>
        <div className="py-6 text-center">
          <h2>This preview is closed</h2>
          <p>Ask for a new link, or visit the site.</p>
        </div>
      </Panel>
    ),
  }[state ?? ''] ?? <Running />;
  if (!changes.length) {
    return (
      <Screen title="Review changes" phone={{ back: '/more', tab: 'More' }}>
        <Both now="changes" />
        {special}
        <Empty
          icon={CircleCheck}
          title="Everything is published"
          text="Your next edit shows up here."
        />
      </Screen>
    );
  }
  const scheduled = changes.filter((c) => store.schedule[c.id]);
  const times = Object.groupBy(scheduled, (c) => store.schedule[c.id] ?? '');
  const grouped = Object.entries(Object.groupBy(changes, (c) => placeOfChange(c, items)));
  const list = (
    <div className="flex min-w-0 flex-1 flex-col gap-6">
      {special}
      {Object.entries(times).map(([at, waiting = []]) => (
        <Panel key={at}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Status is="scheduled">Goes live {timeText(at)}</Status>
            <TextButton
              onClick={() => {
                const schedule = { ...getState().schedule };
                for (const c of waiting) delete schedule[c.id];
                change({ schedule });
              }}
            >
              Don’t wait
            </TextButton>
          </div>
          <span className="small">
            {count(waiting.length, 'change waits', 'changes wait')} until then. New edits to the
            same things go live with them.
          </span>
        </Panel>
      ))}
      {grouped.map(([place, group = []]) => (
        <section key={place} className="flex flex-col gap-2">
          <h2>{place}</h2>
          {group.map((c) => {
            const lack = missing.find((m) => m.change.id === c.id);
            return (
              <ChangeCard
                key={c.id}
                c={c}
                on={chosen.includes(c)}
                lacks={
                  lack && {
                    name: titleOf(lack.other, store.draft),
                    choose: () => tick(lack.other.id, true),
                  }
                }
                onTick={(on) => tick(c.id, on)}
                onThrow={() =>
                  ask({
                    title: 'Throw away this change?',
                    text:
                      c.is === 'new'
                        ? `“${changeName(c, items)}” is new, so it disappears.`
                        : `“${changeName(c, items)}” goes back to what is online now.`,
                    yes: 'Throw away',
                    act: () => throwAway(c),
                  })
                }
              />
            );
          })}
        </section>
      ))}
    </div>
  );
  const whenPanel = (
    <Panel title="When">
      <Radios
        label="Publish these changes"
        value={when}
        choices={[
          ['now', 'Now'],
          ['later', 'Later'],
        ]}
        onChange={setWhen}
      />
      {when === 'later' && (
        <WhenFields
          date={date}
          time={time}
          onChange={(d, t) => {
            setDate(d);
            setTime(t);
          }}
        />
      )}
      {when === 'later' && (
        <span className="small">
          For now this works only while the admin is open on this device.
        </span>
      )}
      {late && <div className="field-note">Choose a time that is still to come.</div>}
    </Panel>
  );
  const checks = <Checks changes={changes} />;
  const preview = () => setParams({ show: 'site' }, { replace: true });
  if (phone) {
    return (
      <Screen
        title={`Review ${count(changes.length, 'change')}`}
        phone={{
          back: () => go(-1),
          close: true,
          tab: false,
          actions: (
            <>
              <Button onClick={preview}>Preview</Button>
              {publish}
            </>
          ),
        }}
      >
        {checks}
        {list}
        {whenPanel}
        <PreviewLink />
        <Button look="quiet" icon={HistoryIcon} onClick={() => go('/history')}>
          Published versions
        </Button>
        {box}
        {sure}
      </Screen>
    );
  }
  return (
    <Screen
      title="Review changes"
      intro={`${count(changes.length, 'change')} that visitors can’t see yet.`}
      right={
        <>
          <Button icon={Eye} onClick={preview}>
            Preview the site
          </Button>
          {publish}
        </>
      }
    >
      <Both now="changes" />
      <div className="flex items-start gap-6">
        {list}
        <div className="flex w-[min(380px,34vw)] flex-none flex-col gap-4">
          {checks}
          {whenPanel}
          <PreviewLink />
        </div>
      </div>
      {box}
      {sure}
    </Screen>
  );
}

/* Published versions ------------------------------------------------------- */

const changeText = (c: Change, items: Item[]) => {
  const what = whatOf((c.now ?? c.was)?.kind ?? 'page');
  const name = changeName(c, items);
  return name === what || c.is === 'order' ? name : `${what}, “${name}”`;
};
const versionName = (v: Version, first: Version | undefined) =>
  v === first ? 'Now online' : `Version ${v.number}`;

type Opened = Version & { items: Item[] };
function VersionPreview({ version, onClose }: { version: Opened; onClose: () => void }) {
  const phone = usePhone();
  const [device, setDevice] = useState<Device>(phone ? 'phone' : 'computer');
  const title = `Version ${version.number}, ${dayText(version.when)}`;
  return (
    <Overlay name={title} width={1100} onClose={onClose}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="dialog-title">{title}</h2>
        <span className="flex gap-2">
          <Segments name="Screen size" value={device} options={devices} onChange={setDevice} />
          <Button onClick={onClose}>Close</Button>
        </span>
      </div>
      <div className={device === 'phone' ? 'mx-auto w-[360px] max-w-full' : ''}>
        <SiteFrame device={device} height="65dvh" shown={{ items: version.items }} name={title} />
      </div>
    </Overlay>
  );
}

export function History() {
  const { versions, live, publishing } = useStore();
  const phone = usePhone();
  const go = useNavigate();
  const toast = useToast();
  const { id } = useParams();
  const [all, setAll] = useState(false);
  const [doing, setDoing] = useState<'open' | 'back' | null>(null);
  const [first] = versions;
  const open = versions.find((v) => v.id === id) ?? (phone ? undefined : (versions[1] ?? first));
  const openId = open?.id;
  const ready = open?.items ? (open as Opened) : undefined;
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
    if (openId) openVersion(openId).catch(() => setFailed(true));
  }, [openId]);
  const busy = Boolean(publishing);
  const shown = all ? versions : versions.slice(0, 6);
  const list = (
    <>
      {shown.map((v) => (
        <button
          key={v.id}
          type="button"
          className="card gap-1 text-left"
          aria-pressed={!phone && v === open}
          onClick={() => go(`/history/${v.id}`)}
        >
          <span className="flex items-center justify-between gap-2">
            <span className="font-medium">{versionName(v, first)}</span>
            {v === first && <Status is="published">Online</Status>}
          </span>
          <span className="small">{timeText(v.when)}</span>
          <span className="text-sm">
            {v.restored ? `Version ${v.restored} came back` : v.note || count(v.count, 'change')}
          </span>
        </button>
      ))}
      {!all && versions.length > 6 && (
        <Button look="quiet" wide onClick={() => setAll(true)}>
          Show older versions
        </Button>
      )}
    </>
  );
  const boxes = open && (
    <>
      {doing === 'open' && ready && (
        <VersionPreview version={ready} onClose={() => setDoing(null)} />
      )}
      {doing === 'back' && (
        <Ask
          title={`Bring back version ${open.number}?`}
          text={`The site goes back to how it was on ${dayText(open.when)}. Today’s version stays in this list, so you can undo this. Edits you haven’t published stay as they are.`}
          yes="Bring it back"
          onNo={() => setDoing(null)}
          onYes={async () => {
            setDoing(null);
            go('/history');
            if (await bringBack(open)) toast({ text: `Version ${open.number} is online again` });
          }}
        />
      )}
    </>
  );
  const old = ready?.items ?? [];
  const different = ready ? compare(live, old) : [];
  const compared = !open ? null : !ready ? (
    <Notice is={failed ? 'wrong' : 'info'}>
      {failed ? 'This version didn’t open. Check your internet and try again.' : 'Opening it'}
    </Notice>
  ) : (
    <>
      <div className="grid gap-4 lg:grid-cols-2">
        {[ready, first].map(
          (v, i) =>
            v && (
              <div key={i === 0 ? 'then' : 'now'} className="flex min-w-0 flex-col gap-2">
                <span className="font-medium">
                  {i ? 'Now online' : `Version ${v.number}, ${dayText(v.when)}`}
                </span>
                <SiteFrame
                  device={phone ? 'phone' : 'computer'}
                  height={phone ? 230 : 440}
                  shown={{ items: i ? live : old }}
                />
              </div>
            ),
        )}
      </div>
      <Panel>
        {different.map((c) => (
          <Line key={c.id} text={changeText(c, [...live, ...old])}>
            <span className="small">
              {c.is === 'new'
                ? `Not there in version ${open.number}`
                : c.is === 'deleted'
                  ? `Only in version ${open.number}`
                  : 'Changed'}
            </span>
          </Line>
        ))}
        {!different.length && <p>This is the same as what is online now.</p>}
      </Panel>
    </>
  );
  if (phone && open) {
    return (
      <Screen
        title="History"
        phone={{
          title: versionName(open, first),
          back: '/history',
          tab: false,
          actions: (
            <>
              <Button disabled={!ready} onClick={() => setDoing('open')}>
                Open it
              </Button>
              <Button
                look="main"
                disabled={open === first || busy}
                onClick={() => setDoing('back')}
              >
                Bring it back
              </Button>
            </>
          ),
        }}
      >
        <span className="small">{timeText(open.when)}</span>
        {compared}
        {boxes}
      </Screen>
    );
  }
  return (
    <Screen title="History" phone={{ back: '/more', tab: 'More' }}>
      <Both now="versions" />
      <Running />
      {!versions.length && (
        <Empty
          icon={HistoryIcon}
          title="Nothing published yet"
          text="Every version you publish stays here."
        />
      )}
      {phone ? (
        <div className="flex flex-col gap-2">{list}</div>
      ) : (
        <div className="flex items-start gap-6">
          <div className="flex w-[min(320px,28vw)] flex-none flex-col gap-2">{list}</div>
          {open && (
            <div className="flex min-w-0 flex-1 flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2>What is different</h2>
                <div className="flex gap-2">
                  <Button
                    look="quiet"
                    icon={Eye}
                    disabled={!ready}
                    onClick={() => setDoing('open')}
                  >
                    Open version {open.number}
                  </Button>
                  <Button
                    look="main"
                    icon={HistoryIcon}
                    disabled={open === first || busy}
                    onClick={() => setDoing('back')}
                  >
                    Bring this version back
                  </Button>
                </div>
              </div>
              {compared}
            </div>
          )}
        </div>
      )}
      {boxes}
    </Screen>
  );
}
