import {
  Ask,
  Button,
  Chip,
  Empty,
  Icon,
  IconButton,
  More,
  Notice,
  Overlay,
  OverlayTitle,
  TextField,
  Toggle,
  usePhone,
} from '@portfolio/admin-ui';
import type { Kind } from '@portfolio/content';
import {
  BookOpen,
  Copy,
  Eye,
  EyeOff,
  File,
  FileText,
  FolderKanban,
  House,
  Images,
  Lock,
  MapPinOff,
  Plus,
  Search,
  Settings2,
  Trash2,
} from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { agoText, slugFrom, titleOf } from '../store/names.ts';
import {
  add,
  change,
  edit,
  find,
  freeSlug,
  getState,
  itemsOf,
  newId,
  setItem,
  single,
  useChanges,
  useStore,
  usesOf,
  withInside,
} from '../store/store.ts';
import type { Item } from '../store/types.ts';
import { useActions } from '../ui/actions.ts';
import { ItemStatus, useStatus } from '../ui/Editor.tsx';
import { bind, PhotoField } from '../ui/fields.tsx';
import { Screen } from '../ui/Layout.tsx';

const icons = {
  home: House,
  'all-projects': FolderKanban,
  gallery: Images,
  'not-found': MapPinOff,
  custom: FileText,
};
type PageItem = Item<'page'> | Item<'case-study'>;
const isPage = (i: PageItem): i is Item<'page'> => i.kind === 'page';

/** The address of a page, without the name of the website. */
export function addressOf(item: Item, draft: Item[]): string {
  if (item.kind === 'case-study') return `/projects/${find(draft, item.parent_id)?.slug ?? ''}`;
  return `/${item.slug ?? ''}`;
}
const open = (i: PageItem) =>
  isPage(i) ? `/pages/${i.id}` : `/projects/${i.parent_id}/case-study`;

/** Pages in one list: the ones with sections, then the case studies. */
export function allPages(draft: Item[]): PageItem[] {
  const pages = itemsOf(draft, 'page');
  const rank = { home: 0, 'all-projects': 1, custom: 4, gallery: 3, 'not-found': 5 };
  const stories = itemsOf(draft, 'project').flatMap((p) => itemsOf(draft, 'case-study', p.id));
  return [
    ...pages.filter((p) => rank[p.data.use] < 2),
    ...stories,
    ...pages
      .filter((p) => rank[p.data.use] >= 2)
      .sort((a, b) => rank[a.data.use] - rank[b.data.use]),
  ].sort((a, b) => (isPage(a) && isPage(b) ? rank[a.data.use] - rank[b.data.use] : 0));
}

function OldAddresses({ onClose }: { onClose: () => void }) {
  const { moved } = useStore();
  return (
    <Overlay name="Old addresses" width={560} onClose={onClose}>
      <OverlayTitle onClose={onClose}>Old addresses</OverlayTitle>
      <p>Visitors who use an old address are sent to the new one.</p>
      {moved.map((m) => (
        <div key={m.id} className="line">
          <span className="min-w-0 flex-1 break-words">
            {m.from} now goes to {m.to}
          </span>
          <IconButton
            icon={Trash2}
            name={`Stop sending visitors from ${m.from}`}
            onClick={() => change({ moved: moved.filter((x) => x.id !== m.id) })}
          />
        </div>
      ))}
      {!moved.length && <p>There are no old addresses.</p>}
    </Overlay>
  );
}

/** The address, search texts and other settings of one page. */
export function PageSettings({ item }: { item: PageItem }) {
  const { draft, moved } = useStore();
  const b = bind(item as Item);
  const [seen, setSeen] = useState(false);
  const page = isPage(item) ? item : null;
  // The case study shares its address with the project.
  const owner = page ?? find(draft, item.parent_id);
  const fixed = page && page.data.use !== 'custom';
  const base = page ? '/' : '/projects/';
  const [wish, setWish] = useState(owner?.slug ?? '');
  const slug = slugFrom(wish);
  const taken =
    !fixed &&
    owner &&
    draft.find((i) => i.kind === owner.kind && i.id !== owner.id && i.slug === slug);
  const header = single(draft, 'header');
  const inMenu = header?.data.menu.find(
    (m) => m.link?.to === 'page' && m.link.page.item === item.id,
  );
  const useSlug = (next: string) => {
    if (!owner || next === owner.slug) return;
    setItem(owner.id, { slug: next });
  };
  const last = moved.find((m) => m.to === `${base}${owner?.slug}`);
  return (
    <>
      {page && <TextField {...b.text('name', 'Page name')} />}
      <TextField
        label="Address"
        value={fixed ? `/${page.slug ?? ''}` : `${base}${wish}`}
        fixed={Boolean(fixed)}
        hint={
          fixed
            ? 'This page always has the same address.'
            : `Visitors will see ${location.host}${base}${slug}`
        }
        wrong={
          taken
            ? `“${titleOf(taken, draft)}” already uses this address. Try ${base}my-${slug}.`
            : !fixed && !slug
              ? 'Write an address, such as /talks'
              : undefined
        }
        onChange={(v) => {
          const next = v.startsWith(base) ? v.slice(base.length) : v.replace(/^\//, '');
          setWish(next);
          const clean = slugFrom(next);
          const used = draft.some(
            (i) => i.kind === owner?.kind && i.id !== owner.id && i.slug === clean,
          );
          if (clean && !used) useSlug(clean);
        }}
      />
      {taken && (
        <Button
          className="self-start"
          onClick={() => {
            const next = freeSlug(taken.kind as Kind, `my-${slug}`, owner?.id);
            setWish(next);
            useSlug(next);
          }}
        >
          Use {base}my-{slug}
        </Button>
      )}
      {!fixed && <Forward owner={owner} base={base} />}
      {last && (
        <Notice is="good" action="See all old addresses" onAction={() => setSeen(true)}>
          The old address {last.from} now sends visitors to {last.to}.
        </Notice>
      )}
      <TextField {...b.text('searchTitle', 'Search title')} />
      <TextField {...b.text('searchDescription', 'Search description')} long height={92} />
      <PhotoField
        label="Link preview picture"
        optional
        describe={false}
        value={item.data.sharePicture?.media ?? null}
        onChange={(id) => b.set('sharePicture', id && { media: id })}
      />
      {page && page.data.use !== 'not-found' && header && (
        <Toggle
          label="Show in the menu"
          on={Boolean(inMenu && !inMenu.hidden)}
          onChange={(on) =>
            edit<'header'>(header.id, (h) => ({
              ...h,
              menu: inMenu
                ? h.menu.map((m) => (m === inMenu ? { ...m, hidden: !on } : m))
                : [
                    ...h.menu,
                    {
                      text: page.data.name.slice(0, 18),
                      link: { to: 'page', page: { item: page.id } },
                      hidden: false,
                    },
                  ],
            }))
          }
        />
      )}
      <Toggle {...b.flag('searchable', 'Let search engines find this page')} />
      {seen && <OldAddresses onClose={() => setSeen(false)} />}
    </>
  );
}

/** Keeps old links working when a published address changes. */
export function Forward({ owner, base }: { owner: Item | undefined; base: string }) {
  const { live, moved } = useStore();
  const was = live.find((i) => i.id === owner?.id)?.slug;
  if (!owner || !was || was === owner.slug) return null;
  const from = `${base}${was}`;
  const to = `${base}${owner.slug}`;
  const rest = moved.filter((m) => m.from !== from);
  return (
    <Toggle
      label="Send visitors from the old address to the new one"
      hint="Links people already saved keep working."
      on={moved.some((m) => m.from === from && m.to === to)}
      onChange={(on) => change({ moved: on ? [...rest, { id: newId(), from, to }] : rest })}
    />
  );
}

/** Asks first when other places link to the page. */
export function useDeletePage() {
  const { draft } = useStore();
  const act = useActions();
  const [asked, setAsked] = useState<{ item: PageItem; then?: string } | null>(null);
  const name = titleOf(asked?.item as Item | undefined, draft);
  const uses = asked ? usesOf(draft, asked.item.id) : [];
  const box = asked && (
    <Ask
      title={`Delete “${name}”?`}
      text={`${uses.length === 1 ? '1 link points' : `${uses.length} links point`} to this page: ${uses
        .map((u) => titleOf(u, draft))
        .join(', ')}. They will be hidden until you choose a new place for them.`}
      no="Keep page"
      yes="Move to trash"
      sure
      onNo={() => setAsked(null)}
      onYes={() => {
        act.remove([asked.item as Item], asked.then);
        setAsked(null);
      }}
    >
      <Notice>You can bring it back from trash for 30 days.</Notice>
    </Ask>
  );
  const ask = (item: PageItem, then?: string) => {
    if (usesOf(getState().draft, item.id).length) setAsked({ item, ...(then && { then }) });
    else act.remove([item as Item], then);
  };
  return [box, ask] as const;
}

function AddPage({ onClose }: { onClose: () => void }) {
  const { draft } = useStore();
  const go = useNavigate();
  const [name, setName] = useState('');
  const [address, setAddress] = useState<string | null>(null);
  const [from, setFrom] = useState<string | null>(null);
  const slug = slugFrom(address ?? name);
  const pages = itemsOf(draft, 'page');
  const taken = pages.find((p) => p.slug === slug);
  const make = () => {
    const id = add('page', { name: name.trim(), searchTitle: name.trim() }, { slug });
    if (from) {
      const copies = itemsOf(getState().draft, 'section', from);
      for (const s of copies) add('section', s.data, { parent_id: id, hidden: s.hidden });
    }
    onClose();
    go(`/pages/${id}`);
  };
  const choice = (copy: boolean, icon: typeof File, title: string, text: string) => (
    <button
      type="button"
      className="card"
      aria-pressed={copy === Boolean(from)}
      onClick={() => setFrom(copy ? (pages[0]?.id ?? null) : null)}
    >
      <Icon of={icon} />
      <span className="font-medium">{title}</span>
      <span className="small">{text}</span>
    </button>
  );
  return (
    <Overlay name="Add a page" width={560} onClose={onClose}>
      <h2 className="dialog-title">Add a page</h2>
      <TextField
        label="Page name"
        placeholder="Talks and workshops"
        limit={40}
        value={name}
        autoFocus
        onChange={setName}
      />
      <TextField
        label="Address"
        value={`/${address ?? slug}`}
        wrong={
          name && taken
            ? `“${taken.data.name}” already uses this address. Try /my-${slug}.`
            : undefined
        }
        onChange={(v) => setAddress(v.replace(/^\//, ''))}
      />
      <div className="grid grid-cols-2 gap-3">
        {choice(false, File, 'Blank page', 'Start with nothing on it')}
        {choice(true, Copy, 'Copy a page', 'Keep its sections')}
      </div>
      {from && (
        <div className="flex flex-wrap gap-2">
          {pages.map((p) => (
            <Chip key={p.id} on={p.id === from} onClick={() => setFrom(p.id)}>
              {p.data.name}
            </Chip>
          ))}
        </div>
      )}
      <div className="flex justify-end gap-3">
        <Button look="quiet" onClick={onClose}>
          Cancel
        </Button>
        <Button look="main" disabled={!name.trim() || !slug || Boolean(taken)} onClick={make}>
          Add page
        </Button>
      </div>
    </Overlay>
  );
}

/** A page is also changed when one of its sections is. */
export function PageStatus({ item }: { item: PageItem }) {
  const store = useStore();
  const changes = useChanges();
  const own = useStatus(item as Item);
  const inside = new Set(withInside(store.draft, item.id).map((i) => i.id));
  const changed =
    own === 'published'
      ? changes.find((c) => inside.has(c.id) || c.id === `order:section:${item.id}`)
      : undefined;
  return changed?.now ? (
    <ItemStatus item={changed.now.hidden ? (item as Item) : changed.now} />
  ) : (
    <ItemStatus item={item as Item} />
  );
}

const filters = [
  ['all', 'All'],
  ['published', 'Published'],
  ['draft', 'Drafts'],
  ['hidden', 'Hidden'],
] as const;

export function Pages() {
  const { draft, live, edited } = useStore();
  const { page: openId } = useParams();
  const phone = usePhone();
  const go = useNavigate();
  const act = useActions();
  const [deleting, ask] = useDeletePage();
  const [filter, setFilter] = useState<(typeof filters)[number][0]>('all');
  const [text, setText] = useState('');
  const [adding, setAdding] = useState(false);
  const pages = allPages(draft);
  const menu = single(draft, 'header')?.data.menu ?? [];
  const inMenu = (id: string) =>
    menu.some((m) => !m.hidden && m.link?.to === 'page' && m.link.page.item === id);
  const online = new Set(live.map((i) => i.id));
  const shown = pages.filter((p) => {
    if (
      !titleOf(p as Item, draft)
        .toLowerCase()
        .includes(text.toLowerCase())
    )
      return false;
    if (filter === 'hidden') return p.hidden;
    if (filter === 'draft') return !online.has(p.id);
    return filter === 'all' || (online.has(p.id) && !p.hidden);
  });
  const edit = (id: string) =>
    withInside(draft, id)
      .map((i) => edited[i.id] ?? '')
      .sort()
      .at(-1);
  const chosen = pages.find((p) => p.id === openId);
  const home = (p: PageItem) => isPage(p) && p.data.use === 'home';
  const fixed = (p: PageItem) => isPage(p) && p.data.use !== 'custom';
  const menuOf = (p: PageItem) => (
    <More
      name={titleOf(p as Item, draft)}
      actions={[
        { icon: Settings2, text: 'Page settings', onClick: () => go(`/pages/${p.id}/settings`) },
        isPage(p) &&
          !home(p) && {
            icon: Copy,
            text: 'Make a copy',
            onClick: () => {
              const id = add(
                'page',
                { ...p.data, use: 'custom', name: `${p.data.name} copy` },
                { slug: freeSlug('page', `${p.slug || 'page'}-copy`) },
              );
              for (const s of itemsOf(getState().draft, 'section', p.id)) {
                add('section', s.data, { parent_id: id, hidden: s.hidden });
              }
              go(`/pages/${id}`);
            },
          },
        !home(p) && {
          icon: p.hidden ? Eye : EyeOff,
          text: p.hidden ? 'Show on the website' : 'Hide from the website',
          onClick: () => act.hide([p as Item], !p.hidden),
        },
        !fixed(p) && {
          icon: Trash2,
          text: 'Move to trash',
          red: true,
          onClick: () => ask(p),
        },
      ]}
    />
  );
  const settings = chosen && (
    <>
      <PageSettings key={chosen.id} item={chosen} />
      {home(chosen) && (
        <span className="small">
          Every website needs a homepage, so this one can’t be hidden or deleted.
        </span>
      )}
    </>
  );
  const remove = chosen && !fixed(chosen) && (
    <Button look="delete" icon={Trash2} wide={phone} onClick={() => ask(chosen, '/pages')}>
      Delete page
    </Button>
  );
  const lines: ReactNode = shown.map((p) => {
    const name = titleOf(p as Item, draft);
    const address =
      isPage(p) && p.data.use === 'not-found'
        ? 'Shown for wrong addresses'
        : addressOf(p as Item, draft);
    const icon = isPage(p) ? icons[p.data.use] : BookOpen;
    if (phone) {
      return (
        <div key={p.id} className="row pl-3.5" data-hidden={p.hidden || undefined}>
          <button
            type="button"
            className="flex min-w-0 flex-1 flex-col items-start gap-1.5 py-1 text-left"
            onClick={() => go(open(p))}
          >
            <span>
              <span className="block font-medium">{name}</span>
              <span className="small block">{address}</span>
            </span>
            <PageStatus item={p} />
          </button>
          {menuOf(p)}
        </div>
      );
    }
    const when = edit(p.id);
    return (
      <div key={p.id} className="line min-h-[72px] px-4 py-2.5">
        <span className="flex size-11 flex-none items-center justify-center rounded-lg bg-mist text-forest">
          <Icon of={icon} />
        </span>
        <div className="min-w-0 flex-[2]">
          <div className="font-medium">{name}</div>
          <div className="small truncate">{address}</div>
        </div>
        <div className="w-[180px]">
          <PageStatus item={p} />
        </div>
        <div className="small w-[96px]">{when ? agoText(when) : ''}</div>
        <div className="small w-[120px] max-xl:hidden">
          {inMenu(p.id) ? 'In the menu' : 'Not in the menu'}
        </div>
        <Button onClick={() => go(open(p))}>Edit</Button>
        <IconButton
          icon={Settings2}
          name={`Settings of ${name}`}
          onClick={() => go(`/pages/${p.id}/settings`)}
        />
        {home(p) ? (
          <IconButton icon={Lock} name="The homepage can’t be hidden or deleted" disabled />
        ) : (
          menuOf(p)
        )}
      </div>
    );
  });

  if (phone && chosen) {
    return (
      <Screen
        title={titleOf(chosen as Item, draft)}
        phone={{
          back: '/pages',
          tab: false,
          actions: (
            <>
              <Button onClick={() => go(open(chosen))}>Open page</Button>
              <Button look="main" onClick={() => go('/pages')}>
                Done
              </Button>
            </>
          ),
        }}
      >
        {settings}
        {remove}
        {deleting}
      </Screen>
    );
  }
  return (
    <Screen
      title="Pages"
      intro="Every page on your website. Open one to move and edit its sections."
      right={
        <Button look="main" icon={Plus} onClick={() => setAdding(true)}>
          Add a page
        </Button>
      }
      phone={{ tab: 'More', back: '/more' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {filters.map(([v, t]) => (
            <Chip key={v} on={v === filter} onClick={() => setFilter(v)}>
              {v === 'all' ? `All ${pages.length}` : t}
            </Chip>
          ))}
        </div>
        <div className="w-[260px] max-lg:w-full">
          <TextField
            label="Find a page"
            hideLabel
            icon={Search}
            placeholder="Find a page"
            value={text}
            onChange={setText}
          />
        </div>
      </div>
      {!shown.length ? (
        <Empty
          icon={FileText}
          title="No pages here"
          text={text ? 'Check the spelling, or look in all pages.' : 'Nothing has this status.'}
        />
      ) : phone ? (
        <div className="flex flex-col gap-2">{lines}</div>
      ) : (
        <div className="panel gap-0 px-0 py-1">{lines}</div>
      )}
      {phone && (
        <Button look="main" icon={Plus} wide onClick={() => setAdding(true)}>
          Add a page
        </Button>
      )}
      {adding && <AddPage onClose={() => setAdding(false)} />}
      {chosen && (
        <Overlay
          as="side-panel"
          name={`${titleOf(chosen as Item, draft)} settings`}
          width={520}
          onClose={() => go('/pages')}
        >
          <OverlayTitle onClose={() => go('/pages')}>
            {titleOf(chosen as Item, draft)} settings
          </OverlayTitle>
          {settings}
          <div className="mt-auto flex items-center justify-between pt-3">
            {remove || <span />}
            <Button look="main" onClick={() => go('/pages')}>
              Done
            </Button>
          </div>
        </Overlay>
      )}
      {deleting}
    </Screen>
  );
}
