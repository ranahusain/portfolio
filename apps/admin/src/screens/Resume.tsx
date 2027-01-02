import {
  Button,
  Empty,
  Group,
  Icon,
  Line,
  More,
  Notice,
  Overlay,
  OverlayTitle,
  Panel,
  Tag,
  TextButton,
  TextField,
  Tick,
  Toggle,
  usePhone,
  useToast,
} from '@portfolio/admin-ui';
import { rangeText } from '@portfolio/content';
import {
  Copy,
  Download,
  Eye,
  FileText,
  Pencil,
  Plus,
  RefreshCw,
  Star,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import { useState } from 'react';
import { count, dayText } from '../store/names.ts';
import { change, changeResumes, getState, itemsOf, useStore } from '../store/store.ts';
import type { Resume } from '../store/types.ts';
import { UploadButton } from '../ui/fields.tsx';
import { Screen } from '../ui/Layout.tsx';
import { UploadRow } from '../ui/Uploads.tsx';
import { pdfName, uploadResume, whyOf } from '../ui/upload.ts';
import { save, sizeText } from './Media.tsx';

const setPref = (key: string, value: string | boolean) =>
  change({ prefs: { ...getState().prefs, [key]: value } });
const fileOf = (r: Resume) => `/api/admin/resumes/${r.id}/file`;

type Undo = { path: string; body: object };
/** Changes a resume and says what happened. Visitors get it at once. */
function useChange() {
  const toast = useToast();
  const say = (text: string, online: boolean, undo?: Undo) =>
    toast({
      text: online ? text : `${text} The buttons on the website follow when you publish again.`,
      ...(undo && {
        action: 'Undo',
        onAction: () => run(undo.path, undo.body, 'Everything is as it was.'),
      }),
    });
  const run = async (path: string, body: object, text: string, undo?: Undo) => {
    try {
      say(text, await changeResumes(path, body), undo);
    } catch (error) {
      toast({ text: whyOf(error), icon: TriangleAlert });
    }
  };
  return { run, say };
}

function useUpload() {
  const { say } = useChange();
  const [busy, setBusy] = useState<{ file: File; part: number } | null>(null);
  const [wrong, setWrong] = useState('');
  const upload = async ([file]: File[], instead?: Resume) => {
    if (!file || busy) return;
    setWrong('');
    setBusy({ file, part: 0 });
    try {
      const sent = await uploadResume(file, (part) => setBusy({ file, part }));
      const { resumes } = getState();
      const first = !resumes.length;
      const main = resumes.find((r) => r.main);
      const before = new Set(resumes.map((r) => r.id));
      const online = await changeResumes('', {
        ...sent,
        name: instead?.name ?? (first ? 'Main' : file.name.replace(/\.pdf$/i, '').slice(0, 60)),
        fileName: instead?.fileName ?? main?.fileName ?? pdfName(file.name),
        instead: instead?.id ?? null,
      });
      const made = getState().resumes.find((r) => !before.has(r.id));
      const undo = instead && made && { path: `/${instead.id}/instead`, body: { old: made.id } };
      say(
        instead
          ? 'Visitors get the new resume now.'
          : first
            ? 'Your resume is online.'
            : 'New version added. Only people with its link can open it.',
        online,
        undo,
      );
    } catch (error) {
      setWrong(whyOf(error));
    }
    setBusy(null);
  };
  return { upload, busy, wrong };
}

function PrivateLink({ r }: { r: Resume }) {
  const { run } = useChange();
  const toast = useToast();
  const address = r.link && `${location.origin}/r/${r.link.code}`;
  const on = Boolean(r.link?.on);
  return (
    <Group label={`Private link for “${r.name}”`}>
      {address && (
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <TextField
              label="Address"
              hideLabel
              value={address.replace(/^https?:\/\//, '')}
              fixed
            />
          </div>
          <Button
            icon={Copy}
            disabled={!on}
            onClick={async () => {
              const done = await navigator.clipboard.writeText(address).then(
                () => true,
                () => false,
              );
              toast({ text: done ? 'Link copied' : 'This browser didn’t let us copy it.' });
            }}
          >
            Copy
          </Button>
        </div>
      )}
      <Toggle
        label="Link works"
        hint="Only people with this link can open it. Turn it off at any time."
        on={on}
        onChange={(next) =>
          run(`/${r.id}/link`, { on: next }, next ? 'The link works' : 'The link is off')
        }
      />
      {r.link && <span className="small">Opened {count(r.link.opened, 'time')}</span>}
    </Group>
  );
}

function Versions({ onAdd }: { onAdd: (files: File[]) => void }) {
  const { resumes } = useStore();
  const { run } = useChange();
  const phone = usePhone();
  const [naming, setNaming] = useState<{ id: string; name: string } | null>(null);
  const main = resumes.find((r) => r.main);
  const makeMain = (r: Resume) =>
    run(
      `/${r.id}`,
      { main: true },
      `“${r.name}” is the main download now.`,
      main ? { path: `/${main.id}`, body: { main: true } } : undefined,
    );
  const rename = (r: Resume) => {
    const name = naming?.name.trim();
    setNaming(null);
    if (name && name !== r.name) run(`/${r.id}`, { name }, 'Name changed');
  };
  return (
    <Panel title="Versions">
      <div className="flex flex-col gap-2">
        {resumes.map((r) => (
          <div key={r.id} className={`card flex-row items-center ${r.main ? 'card-on' : ''}`}>
            <Icon of={FileText} />
            <div className="min-w-0 flex-1">
              {naming?.id === r.id ? (
                <TextField
                  label="Name of this version"
                  hideLabel
                  autoFocus
                  limit={60}
                  value={naming.name}
                  onChange={(name) => setNaming({ id: r.id, name })}
                  onEnter={() => rename(r)}
                />
              ) : (
                <div className="font-medium break-words">{r.name}</div>
              )}
              <div className="small">
                {r.main ? 'Main download' : 'Private link only'}, added {dayText(r.added)}
              </div>
            </div>
            {naming?.id === r.id ? (
              <Button onClick={() => rename(r)}>Save</Button>
            ) : (
              !phone &&
              (r.main ? (
                <Tag>Main</Tag>
              ) : (
                <Button look="quiet" onClick={() => makeMain(r)}>
                  Make main
                </Button>
              ))
            )}
            <More
              name={r.name}
              actions={[
                !r.main && { icon: Star, text: 'Make main', onClick: () => makeMain(r) },
                {
                  icon: Pencil,
                  text: 'Rename',
                  onClick: () => setNaming({ id: r.id, name: r.name }),
                },
                {
                  icon: Download,
                  text: 'Download',
                  onClick: () => save({ name: r.fileName, path: fileOf(r) }),
                },
                !r.main && {
                  icon: RefreshCw,
                  text: 'New private link',
                  onClick: () =>
                    run(`/${r.id}/link`, { fresh: true }, 'New link made. The old one stopped.'),
                },
                {
                  icon: Trash2,
                  text: 'Move to trash',
                  red: true,
                  onClick: () =>
                    run(
                      `/${r.id}`,
                      { deleted: true },
                      r.main
                        ? `“${r.name}” is in the trash. The download buttons are hidden.`
                        : `“${r.name}” is in the trash. Its link stopped.`,
                      { path: `/${r.id}`, body: r.main ? { main: true } : { deleted: false } },
                    ),
                },
              ]}
            />
          </div>
        ))}
      </div>
      <UploadButton icon={Plus} accept="application/pdf" onFiles={onAdd}>
        Add a version
      </UploadButton>
      {resumes
        .filter((r) => !r.main)
        .map((r) => (
          <PrivateLink key={r.id} r={r} />
        ))}
    </Panel>
  );
}

/** The name is saved when you leave the field, in a form that every computer accepts. */
function FileName({ r }: { r: Resume }) {
  const { run } = useChange();
  const [name, setName] = useState(r.fileName);
  const done = () => {
    const next = pdfName(name);
    setName(next);
    if (next !== r.fileName) run(`/${r.id}`, { fileName: next }, `Visitors get ${next} now.`);
  };
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: it only notices that you left the field
    <div onBlur={done}>
      <TextField
        label="File name visitors get"
        value={name}
        limit={74}
        onChange={setName}
        onEnter={done}
      />
    </div>
  );
}

/** The same dates and titles in both places. You tick them, because a PDF can't be read reliably. */
function Compare({ main }: { main: Resume | undefined }) {
  const { draft, prefs } = useStore();
  // A new resume starts without ticks.
  const keyOf = (id: string) => `resume:${main?.id ?? ''}:${id}`;
  const roles = itemsOf(draft, 'role').filter((r) => !r.hidden);
  return (
    <Panel
      title="Compare with the website"
      intro="Tick each line when your resume says the same thing."
    >
      <div>
        {roles.map((r) => (
          <Tick
            key={r.id}
            label={`${r.data.title}, ${r.data.organisation}`}
            hint={rangeText(r.data.start, r.data.end) || 'No dates on the website yet'}
            on={prefs[keyOf(r.id)] === true}
            onChange={(on) => setPref(keyOf(r.id), on)}
          />
        ))}
      </div>
      <Notice is="warning">
        Use the same job titles and dates on LinkedIn, on your resume and here. Recruiters compare
        them.
      </Notice>
    </Panel>
  );
}

export function ResumeScreen() {
  const { resumes, resumeMonth } = useStore();
  const { upload, busy, wrong } = useUpload();
  const phone = usePhone();
  const [reading, setReading] = useState(false);
  const main = resumes.find((r) => r.main);
  const old = main && Date.now() - Date.parse(main.added) > 182 * 86_400_000;
  const notes = (
    <>
      {busy && (
        <Panel>
          <UploadRow job={{ id: 0, file: busy.file, state: 'sending', part: busy.part }} />
        </Panel>
      )}
      {wrong && <Notice is="wrong">{wrong}</Notice>}
    </>
  );
  if (!resumes.length) {
    return (
      <Screen title="Resume" phone={{ back: '/more', tab: 'More' }}>
        {notes}
        <Empty
          icon={FileText}
          title="Add your resume"
          text="Until then, every “Download resume” button is hidden, so nobody meets a broken link."
        >
          <UploadButton look="main" accept="application/pdf" onFiles={(f) => upload(f)}>
            Upload a PDF
          </UploadButton>
        </Empty>
        <Compare main={main} />
      </Screen>
    );
  }
  return (
    <Screen
      title="Resume"
      intro="Every download button on the site uses the main version."
      phone={{ back: '/more', tab: 'More' }}
    >
      {notes}
      {old && (
        <Notice is="warning">
          This resume is from {dayText(main.added)}. Check that your newest roles are in it.
        </Notice>
      )}
      <div className="grid items-start gap-5 lg:grid-cols-[1.25fr_1fr]">
        <div className="flex min-w-0 flex-col gap-5">
          {main ? (
            <Panel title="Main resume">
              <div className="flex items-start gap-6 max-sm:flex-col max-sm:gap-4">
                <button
                  type="button"
                  aria-label="Open the resume"
                  className="h-[297px] w-[210px] flex-none overflow-hidden border border-[#cdd5c3] bg-white shadow-[0_6px_18px_rgb(23_37_29/0.1)]"
                  onClick={() => setReading(true)}
                >
                  <iframe
                    title="First page of the resume"
                    src={`${fileOf(main)}#toolbar=0&navpanes=0&scrollbar=0&view=FitH`}
                    tabIndex={-1}
                    className="pointer-events-none size-full border-0"
                  />
                </button>
                <div className="flex w-full min-w-0 flex-1 flex-col gap-4">
                  <FileName key={`${main.id} ${main.fileName}`} r={main} />
                  <div>
                    <Line text="Added">
                      <span className="small">{dayText(main.added)}</span>
                    </Line>
                    <Line text="Downloads">
                      <span className="small">{resumeMonth} this month</span>
                    </Line>
                    <Line text="Size">
                      <span className="small">
                        {[sizeText(main.bytes), main.pages && count(main.pages, 'page')]
                          .filter(Boolean)
                          .join(', ')}
                      </span>
                    </Line>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <UploadButton
                      look="main"
                      accept="application/pdf"
                      onFiles={(f) => upload(f, main)}
                    >
                      Replace
                    </UploadButton>
                    <Button icon={Eye} onClick={() => setReading(true)}>
                      Preview
                    </Button>
                  </div>
                </div>
              </div>
            </Panel>
          ) : (
            <Notice is="warning">
              No version is the main one, so every download button is hidden. Choose “Make main” for
              one of them.
            </Notice>
          )}
          <Versions onAdd={(f) => upload(f)} />
        </div>
        <Compare main={main} />
      </div>
      {reading && main && (
        <Overlay name="Resume" width={860} onClose={() => setReading(false)}>
          <OverlayTitle onClose={() => setReading(false)}>Main resume</OverlayTitle>
          <iframe title="The resume" src={fileOf(main)} className="h-[70dvh] w-full border-0" />
          {phone && (
            <TextButton onClick={() => save({ name: main.fileName, path: fileOf(main) })}>
              Download it, if it does not show here
            </TextButton>
          )}
        </Overlay>
      )}
    </Screen>
  );
}
