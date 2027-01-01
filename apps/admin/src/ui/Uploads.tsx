import { Button, Icon, IconButton, Notice, Progress, Thumb } from '@portfolio/admin-ui';
import { CircleCheck, FileText, Image, X } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import type { Media } from '../store/types.ts';
import { smallOf } from './fields.tsx';
import { problemOf, uploadPicture } from './upload.ts';

export type Job = {
  id: number;
  file: File;
  state: 'waiting' | 'shrinking' | 'sending' | 'done' | 'failed';
  /** How much is sent, from 0 to 1. */
  part?: number;
  problem?: string;
  /** This file can't be used, so trying again makes no sense. */
  final?: boolean;
  media?: Media;
};

/* The list lives outside the screens, so you can leave the page while files are read. */
let jobs: Job[] = [];
let next = 0;
let busy = 0;
const listeners = new Set<() => void>();
const set = (now: Job[]) => {
  jobs = now;
  for (const l of listeners) l();
};
const change = (id: number, more: Partial<Job>) =>
  set(jobs.map((j) => (j.id === id ? { ...j, ...more } : j)));

async function work() {
  // Two at a time. More would fill the memory of a phone.
  if (busy >= 2) return;
  busy++;
  for (let job = waiting(); job; job = waiting()) {
    const { id, file } = job;
    change(id, { state: 'shrinking', part: 0 });
    const problem = problemOf(file);
    if (problem) {
      change(id, { state: 'failed', problem, final: true });
      continue;
    }
    try {
      const media = await uploadPicture(file, file.name, { onStep: (step) => change(id, step) });
      change(id, { state: 'done', media });
    } catch (error) {
      change(id, { state: 'failed', problem: (error as Error).message });
    }
  }
  busy--;
}
export const isBusy = (j: Job) => j.state === 'shrinking' || j.state === 'sending';
const waiting = () => jobs.find((j) => j.state === 'waiting');

export const uploads = {
  add(files: File[]) {
    const more = files.map((file): Job => ({ id: next++, file, state: 'waiting' }));
    set([...jobs, ...more]);
    work();
    work();
  },
  again(id: number) {
    change(id, { state: 'waiting' });
    work();
  },
  drop: (id: number) => set(jobs.filter((j) => j.id !== id)),
  clear: () => set(jobs.filter(isBusy)),
};
export const useUploads = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => jobs,
  );

const words = {
  waiting: 'Waiting',
  shrinking: 'Making it smaller',
  sending: 'Uploading',
  done: 'Done',
  failed: 'Failed',
};
const doneOf = ({ state, part = 0 }: Job) =>
  ({ waiting: 0, shrinking: 10, sending: 10 + part * 88, done: 100, failed: 100 })[state];

export function UploadRow({ job }: { job: Job }) {
  const { media, file, state } = job;
  const pdf = file.type === 'application/pdf';
  return (
    <div className="flex min-h-14 items-center gap-3 py-1">
      <Thumb
        src={media && media.type !== 'file' ? smallOf(media) : undefined}
        icon={pdf ? FileText : Image}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-medium break-all">{file.name}</span>
          <span className="small flex-none">{words[state]}</span>
        </div>
        {state === 'failed' ? (
          <span className="small text-[#8f2f1e]">{job.problem}</span>
        ) : (
          <Progress done={doneOf(job)} name={file.name} />
        )}
      </div>
      {state === 'done' && <Icon of={CircleCheck} size={22} />}
      {state === 'failed' && !job.final && (
        <Button onClick={() => uploads.again(job.id)}>Try again</Button>
      )}
      {(state === 'waiting' || state === 'failed') && (
        <IconButton icon={X} name={`Leave out ${file.name}`} onClick={() => uploads.drop(job.id)} />
      )}
    </div>
  );
}

export function UploadList({ jobs }: { jobs: Job[] }) {
  const ready = jobs.filter((j) => j.state === 'done').length;
  const failed = jobs.some((j) => j.state === 'failed');
  return (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <span className="flex-none font-medium" role="status">
          {ready} of {jobs.length} done
        </span>
        <span className="small">You can open other pages. Keep the admin open.</span>
      </div>
      <div>
        {jobs.map((j) => (
          <UploadRow key={j.id} job={j} />
        ))}
      </div>
      {failed && ready > 0 && (
        <span className="small">
          {ready === 1 ? 'The other file is safe.' : `The other ${ready} files are safe.`}
        </span>
      )}
    </>
  );
}

/** How a dropped connection will look, in All screens. */
export const failedUpload: Job[] = ['stage', 'crowd', 'team', 'camera', 'hall'].map((name, id) => ({
  id: -1 - id,
  file: new File([], `${name}.jpg`, { type: 'image/jpeg' }),
  ...(name === 'crowd'
    ? { state: 'failed', problem: 'The connection dropped.' }
    : { state: 'done' }),
}));

export const photoNotes = (
  <>
    <Notice>
      Location details are removed before a photo leaves your device. Its web address is long and
      random, but anyone who has the address can open it.
    </Notice>
    <Notice>Ask people before you publish photos of them.</Notice>
  </>
);
