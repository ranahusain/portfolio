import {
  Button,
  Icon,
  IconButton,
  Overlay,
  OverlayTitle,
  Toast,
  usePhone,
} from '@portfolio/admin-ui';
import {
  ArrowLeft,
  Award,
  Briefcase,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CloudOff,
  ExternalLink,
  FolderKanban,
  HardDrive,
  Images,
  Inbox,
  Layers,
  LayoutDashboard,
  Menu,
  PanelLeft,
  Plus,
  RefreshCw,
  Search,
  Sprout,
  WifiOff,
  X,
} from 'lucide-react';
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { differencesOf } from '../store/differences.ts';
import { count, dashboard, groups, type Place, places, titleOf } from '../store/names.ts';
import { type Change, change, choose, saveNow, useChanges, useStore } from '../store/store.ts';
import { useCreate } from './actions.ts';
import { Logo } from './Logo.tsx';
import { SearchBox } from './SearchBox.tsx';

export const useOnline = () =>
  useSyncExternalStore(
    (l) => {
      addEventListener('online', l);
      addEventListener('offline', l);
      return () => {
        removeEventListener('online', l);
        removeEventListener('offline', l);
      };
    },
    () => navigator.onLine,
  );
const wide = '(width >= 1280px)';
const useWide = () =>
  useSyncExternalStore(
    (l) => {
      const m = matchMedia(wide);
      m.addEventListener('change', l);
      return () => m.removeEventListener('change', l);
    },
    () => matchMedia(wide).matches,
  );
export const useUnread = () =>
  useStore().messages.filter((m) => m.unread && m.place === 'inbox').length;

export function Saved() {
  const { saving } = useStore();
  const online = useOnline();
  const [icon, text] = !online
    ? ([HardDrive, 'Kept on this device'] as const)
    : saving === 'saving'
      ? ([RefreshCw, 'Saving'] as const)
      : saving === 'failed'
        ? ([CloudOff, 'Not saved'] as const)
        : ([Check, 'Draft saved'] as const);
  return (
    <span className="small flex flex-none items-center gap-1.5" role="status">
      <Icon of={icon} size={16} />
      {text}
    </span>
  );
}

const isHere = (place: Place, path: string) =>
  place.path === '/' ? path === '/' : path === place.path || path.startsWith(`${place.path}/`);

function Sidebar({ small, onSize }: { small: boolean; onSize: () => void }) {
  const { pathname } = useLocation();
  const unread = useUnread();
  const here = places.find((p) => isHere(p, pathname === '/publish' ? '/history' : pathname));
  const [opened, setOpened] = useState<string | null>(null);
  const [tip, setTip] = useState<{ text: string; top: number } | null>(null);
  useEffect(() => setOpened(null), [pathname]);

  if (small) {
    const items = [
      dashboard,
      ...groups.flatMap((g) =>
        g.places.includes(here as Place)
          ? g.places
          : [{ name: g.name, icon: g.icon, path: g.places[0]?.path ?? '/' }],
      ),
    ];
    return (
      <nav className="sidebar sidebar-small" aria-label="Admin">
        <button
          type="button"
          className="sidebar-logo"
          title="Open the menu"
          aria-label="Open the menu"
          onClick={onSize}
        >
          <Logo size={34} />
        </button>
        <div className="flex flex-col gap-0.5">
          {items.map((p) => (
            <NavLink
              key={p.name}
              to={p.path}
              end={p.path === '/'}
              className="nav-item"
              aria-label={p.name}
              aria-current={p === here ? 'page' : undefined}
              onPointerEnter={(e) =>
                setTip({ text: p.name, top: e.currentTarget.getBoundingClientRect().top + 2 })
              }
              onPointerLeave={() => setTip(null)}
            >
              <Icon of={p.icon} />
            </NavLink>
          ))}
        </div>
        {tip && (
          <span className="tip" style={{ top: tip.top }}>
            {tip.text}
          </span>
        )}
      </nav>
    );
  }
  return (
    <nav className="sidebar" aria-label="Admin">
      <div className="flex items-center justify-between">
        <span className="serif sidebar-name">Hussain Ashraf</span>
        <IconButton icon={PanelLeft} name="Make the menu small" size={18} onClick={onSize} />
      </div>
      <div className="flex flex-col gap-1">
        <NavLink to="/" end className="nav-item">
          <Icon of={LayoutDashboard} size={19} />
          Dashboard
          {here === dashboard && <span className="leaf ml-auto" />}
        </NavLink>
        {groups.map((g) => {
          const mine = g.places.includes(here as Place);
          const open = opened === g.name || (mine && opened !== `closed ${g.name}`);
          const waiting = g.name === 'Visitors' ? unread : 0;
          return (
            <div key={g.name}>
              <button
                type="button"
                className="nav-item nav-group"
                aria-expanded={open}
                onClick={() => setOpened(open ? `closed ${g.name}` : g.name)}
              >
                <Icon of={g.icon} size={19} />
                <span className="flex-1">{g.name}</span>
                {waiting > 0 && !open && <span className="count">{waiting}</span>}
                <Icon of={open ? ChevronUp : ChevronDown} size={16} />
              </button>
              {open && (
                <div className="nav-inside">
                  {g.places.map((p) => (
                    <NavLink
                      key={p.name}
                      to={p.path}
                      className="nav-item"
                      aria-current={p === here ? 'page' : undefined}
                    >
                      <span className="flex-1">{p.name}</span>
                      {p.name === 'Messages' && unread > 0 ? (
                        <span className="count">{unread}</span>
                      ) : (
                        p === here && <span className="leaf" />
                      )}
                    </NavLink>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </nav>
  );
}

export function PublishButton() {
  const changes = useChanges();
  const online = useOnline();
  const go = useNavigate();
  if (!changes.length) {
    return <Button disabled>Everything is published</Button>;
  }
  if (!online) return <Button disabled>Publish when online</Button>;
  return (
    <button type="button" className="publish" onClick={() => go('/publish')}>
      Publish <span>{count(changes.length, 'change')}</span>
    </button>
  );
}

function Topbar({ onSearch }: { onSearch: () => void }) {
  return (
    <header className="topbar">
      <button type="button" className="topbar-search" onClick={onSearch}>
        <Icon of={Search} size={18} />
        <span className="flex-1 truncate">Find a project, role or page</span>
      </button>
      <span className="flex-1" />
      <Saved />
      <a className="btn btn-second" href="/" target="_blank" rel="noreferrer">
        <Icon of={ExternalLink} size={18} />
        View site
      </a>
      <PublishButton />
    </header>
  );
}

const additions = [
  ['project', FolderKanban, 'A project', 'Project'],
  ['role', Briefcase, 'A role', 'Role'],
  ['milestone', Sprout, 'A milestone', 'Milestone'],
  ['album', Images, 'Photos from an event', 'Photos'],
  ['award', Award, 'An award or certificate', 'Award'],
] as const;
export function QuickAdd() {
  const create = useCreate();
  return (
    <div className="flex flex-wrap gap-2">
      {additions.map(([kind, icon, , short]) => (
        <Button key={kind} icon={icon} onClick={() => create(kind)}>
          {short}
        </Button>
      ))}
    </div>
  );
}

const Sheets = createContext<(open: 'add' | 'search') => void>(() => {});
export const useSheets = () => useContext(Sheets);

type Tab = 'Dashboard' | 'Content' | 'Messages' | 'More';
function PhoneNav({ tab }: { tab: Tab }) {
  const open = useSheets();
  const unread = useUnread();
  const link = (name: Tab, icon: typeof Menu, to: string) => (
    <Link key={name} to={to} aria-current={tab === name ? 'page' : undefined}>
      <i>
        <Icon of={icon} />
      </i>
      {name}
      {name === 'Messages' && unread > 0 && <span className="count">{unread}</span>}
    </Link>
  );
  return (
    <nav className="phone-nav" aria-label="Admin">
      {link('Dashboard', LayoutDashboard, '/')}
      {link('Content', Layers, '/content')}
      <button type="button" className="phone-add" onClick={() => open('add')}>
        <i>
          <Icon of={Plus} />
        </i>
        Add
      </button>
      {link('Messages', Inbox, '/messages')}
      {link('More', Menu, '/more')}
    </nav>
  );
}

/** One page of the admin: a title with buttons on computers, bars above and below on phones. */
export function Screen({
  title,
  intro,
  right,
  phone = {},
  flush = false,
  children,
}: {
  title: string;
  intro?: string | undefined;
  right?: ReactNode;
  phone?: {
    title?: string;
    /** Where the arrow goes. Without it there is no arrow. */
    back?: string | (() => void);
    close?: boolean;
    right?: ReactNode;
    /** Buttons that stay at the bottom. */
    actions?: ReactNode;
    tab?: Tab | false;
  };
  /** The children fill the page up to its edges. */
  flush?: boolean;
  children: ReactNode;
}) {
  const small = usePhone();
  const go = useNavigate();
  const whole = phone.title ?? title;
  useEffect(() => {
    document.title = `${whole}, Portfolio admin`;
  }, [whole]);
  if (small) {
    const { back, close, actions, tab = 'Content' } = phone;
    return (
      <div className="flex min-h-dvh flex-col">
        <header className={`phone-top ${back ? '' : 'pl-3.5'}`}>
          {back && (
            <IconButton
              icon={close ? X : ArrowLeft}
              name={close ? 'Close' : 'Back'}
              onClick={() => (typeof back === 'string' ? go(back) : back())}
            />
          )}
          <h1 className="phone-title">{whole}</h1>
          {phone.right}
        </header>
        <main className={`flex flex-1 flex-col ${flush ? '' : 'gap-4 px-4 pt-[18px] pb-7'}`}>
          {children}
        </main>
        {(actions || tab) && (
          <div className="phone-bottom">
            {actions && <div className="phone-actions">{actions}</div>}
            {tab && <PhoneNav tab={tab} />}
          </div>
        )}
      </div>
    );
  }
  const head = (
    <div className="flex items-start justify-between gap-6">
      <div className="min-w-0">
        <h1>{title}</h1>
        {intro && <p className="max-w-[680px]">{intro}</p>}
      </div>
      {right && (
        <div className="flex flex-none flex-wrap items-center justify-end gap-2">{right}</div>
      )}
    </div>
  );
  if (flush) {
    return (
      <main className="flex flex-1 flex-col">
        <div className="border-b border-[var(--line)] px-6 pt-5 pb-4">{head}</div>
        {children}
      </main>
    );
  }
  return (
    <main className="flex flex-1 flex-col gap-5 p-7">
      {head}
      {children}
    </main>
  );
}

/** The same field was changed here and on another device. Nothing is replaced before you choose. */
function Conflict() {
  const store = useStore();
  const [clash] = store.clashes;
  if (!clash) return null;
  const { id, mine, theirs } = clash;
  const items = [...store.draft, ...store.live];
  const was = theirs.deleted ? undefined : theirs;
  const now = !mine || mine.deleted ? undefined : mine;
  const differences =
    was && now ? differencesOf({ id, is: 'changed', was, now } as Change, store) : [];
  const side = (title: string, one: typeof was, which: 'before' | 'after') => (
    <div className="flex min-w-0 flex-col gap-3 rounded-lg bg-mist p-4">
      <span className="font-medium">{title}</span>
      {!one && <span>Deleted</span>}
      {one && !differences.length && <span>Still there</span>}
      {differences.map((d) => (
        <div key={d.label}>
          {d.label && <div className="small">{d.label}</div>}
          <div className="line-clamp-6 break-words">{d[which]}</div>
        </div>
      ))}
    </div>
  );
  return (
    <Overlay name="Changed in two places" width={720} onClose={() => {}}>
      <h2 className="dialog-title">“{titleOf(now ?? was, items)}” was changed in two places</h2>
      <p>Pick the version you want to keep. The other one is replaced.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {side('Here', now, 'after')}
        {side('The other device or tab', was, 'before')}
      </div>
      <div className="flex flex-wrap justify-end gap-3">
        <Button onClick={() => choose(id, 'theirs')}>Keep the other one</Button>
        <Button look="main" onClick={() => choose(id, 'mine')}>
          Keep this one
        </Button>
      </div>
    </Overlay>
  );
}

export function AddSheet({ onClose }: { onClose: () => void }) {
  const create = useCreate();
  return (
    <Overlay as="sheet" name="What are you adding?" onClose={onClose}>
      <h2>What are you adding?</h2>
      <div>
        {additions.map(([kind, icon, text]) => (
          <button
            key={kind}
            type="button"
            className="flex min-h-[56px] w-full items-center gap-3 font-medium"
            onClick={() => {
              onClose();
              create(kind);
            }}
          >
            <span className="flex size-11 items-center justify-center rounded-[14px_4px] bg-sage-light text-forest">
              <Icon of={icon} />
            </span>
            {text}
          </button>
        ))}
      </div>
      <Button wide onClick={onClose}>
        Close
      </Button>
    </Overlay>
  );
}

/** The frame around every page: menu, top bar, and what can open over it. */
export function Shell() {
  const phone = usePhone();
  const roomy = useWide();
  const { prefs, saving, problem } = useStore();
  const [open, setOpen] = useState<'add' | 'search' | null>(null);
  const online = useOnline();
  const { pathname } = useLocation();
  const small = !roomy || prefs.smallMenu === true;
  const [peek, setPeek] = useState(false);

  useEffect(() => {
    scrollTo(0, 0);
    setPeek(false);
  }, [pathname]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'k' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        setOpen('search');
      }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);

  const notes = (
    <>
      {!online && (
        <div className="flex items-center gap-3 bg-[#f4eddf] px-4 py-2.5" role="status">
          <Icon of={WifiOff} />
          You’re offline. Keep writing: your changes are kept on this device.
        </div>
      )}
    </>
  );
  return (
    <Sheets value={setOpen}>
      {phone ? (
        <>
          {notes}
          <Outlet />
        </>
      ) : (
        <div className="flex">
          <Sidebar
            small={small && !peek}
            onSize={() => {
              if (roomy) change({ prefs: { ...prefs, smallMenu: !small } });
              else setPeek(!peek);
            }}
          />
          <div className="flex min-h-dvh min-w-0 flex-1 flex-col">
            {notes}
            <Topbar onSearch={() => setOpen('search')} />
            <Outlet />
          </div>
        </div>
      )}
      {open === 'add' && <AddSheet onClose={() => setOpen(null)} />}
      {open === 'search' && (
        <Overlay name="Search" onClose={() => setOpen(null)} width={620}>
          <OverlayTitle onClose={() => setOpen(null)}>Find something</OverlayTitle>
          <SearchBox onDone={() => setOpen(null)} />
        </Overlay>
      )}
      {saving === 'failed' && online && (
        <div className="toasts" role="alert">
          <Toast
            icon={CloudOff}
            text={problem || 'Couldn’t save yet. Your changes are kept on this device.'}
            action="Try now"
            onAction={saveNow}
          />
        </div>
      )}
      <Conflict />
    </Sheets>
  );
}

export function PlaceLink({ place, note }: { place: Place; note?: number }) {
  return (
    <Link to={place.path} className="line -mx-1 min-h-[50px] px-1 py-0">
      <Icon of={place.icon} />
      <span className="flex-1">{place.name}</span>
      {note ? <span className="count">{note}</span> : null}
      <Icon of={ChevronRight} size={18} />
    </Link>
  );
}
