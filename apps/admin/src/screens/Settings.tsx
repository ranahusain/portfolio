import {
  Ask,
  Button,
  Chosen,
  Icon,
  IconButton,
  Line,
  Notice,
  Overlay,
  OverlayTitle,
  Panel,
  Segments,
  SelectField,
  TextButton,
  TextField,
  Tick,
  Toggle,
  usePhone,
  useToast,
} from '@portfolio/admin-ui';
import type { Kind } from '@portfolio/content';
import { schemas } from '@portfolio/content';
import {
  Eye,
  LogOut,
  Monitor,
  Moon,
  Palette,
  Pencil,
  Smartphone,
  Sun,
  UserRound,
} from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { themes } from '../store/fromSite.ts';
import { nameFor, timeText } from '../store/names.ts';
import {
  add,
  change,
  edit,
  getState,
  itemsOf,
  makeBackup,
  remove,
  single,
  useStore,
} from '../store/store.ts';
import type { Item } from '../store/types.ts';
import { ItemFoot, ItemStatus } from '../ui/Editor.tsx';
import { type Bound, bind, smallOf } from '../ui/fields.tsx';
import { Screen } from '../ui/Layout.tsx';
import { type Shown, SiteFrame } from '../ui/SiteFrame.tsx';
import { passwordProblem } from './SignIn.tsx';

const setPref = (name: string, value: string | boolean) =>
  change({ prefs: { ...getState().prefs, [name]: value } });
const later = 'This starts to work with sign-in, in a later step. Nothing was sent.';

/* The website -------------------------------------------------------------- */

function SitePanel({ b }: { b: Bound }) {
  return (
    <Panel title="Site">
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <TextField {...b.text('siteName', 'Site name')} />
        <TextField
          label="Web address"
          fixed
          value="yoursite.com"
          hint="Example. Choose your address when the site goes live."
          onChange={() => {}}
        />
        <SelectField
          label="Language"
          choices={[['en', 'English']]}
          {...b.pick<string>('language')}
        />
        <SelectField
          label="Date style"
          value="day"
          choices={[['day', '31 Dec 2026']]}
          onChange={() => {}}
        />
      </div>
      <SelectField
        label="Time zone"
        choices={[
          ['Asia/Karachi', 'Faisalabad (UTC+5)'],
          ['Europe/London', 'London'],
          ['Europe/Berlin', 'Berlin'],
          ['America/New_York', 'New York'],
        ]}
        {...b.pick<string>('timeZone')}
      />
    </Panel>
  );
}

type Status = Item<'settings'>['data']['status'];
const statuses: [Status, string, string][] = [
  ['online', 'Online', 'Everyone can see it'],
  ['back-soon', 'Back soon', 'Visitors see a short note'],
  ['private', 'Private', 'Visitors need a password'],
];

/** Both screen sizes of a page that visitors rarely see. */
function Look({
  title,
  shown,
  onClose,
  children,
}: {
  title: string;
  shown: Shown;
  onClose: () => void;
  children?: ReactNode;
}) {
  return (
    <Overlay name={title} width={1100} onClose={onClose}>
      <OverlayTitle onClose={onClose}>{title}</OverlayTitle>
      {children}
      <div className="grid items-start gap-5 lg:grid-cols-[2.2fr_1fr]">
        <div className="flex min-w-0 flex-col gap-2">
          <span className="font-medium">On a computer</span>
          <SiteFrame height="min(460px, 48dvh)" shown={shown} name={`${title}, computer`} />
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <span className="font-medium">On a phone</span>
          <SiteFrame
            device="phone"
            height="min(560px, 60dvh)"
            shown={shown}
            name={`${title}, phone`}
          />
        </div>
      </div>
    </Overlay>
  );
}

const answers = [
  ['none', 'Normal'],
  ['wrong', 'Wrong password'],
  ['too-many', 'Locked'],
] as const;
type Answer = (typeof answers)[number][0];
/** The page people see while the site is private. */
function PrivateLook({ start, onClose }: { start: Answer; onClose: () => void }) {
  const [answer, setAnswer] = useState(start);
  const { prefs } = useStore();
  return (
    <Look
      title="Private page"
      shown={{
        special: 'private',
        trouble: answer === 'none' ? null : answer,
        noResume: prefs.resumeOpen === false,
      }}
      onClose={onClose}
    >
      <Segments wide name="What happened" value={answer} options={answers} onChange={setAnswer} />
    </Look>
  );
}

function StatusPanel({ b, start }: { b: Bound; start: string | null }) {
  const [asking, setAsking] = useState(start === 'back-soon');
  const [open, setOpen] = useState(start === 'back-soon-page');
  const [locked, setLocked] = useState(start?.startsWith('private-page') ?? false);
  const [password, setPassword] = useState('');
  const { prefs } = useStore();
  const now = b.get<Status>('status');
  return (
    <Panel title="Site status">
      <div className="flex flex-col gap-2">
        {statuses.map(([v, name, text]) => (
          <div
            key={v}
            className={`card !flex-row items-center !gap-3 ${v === now ? 'card-on' : ''}`}
          >
            <button
              type="button"
              className="flex min-h-11 flex-1 items-center gap-3 text-left"
              aria-pressed={v === now}
              onClick={() =>
                v === 'back-soon' && now !== v ? setAsking(true) : b.set('status', v)
              }
            >
              <Chosen on={v === now} />
              <span className="flex-1">
                <span className="block font-medium">{name}</span>
                <span className="small block">{text}</span>
              </span>
            </button>
            {v === 'private' && (
              <IconButton icon={Eye} name="See the private page" onClick={() => setLocked(true)} />
            )}
            {v === 'back-soon' && (
              <IconButton
                icon={Pencil}
                name="Change the “Back soon” note"
                onClick={() => setOpen(true)}
              />
            )}
          </div>
        ))}
      </div>
      {now === 'private' && (
        <>
          <TextField
            label="Password for visitors"
            type="password"
            autoComplete="off"
            value={password}
            placeholder="Choose a password"
            hint="Share it only with people who should see the site. It is saved when the admin is connected, not in this trial."
            onChange={setPassword}
          />
          <Tick
            label="Keep my resume link working"
            on={prefs.resumeOpen !== false}
            onChange={(on) => setPref('resumeOpen', on)}
          />
        </>
      )}
      {asking && (
        <Ask
          title="Take the site offline?"
          text="Visitors and recruiters will see your “Back soon” note. Your projects stay hidden until you turn the site on again."
          yes="Show “Back soon”"
          onNo={() => setAsking(false)}
          onYes={() => {
            b.set('status', 'back-soon');
            setAsking(false);
          }}
        />
      )}
      {locked && (
        <PrivateLook
          start={
            start === 'private-page-wrong'
              ? 'wrong'
              : start === 'private-page-locked'
                ? 'too-many'
                : 'none'
          }
          onClose={() => setLocked(false)}
        />
      )}
      {open && (
        <Look title="Back soon" shown={{ special: 'back-soon' }} onClose={() => setOpen(false)}>
          <TextField {...b.text('backSoon', 'Note for visitors')} long height={70} />
        </Look>
      )}
    </Panel>
  );
}

function NotFoundPanel({ b, start }: { b: Bound; start: string | null }) {
  const [open, setOpen] = useState(start === 'not-found-page');
  return (
    <Panel title="Page not found">
      <TextField {...b.text('notFound.heading', 'Heading')} />
      <TextField {...b.text('notFound.text', 'Text')} long height={70} />
      {b.get('notFound.button') ? (
        <TextField {...b.text('notFound.button.text', 'Button')} />
      ) : null}
      <TextButton className="self-start" onClick={() => setOpen(true)}>
        See how it looks
      </TextButton>
      {open && (
        <Look
          title="Page not found"
          shown={{ special: 'not-found' }}
          onClose={() => setOpen(false)}
        />
      )}
    </Panel>
  );
}

/* You ---------------------------------------------------------------------- */

const thisDevice = () => {
  const ua = navigator.userAgent;
  const phone = /Android|iPhone/.test(ua);
  const system = /Windows/.test(ua)
    ? 'Windows computer'
    : phone
      ? 'Phone'
      : /Mac/.test(ua)
        ? 'Mac computer'
        : 'Computer';
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /Firefox/.test(ua)
      ? 'Firefox'
      : /Chrome/.test(ua)
        ? 'Chrome'
        : 'Safari';
  return { name: `${system}, ${browser}`, icon: phone ? Smartphone : Monitor };
};

function SignInPanel({ start }: { start: string | null }) {
  const { prefs, draft, media } = useStore();
  const toast = useToast();
  const [doing, setDoing] = useState<'password' | 'device' | null>(
    start === 'password' ? 'password' : start === 'new-device' ? 'device' : null,
  );
  const [other, setOther] = useState(true);
  const [now, setNow] = useState('');
  const [next, setNext] = useState('');
  const here = thisDevice();
  const portrait = media.find((m) => m.id === single(draft, 'hero')?.data.photo?.media);
  const close = () => {
    setDoing(null);
    setNow('');
    setNext('');
  };
  return (
    <Panel title="Sign-in">
      <div className="flex items-center gap-3">
        <span className="flex size-11 flex-none items-center justify-center overflow-hidden rounded-[22px] bg-sage-light">
          {portrait ? (
            <img
              src={smallOf(portrait)}
              alt=""
              className="size-full object-cover object-[center_15%]"
            />
          ) : (
            <Icon of={UserRound} />
          )}
        </span>
        <div>
          <div className="font-medium">{single(draft, 'settings')?.data.siteName}</div>
          <div className="small">The only account that can sign in</div>
        </div>
      </div>
      <Notice>Sign-in isn’t connected yet. This panel shows how it will work.</Notice>
      <TextField
        label="Username"
        value={String(prefs.username ?? '')}
        limit={30}
        autoComplete="off"
        placeholder="Choose a username"
        onChange={(v) => setPref('username', v.replace(/\s/g, ''))}
      />
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex-1">
          <div className="font-medium">Password</div>
          <div className="small">Not chosen yet</div>
        </div>
        <Button onClick={() => setDoing('password')}>Change password</Button>
      </div>
      <div>
        <div className="font-medium">Signed in now</div>
        <Line text={here.name} sub="This device" light before={<Icon of={here.icon} />} />
        {other && (
          <Line
            text="Phone, Chrome"
            sub="Example, last used yesterday"
            light
            before={<Icon of={Smartphone} />}
          >
            <Button look="quiet" onClick={() => setOther(false)}>
              Sign out
            </Button>
          </Line>
        )}
      </div>
      <Button
        className="self-start"
        icon={LogOut}
        disabled={!other}
        onClick={() => {
          setOther(false);
          toast({ text: 'Signed out on 1 other device. This one stays signed in.', icon: LogOut });
        }}
      >
        Sign out everywhere
      </Button>
      {doing === 'password' && (
        <Ask
          title="Change your password"
          text="Your other devices will be signed out."
          yes="Change password"
          ready={Boolean(now) && next.length >= 12}
          onNo={close}
          onYes={() => {
            close();
            toast({ text: later });
          }}
        >
          <Notice>This is a trial. Don’t type a real password here.</Notice>
          <TextField
            label="Password now"
            type="password"
            autoComplete="off"
            value={now}
            onChange={setNow}
          />
          <TextField
            label="New password"
            type="password"
            autoComplete="off"
            value={next}
            wrong={passwordProblem(next)}
            hint={
              passwordProblem(next)
                ? undefined
                : 'At least 12 letters or numbers. A short sentence works well.'
            }
            onChange={setNext}
          />
        </Ask>
      )}
      {doing === 'device' && (
        <Ask
          title="Was this you?"
          text="Someone signed in with your password on a Mac computer, today at 9:12 am. Example place: Lahore. If it wasn’t you, we sign it out and ask you for a new password."
          no="No, sign it out"
          yes="Yes, it was me"
          onNo={close}
          onYes={close}
        />
      )}
    </Panel>
  );
}

function Alerts() {
  const { prefs } = useStore();
  const line = (name: string, label: string) => (
    <Toggle label={label} on={prefs[name] !== false} onChange={(on) => setPref(name, on)} />
  );
  return (
    <Panel title="Email me when">
      <div>
        {line('mailMessage', 'A message arrives')}
        {line('mailLink', 'A link stops working')}
        {line('mailBackup', 'A backup fails')}
      </div>
    </Panel>
  );
}

function Activity() {
  const { versions, trash, backups, resumes } = useStore();
  const [all, setAll] = useState(false);
  const list = [
    ...versions.map((v) => ({
      id: v.id,
      when: v.when,
      text: v.number === 1 ? 'Opened this trial' : `Published “${v.note}”`,
    })),
    ...trash.map((t) => ({ id: t.id, when: t.when, text: `Deleted “${t.name}”` })),
    ...backups.map((b) => ({ id: b.id, when: b.when, text: 'Backup made' })),
    ...resumes.map((r) => ({ id: r.id, when: r.added, text: `Added the resume “${r.name}”` })),
  ].sort((a, b) => b.when.localeCompare(a.when));
  return (
    <Panel title="Activity">
      <div>
        {(all ? list : list.slice(0, 5)).map((a) => (
          <Line key={a.id} text={a.text} sub={timeText(a.when)} light />
        ))}
      </div>
      {list.length > 5 && (
        <TextButton className="self-start" onClick={() => setAll(!all)}>
          {all ? 'Show less' : 'Show all activity'}
        </TextButton>
      )}
    </Panel>
  );
}

function AdminLook() {
  const { prefs } = useStore();
  const phone = usePhone();
  return (
    <Panel title="Look of this admin">
      <Segments
        name="Look of this admin"
        wide
        value={String(prefs.look ?? 'light')}
        options={[
          { value: 'light', text: 'Light', icon: Sun },
          { value: 'dark', text: 'Dark', icon: Moon },
          { value: 'device', text: phone ? 'Device' : 'Same as device' },
        ]}
        onChange={(v) => setPref('look', v)}
      />
    </Panel>
  );
}

/* Danger area -------------------------------------------------------------- */

const contentKinds: Kind[] = ['project', 'role', 'milestone', 'award', 'album'];
const actions = {
  reset: {
    name: 'Reset the look',
    text: 'Colours, type and shapes go back to the start. Your words stay.',
    button: 'Reset',
    title: 'Reset the look?',
    word: 'reset',
    done: 'The original look is back in your draft',
  },
  empty: {
    name: 'Delete all content',
    text: 'Removes every project, role, photo and message.',
    button: 'Delete all',
    title: 'Delete all content?',
    word: 'delete',
    done: 'All content is in the trash for 30 days. Visitors see no change until you publish.',
  },
} as const;
type Danger = keyof typeof actions;

function run(what: Danger) {
  makeBackup();
  const { draft } = getState();
  if (what === 'reset') {
    const now = itemsOf(draft, 'theme').find((t) => t.data.inUse);
    if (!now) return;
    add('theme', { ...now.data, name: 'Before the reset', inUse: false });
    edit<'theme'>(now.id, () => schemas.theme.parse({ ...themes[0], inUse: true }));
    return;
  }
  const gone = contentKinds.flatMap((kind) => itemsOf(draft, kind).map((i) => i.id));
  remove(gone, nameFor(draft));
  const { messages, trash } = getState();
  const when = new Date().toISOString();
  change({
    messages: [],
    trash: [
      ...messages.map((m) => ({
        id: `m-${m.id}`,
        when,
        name: m.name,
        what: 'Message',
        message: m,
      })),
      ...trash,
    ],
  });
}

function DangerPanel({ start }: { start: string | null }) {
  const [doing, setDoing] = useState<Danger | null>(start === 'delete-all' ? 'empty' : null);
  const [word, setWord] = useState('');
  const toast = useToast();
  const now = doing && actions[doing];
  const close = () => {
    setDoing(null);
    setWord('');
  };
  return (
    <Panel title="Danger area" className="!border-[var(--brick-line)]">
      {(['reset', 'empty'] as const).map((key) => (
        <div key={key} className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
          <div className="flex-1">
            <div className="font-medium">{actions[key].name}</div>
            <div className="small">{actions[key].text}</div>
          </div>
          <Button look="delete" className="self-start" onClick={() => setDoing(key)}>
            {actions[key].button}
          </Button>
        </div>
      ))}
      <span className="small">Both ask you to type a word, and make a backup first.</span>
      {doing && now && (
        <Ask
          title={now.title}
          text={`A backup is made first. To go on, type the word ${now.word}.`}
          yes={now.name}
          sure
          ready={word.trim().toLowerCase() === now.word}
          onNo={close}
          onYes={() => {
            run(doing);
            close();
            toast({ text: now.done, icon: Palette });
          }}
        >
          <TextField
            label={`Type ${now.word}`}
            value={word}
            autoFocus
            autoComplete="off"
            hint="The button works when the word is complete."
            onChange={setWord}
          />
        </Ask>
      )}
    </Panel>
  );
}

export function SettingsScreen() {
  const { draft } = useStore();
  const phone = usePhone();
  const [params] = useSearchParams();
  const go = useNavigate();
  const item = single(draft, 'settings');
  if (!item) return null;
  const b = bind(item as Item);
  const start = params.get('state');
  const site = <SitePanel b={b} />;
  const status = <StatusPanel b={b} start={start} />;
  const missing = <NotFoundPanel b={b} start={start} />;
  const foot = <ItemFoot item={item as Item} noun="change" />;
  const look = <AdminLook />;
  const you = <SignInPanel start={start} />;
  const danger = <DangerPanel start={start} />;
  const signIn = (
    <TextButton className="self-start" onClick={() => go('/sign-in')}>
      See the sign-in screen
    </TextButton>
  );
  return (
    <Screen
      title="Settings"
      right={<ItemStatus item={item as Item} />}
      phone={{ back: '/more', tab: 'More' }}
    >
      {phone ? (
        <>
          {site}
          {status}
          {missing}
          {foot}
          <Alerts />
          {you}
          {signIn}
          <Activity />
          {look}
          {danger}
        </>
      ) : (
        <div className="grid grid-cols-2 items-start gap-5">
          <div className="flex min-w-0 flex-col gap-5">
            {site}
            {status}
            {missing}
            {foot}
            {look}
          </div>
          <div className="flex min-w-0 flex-col gap-5">
            {you}
            {signIn}
            <Alerts />
            <Activity />
            {danger}
          </div>
        </div>
      )}
    </Screen>
  );
}
