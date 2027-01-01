import { change, getState, newId, today } from '../store/store.ts';
import type { Media } from '../store/types.ts';

const pictures = ['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml'];
const largest = 50 * 1024 * 1024;

const asData = (blob: Blob) =>
  new Promise<string>((done, fail) => {
    const reader = new FileReader();
    reader.onload = () => done(String(reader.result));
    reader.onerror = () => fail(reader.error);
    reader.readAsDataURL(blob);
  });

/** Makes the picture smaller. Drawing it again also leaves out where it was taken. */
async function shrink(file: File) {
  if (file.type === 'image/svg+xml') {
    return { path: await asData(file), width: 1200, height: 900 };
  }
  const image = await createImageBitmap(file);
  const by = Math.min(1, 1920 / image.width);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * by);
  canvas.height = Math.round(image.height * by);
  canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/webp', 0.84));
  if (!blob) throw new Error('The picture could not be made smaller.');
  return { path: await asData(blob), width: canvas.width, height: canvas.height };
}

/** Adds files from this device. They stay in this browser until uploading is built. */
export async function readFiles(files: File[], onDone?: (name: string) => void) {
  const made: Media[] = [];
  const problems: string[] = [];
  for (const file of files) {
    if (![...pictures, 'application/pdf'].includes(file.type)) {
      problems.push(`${file.name} can’t be used here. Choose a JPG, PNG, WebP, SVG or PDF file.`);
      continue;
    }
    if (file.size > largest) {
      const size = Math.round(file.size / 1024 / 1024);
      problems.push(`${file.name} is ${size} MB. The limit is 50 MB.`);
      continue;
    }
    try {
      const pdf = file.type === 'application/pdf';
      const read = pdf ? { path: await asData(file), width: 0, height: 0 } : await shrink(file);
      made.push({
        id: newId(),
        name: file.name,
        type: pdf ? 'file' : /screen/i.test(file.name) ? 'screenshot' : 'photo',
        description: '',
        focus_x: 0.5,
        focus_y: 0.5,
        sizes: [],
        bytes: file.size,
        added: today(),
        ...read,
      });
      onDone?.(file.name);
    } catch {
      problems.push(`${file.name} didn’t open. Check the file and try again.`);
    }
  }
  if (made.length) change({ media: [...getState().media, ...made] });
  return { made, problems };
}
