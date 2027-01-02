import {
  Ask,
  Button,
  Empty,
  Group,
  Icon,
  IconButton,
  Notice,
  Overlay,
  OverlayTitle,
  Panel,
  Progress,
  Row,
  Segments,
  SelectField,
  Tabs,
  TextButton,
  TextField,
  Toggle,
  usePhone,
} from '@portfolio/admin-ui';
import { hasLogo, lettersOf } from '@portfolio/content';
import { EyeOff, Pencil, Plus, RefreshCw, SearchCheck, Trash2, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { count, pathOf, timeText, titleOf } from '../store/names.ts';
import {
  change,
  find,
  getState,
  itemsOf,
  newId,
  setAt,
  single,
  today,
  useStore,
} from '../store/store.ts';
import type { Item, State } from '../store/types.ts';
import { checkLink, type Found, isBroken } from '../ui/checkLink.ts';
import { Editor, ItemFoot, ItemStatus, PhonePreview } from '../ui/Editor.tsx';
import { type Bound, badLinks, bind, PhotoField, smallOf } from '../ui/fields.tsx';
import { Saved, Screen } from '../ui/Layout.tsx';
import { Logo } from '../ui/Logo.tsx';
import { useTab } from '../ui/useTab.ts';
import { addressOf, allPages } from './Pages.tsx';

type PageItem = ReturnType<typeof allPages>[number];
type Tab = 'pages' | 'site' | 'check';

/* What others see --------------------------------------------------------- */

/** Every page that people can find or share. */
export const findable = (draft: Item[]) =>
  allPages(draft).filter((p) => p.kind !== 'page' || (p as Item<'page'>).data.use !== 'not-found');
const siteAddress = location.host;
const nameOf = (page: PageItem, draft: Item[]) =>
  page.kind === 'page'
    ? (page as Item<'page'>).data.name
    : titleOf(find(draft, page.parent_id), draft);
const longTitle = 60;

const headingFonts = {
  'hedvig-instrument': undefined,
  'fraunces-figtree': '"Fraunces Variable", Georgia, serif',
  'newsreader-public': '"Newsreader Variable", Georgia, serif',
};
/** The title, text and picture of a page, the way the website would fill the gaps. */
function seenOf(page: PageItem, { draft, media }: Pick<State, 'draft' | 'media'>) {
  const name = nameOf(page, draft);
  const settings = single(draft, 'settings')?.data;
  const site = settings?.siteName ?? '';
  const own = page.data.searchTitle || name;
  const project =
    page.kind === 'case-study' ? (find(draft, page.parent_id) as Item<'project'>) : null;
  const hero = single(draft, 'hero')?.data;
  const picture = page.data.sharePicture?.media;
  const portrait = hero?.photo?.media;
  const theme = itemsOf(draft, 'theme').find((t) => t.data.inUse)?.data;
  return {
    title: own.includes(site) ? own : `${own}, ${site}`,
    text: page.data.searchDescription || project?.data.summary || '',
    heading: page.kind === 'page' && page.data.use === 'home' ? hero?.headline || site : name,
    site,
    picture: media.find((m) => m.id === picture),
    portrait: media.find((m) => m.id === portrait),
    address: `${siteAddress}${addressOf(page as Item, draft)}`.replace(/\/$/, ''),
    look: {
      background: theme?.colours['sage-light'],
      color: theme?.colours.ink,
      font: theme && headingFonts[theme.fonts],
    },
  };
}
type Seen = ReturnType<typeof seenOf>;

/** The picture made for you: the heading of the page, your name and your photo. */
function ShareCard({ seen }: { seen: Seen }) {
  if (seen.picture) {
    return (
      <img
        src={smallOf(seen.picture)}
        alt={seen.picture.description}
        className="aspect-[1200/630] w-full object-cover"
      />
    );
  }
  return (
    <div
      className="@container flex aspect-[1200/630] w-full overflow-hidden bg-sage-light text-ink"
      style={{ background: seen.look.background, color: seen.look.color }}
    >
      <div className="flex min-w-0 flex-1 flex-col justify-between p-[6cqw]">
        <span
          className="serif line-clamp-4 text-[6cqw] leading-[1.16]"
          style={{ fontFamily: seen.look.font }}
        >
          {seen.heading}
        </span>
        <span className="text-[max(12px,3.3cqw)] leading-[1.35]">{seen.site}</span>
      </div>
      {seen.portrait && (
        <img
          src={smallOf(seen.portrait)}
          alt=""
          className="mt-[4cqw] mr-[4cqw] h-full w-[38%] rounded-[10cqw_6px_0_0] object-cover object-[center_20%]"
        />
      )}
    </div>
  );
}

function Others({ seen, hidden }: { seen: Seen; hidden: boolean }) {
  return (
    <div className="flex flex-col gap-5">
      <Group label="Google result">
        {hidden ? (
          <Notice>Google won’t list this page.</Notice>
        ) : (
          <div className="flex flex-col gap-1 rounded-[10px] border border-[var(--line)] bg-white p-4">
            <span className="small">{seen.address}</span>
            <span className="line-clamp-1 text-[19px] leading-[25px] text-[#1a3fa8]">
              {seen.title}
            </span>
            <span className="line-clamp-2 text-sm text-body">
              {seen.text || 'Google picks a piece of the page, because there is no description.'}
            </span>
          </div>
        )}
      </Group>
      <Group label="LinkedIn post">
        <div className="overflow-hidden rounded-[10px] border border-[var(--line)] bg-white">
          <ShareCard seen={seen} />
          <div className="px-3.5 py-3">
            <div className="line-clamp-2 text-sm font-semibold">{seen.title}</div>
            <div className="small">{siteAddress}</div>
          </div>
        </div>
      </Group>
      <Group label="WhatsApp message">
        <div className="flex flex-col gap-2 rounded-[10px] bg-[#e7efdd] p-2">
          <div className="flex overflow-hidden rounded-[7px] bg-white">
            <span className="w-[92px] flex-none overflow-hidden bg-sage-light">
              {(seen.picture ?? seen.portrait) && (
                <img
                  src={smallOf((seen.picture ?? seen.portrait) as never)}
                  alt=""
                  className="size-full object-cover object-[center_20%]"
                />
              )}
            </span>
            <div className="min-w-0 px-3 py-2.5">
              <div className="line-clamp-2 text-sm leading-[19px] font-semibold">{seen.title}</div>
              <div className="small line-clamp-2">{seen.text}</div>
            </div>
          </div>
          <span className="px-1.5 text-sm break-all text-[#1a3fa8]">{seen.address}</span>
        </div>
      </Group>
    </div>
  );
}

/* One page ---------------------------------------------------------------- */

const stateOf = (page: PageItem) => {
  const { searchable, searchTitle, searchDescription } = page.data;
  if (!searchable) return { text: 'Hidden from search', icon: EyeOff, warn: false };
  if (searchTitle.length > longTitle) {
    return { text: 'Title too long', icon: TriangleAlert, warn: true };
  }
  if (!searchDescription) return { text: 'No description', icon: TriangleAlert, warn: true };
  return { text: 'Ready', icon: null, warn: false };
};

function PageForm({ page, b, seen }: { page: PageItem; b: Bound; seen: Seen }) {
  const own = page.data.sharePicture;
  const [mine, setMine] = useState(Boolean(own));
  const { searchable, searchTitle } = page.data;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ItemStatus item={page as Item} />
        <Saved />
      </div>
      <TextField
        {...b.text('searchTitle', 'Search title')}
        placeholder={nameOf(page, getState().draft)}
        warning={
          searchTitle.length > longTitle ? 'Google may cut this after about 60 letters.' : undefined
        }
      />
      <TextField {...b.text('searchDescription', 'Description')} long height={92} />
      <Group label="Link preview picture">
        <Segments
          name="Link preview picture"
          wide
          value={mine ? 'own' : 'made'}
          options={[
            ['made', 'Made for you'],
            ['own', 'Your own picture'],
          ]}
          onChange={(v) => {
            setMine(v === 'own');
            if (v === 'made') b.set('sharePicture', null);
          }}
        />
      </Group>
      {mine ? (
        <PhotoField
          label="Your own picture"
          optional
          describe={false}
          value={own?.media ?? null}
          onChange={(id) => b.set('sharePicture', id && { media: id })}
        />
      ) : (
        <div className="flex max-w-[400px] flex-col gap-2">
          <div className="overflow-hidden rounded-[10px]">
            <ShareCard seen={seen} />
          </div>
          <span className="small">It changes by itself when your words or photo change.</span>
        </div>
      )}
      <Toggle {...b.flag('searchable', 'Show this page in search results')} />
      {!searchable && (
        <Notice>Google won’t list this page. Anyone with the link can still open it.</Notice>
      )}
      <ItemFoot item={page as Item} noun="page" />
    </>
  );
}

/* The whole site ---------------------------------------------------------- */

function WholeSite() {
  const { draft } = useStore();
  const [hiding, setHiding] = useState(false);
  const [picking, setPicking] = useState(false);
  const settings = single(draft, 'settings');
  const sharing = single(draft, 'sharing');
  const { media } = useStore();
  if (!settings || !sharing) return null;
  const { siteName } = settings.data;
  const { icon, searchable } = sharing.data;
  const picture = media.find((m) => m.id === icon?.media);
  const logo = !picture && hasLogo(siteName);
  return (
    <Panel title="Whole site">
      <TextField {...bind(settings as Item).text('siteName', 'Site name')} />
      <Group label="Small browser icon">
        <div className="flex items-center gap-3">
          <span
            className={`serif flex size-[52px] flex-none items-center justify-center overflow-hidden rounded-[18px_5px] ${logo ? 'text-forest' : 'bg-forest text-on-dark'}`}
          >
            {picture ? (
              <img src={smallOf(picture)} alt="" className="size-full object-cover" />
            ) : logo ? (
              <Logo size={52} />
            ) : (
              lettersOf(siteName)
            )}
          </span>
          <span className="small flex-1">Shown on the browser tab</span>
          <Button onClick={() => setPicking(!picking)}>{picking ? 'Done' : 'Replace'}</Button>
        </div>
      </Group>
      {picking && (
        <PhotoField
          label="Your own icon"
          optional
          describe={false}
          value={icon?.media ?? null}
          onChange={(id) => setAt(sharing.id, 'icon', id && { media: id })}
        />
      )}
      <Toggle
        label="Let search engines find this site"
        hint="Off means Google leaves the whole site out"
        on={searchable}
        onChange={(on) => (on ? setAt(sharing.id, 'searchable', true) : setHiding(true))}
      />
      <ItemFoot item={sharing as Item} noun="setting" />
      {hiding && (
        <Ask
          title="Hide the site from Google?"
          text="People who search your name won’t find it. It can take weeks to come back after you turn this on again."
          no="Keep it visible"
          yes="Hide the site"
          sure
          onNo={() => setHiding(false)}
          onYes={() => {
            setAt(sharing.id, 'searchable', false);
            setHiding(false);
          }}
        />
      )}
    </Panel>
  );
}

type Moved = State['moved'][number];
const cleanPath = (text: string) => {
  const path = text
    .trim()
    .replace(/^https?:\/\/[^/]+/, '')
    .replace(/\s+/g, '-');
  return path.startsWith('/') ? path : `/${path}`;
};
/** Follows the old addresses. True when they lead back to where they started. */
export function goesRound(list: Moved[], from: string, to: string): boolean {
  const seen = new Set([from]);
  let now: string | undefined = to;
  while (now) {
    if (seen.has(now)) return true;
    seen.add(now);
    const next: string = now;
    now = list.find((m) => m.from === next)?.to;
  }
  return false;
}

function OldAddresses() {
  const { moved, draft } = useStore();
  const [open, setOpen] = useState<Moved | null>(null);
  const others = moved.filter((m) => m.id !== open?.id);
  const from = cleanPath(open?.from ?? '');
  const to = cleanPath(open?.to ?? '');
  const real = allPages(draft).some((p) => addressOf(p as Item, draft) === from);
  const problem = real
    ? 'A page already uses this address.'
    : others.some((m) => m.from === from)
      ? `${from} already leads somewhere.`
      : undefined;
  const round = from.length > 1 && to.length > 1 && goesRound(others, from, to);
  return (
    <Panel title="Old addresses" intro="When an address changes, old links still work.">
      {moved.map((m) => (
        <div key={m.id} className="line">
          <dl className="min-w-0 flex-1 [&_dd]:min-w-0 [&_dd]:font-medium [&_dd]:break-words [&_dt]:w-10 [&_dt]:flex-none">
            <div className="flex items-baseline gap-2">
              <dt className="small">From</dt>
              <dd>{m.from}</dd>
            </div>
            <div className="flex items-baseline gap-2">
              <dt className="small">To</dt>
              <dd>{m.to}</dd>
            </div>
          </dl>
          <IconButton icon={Pencil} name={`Change ${m.from}`} onClick={() => setOpen(m)} />
          <IconButton
            icon={Trash2}
            name={`Remove ${m.from}`}
            onClick={() => change({ moved: moved.filter((x) => x.id !== m.id) })}
          />
        </div>
      ))}
      {!moved.length && <span className="small">There are no old addresses yet.</span>}
      <Button
        className="self-start"
        icon={Plus}
        onClick={() => setOpen({ id: newId(), from: '', to: '' })}
      >
        Add an address
      </Button>
      {open && (
        <Overlay name="Old address" width={520} onClose={() => setOpen(null)}>
          <OverlayTitle onClose={() => setOpen(null)}>Old address</OverlayTitle>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="From"
              value={open.from}
              placeholder="/work"
              autoFocus
              wrong={open.from ? problem : undefined}
              onChange={(v) => setOpen({ ...open, from: v })}
            />
            <TextField
              label="To"
              value={open.to}
              placeholder="/projects"
              wrong={round ? `${to} already leads to ${from}` : undefined}
              onChange={(v) => setOpen({ ...open, to: v })}
            />
          </div>
          <div className="flex justify-end gap-3">
            <Button look="quiet" onClick={() => setOpen(null)}>
              Cancel
            </Button>
            <Button
              look="main"
              disabled={from.length < 2 || !open.to.trim() || Boolean(problem) || round}
              onClick={() => {
                const next = { ...open, from, to };
                const known = moved.some((m) => m.id === open.id);
                change({
                  moved: known ? moved.map((m) => (m.id === open.id ? next : m)) : [...moved, next],
                });
                setOpen(null);
              }}
            >
              Save
            </Button>
          </div>
        </Overlay>
      )}
    </Panel>
  );
}

/* Check ------------------------------------------------------------------- */

/** Every address of another website, and the item it stands in. */
export function webLinks(draft: Item[]): { address: string; item: Item }[] {
  const found = new Map<string, Item>();
  const walk = (value: unknown, item: Item) => {
    if (!value || typeof value !== 'object') return;
    const { to, address } = value as { to?: string; address?: string };
    if (to === 'web' && address && !found.has(address)) found.set(address, item);
    for (const inside of Object.values(value)) walk(inside, item);
  };
  for (const item of draft) if (!item.hidden) walk(item.data, item);
  return [...found].map(([address, item]) => ({ address, item }));
}

type Checked = { when: string; bad: { address: string; item: Item }[] };
/** Kept while the admin is open, so going to another screen does not lose it. */
let lastCheck: Checked | null = null;
/** The check you started, or else the one of last night. */
export function lastLinks({ links, draft }: Pick<ReturnType<typeof getState>, 'links' | 'draft'>) {
  const night = links
    .map((l) => l.at)
    .sort()
    .at(-1);
  if (lastCheck || !night) return lastCheck;
  const broken = new Set(links.filter((l) => isBroken(l.found as Found)).map((l) => l.address));
  const bad = webLinks(draft).filter((l) => broken.has(l.address));
  return { when: new Date(night).toISOString(), bad };
}

function useCheck() {
  const store = useStore();
  const { draft } = store;
  const [, setResult] = useState(lastCheck);
  const [done, setDone] = useState<{ done: number; all: number } | null>(null);
  const run = async () => {
    const links = webLinks(draft);
    const bad: Checked['bad'] = [];
    let ready = 0;
    setDone({ done: 0, all: links.length });
    await Promise.all(
      links.map(async (l) => {
        const found = await checkLink(l.address).catch(() => 'unsure' as const);
        if (isBroken(found)) bad.push(l);
        ready += 1;
        setDone({ done: ready, all: links.length });
      }),
    );
    lastCheck = { when: today(), bad };
    badLinks.clear();
    for (const l of bad) badLinks.add(l.address);
    setResult(lastCheck);
    setDone(null);
  };
  return { result: lastLinks(store), busy: done, run };
}

function Check({ check }: { check: ReturnType<typeof useCheck> }) {
  const { draft } = useStore();
  const go = useNavigate();
  const phone = usePhone();
  const { result, busy } = check;
  const pages = findable(draft);
  const problems = [
    ...pages.flatMap((p) => {
      const { text, warn } = stateOf(p);
      const name = nameOf(p, draft);
      const open = `/search-and-sharing?page=${p.id}`;
      if (!warn) return [];
      return text === 'No description'
        ? [
            {
              title: `${name} has no description`,
              text: 'Write one sentence about it.',
              action: 'Add it',
              open,
            },
          ]
        : [
            {
              title: `${name} has a title of ${p.data.searchTitle.length} letters`,
              text: 'Google cuts it after about 60.',
              action: 'Shorten it',
              open,
            },
          ];
    }),
    ...(result?.bad ?? []).map(({ address, item }) => ({
      title: `${address.replace(/^https?:\/\//, '')} doesn’t answer`,
      text: `The link in “${titleOf(item, draft)}” gives an error.`,
      action: 'Change the link',
      open: pathOf(item),
    })),
  ];
  const when = result && <span className="small">Links checked {timeText(result.when)}</span>;
  return (
    <div className="flex max-w-[820px] flex-col gap-4">
      {busy && (
        <Panel>
          <div className="flex justify-between gap-3" role="status">
            <span className="font-medium">Opening {count(busy.all, 'link')}</span>
            <span className="small">{busy.done} done</span>
          </div>
          <Progress name="Checking links" done={(busy.done / (busy.all || 1)) * 100} />
        </Panel>
      )}
      {problems.length > 0 ? (
        <Panel title={`${count(problems.length, 'thing')} to fix`} right={when}>
          {problems.map((p) => (
            <div key={p.title} className="line !items-start !pb-3">
              <span className="pt-0.5 text-[#7a5300]">
                <Icon of={TriangleAlert} size={18} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="font-medium break-words">{p.title}</div>
                <div className="small">{p.text}</div>
                {phone && <TextButton onClick={() => go(p.open)}>{p.action}</TextButton>}
              </div>
              {!phone && <Button onClick={() => go(p.open)}>{p.action}</Button>}
            </div>
          ))}
        </Panel>
      ) : (
        !busy && (
          <>
            <Notice is="good">
              {pages.length === 1 ? 'Your page is' : `All ${pages.length} pages are`} ready. Titles
              and descriptions {result ? 'and links are' : 'are'} fine.
            </Notice>
            {when}
          </>
        )
      )}
      {!result && !busy && (
        <Notice action="Check the links" onAction={check.run}>
          The links to other websites aren’t checked yet.
        </Notice>
      )}
      <span className="small">
        Every night the links to other websites on your site are opened too. You get an email when
        one fails two nights in a row.
      </span>
    </div>
  );
}

/* The screen -------------------------------------------------------------- */

const tabs = [
  ['pages', 'Pages'],
  ['site', 'Whole site'],
  ['check', 'Check'],
] as const;

export function Sharing() {
  const store = useStore();
  const { draft } = store;
  const phone = usePhone();
  const go = useNavigate();
  const [tab, setTab] = useTab<Tab>('pages');
  const [chosen, setPage] = useTab<string>('', 'page');
  const [preview, setPreview] = useState(false);
  const check = useCheck();
  const pages = findable(draft);
  const page = pages.find((p) => p.id === chosen) ?? pages[0];
  const title = 'Search and sharing';
  const bar = phone ? (
    <Segments
      name={title}
      wide
      value={tab}
      options={[
        ['pages', 'Pages'],
        ['site', 'Site'],
        ['check', 'Check'],
      ]}
      onChange={setTab}
    />
  ) : (
    <Tabs name={title} value={tab} tabs={tabs} onChange={setTab} />
  );
  const again = (
    <Button icon={RefreshCw} busy={Boolean(check.busy)} wide={phone} onClick={check.run}>
      Check again
    </Button>
  );
  if (tab !== 'pages') {
    return (
      <Screen title={title} right={tab === 'check' && again} phone={{ back: '/more', tab: 'More' }}>
        {bar}
        {tab === 'site' ? (
          <div className="grid items-start gap-5 lg:grid-cols-2">
            <WholeSite />
            <OldAddresses />
          </div>
        ) : (
          <>
            <Check check={check} />
            {phone && again}
          </>
        )}
      </Screen>
    );
  }
  if (!page) return <Empty icon={SearchCheck} title="No pages yet" text="Add a page first." />;
  const seen = seenOf(page, store);
  const path = addressOf(page as Item, draft);
  if (preview) return <PhonePreview shown={{ path }} onClose={() => setPreview(false)} />;
  const others = <Others seen={seen} hidden={!page.data.searchable} />;
  return (
    <Editor
      title={title}
      back="/more"
      phoneActions={
        <>
          <Button onClick={() => setPreview(true)}>Preview</Button>
          <Button look="main" onClick={() => go('/publish')}>
            Publish
          </Button>
        </>
      }
      {...(!phone && {
        list: (
          <div className="flex flex-col gap-2">
            {pages.map((p) => {
              const { text, icon, warn } = stateOf(p);
              return (
                <Row
                  key={p.id}
                  title={nameOf(p, draft)}
                  sub={text}
                  on={p.id === page.id}
                  onOpen={() => setPage(p.id)}
                >
                  {icon && (
                    <span className={`pr-2 ${warn ? 'text-[#7a5300]' : 'text-[var(--quiet)]'}`}>
                      <Icon of={icon} size={18} />
                    </span>
                  )}
                </Row>
              );
            })}
          </div>
        ),
        side: <div className="w-[min(420px,34vw)]">{others}</div>,
      })}
      form={
        <>
          {bar}
          {phone && (
            <SelectField
              label="Page"
              value={page.id}
              choices={pages.map((p) => [p.id, nameOf(p, draft)] as const)}
              onChange={setPage}
            />
          )}
          <PageForm key={page.id} page={page} b={bind(page as Item)} seen={seen} />
          {phone && others}
        </>
      }
    />
  );
}
