import { ask, nameOf } from '../store/api.ts';
import { addFile } from '../store/store.ts';
import type { ServerFile } from '../store/sync.ts';
import type { Media } from '../store/types.ts';
import { hasHidden } from './hidden.ts';

const pictures = ['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml'];
const largest = 50 * 1024 * 1024;
const widths = [360, 640, 960, 1440, 1920];
/** The longest side of the private copy. Phones can't draw much more than this. */
const copySide = 4000;

type Source = { image: CanvasImageSource; width: number; height: number; close: () => void };
async function open(file: Blob): Promise<Source> {
  if (file.type !== 'image/svg+xml') {
    const image = await createImageBitmap(file);
    return { image, width: image.width, height: image.height, close: () => image.close() };
  }
  // A drawing has no size of its own in pixels, and could hold a script. It becomes a picture.
  const image = new Image();
  const address = URL.createObjectURL(file);
  image.src = address;
  await image.decode();
  const by = 1920 / (image.naturalWidth || 1920);
  return {
    image,
    width: 1920,
    height: Math.max(1, Math.round((image.naturalHeight || 1080) * by)),
    close: () => URL.revokeObjectURL(address),
  };
}

const typeOf = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png' } as const;
/** Draws the picture again, and so leaves out everything else in the file, such as the place. */
async function draw(from: Source, width: number, mime: string, quality: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = Math.max(1, Math.round((from.height * width) / from.width));
  const pen = canvas.getContext('2d');
  if (!pen) throw new Error('no_canvas');
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(from.image, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, mime, quality));
  const { height } = canvas;
  // Gives the memory back at once. Phones need that with 20 photos.
  canvas.width = 0;
  if (!blob) throw new Error('no_picture');
  return { blob, width, height };
}

/** The smaller sizes for the website, and one large private copy. */
export async function makeSizes(file: Blob) {
  const from = await open(file);
  try {
    const top = Math.min(1920, from.width);
    let mime = 'image/webp';
    let last = await draw(from, top, mime, 0.84);
    // Safari can't make WebP and gives a PNG, which is very large for a photo.
    if (last.blob.type !== mime) {
      mime = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
      last = await draw(from, top, mime, 0.84);
    }
    const sizes = [];
    for (const w of widths.filter((w) => w < top)) sizes.push(await draw(from, w, mime, 0.84));
    sizes.push(last);
    const by = Math.min(1, copySide / Math.max(from.width, from.height));
    const copy = await draw(from, Math.max(1, Math.round(from.width * by)), mime, 0.92);
    return { type: typeOf[mime as keyof typeof typeOf], sizes, copy: copy.blob };
  } finally {
    from.close();
  }
}

/** Sends one file to the storage. Only this way of sending tells how far it is. */
const send = (link: string, body: Blob, onSent: (bytes: number) => void) =>
  new Promise<void>((done, fail) => {
    const call = new XMLHttpRequest();
    call.open('PUT', link);
    call.setRequestHeader('Content-Type', body.type);
    call.timeout = 300_000;
    call.upload.onprogress = (e) => onSent(e.loaded);
    call.onload = () =>
      call.status < 300 ? done() : fail(new Error(call.status === 503 ? 'slow_down' : 'refused'));
    call.onerror = () => fail(new Error('offline'));
    call.ontimeout = () => fail(new Error('offline'));
    call.send(body);
  });
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

async function sendAll(links: string[], bodies: Blob[], onPart: (part: number) => void) {
  const sent = bodies.map(() => 0);
  const total = bodies.reduce((sum, b) => sum + b.size, 0);
  await Promise.all(
    bodies.map(async (body, i) => {
      for (let tries = 1; ; tries++) {
        try {
          await send(links[i] ?? '', body, (bytes) => {
            sent[i] = Math.min(bytes, body.size);
            onPart(sent.reduce((a, b) => a + b, 0) / total);
          });
          return;
        } catch (error) {
          if (tries === 3) throw error;
          await wait(1000 * tries);
        }
      }
    }),
  );
}

/** Asks again when no answer came, because some connections drop a call now and then. */
async function askAgain<T>(path: string, body: object): Promise<T> {
  for (let tries = 1; ; tries++) {
    try {
      return await ask<T>(path, body);
    } catch (error) {
      if (nameOf(error) !== 'offline' || tries === 5) throw error;
      await wait(1000 * 2 ** (tries - 1));
    }
  }
}

/** Files that are in the storage already, and only miss the last call. */
const arrived = new WeakMap<Blob, string>();

const reasons: Record<string, string> = {
  offline: 'The connection dropped.',
  full: 'Storage is full. Delete files you don’t use for good, then try again.',
  signed_out: 'You are signed out. Sign in, then try again.',
  no_answer: 'The file is sent, but the website did not answer. Try again to finish.',
  not_arrived: 'The file didn’t arrive completely.',
  bad_name: 'This name can’t be used. Use letters, numbers and dashes.',
  bad_file: 'The picture is too large, even after making it smaller.',
};

export type Step = { state: 'shrinking' | 'sending'; part: number };
/** Puts one picture in Media. It gives back the file, or throws a sentence for you. */
export async function uploadPicture(
  file: Blob,
  name: string,
  {
    id: old,
    description = '',
    onStep,
  }: { id?: string; description?: string; onStep?: (step: Step) => void } = {},
): Promise<Media> {
  const finish = async (id: string) => {
    onStep?.({ state: 'sending', part: 1 });
    const done = addFile(await askAgain<ServerFile>(`/upload/${id}/done`, {}));
    arrived.delete(file);
    return done;
  };
  const before = arrived.get(file);
  if (before) {
    try {
      return await finish(before);
    } catch (error) {
      if (nameOf(error) === 'offline') throw new Error(reasons.no_answer);
      // The server doesn't know it any more. Then it starts from the beginning.
      arrived.delete(file);
    }
  }
  onStep?.({ state: 'shrinking', part: 0 });
  const made = await makeSizes(file).catch(() => {
    throw new Error('It didn’t open. Check the file and try again.');
  });
  const { sizes, copy, type } = made;
  const last = sizes.at(-1);
  const bodies = [...sizes.map((s) => s.blob), copy];
  // Drawing it again already removed the place. This looks again, before anything is sent.
  if ((await Promise.all(bodies.map(hasHidden))).includes(true)) {
    throw new Error('Its location details could not be removed, so it was not uploaded.');
  }
  try {
    onStep?.({ state: 'sending', part: 0 });
    const { id, links } = await askAgain<{ id: string; links: string[] }>('/upload', {
      ...(old && { id: old }),
      name,
      description,
      type,
      width: last?.width,
      height: last?.height,
      sizes: sizes.map((s) => ({ width: s.width, bytes: s.blob.size })),
      original: { type, bytes: copy.size },
    });
    await sendAll(links, bodies, (part) => onStep?.({ state: 'sending', part }));
    arrived.set(file, id);
    return await finish(id);
  } catch (error) {
    const lost = error instanceof Error && error.message === 'offline';
    const why = lost ? (arrived.has(file) ? 'no_answer' : 'offline') : nameOf(error);
    throw new Error(reasons[why] ?? 'The upload didn’t work. Try again.');
  }
}

/** Why this file can't be used, or nothing. */
function problemWith(file: File, types: string[], words: string) {
  if (/\.hei[cf]$/i.test(file.name)) {
    return `${file.name} is an iPhone HEIC photo. Choose it on the iPhone itself, or save it as JPG first.`;
  }
  if (!types.includes(file.type)) return `${file.name} can’t be used here. Choose a ${words} file.`;
  if (file.size > largest) {
    return `${file.name} is ${Math.round(file.size / 1024 / 1024)} MB. The limit is 50 MB.`;
  }
  return '';
}

export const problemOf = (file: File) => problemWith(file, pictures, 'JPG, PNG, WebP or SVG');

/** Uploads pictures, one after another. */
export async function readFiles(files: File[], onStep?: (step: Step) => void) {
  const made: Media[] = [];
  const problems: string[] = [];
  for (const file of files) {
    const problem = problemOf(file);
    if (problem) {
      problems.push(problem);
      continue;
    }
    try {
      made.push(await uploadPicture(file, file.name, onStep && { onStep }));
    } catch (error) {
      problems.push(`${file.name}: ${(error as Error).message}`);
    }
  }
  return { made, problems };
}

/** Counts the pages, for most PDF files. */
function pagesOf(text: string) {
  const found = text.match(/\/Type\s*\/Page\b/g)?.length;
  return found && found < 1000 ? found : null;
}
/** A name that works on every computer: letters, numbers and dashes. */
export const pdfName = (name: string) => {
  const words = name
    .normalize('NFKD')
    .replace(/\.pdf$/i, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 70);
  return `${words || 'Resume'}.pdf`;
};

/** Sends a PDF to the private storage. What it gives back can be added as a resume. */
export async function uploadResume(file: File, onPart: (part: number) => void) {
  if (file.type !== 'application/pdf') {
    const word = /\.docx?$/i.test(file.name) ? 'a Word file' : 'not a PDF';
    throw new Error(
      `${file.name} is ${word}. Save it as a PDF first, so it looks the same on every computer.`,
    );
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error(`${file.name} is larger than 10 MB. Save it again in a smaller size.`);
  }
  const text = await file.text();
  if (!text.startsWith('%PDF-')) throw new Error(`${file.name} is not a real PDF file.`);
  const { path, link } = await askAgain<{ path: string; link: string }>('/resumes/upload', {
    bytes: file.size,
  });
  await sendAll([link], [file], onPart);
  return { path, pages: pagesOf(text) };
}
/** What went wrong, as a sentence. */
export const whyOf = (error: unknown) => {
  const why = nameOf(error) === 'failed' ? (error as Error)?.message : nameOf(error);
  return reasons[why] ?? (/ /.test(why) ? why : 'It didn’t work. Try again.');
};
