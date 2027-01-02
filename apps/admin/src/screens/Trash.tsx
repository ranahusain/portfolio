import {
  Button,
  Chip,
  Empty,
  Icon,
  IconButton,
  Line,
  More,
  Notice,
  Overlay,
  Panel,
  Progress,
  Segments,
  Tabs,
  Thumb,
  Tick,
  usePhone,
  useToast,
} from '@portfolio/admin-ui';
import type { Kind } from '@portfolio/content';
import {
  Archive,
  CircleCheck,
  Download,
  FileText,
  Image,
  LoaderCircle,
  Mail,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { makeFile, readFile } from '../store/backupFile.ts';
import { agoText, count, dayText, pathOf, placeOf, timeText } from '../store/names.ts';
import {
  backupNow,
  change,
  getState,
  type Inside,
  itemsOf,
  lostPictures,
  makeBackup,
  openBackup,
  putBack,
  restore,
  stillNeeded,
  today,
  useStore,
} from '../store/store.ts';
import type { Backup, Item, Trashed } from '../store/types.ts';
import { UploadButton, useSure } from '../ui/fields.tsx';
import { Screen } from '../ui/Layout.tsx';
import { putFiles } from '../ui/putFiles.ts';
import { useTab } from '../ui/useTab.ts';
import { save, sizeText } from './Media.tsx';

const daysLeft = (when: string) =>
  Math.max(0, 30 - Math.floor((Date.now() - Date.parse(when)) / 86_400_000));
const deletedText = (when: string) => {
  const today = new Date().toDateString() === new Date(when).toDateString();
  const ago = agoText(when);
  return today ? 'today' : ago === 'Yesterday' ? 'yesterday' : ago;
};
const iconOf = (t: Trashed) =>
  t.message
    ? Mail
    : t.resume
      ? FileText
      : t.media
        ? Image
        : placeOf(t.items?.[0]?.kind ?? 'page').icon;

const shows = {
  all: () => true,
  projects: (t: Trashed) => ['project', 'case-study'].includes(t.items?.[0]?.kind ?? ''),
  roles: (t: Trashed) => t.items?.[0]?.kind === 'role',
  photos: (t: Trashed) => Boolean(t.media) || ['photo', 'album'].includes(t.items?.[0]?.kind ?? ''),
  messages: (t: Trashed) => Boolean(t.message),
};
type Show = keyof typeof shows;

function InTrash() {
  const store = useStore();
  const { trash, media } = store;
  const phone = usePhone();
  const go = useNavigate();
  const toast = useToast();
  const [sure, ask] = useSure();
  const [show, setShow] = useTab<Show>('all', 'show');
  const list = trash.filter(shows[show]);
  const forget = (ids: string[]) =>
    change({ trash: getState().trash.filter((t) => !ids.includes(t.id)) });
  const back = (t: Trashed) => {
    restore(t.id);
    const [first] = t.items ?? [];
    const place = t.message
      ? 'Messages'
      : t.media
        ? 'Media'
        : t.resume
          ? 'Resume, with its private link'
          : first
            ? placeOf(first.kind).name
            : '';
    toast({
      text: `“${t.name}” is back in ${place}${first ? ', as a draft' : ''}.`,
      icon: Undo2,
      action: 'Open it',
      onAction: () =>
        go(
          t.message
            ? `/messages/${t.message.id}`
            : t.media
              ? `/media?file=${t.media.id}`
              : t.resume
                ? '/resume'
                : first
                  ? pathOf(first)
                  : '/',
        ),
    });
  };
  const askFor = (t: Trashed) => {
    const needed = stillNeeded(t, getState());
    if (needed === 'online') {
      return ask({
        title: `“${t.name}” is still on your website`,
        text: 'Visitors see it until you publish. After that, you can delete it forever here.',
        yes: 'Review and publish',
        act: () => go('/publish'),
      });
    }
    ask({
      title: `Delete “${t.name}” forever?`,
      text: t.media
        ? `It can’t be brought back, and backups don’t include the picture itself.${needed ? ' Something else still uses it, and would lose its picture.' : ''}`
        : t.resume
          ? 'It can’t be brought back. Backups don’t include the file.'
          : 'It can’t be brought back from the trash. It stays in backups made before it was deleted, for up to 30 days.',
      yes: 'Delete forever',
      act: () => forget([t.id]),
    });
  };
  const thumb = (t: Trashed) => {
    const photo = (t.items?.[0] as Item<'photo'> | undefined)?.data.file?.media;
    const file = t.media ?? (photo ? media.find((m) => m.id === photo) : undefined);
    return <Thumb src={file?.sizes[0]?.path ?? file?.path} icon={iconOf(t)} />;
  };
  if (!trash.length) {
    return (
      <Empty
        icon={Trash2}
        title="The trash is empty"
        text="When you delete something, it waits here for 30 days."
      />
    );
  }
  const empty = (
    <Button
      look="delete"
      icon={Trash2}
      wide={phone}
      onClick={() => {
        const online = trash.filter((t) => stillNeeded(t, store) === 'online');
        const gone = trash.filter((t) => !online.includes(t)).map((t) => t.id);
        const stay = online.length
          ? `${count(online.length, 'thing stays', 'things stay')}, because visitors still see ${online.length === 1 ? 'it' : 'them'} until you publish.`
          : '';
        if (!gone.length) {
          return ask({
            title: 'Nothing can be deleted yet',
            text: stay,
            yes: 'Review and publish',
            act: () => go('/publish'),
          });
        }
        ask({
          title: 'Empty the trash?',
          text: `${count(gone.length, 'thing is', 'things are')} deleted forever. ${stay}`,
          yes: 'Empty the trash',
          act: () => forget(gone),
        });
      }}
    >
      Empty the trash
    </Button>
  );
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['all', 'Everything'],
              ['projects', 'Projects'],
              ['roles', 'Roles'],
              ['photos', 'Photos'],
              ['messages', 'Messages'],
            ] as const
          ).map(([v, name]) => (
            <Chip key={v} on={v === show} onClick={() => setShow(v)}>
              {name}
            </Chip>
          ))}
        </div>
        {!phone && empty}
      </div>
      {!list.length && <p>Nothing of this kind is in the trash.</p>}
      {phone
        ? list.map((t) => (
            <div key={t.id} className="panel !gap-2.5 !p-3.5">
              <div className="flex items-center gap-3">
                {thumb(t)}
                <div className="min-w-0 flex-1">
                  <div className="font-medium break-words">{t.name}</div>
                  <div className="small">
                    {t.what}, deleted {deletedText(t.when)}
                  </div>
                  <div className={`small ${daysLeft(t.when) <= 3 ? '!text-[#8f2f1e]' : ''}`}>
                    {count(daysLeft(t.when), 'day')} left
                  </div>
                </div>
              </div>
              <div className="flex gap-2">
                <Button icon={Undo2} onClick={() => back(t)}>
                  Restore
                </Button>
                <Button look="quiet" onClick={() => askFor(t)}>
                  Delete forever
                </Button>
              </div>
            </div>
          ))
        : list.length > 0 && (
            <div className="panel !gap-0 !px-5 !py-1.5">
              {list.map((t) => (
                <div key={t.id} className="line">
                  {thumb(t)}
                  <div className="min-w-0 flex-1">
                    <div className="font-medium break-words">{t.name}</div>
                    <div className="small">{t.what}</div>
                  </div>
                  <span className="small w-[150px]">Deleted {deletedText(t.when)}</span>
                  <span
                    className={`small w-[90px] ${daysLeft(t.when) <= 3 ? '!text-[#8f2f1e]' : ''}`}
                  >
                    {count(daysLeft(t.when), 'day')} left
                  </span>
                  <Button onClick={() => back(t)}>Restore</Button>
                  <Button look="quiet" onClick={() => askFor(t)}>
                    Delete forever
                  </Button>
                </div>
              ))}
            </div>
          )}
      {phone && empty}
      {sure}
    </>
  );
}

/* Backups ------------------------------------------------------------------ */

type Ready = Inside & { name: string };
const kinds: [Kind, string][] = [
  ['project', 'Projects'],
  ['role', 'Roles'],
  ['milestone', 'Milestones'],
  ['photo', 'Photos'],
];
const themeOf = (items: Item[]) =>
  JSON.stringify(itemsOf(items, 'theme').find((t) => t.data.inUse));

function RestoreDialog({ from, onClose }: { from: Ready; onClose: () => void }) {
  const { draft } = useStore();
  const toast = useToast();
  const go = useNavigate();
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState('');
  const title = `Restore the backup from ${from.name}?`;
  const lost = lostPictures(from.items, from.media);
  return (
    <Overlay name={title} width={540} onClose={onClose}>
      <h2 className="dialog-title">{title}</h2>
      <p>
        This is what will change in your draft. We save a backup of today’s draft first. What the
        backup doesn’t have goes to the trash. Visitors see nothing new until you publish.
      </p>
      <div>
        {kinds.map(([kind, name]) => (
          <Line key={kind} text={name}>
            <span className="small">
              {itemsOf(draft, kind).length} now, {itemsOf(from.items, kind).length} after
            </span>
          </Line>
        ))}
        <Line text="Theme">
          <span className="small">
            {themeOf(draft) === themeOf(from.items) ? 'Stays the same' : 'Changes'}
          </span>
        </Line>
      </div>
      {lost > 0 && (
        <Notice is="warning">
          {`${count(lost, 'picture was', 'pictures were')} deleted forever after this backup, and won’t come back.`}
        </Notice>
      )}
      {step && (
        <div className="small" role="status">
          {step}. Keep this page open.
        </div>
      )}
      <div className="flex justify-end gap-3">
        <Button look="quiet" onClick={onClose}>
          Cancel
        </Button>
        <Button
          look="main"
          busy={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await putFiles(from, (done, all) =>
                setStep(`Putting back file ${done + 1} of ${all}`),
              );
            } catch (error) {
              setBusy(false);
              setStep('');
              toast({
                text: `Not all files came back, so your draft was not changed. ${(error as Error).message}`,
              });
              return;
            }
            setStep('');
            try {
              await putBack(from);
            } catch {
              setBusy(false);
              toast({ text: 'Today’s draft could not be backed up, so nothing was changed.' });
              return;
            }
            onClose();
            toast({
              text: 'The backup is in your draft',
              action: 'Review changes',
              onAction: () => go('/publish'),
            });
          }}
        >
          Back up and restore
        </Button>
      </div>
    </Overlay>
  );
}

const reasons = {
  daily: 'Daily backup',
  'by-hand': 'Made by you',
  'before-restore': 'Before a big change',
};
const nameFile = (when: string) => `portfolio-backup-${when.slice(0, 10)}.zip`;
const send = (blob: Blob, name: string) => {
  const path = URL.createObjectURL(blob);
  save({ name, path });
  setTimeout(() => URL.revokeObjectURL(path), 20_000);
};

function Backups() {
  const store = useStore();
  const { failed, good } = backupNow(store);
  const backups = store.backups.filter((b) => b.state === 'done');
  const phone = usePhone();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [ready, setReady] = useState<Ready | null>(null);
  const [parts, setParts] = useState({ text: true, pictures: true, messages: false });
  const [busy, setBusy] = useState(false);
  const [making, setMaking] = useState(false);
  const [step, setStep] = useState('');
  const [wrong, setWrong] = useState<'file' | 'download' | 'open' | null>(null);
  const [all, setAll] = useState(false);
  const state = params.get('state');
  const download = async (what: typeof parts, b?: Backup) => {
    setBusy(true);
    setWrong(null);
    try {
      const now = getState();
      const when = b?.when ?? today();
      const then = b && (await openBackup(b.id));
      const from = then ? { ...now, draft: then.items, notes: then.notes } : now;
      const file = await makeFile(from, what, (done, all) => setStep(`${done} of ${all} files`));
      send(file, nameFile(when));
    } catch {
      setWrong('download');
    }
    setStep('');
    setBusy(false);
  };
  const choose = async ([file]: File[]) => {
    if (!file) return;
    const read = await readFile(file);
    setWrong(read ? null : 'file');
    if (read) setReady({ ...read, name: dayText(read.made) });
  };
  const back = async (b: Backup) => {
    setWrong(null);
    try {
      setReady({ ...(await openBackup(b.id)), name: timeText(b.when) });
    } catch {
      setWrong('open');
    }
  };
  const make = async () => {
    setMaking(true);
    try {
      await makeBackup();
      setParams({ tab: 'backups' }, { replace: true });
      toast({ text: 'Backup made', icon: Archive });
    } catch {
      toast({ text: 'The backup wasn’t made. Check your internet and try again.' });
    }
    setMaking(false);
  };
  return (
    <>
      {(state === 'failed' || failed) && (
        <Notice is="wrong" action="Try again" onAction={make}>
          {`The last backup didn’t finish.${good ? ` Your last good one is from ${timeText(good.when)}.` : ''}`}
        </Notice>
      )}
      {wrong === 'open' && (
        <Notice is="wrong">
          This backup couldn’t be opened. Check your internet and try again.
        </Notice>
      )}
      {state === 'restoring' && (
        <Panel>
          <div className="flex items-center gap-3" role="status">
            <LoaderCircle className="animate-spin text-forest" aria-hidden="true" />
            <div className="flex-1">
              <div className="font-medium">Restoring a backup</div>
              <div className="small">2 of 4: putting pictures back</div>
            </div>
          </div>
          <Progress name="Restoring" done={48} />
          <span className="small">Visitors still see the old site until this is done.</span>
        </Panel>
      )}
      <div className="grid items-start gap-5 lg:grid-cols-[1.3fr_1fr]">
        <Panel
          title="Backups"
          intro="Made every night and kept for 30 days, with all text, settings and messages. Pictures stay in your storage."
        >
          <div>
            {(all ? backups : backups.slice(0, 5)).map((b) => (
              <div key={b.id} className="line">
                <span className="text-[#25502f]">
                  <Icon of={CircleCheck} size={18} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{timeText(b.when)}</div>
                  <div className="small">
                    {reasons[b.reason]}, {sizeText(b.bytes ?? 0)}
                  </div>
                </div>
                {phone ? (
                  <More
                    name={`Backup from ${timeText(b.when)}`}
                    actions={[
                      { icon: Undo2, text: 'Restore', onClick: () => back(b) },
                      {
                        icon: Download,
                        text: 'Download',
                        onClick: () => download({ text: true, pictures: true, messages: false }, b),
                      },
                    ]}
                  />
                ) : (
                  <>
                    <Button look="quiet" onClick={() => back(b)}>
                      Restore
                    </Button>
                    <IconButton
                      icon={Download}
                      name={`Download the backup from ${timeText(b.when)}`}
                      onClick={() => download({ text: true, pictures: true, messages: false }, b)}
                    />
                  </>
                )}
              </div>
            ))}
          </div>
          {!all && backups.length > 5 && (
            <Button look="quiet" className="self-start" onClick={() => setAll(true)}>
              Show all {backups.length}
            </Button>
          )}
          <Button look="main" icon={Archive} className="self-start" busy={making} onClick={make}>
            Make a backup now
          </Button>
          {!backups.length && (
            <span className="small">There is no backup yet. The first one is made tonight.</span>
          )}
        </Panel>
        <div className="flex flex-col gap-5">
          <Panel
            title="Take everything with you"
            intro="One .zip file with all your text, pictures, resumes and settings. Pictures have the size your website uses."
          >
            <div>
              <Tick
                label="Text and settings"
                on={parts.text}
                onChange={(text) => setParts({ ...parts, text })}
              />
              <Tick
                label="Pictures and files"
                on={parts.pictures}
                onChange={(pictures) => setParts({ ...parts, pictures })}
              />
              <Tick
                label="Messages"
                hint="These contain other people’s details"
                on={parts.messages}
                onChange={(messages) => setParts({ ...parts, messages })}
              />
            </div>
            <Button
              className="self-start"
              icon={Download}
              busy={busy}
              disabled={!parts.text && !parts.pictures && !parts.messages}
              onClick={() => download(parts)}
            >
              Download everything
            </Button>
            {step && (
              <span className="small" role="status">
                {step}
              </span>
            )}
            {wrong === 'download' && (
              <Notice is="wrong">
                The file wasn’t made, because something didn’t load. Check your internet and try
                again.
              </Notice>
            )}
          </Panel>
          <Panel title="Restore from a file" intro="Use a file you downloaded here earlier.">
            {(wrong === 'file' || state === 'wrong-file') && (
              <Notice is="wrong">
                This file isn’t a backup from this site. Choose the .zip file you got from “Download
                everything”.
              </Notice>
            )}
            <div>
              <UploadButton icon={Upload} accept=".zip,application/zip" onFiles={choose}>
                {wrong === 'file' ? 'Choose another file' : 'Choose a file'}
              </UploadButton>
            </div>
          </Panel>
        </div>
      </div>
      {ready && <RestoreDialog from={ready} onClose={() => setReady(null)} />}
    </>
  );
}

export function Trash() {
  const { trash } = useStore();
  const phone = usePhone();
  const [tab, setTab] = useTab<'trash' | 'backups'>('trash');
  const tabs = [
    ['trash', trash.length ? `Trash, ${trash.length}` : 'Trash'],
    ['backups', 'Backups'],
  ] as const;
  const title = 'Trash and backup';
  return (
    <Screen
      title={title}
      intro={tab === 'trash' ? 'Deleted things stay here for 30 days.' : undefined}
      phone={{ back: '/more', tab: 'More' }}
    >
      {phone ? (
        <Segments name={title} wide value={tab} options={tabs} onChange={setTab} />
      ) : (
        <Tabs name={title} value={tab} tabs={tabs} onChange={setTab} />
      )}
      {tab === 'trash' ? (
        <>
          {phone && <span className="small">Deleted things stay here for 30 days.</span>}
          <InTrash />
        </>
      ) : (
        <Backups />
      )}
    </Screen>
  );
}
