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
import { Copy, Download, Eye, FileText, Pencil, Plus, Star, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { dayText, slugFrom } from '../store/names.ts';
import { actions as numbers } from '../store/numbers.ts';
import { change, getState, itemsOf, newId, today, useStore } from '../store/store.ts';
import type { Resume } from '../store/types.ts';
import { UploadButton } from '../ui/fields.tsx';
import { Screen } from '../ui/Layout.tsx';
import { UploadRow } from '../ui/Uploads.tsx';
import { readFiles } from '../ui/upload.ts';
import { save, sizeText } from './Media.tsx';

const setResumes = (resumes: Resume[]) => change({ resumes });
const setPref = (key: string, value: string | boolean) =>
  change({ prefs: { ...getState().prefs, [key]: value } });

/** Counts the pages, for most PDF files. */
const pagesOf = async (file: File) => {
  const found = (await file.text()).match(/\/Type\s*\/Page\b/g)?.length;
  return found ? (found === 1 ? '1 page' : `${found} pages`) : '';
};
/** "Hussain-Ashraf-Resume.pdf" is a better name to receive than "cv final 2.pdf". */
const goodName = 'Hussain-Ashraf-Resume.pdf';

function useUpload() {
  const toast = useToast();
  const [busy, setBusy] = useState<File | null>(null);
  const [wrong, setWrong] = useState('');
  const upload = async ([file]: File[], instead?: Resume) => {
    if (!file) return;
    if (file.type !== 'application/pdf') {
      const word = /\.docx?$/i.test(file.name) ? 'a Word file' : 'not a PDF';
      setWrong(
        `${file.name} is ${word}. Save it as a PDF first, so it looks the same on every computer.`,
      );
      return;
    }
    setWrong('');
    setBusy(file);
    const [{ made, problems }, pages] = await Promise.all([readFiles([file]), pagesOf(file)]);
    setBusy(null);
    const [media] = made;
    if (!media) return setWrong(problems[0] ?? 'The file didn’t open. Try again.');
    const before = getState().resumes;
    if (instead) {
      const next = { ...instead, file: media.id, added: today(), pages };
      setResumes(before.map((r) => (r.id === instead.id ? next : r)));
      toast({
        text: 'New resume is ready.',
        action: 'Undo',
        onAction: () => setResumes(before),
      });
      return;
    }
    const name = before.length ? file.name.replace(/\.pdf$/i, '') : 'Main';
    setResumes([...before, { id: newId(), name, file: media.id, added: today(), pages }]);
    toast({ text: before.length ? 'New version added' : 'Your resume is ready' });
  };
  return { upload, busy, wrong };
}

function Versions({ onAdd }: { onAdd: (files: File[]) => void }) {
  const { resumes, media, prefs } = useStore();
  const toast = useToast();
  const phone = usePhone();
  const [naming, setNaming] = useState('');
  const [main] = resumes;
  const others = resumes.slice(1);
  const linkOf = (r: Resume) => `yoursite.com/r/${slugFrom(r.name) || 'resume'}`;
  const makeMain = (r: Resume) => {
    setResumes([r, ...resumes.filter((x) => x.id !== r.id)]);
    toast({
      text: `“${r.name}” is the main download now`,
      action: 'Undo',
      onAction: () => setResumes(resumes),
    });
  };
  return (
    <Panel title="Versions">
      <div className="flex flex-col gap-2">
        {resumes.map((r) => {
          const file = media.find((m) => m.id === r.file);
          const isMain = r === main;
          return (
            <div key={r.id} className={`card flex-row items-center ${isMain ? 'card-on' : ''}`}>
              <Icon of={FileText} />
              <div className="min-w-0 flex-1">
                {naming === r.id ? (
                  <TextField
                    label="Name of this version"
                    hideLabel
                    autoFocus
                    value={r.name}
                    onChange={(name) =>
                      setResumes(resumes.map((x) => (x.id === r.id ? { ...x, name } : x)))
                    }
                    onEnter={() => setNaming('')}
                  />
                ) : (
                  <div className="font-medium">{r.name || 'Without a name'}</div>
                )}
                <div className="small">
                  {isMain ? 'Main download' : 'Private link only'}, added {dayText(r.added)}
                </div>
              </div>
              {!phone &&
                (isMain ? (
                  <Tag>Main</Tag>
                ) : (
                  <Button look="quiet" onClick={() => makeMain(r)}>
                    Make main
                  </Button>
                ))}
              <More
                name={r.name}
                actions={[
                  !isMain && { icon: Star, text: 'Make main', onClick: () => makeMain(r) },
                  { icon: Pencil, text: 'Rename', onClick: () => setNaming(r.id) },
                  file && { icon: Download, text: 'Download', onClick: () => save(file) },
                  {
                    icon: Trash2,
                    text: 'Remove this version',
                    red: true,
                    onClick: () => {
                      setResumes(resumes.filter((x) => x.id !== r.id));
                      toast({
                        text: `“${r.name}” removed. The file is still in Media.`,
                        icon: Trash2,
                        action: 'Undo',
                        onAction: () => setResumes(resumes),
                      });
                    },
                  },
                ]}
              />
            </div>
          );
        })}
      </div>
      <UploadButton icon={Plus} accept="application/pdf" onFiles={onAdd}>
        Add a version
      </UploadButton>
      {others.map((r) => {
        const off = prefs[`resume-off:${r.id}`] === true;
        return (
          <Group key={r.id} label={`Private link for “${r.name}”`}>
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <TextField label="Address" hideLabel value={linkOf(r)} fixed />
              </div>
              <Button
                icon={Copy}
                disabled={off}
                onClick={async () => {
                  await navigator.clipboard.writeText(`https://${linkOf(r)}`);
                  toast({ text: 'Copied. The link works when the website is live.' });
                }}
              >
                Copy
              </Button>
            </div>
            <Toggle
              label="Link works"
              hint="Only people with this link can open it. Turn it off at any time."
              on={!off}
              onChange={(on) => setPref(`resume-off:${r.id}`, !on)}
            />
          </Group>
        );
      })}
    </Panel>
  );
}

/** The same dates and titles in both places. You tick them, because a PDF can't be read reliably. */
function Compare() {
  const { draft, prefs } = useStore();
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
            on={prefs[`resume:${r.id}`] === true}
            onChange={(on) => setPref(`resume:${r.id}`, on)}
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
  const { resumes, media } = useStore();
  const { upload, busy, wrong } = useUpload();
  const phone = usePhone();
  const [reading, setReading] = useState(false);
  const [main] = resumes;
  const file = media.find((m) => m.id === main?.file);
  const old = main && Date.now() - Date.parse(main.added) > 182 * 86_400_000;
  const downloads = numbers.find(([name]) => name === 'Resume downloads')?.[1];
  const notes = (
    <>
      {busy && (
        <Panel>
          <UploadRow job={{ id: 0, file: busy, state: 'working' }} />
        </Panel>
      )}
      {wrong && <Notice is="wrong">{wrong}</Notice>}
    </>
  );
  if (!main) {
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
        <Compare />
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
          <Panel title="Main resume">
            <div className="flex items-start gap-6 max-sm:flex-col max-sm:gap-4">
              {file ? (
                <button
                  type="button"
                  aria-label="Open the resume"
                  className="h-[297px] w-[210px] flex-none overflow-hidden border border-[#cdd5c3] bg-white shadow-[0_6px_18px_rgb(23_37_29/0.1)]"
                  onClick={() => setReading(true)}
                >
                  <iframe
                    title="First page of the resume"
                    src={`${file.path}#toolbar=0&navpanes=0&view=Fit`}
                    tabIndex={-1}
                    className="pointer-events-none size-full border-0"
                  />
                </button>
              ) : (
                <Notice is="wrong">
                  The file is in the trash. Restore it, or upload it again.
                </Notice>
              )}
              <div className="flex w-full min-w-0 flex-1 flex-col gap-4">
                <TextField label="File name visitors get" value={goodName} fixed />
                <div>
                  <Line text="Added">
                    <span className="small">{dayText(main.added)}</span>
                  </Line>
                  <Line text="Downloads">
                    <span className="small">{downloads} this month (example)</span>
                  </Line>
                  <Line text="Size">
                    <span className="small">
                      {[file && sizeText(file.bytes), main.pages].filter(Boolean).join(', ')}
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
                  <Button icon={Eye} disabled={!file} onClick={() => setReading(true)}>
                    Preview
                  </Button>
                </div>
              </div>
            </div>
          </Panel>
          <Versions onAdd={(f) => upload(f)} />
        </div>
        <Compare />
      </div>
      {reading && file && (
        <Overlay name="Resume" width={860} onClose={() => setReading(false)}>
          <OverlayTitle onClose={() => setReading(false)}>Main resume</OverlayTitle>
          <iframe title="The resume" src={file.path} className="h-[70dvh] w-full border-0" />
          {phone && (
            <TextButton onClick={() => save({ name: goodName, path: file.path })}>
              Download it, if it does not show here
            </TextButton>
          )}
        </Overlay>
      )}
    </Screen>
  );
}
