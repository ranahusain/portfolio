import {
  Bone,
  Button,
  Icon,
  IconButton,
  Notice,
  Panel,
  Progress,
  Status,
  usePhone,
  useToast,
} from '@portfolio/admin-ui';
import { review } from '@portfolio/content';
import { ChevronRight, Circle, CircleCheck, Search } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import {
  agoText,
  count,
  groups,
  pathOf,
  placeOf,
  timeText,
  titleOf,
  whatOf,
} from '../store/names.ts';
import { visitors } from '../store/numbers.ts';
import { hasResume, itemsOf, useChanges, useStore } from '../store/store.ts';
import type { State } from '../store/types.ts';
import { PlaceLink, QuickAdd, Screen, useSheets, useUnread } from '../ui/Layout.tsx';

const clock = new Intl.DateTimeFormat('en', { hour: 'numeric', minute: '2-digit' });

type Todo = { text: string; where: string; path: string; done: boolean };
/** What would make the website better, read from the content itself. */
export function todoOf({ draft, media, resumes }: State): Todo[] {
  const project = itemsOf(draft, 'project').filter((p) => !p.hidden);
  const roles = itemsOf(draft, 'role').filter((r) => !r.hidden);
  const undated = roles.find((r) => !r.data.start);
  const silent = media.filter((m) => m.type !== 'file' && !m.description);
  const noPicture = project.find((p) => !p.data.screenshot);
  const noLink = project.find((p) => !p.data.links.length);
  const contact = itemsOf(draft, 'contact')[0];
  const single = (kind: 'hero' | 'about') => {
    const item = itemsOf(draft, kind)[0];
    return Boolean(item && !review(kind, item.data as never).some((p) => p.stops));
  };
  const line = (text: string, where: string, path: string, done: boolean): Todo => ({
    text,
    where,
    path,
    done,
  });
  return [
    line('Write your headline', 'Hero', '/hero', single('hero')),
    line('Write about yourself', 'About', '/about', single('about')),
    line('Add your first project', 'Projects', '/projects', project.length > 0),
    line(
      undated ? `Add dates to “${undated.data.title}”` : 'Add dates to every role',
      'Experience',
      undated ? pathOf(undated as never) : '/experience',
      !undated,
    ),
    line('Upload your resume', 'Resume', '/resume', hasResume({ resumes })),
    line(
      silent.length
        ? `${count(silent.length, 'photo')} ${silent.length === 1 ? 'has' : 'have'} no description`
        : 'Describe every photo',
      'Media',
      '/media?show=silent',
      !silent.length,
    ),
    line(
      noPicture ? `Add a picture to “${noPicture.data.name}”` : 'Give every project a picture',
      'Projects',
      noPicture ? pathOf(noPicture as never) : '/projects',
      !noPicture,
    ),
    line(
      noLink ? `Add a link to “${noLink.data.name}”` : 'Give every project a link',
      'Projects',
      noLink ? pathOf(noLink as never) : '/projects',
      !noLink,
    ),
    line('Say which hours you can overlap', 'Contact', '/contact', Boolean(contact?.data.overlap)),
    line('Add photos to the gallery', 'Gallery', '/gallery', itemsOf(draft, 'photo').length > 0),
  ];
}

export function WeekLine({ values }: { values: { day: string; count: number }[] }) {
  const most = Math.max(...values.map((v) => v.count), 1);
  const x = (i: number) => 8 + (i * 384) / (values.length - 1);
  const y = (n: number) => 86 - (n / most) * 70;
  const points = values.map((v, i) => `${x(i)},${y(v.count)}`).join(' ');
  const last = values.at(-1);
  return (
    <div>
      <svg viewBox="0 0 400 96" className="block w-full" role="img">
        <title>{values.map((v) => `${v.day}: ${v.count}`).join(', ')}</title>
        <path d="M8 90H392" stroke="#D5DCCB" fill="none" />
        <polyline points={points} fill="none" stroke="#4F6E4B" strokeWidth="2.5" />
        <circle cx={x(values.length - 1)} cy={y(last?.count ?? 0)} r="5" fill="#1F4431" />
      </svg>
      <div className="small flex justify-between">
        <span>{values[0]?.day}</span>
        <span>{last?.day}</span>
      </div>
    </div>
  );
}

export function Dashboard() {
  const store = useStore();
  const changes = useChanges();
  const phone = usePhone();
  const go = useNavigate();
  const open = useSheets();
  const { messages, versions, draft } = store;
  const [params, setParams] = useSearchParams();
  const state = params.get('state');
  const leave = () => setParams({}, { replace: true });
  const toast = useToast();
  const [checked] = useState(() => new Date());
  const todos = todoOf(store);
  const left = todos.filter((t) => !t.done);
  const inbox = messages.filter((m) => m.place === 'inbox').slice(0, 3);
  const hour = new Date().getHours();
  const hello = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const last = versions[0];
  const recent = changes.slice(0, phone ? 3 : 5);
  const online = `${last ? `Last published ${timeText(last.when)}. ` : ''}${
    changes.length
      ? `${count(changes.length, 'change is', 'changes are')} waiting.`
      : 'Nothing is waiting.'
  }`;

  // A site without its first words is new.
  const first = state === 'first-day' || (!state && todos.slice(0, 3).every((t) => !t.done));
  const hero = itemsOf(draft, 'section').find((s) => s.data.type === 'hero');
  const welcome = (
    <Panel>
      <h2>Welcome. Your site has its design, and now it needs your content.</h2>
      <p>Start with the homepage. It takes about 10 minutes.</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          look="main"
          onClick={() => go(hero?.parent_id ? `/pages/${hero.parent_id}` : '/pages')}
        >
          Edit the homepage
        </Button>
        <Button look="quiet" onClick={() => (state ? leave() : go('/all-screens'))}>
          Look around first
        </Button>
      </div>
    </Panel>
  );
  const silent = (
    <Notice
      is="wrong"
      action="Check again"
      onAction={async () => {
        const ok = await fetch('/api/site').then(
          (r) => r.ok,
          () => false,
        );
        if (!ok) return toast({ text: 'Still no answer. Try again in a minute.' });
        leave();
        toast({ text: 'Your site answers again', icon: CircleCheck });
      }}
    >
      {`Your site didn’t answer when we checked at ${clock.format(checked)}. Visitors may see an error. The last version is safe.`}
    </Notice>
  );
  const banner = (
    <section
      className={`flex flex-wrap items-center justify-between gap-4 rounded-[36px_8px] bg-forest text-on-dark ${phone ? 'p-[22px]' : 'p-[30px]'}`}
    >
      <div>
        <h2 className="text-[1.625rem] leading-[1.27] lg:text-[2rem] lg:leading-tight">
          {left.length || changes.length
            ? 'Your site is online'
            : 'Your site is complete and up to date'}
        </h2>
        <p className="text-[#d3ddcb]">{online}</p>
      </div>
      {changes.length > 0 && (
        <button
          type="button"
          className="btn btn-main bg-on-dark text-forest hover:bg-sage-light"
          onClick={() => go('/publish')}
        >
          Review and publish
        </button>
      )}
    </section>
  );
  const status = state === 'not-reached' ? silent : first ? welcome : banner;
  const finish = (
    <Panel
      title="Finish your site"
      right={
        <span className="small">{`${todos.length - left.length} of ${todos.length} done`}</span>
      }
    >
      <Progress name="Finished" done={((todos.length - left.length) / todos.length) * 100} />
      <div>
        {left.slice(0, 5).map((t) => (
          <Link key={t.text} to={t.path} className="line">
            <span className="text-[#6e7f6b]">
              <Icon of={Circle} size={22} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{t.text}</span>
              {phone && <span className="small block">{t.where}</span>}
            </span>
            {!phone && <span className="small">{t.where}</span>}
            <Icon of={ChevronRight} size={18} />
          </Link>
        ))}
        {!left.length && (
          <Notice is="good">Nothing is waiting to be fixed. Your site has everything.</Notice>
        )}
      </div>
    </Panel>
  );
  const edited = (
    <Panel title="Changed, not published yet">
      <div>
        {recent.map((c) => {
          const item = c.now ?? c.was;
          return item ? (
            <Link key={c.id} to={c.now ? pathOf(c.now) : '/publish'} className="line">
              <span className="min-w-0 flex-1">
                <span className="block font-medium">
                  {c.is === 'order' ? `Order of ${placeOf(item.kind).name}` : titleOf(item, draft)}
                </span>
                <span className="small block">
                  {whatOf(item.kind)}, {placeOf(item.kind).name}
                </span>
              </span>
              <Status is={c.is === 'new' ? 'draft' : 'changed'}>
                {c.is === 'deleted' ? 'Deleted' : undefined}
              </Status>
            </Link>
          ) : null;
        })}
        {!recent.length && (
          <div className="flex items-center gap-3">
            <Icon of={CircleCheck} />
            <p>Everything is published. Your next edit shows up here.</p>
          </div>
        )}
      </div>
    </Panel>
  );
  const news = (
    <Panel
      title="New messages"
      right={
        <Link to="/messages" className="link">
          Open inbox
        </Link>
      }
    >
      <div>
        {inbox.map((m) => (
          <Link key={m.id} to={`/messages/${m.id}`} className="line">
            <span
              className="size-[9px] flex-none rounded-full"
              style={{ background: m.unread ? 'var(--color-forest)' : 'transparent' }}
            />
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{m.name}</span>
              <span className="small block truncate">{m.text[0]}</span>
            </span>
            <span className="small flex-none">{agoText(m.when)}</span>
          </Link>
        ))}
        {!inbox.length && <p>When someone uses your contact form, their message shows up here.</p>}
      </div>
    </Panel>
  );
  const week = visitors.slice(-7);
  const seen = (
    <Panel
      title="Visitors this week"
      right={
        <Link to="/visitor-numbers" className="link">
          See more
        </Link>
      }
    >
      {state === 'no-visitors' || first ? (
        <p>Numbers appear after your first visitor. Your own visits are never counted.</p>
      ) : (
        <>
          <div className="flex flex-wrap items-baseline gap-2.5">
            <span className="serif text-[2.75rem] leading-[50px]">
              {week.reduce((sum, v) => sum + v.count, 0)}
            </span>
            <span className="small">Example numbers.</span>
          </div>
          <WeekLine values={week} />
        </>
      )}
    </Panel>
  );
  const adding = (
    <Panel title="Add something">
      <QuickAdd />
    </Panel>
  );
  const name = `${hello}, Hussain`;
  if (state === 'loading') {
    const waiting: ReactNode = ['a', 'b', 'c'].map((k) => (
      <Panel key={k}>
        <Bone width="55%" />
        <Bone width="85%" height={10} />
        <Bone width="55%" />
        <Bone width="85%" height={10} />
      </Panel>
    ));
    return (
      <Screen title={name} phone={{ title: 'Hussain Ashraf', tab: 'Dashboard' }}>
        <span className="sr-only" role="status">
          Loading
        </span>
        <div className="grid gap-5 lg:grid-cols-2" aria-busy="true">
          {waiting}
        </div>
      </Screen>
    );
  }
  if (phone) {
    return (
      <Screen
        title={name}
        phone={{
          title: 'Hussain Ashraf',
          tab: 'Dashboard',
          right: <IconButton icon={Search} name="Search" onClick={() => open('search')} />,
        }}
      >
        {status}
        {finish}
        {news}
        <div className="flex flex-col gap-2">
          <h2>Add something</h2>
          <QuickAdd />
        </div>
        {edited}
        {seen}
      </Screen>
    );
  }
  return (
    <Screen title={name}>
      {status}
      <div className="grid grid-cols-[1.45fr_1fr] items-start gap-5">
        <div className="flex min-w-0 flex-col gap-5">
          {finish}
          {edited}
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          {adding}
          {news}
          {seen}
        </div>
      </div>
    </Screen>
  );
}

/** Phones: what do you want to change? */
export function ContentMenu() {
  const open = useSheets();
  const content = groups.find((g) => g.name === 'Content')?.places ?? [];
  return (
    <Screen
      title="Content"
      phone={{ right: <IconButton icon={Search} name="Search" onClick={() => open('search')} /> }}
    >
      <p>What do you want to change?</p>
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {content.map((p) => (
          <Link key={p.name} to={p.path} className="card min-h-[92px] justify-between">
            <Icon of={p.icon} size={22} />
            <span className="font-medium">{p.name}</span>
          </Link>
        ))}
      </div>
    </Screen>
  );
}

/** Phones: every page of the admin. */
export function MoreMenu() {
  const open = useSheets();
  const unread = useUnread();
  return (
    <Screen
      title="All pages"
      phone={{
        tab: 'More',
        right: <IconButton icon={Search} name="Search" onClick={() => open('search')} />,
      }}
    >
      {groups.map((g) => (
        <div key={g.name}>
          <div className="small pt-2 pb-0.5">{g.name}</div>
          <div className="panel gap-0 px-3.5 py-0.5">
            {g.places.map((p) => (
              <PlaceLink key={p.name} place={p} note={p.name === 'Messages' ? unread : 0} />
            ))}
          </div>
        </div>
      ))}
      <Button onClick={() => window.open('/', '_blank', 'noreferrer')}>View site</Button>
      <Link to="/all-screens" className="link">
        All screens of this design
      </Link>
    </Screen>
  );
}
