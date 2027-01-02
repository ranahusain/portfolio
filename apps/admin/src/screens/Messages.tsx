import {
  Ask,
  Button,
  Chip,
  Empty,
  Icon,
  IconButton,
  Line,
  More,
  Notice,
  Overlay,
  OverlayTitle,
  Radios,
  SelectField,
  Status,
  Tag,
  TextButton,
  TextField,
  Tick,
  Toggle,
  usePhone,
  useToast,
} from '@portfolio/admin-ui';
import {
  Archive,
  ArchiveRestore,
  Bookmark,
  BookmarkCheck,
  Check,
  Clock,
  Copy,
  Download,
  Inbox,
  type LucideIcon,
  Reply,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { type TouchEvent, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { agoText, count, timeText } from '../store/names.ts';
import { alertAgain, change, getState, setCleanUp, today, useStore } from '../store/store.ts';
import type { Message } from '../store/types.ts';
import { Screen } from '../ui/Layout.tsx';
import { useTab } from '../ui/useTab.ts';
import { useTestMessage } from './Contact.tsx';
import { save } from './Media.tsx';

const labels = ['Internship', 'Job', 'Freelance', 'Other'] as const;
type Show = 'all' | 'unread' | 'saved' | 'archive' | 'spam';
const fits: Record<Show, (m: Message) => boolean> = {
  all: (m) => m.place === 'inbox',
  unread: (m) => m.place === 'inbox' && m.unread,
  saved: (m) => m.saved,
  archive: (m) => m.place === 'archive',
  spam: (m) => m.place === 'spam',
};

const set = (id: string, more: Partial<Message>) =>
  change({ messages: getState().messages.map((m) => (m.id === id ? { ...m, ...more } : m)) });

/** Everything you can do with a message, each with a way back. */
function useMessage(message: Message | undefined, onGone: () => void) {
  const toast = useToast();
  if (!message) return null;
  const { id, name } = message;
  const move = (place: Message['place'], text: string) => {
    set(id, { place, unread: false });
    onGone();
    toast({ text, action: 'Undo', onAction: () => set(id, { place: message.place }) });
  };
  return {
    save: () => set(id, { saved: !message.saved }),
    archive: () =>
      message.place === 'archive'
        ? move('inbox', `The message from ${name} is back in your inbox`)
        : move('archive', `The message from ${name} is in the archive`),
    spam: () =>
      message.place === 'spam'
        ? move('inbox', 'Moved to your inbox')
        : move('spam', 'Moved to spam. It is deleted after 30 days.'),
    replied: () => set(id, { replied: !message.replied, repliedOn: today() }),
    remove: () => {
      const { messages, trash } = getState();
      const gone = { id, when: today(), name, what: 'Message', message };
      change({ messages: messages.filter((m) => m.id !== id), trash: [gone, ...trash] });
      onGone();
      toast({
        text: 'Message moved to trash. It stays there for 30 days.',
        icon: Trash2,
        action: 'Undo',
        onAction: () => {
          const now = getState();
          change({
            messages: [...now.messages, message],
            trash: now.trash.filter((t) => t.id !== gone.id),
          });
        },
      });
    },
  };
}

/* The list ---------------------------------------------------------------- */

function Row({ message: m, on, onOpen }: { message: Message; on: boolean; onOpen: () => void }) {
  const phone = usePhone();
  const act = useMessage(m, () => {});
  const start = useRef<{ x: number; y: number } | null>(null);
  const [by, setBy] = useState(0);
  const wide = 168;
  const move = (e: TouchEvent) => {
    const touch = e.touches[0];
    if (!phone || !touch || !start.current) return;
    const x = touch.clientX - start.current.x;
    const y = touch.clientY - start.current.y;
    if (Math.abs(x) > Math.abs(y) + 6) setBy(Math.min(0, Math.max(-wide, x)));
  };
  const side = (icon: LucideIcon, text: string, colour: string, onClick?: () => void) => (
    <button
      type="button"
      tabIndex={by ? 0 : -1}
      aria-hidden={!by}
      className="flex w-[84px] flex-col items-center justify-center gap-1 text-[13px] text-white"
      style={{ background: colour }}
      onClick={() => {
        setBy(0);
        onClick?.();
      }}
    >
      <Icon of={icon} size={19} />
      {text}
    </button>
  );
  return (
    <div className="relative overflow-hidden rounded-[10px]">
      {by < 0 && (
        <div className="absolute inset-y-px right-px flex overflow-hidden rounded-r-[10px]">
          {side(Archive, 'Archive', '#4f6e4b', act?.archive)}
          {side(Trash2, 'Delete', '#9a3422', act?.remove)}
        </div>
      )}
      <button
        type="button"
        aria-current={on || undefined}
        className="relative flex min-h-[88px] w-full gap-3 rounded-[10px] border border-[var(--line)] bg-white p-3 text-left aria-[current]:border-moss aria-[current]:bg-[#edf2e5]"
        style={{ transform: by ? `translateX(${by}px)` : undefined }}
        onTouchStart={(e) => {
          const t = e.touches[0];
          start.current = t ? { x: t.clientX - by, y: t.clientY } : null;
        }}
        onTouchMove={move}
        onTouchEnd={() => setBy(by < -wide / 2 ? -wide : 0)}
        onClick={() => (by ? setBy(0) : onOpen())}
      >
        <span className={`mt-1.5 size-2.5 flex-none rounded-full ${m.unread ? 'bg-forest' : ''}`} />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className={m.unread ? 'font-semibold' : 'font-medium'}>
              {m.name}
              {m.unread && <span className="sr-only">, not read yet</span>}
            </span>
            <span className="small flex-none">{agoText(m.when)}</span>
          </span>
          <span className={`line-clamp-2 text-sm ${m.unread ? 'text-ink' : ''}`}>{m.text[0]}</span>
          <span className="flex items-center justify-between">
            <span className="flex gap-1.5">
              <Tag>{m.label}</Tag>
              {m.replied && <Tag icon={Check}>Replied</Tag>}
            </span>
            {m.saved && (
              <span className="text-forest">
                <Icon of={BookmarkCheck} size={18} />
                <span className="sr-only">Saved</span>
              </span>
            )}
          </span>
        </span>
      </button>
    </div>
  );
}

function Spam({ messages }: { messages: Message[] }) {
  return (
    <>
      <Notice>
        {count(messages.length, 'message was', 'messages were')} blocked. They are deleted after 30
        days.
      </Notice>
      <div>
        {messages.map((m) => (
          <Line key={m.id} text={m.text[0]} sub={`${m.name}, ${agoText(m.when)}`} light>
            <TextButton onClick={() => set(m.id, { place: 'inbox' })}>Not spam</TextButton>
          </Line>
        ))}
      </div>
    </>
  );
}

/* One message ------------------------------------------------------------- */

function Body({ message: m }: { message: Message }) {
  const toast = useToast();
  const phone = usePhone();
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2>{m.name}</h2>
          <div className="small flex items-center gap-1">
            <span className="break-all">{m.email}</span>
            <IconButton
              icon={Copy}
              size={18}
              name="Copy the email address"
              onClick={async () => {
                await navigator.clipboard.writeText(m.email);
                toast({ text: 'Email address copied' });
              }}
            />
          </div>
        </div>
        <span className="flex items-center gap-2">
          {m.replied && <Status is="published">Replied</Status>}
          <span className="small">{timeText(m.when)}</span>
        </span>
      </div>
      {m.replied && m.repliedOn && (
        <span className="small">
          You marked this as replied on{' '}
          {new Date(m.repliedOn).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}.
        </span>
      )}
      {m.about.length > 0 && (
        <dl className="flex max-w-[620px] flex-col gap-1">
          {m.about.map(([question, answer]) => (
            <div key={question}>
              <dt className="small">{question}</dt>
              <dd className="text-ink break-words whitespace-pre-wrap">{answer}</dd>
            </div>
          ))}
        </dl>
      )}
      {/* React writes it as text, so code in a message does nothing. */}
      <p className="text-ink max-w-[620px] text-base leading-[26px] break-words whitespace-pre-wrap">
        {m.text.join('\n\n')}
      </p>
      <div className={phone ? '' : 'w-[240px]'}>
        <SelectField
          label="Label"
          value={m.label}
          choices={labels.map((l) => [l, l] as const)}
          onChange={(label: string) => set(m.id, { label })}
        />
      </div>
      <TextField
        label="Private note"
        right="Only you see this"
        value={m.note}
        long
        height={70}
        onChange={(note) => set(m.id, { note })}
      />
    </>
  );
}
const reply = (m: Message) => {
  const subject = encodeURIComponent('Your message on my website');
  window.location.href = `mailto:${encodeURIComponent(m.email).replace('%40', '@')}?subject=${subject}&body=${encodeURIComponent(`Hello ${m.name},\n\n`)}`;
};

/* Clean up and download --------------------------------------------------- */

function CleanUp({ onClose }: { onClose: () => void }) {
  const { cleanUp } = useStore();
  const toast = useToast();
  const [on, setOn] = useState(Boolean(cleanUp));
  const [months, setMonths] = useState(String(cleanUp ?? 12));
  return (
    <Ask
      title="Clean up old messages"
      text="Old messages move to the trash first, and stay there for 30 days."
      yes="Save"
      onNo={onClose}
      onYes={async () => {
        onClose();
        try {
          const moved = await setCleanUp(on ? Number(months) : null);
          toast({
            text: moved ? `Saved. ${count(moved, 'old message')} moved to trash.` : 'Saved',
          });
        } catch {
          toast({ text: 'It wasn’t saved. Try again.' });
        }
      }}
    >
      <Toggle label="Delete old messages" on={on} onChange={setOn} />
      {on && (
        <SelectField
          label="Older than"
          value={months}
          choices={[
            ['3', '3 months'],
            ['6', '6 months'],
            ['12', '12 months'],
            ['24', '2 years'],
          ]}
          onChange={setMonths}
        />
      )}
      <span className="small">Saved messages are never deleted.</span>
    </Ask>
  );
}

/** One line of a table file. A spreadsheet must not read text that starts with = as a formula. */
const cell = (text: string) =>
  `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`;
export function tableOf(messages: Message[], notes: boolean): string {
  const head = [
    'When',
    'Name',
    'Email',
    'Label',
    'Other answers',
    'Message',
    'Replied',
    ...(notes ? ['Note'] : []),
  ];
  const lines = messages.map((m) => [
    timeText(m.when),
    m.name,
    m.email,
    m.label,
    m.about.map(([question, answer]) => `${question}: ${answer}`).join('\n'),
    m.text.join('\n'),
    m.replied ? 'Yes' : 'No',
    ...(notes ? [m.note] : []),
  ]);
  // The mark at the start tells Excel that names can have letters from every language.
  return `\uFEFF${[head, ...lines].map((l) => l.map(cell).join(',')).join('\r\n')}`;
}

function DownloadAll({ onClose }: { onClose: () => void }) {
  const { messages } = useStore();
  const [notes, setNotes] = useState(false);
  const [spam, setSpam] = useState(false);
  return (
    <Ask
      title="Download all messages"
      text="One file that opens in Excel or Google Sheets."
      yes="Download"
      width={480}
      onNo={onClose}
      onYes={() => {
        const chosen = messages.filter((m) => spam || m.place !== 'spam');
        const file = new Blob([tableOf(chosen, notes)], { type: 'text/csv' });
        const path = URL.createObjectURL(file);
        save({ name: 'messages.csv', path });
        setTimeout(() => URL.revokeObjectURL(path), 10_000);
        onClose();
      }}
    >
      <div>
        <Tick label="Include private notes" on={notes} onChange={setNotes} />
        <Tick label="Include spam" on={spam} onChange={setSpam} />
      </div>
    </Ask>
  );
}

/* The screen -------------------------------------------------------------- */

export function Messages() {
  const { messages } = useStore();
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const phone = usePhone();
  const go = useNavigate();
  const test = useTestMessage();
  const toast = useToast();
  const [show, setShow] = useTab<Show>('all', 'show');
  const [label, setLabel] = useState('any');
  const [text, setText] = useState('');
  const [doing, setDoing] = useState<'clean' | 'download' | 'filter' | null>(null);
  const sorted = [...messages].sort((a, b) => b.when.localeCompare(a.when));
  const alertless = sorted.find((m) => m.alert && m.place !== 'spam');
  const words = text.trim().toLowerCase();
  const shown = sorted.filter(
    (m) =>
      fits[show](m) &&
      (label === 'any' || m.label === label) &&
      [m.name, m.email, m.note, ...m.text, ...m.about.flat()]
        .join(' ')
        .toLowerCase()
        .includes(words),
  );
  const open =
    messages.find((m) => m.id === id) ?? (phone || show === 'spam' ? undefined : shown[0]);
  const where = show === 'all' ? '' : `?show=${show}`;
  const back = () => go(`/messages${where}`);
  const act = useMessage(open, back);

  const unread = open?.unread && open.id === id ? open.id : null;
  useEffect(() => {
    if (unread) set(unread, { unread: false });
  }, [unread]);

  const boxes = (
    <>
      {doing === 'clean' && <CleanUp onClose={() => setDoing(null)} />}
      {doing === 'download' && <DownloadAll onClose={() => setDoing(null)} />}
      {doing === 'filter' && (
        <Overlay
          as={phone ? 'sheet' : 'dialog'}
          name="Show only one label"
          width={420}
          onClose={() => setDoing(null)}
        >
          <OverlayTitle onClose={() => setDoing(null)}>Show only</OverlayTitle>
          <Radios
            label="Label"
            value={label}
            choices={[['any', 'Every label'], ...labels.map((l) => [l, l] as const)]}
            onChange={(v) => {
              setLabel(v);
              setDoing(null);
            }}
          />
        </Overlay>
      )}
    </>
  );

  if (phone && open && act) {
    return (
      <Screen
        title="Message"
        phone={{
          back,
          tab: false,
          actions: (
            <>
              <Button icon={Check} onClick={act.replied}>
                {open.replied ? 'Not replied' : 'Replied'}
              </Button>
              <Button look="main" icon={Reply} onClick={() => reply(open)}>
                Reply by email
              </Button>
            </>
          ),
        }}
      >
        <Body message={open} />
        <div className="grid grid-cols-2 gap-2.5">
          <Button icon={open.saved ? BookmarkCheck : Bookmark} onClick={act.save}>
            {open.saved ? 'Unsave' : 'Save'}
          </Button>
          <Button icon={open.place === 'archive' ? ArchiveRestore : Archive} onClick={act.archive}>
            {open.place === 'archive' ? 'To inbox' : 'Archive'}
          </Button>
          <Button icon={ShieldAlert} onClick={act.spam}>
            {open.place === 'spam' ? 'Not spam' : 'Spam'}
          </Button>
          <Button look="delete" icon={Trash2} onClick={act.remove}>
            Delete
          </Button>
        </div>
      </Screen>
    );
  }

  const number = (v: Show) => messages.filter(fits[v]).length;
  const chips: [Show, string][] = [
    ['all', `All ${number('all')}`],
    ['unread', `Unread ${number('unread')}`],
    ['saved', `Saved ${number('saved')}`],
    ['archive', 'Archive'],
    ['spam', `Spam ${number('spam')}`],
  ];
  const list = (
    <>
      {(alertless || params.get('state') === 'alert-failed') && (
        <Notice
          is="warning"
          action="Send the alert again"
          onAction={async () => {
            setParams({}, { replace: true });
            const done = await alertAgain().catch(() => false);
            toast({
              text: done
                ? 'The alert is on its way to your email.'
                : 'The alert didn’t go out. Your messages are safe here.',
            });
          }}
        >
          {alertless?.alert === 'not_set_up'
            ? 'Email alerts are not set up yet. Your messages are safe here.'
            : 'A new message arrived, but the email alert didn’t reach you. The message is safe here.'}
        </Notice>
      )}
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <TextField
            label="Find a message"
            hideLabel
            icon={Search}
            placeholder="Find a message"
            value={text}
            onChange={setText}
          />
        </div>
        <IconButton
          boxed
          icon={SlidersHorizontal}
          name={label === 'any' ? 'Filter by label' : `Only ${label}. Change the filter`}
          onClick={() => setDoing('filter')}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        {chips.map(([v, name]) => (
          <Chip
            key={v}
            on={v === show}
            onClick={() => (id ? go(`/messages${v === 'all' ? '' : `?show=${v}`}`) : setShow(v))}
          >
            {name}
          </Chip>
        ))}
        {label !== 'any' && (
          <Chip on onClick={() => setLabel('any')}>
            Only {label.toLowerCase()}
          </Chip>
        )}
      </div>
      {show === 'spam' && shown.length > 0 ? (
        <Spam messages={shown} />
      ) : (
        <div className="flex flex-col gap-2">
          {shown.map((m) => (
            <Row
              key={m.id}
              message={m}
              on={!phone && m.id === open?.id}
              onOpen={() => go(`/messages/${m.id}${where}`)}
            />
          ))}
        </div>
      )}
      {!shown.length && <p>No message fits. Try another filter or word.</p>}
    </>
  );
  const none = (
    <Empty
      icon={Inbox}
      title="No messages yet"
      text="When someone writes through your contact form, you’ll read it here."
    >
      <Button look="main" icon={Send} onClick={test}>
        Send a test message
      </Button>
    </Empty>
  );
  if (phone) {
    return (
      <Screen
        title="Messages"
        phone={{
          tab: 'Messages',
          right: (
            <More
              name="Messages"
              actions={[
                { icon: Clock, text: 'Clean up old messages', onClick: () => setDoing('clean') },
                { icon: Download, text: 'Download all', onClick: () => setDoing('download') },
                { icon: Send, text: 'Send a test message', onClick: test },
              ]}
            />
          ),
        }}
      >
        {messages.length ? list : none}
        {boxes}
      </Screen>
    );
  }
  return (
    <Screen
      title="Messages"
      intro="What people write through your contact form."
      flush={messages.length > 0}
      right={
        <>
          <Button look="quiet" icon={Clock} onClick={() => setDoing('clean')}>
            Clean up
          </Button>
          <Button icon={Download} disabled={!messages.length} onClick={() => setDoing('download')}>
            Download all
          </Button>
        </>
      }
    >
      {messages.length ? (
        <div className="editor">
          <div className="editor-list !w-[min(420px,36vw)]">{list}</div>
          <div className="editor-form !px-8">
            {open && act ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-2">
                    <Button look="main" icon={Reply} onClick={() => reply(open)}>
                      Reply by email
                    </Button>
                    <Button icon={Check} onClick={act.replied}>
                      {open.replied ? 'Not replied yet' : 'Mark as replied'}
                    </Button>
                  </div>
                  <div className="flex gap-1">
                    <IconButton
                      icon={open.saved ? BookmarkCheck : Bookmark}
                      name={open.saved ? 'Unsave' : 'Save'}
                      onClick={act.save}
                    />
                    <IconButton
                      icon={open.place === 'archive' ? ArchiveRestore : Archive}
                      name={open.place === 'archive' ? 'Move to inbox' : 'Archive'}
                      onClick={act.archive}
                    />
                    <IconButton
                      icon={open.place === 'spam' ? ShieldCheck : ShieldAlert}
                      name={open.place === 'spam' ? 'Not spam' : 'Move to spam'}
                      onClick={act.spam}
                    />
                    <IconButton icon={Trash2} name="Move to trash" onClick={act.remove} />
                  </div>
                </div>
                <Body key={open.id} message={open} />
              </>
            ) : (
              <p>Choose a message to read it.</p>
            )}
          </div>
        </div>
      ) : (
        none
      )}
      {boxes}
    </Screen>
  );
}
