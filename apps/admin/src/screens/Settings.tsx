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
import { schemas, themes } from '@portfolio/content';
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
import { type ReactNode, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { ask, nameOf } from '../store/api.ts';
import { count, nameFor, timeText } from '../store/names.ts';
import {
  add,
  change,
  edit,
  getState,
  itemsOf,
  makeBackup,
  openResumes,
  refresh,
  remove,
  setAt,
  signOut,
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

type Account = {
  username: string | null;
  devices: { id: string; device: string; used: string; here: boolean }[];
  activity: { id: string; what: string; device: string; at: string }[];
};
/** Your account, from the server. Every change reads it again. */
function useAccount() {
  const [account, setAccount] = useState<Account | 'failed' | null>(null);
  const read = () => {
    ask<Account>('/account').then(setAccount, () => setAccount('failed'));
  };
  useEffect(read, []);
  return { account: account === 'failed' ? null : account, failed: account === 'failed', read };
}
const notReached = 'That didn’t work. Check your internet and try again.';

/* The website -------------------------------------------------------------- */

function SitePanel({ b }: { b: Bound }) {
  return (
    <Panel title="Site">
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <TextField {...b.text('siteName', 'Site name')} />
        <TextField label="Web address" fixed value={location.host} onChange={() => {}} />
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
  const [busy, setBusy] = useState(false);
  const { prefs, sitePassword } = useStore();
  const toast = useToast();
  const now = b.get<Status>('status');
  const savePassword = async () => {
    setBusy(true);
    try {
      await ask('/site-password', { password });
      await refresh();
      setPassword('');
      toast({
        text: sitePassword
          ? 'New password saved. Everyone has to type it again.'
          : 'Password saved. Publish to make the site private.',
      });
    } catch {
      toast({ text: notReached });
    }
    setBusy(false);
  };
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
          {!sitePassword && (
            <Notice is="warning">
              Choose a password first. Without one, the private site can’t be published.
            </Notice>
          )}
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (password.trim().length >= 8 && !busy) savePassword();
            }}
          >
            <TextField
              label="Password for visitors"
              type="password"
              autoComplete="new-password"
              value={password}
              placeholder={sitePassword ? 'Type a new one to change it' : 'Choose a password'}
              hint="At least 8 letters or numbers. Share it only with people who should see the site, and don’t use the password of this admin."
              onChange={setPassword}
            />
            {password && (
              <Button
                type="submit"
                className="self-start"
                busy={busy}
                disabled={password.trim().length < 8 || busy}
              >
                Save this password
              </Button>
            )}
          </form>
          <Tick
            label="Keep my resume link working"
            on={prefs.resumeOpen !== false}
            onChange={openResumes}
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

type AccountProps = { account: Account | null; failed: boolean; read: () => void };
function SignInPanel({ start, account, failed, read }: AccountProps & { start: string | null }) {
  const { draft, media } = useStore();
  const toast = useToast();
  const [doing, setDoing] = useState<'password' | 'device' | null>(
    start === 'password' ? 'password' : start === 'new-device' ? 'device' : null,
  );
  const [typed, setTyped] = useState<string | null>(null);
  const [now, setNow] = useState('');
  const [next, setNext] = useState('');
  const [wrong, setWrong] = useState('');
  const [busy, setBusy] = useState(false);
  const portrait = media.find((m) => m.id === single(draft, 'hero')?.data.photo?.media);
  const username = typed ?? account?.username ?? '';
  const others = account?.devices.filter((d) => !d.here) ?? [];
  // The last sign-in that isn't this device. The email about it leads here.
  const other = others[0];
  const entry = account?.activity.find((a) => a.what === 'signed-in' && a.device === other?.device);
  const close = () => {
    setDoing(null);
    setNow('');
    setNext('');
    setWrong('');
  };
  const send = async (path: string, body: object, done: string) => {
    try {
      await ask(path, body);
      toast({ text: done });
      read();
    } catch {
      toast({ text: notReached });
    }
  };
  const changePassword = async () => {
    setBusy(true);
    try {
      await ask('/change-password', { now, next });
      close();
      toast({ text: 'New password saved. Your other devices are signed out.' });
      read();
    } catch (error) {
      const why = nameOf(error);
      setWrong(
        why === 'wrong'
          ? 'This isn’t your password of now.'
          : why === 'too_many'
            ? 'Too many wrong tries. Wait 15 minutes.'
            : why === 'busy'
              ? 'That was a lot of tries at once. Wait a few seconds.'
              : notReached,
      );
    } finally {
      setBusy(false);
    }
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
      {failed && (
        <Notice is="wrong" action="Try again" onAction={read}>
          Your account didn’t load.
        </Notice>
      )}
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <TextField
            label="Username"
            value={username}
            limit={40}
            autoComplete="username"
            onChange={(v) => setTyped(v.replace(/\s/g, ''))}
          />
        </div>
        {typed !== null && typed !== account?.username && (
          <Button
            disabled={typed.length < 3}
            onClick={async () => {
              await send('/username', { username: typed }, 'New username saved');
              setTyped(null);
            }}
          >
            Save
          </Button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex-1 font-medium">Password</div>
        <Button onClick={() => setDoing('password')}>Change password</Button>
      </div>
      <div>
        <div className="font-medium">Signed in now</div>
        {account?.devices.map((d) => (
          <Line
            key={d.id}
            text={d.device}
            sub={d.here ? 'This device' : `Last used ${timeText(d.used)}`}
            light
            before={<Icon of={/iPhone|Android|iPad/.test(d.device) ? Smartphone : Monitor} />}
          >
            {!d.here && (
              <Button
                look="quiet"
                onClick={() => send('/sign-out-others', { id: d.id }, 'That device is signed out')}
              >
                Sign out
              </Button>
            )}
          </Line>
        ))}
      </div>
      <div className="flex flex-wrap gap-3">
        <Button icon={LogOut} onClick={() => signOut().catch(() => toast({ text: notReached }))}>
          Sign out
        </Button>
        {others.length > 0 && (
          <Button
            onClick={() =>
              send(
                '/sign-out-others',
                {},
                `Signed out on ${count(others.length, 'other device')}. This one stays signed in.`,
              )
            }
          >
            Sign out everywhere else
          </Button>
        )}
      </div>
      {doing === 'password' && (
        <Ask
          title="Change your password"
          text="Your other devices will be signed out."
          yes={busy ? 'Saving' : 'Change password'}
          ready={Boolean(now) && next.length >= 12 && !busy}
          onNo={close}
          onYes={changePassword}
        >
          <TextField
            label="Password now"
            type="password"
            autoComplete="current-password"
            value={now}
            wrong={wrong || undefined}
            onChange={(v) => {
              setNow(v);
              setWrong('');
            }}
          />
          <TextField
            label="New password"
            type="password"
            autoComplete="new-password"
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
      {doing === 'device' && account && (
        <Ask
          title="Was this you?"
          text={
            other
              ? `Someone signed in with your password on this device: ${other.device}, ${timeText(entry?.at ?? other.used)}. If it wasn’t you, we sign it out and ask you for a new password.`
              : 'No other device is signed in now. If a sign-in wasn’t yours, choose a new password.'
          }
          no={other ? 'No, sign it out' : 'Choose a new password'}
          yes="Yes, it was me"
          onNo={async () => {
            if (other) {
              await send('/sign-out-others', { id: other.id }, 'That device is signed out');
            }
            setDoing('password');
          }}
          onYes={close}
        />
      )}
    </Panel>
  );
}

function Alerts() {
  const { prefs, draft } = useStore();
  const form = single(draft, 'form');
  const line = (name: string, label: string) => (
    <Toggle label={label} on={prefs[name] !== false} onChange={(on) => setPref(name, on)} />
  );
  return (
    <Panel title="Email me when">
      <div>
        {form && (
          <Toggle
            label="A message arrives"
            on={form.data.emailAlert}
            onChange={(on) => setAt(form.id, 'emailAlert', on)}
          />
        )}
        {line('mailLink', 'A link stops working')}
        {line('mailBackup', 'A backup fails')}
        {line('mailDevice', 'Someone signs in on a new device')}
      </div>
    </Panel>
  );
}

const said: Record<string, string> = {
  'signed-in': 'Signed in',
  'new-password': 'Changed the password',
};
function Activity({ account }: Pick<AccountProps, 'account'>) {
  const { versions, trash, backups, resumes } = useStore();
  const [all, setAll] = useState(false);
  const list = [
    ...(account?.activity ?? []).flatMap((a) => {
      const text = said[a.what];
      return text
        ? [{ id: a.id, when: new Date(a.at).toISOString(), text: `${text}: ${a.device}` }]
        : [];
    }),
    ...versions.map((v) => ({
      id: `version-${v.id}`,
      when: new Date(v.when).toISOString(),
      text: v.restored
        ? `Brought back version ${v.restored}`
        : `Published ${v.note ? `“${v.note}”` : `version ${v.number}`}`,
    })),
    ...trash.map((t) => ({ id: t.id, when: t.when, text: `Deleted “${t.name}”` })),
    ...backups.map((b) => ({
      id: b.id,
      when: new Date(b.when).toISOString(),
      text: b.state === 'done' ? 'Backup made' : 'Backup not finished',
    })),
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

async function run(what: Danger) {
  await makeBackup('before-restore');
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
        id: m.id,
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
          onYes={async () => {
            close();
            try {
              await run(doing);
              toast({ text: now.done, icon: Palette });
            } catch {
              toast({ text: 'The backup could not be made, so nothing was changed. Try again.' });
            }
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
  const me = useAccount();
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
  const you = <SignInPanel {...me} start={start} />;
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
          <Activity account={me.account} />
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
            <Activity account={me.account} />
            {danger}
          </div>
        </div>
      )}
    </Screen>
  );
}
