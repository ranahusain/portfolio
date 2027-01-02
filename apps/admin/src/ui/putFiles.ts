import { change, changeResumes, getState, type Inside } from '../store/store.ts';
import { pdfName, uploadPicture, uploadResume } from './upload.ts';

const typeOf = (address: string) => /^data:([^;,]+)/.exec(address)?.[1] ?? '';
const ending: Record<string, string> = {
  'image/webp': 'webp',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/svg+xml': 'svg',
};

/**
 * Sends the pictures and resumes of a backup file that are not here any more. They keep their id,
 * so everything that shows them finds them again. After a stop, it goes on with what is left.
 */
export async function putFiles(
  { media = [], resumes = [] }: Pick<Inside, 'media' | 'resumes'>,
  onStep: (done: number, all: number) => void,
) {
  const now = getState();
  const here = new Set([...now.media, ...now.trash.flatMap((t) => t.media ?? [])].map((m) => m.id));
  const pictures = media.filter((m) => !here.has(m.id));
  const papers = resumes.filter(
    (r) => !now.resumes.some((n) => n.name === r.name && n.bytes === r.file.size),
  );
  const all = pictures.length + papers.length;
  let done = 0;
  for (const m of pictures) {
    onStep(done++, all);
    // The browser can't fetch these addresses itself here, because of its safety rules.
    const bytes = Uint8Array.from(atob(m.path.split(',')[1] ?? ''), (c) => c.charCodeAt(0));
    const type = typeOf(m.path);
    const file = new File([bytes], `${m.id}.${ending[type] ?? 'bin'}`, { type });
    await uploadPicture(file, m.name, { id: m.id, description: m.description });
    const { focus_x, focus_y } = m;
    change({
      media: getState().media.map((n) => (n.id === m.id ? { ...n, focus_x, focus_y } : n)),
    });
  }
  for (const r of papers) {
    onStep(done++, all);
    const { path, pages } = await uploadResume(r.file, () => {});
    const before = new Set(getState().resumes.map((n) => n.id));
    await changeResumes('', { path, pages, name: r.name, fileName: pdfName(r.fileName) });
    const added = getState().resumes.find((n) => !before.has(n.id));
    if (r.main && added && !added.main) await changeResumes(`/${added.id}`, { main: true });
  }
}
