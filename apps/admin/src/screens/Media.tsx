import {
  Ask,
  Button,
  Chip,
  Empty,
  Line,
  More,
  Notice,
  Overlay,
  OverlayTitle,
  Panel,
  Progress,
  Radios,
  Segments,
  Status,
  TextButton,
  TextField,
  Thumb,
  usePhone,
  useToast,
} from '@portfolio/admin-ui';
import {
  Camera,
  Crop,
  Crosshair,
  Download,
  FileText,
  Image as ImageIcon,
  LayoutGrid,
  List,
  Pencil,
  Replace,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { count, dayText, pathOf, placeOf, titleOf } from '../store/names.ts';
import { change, getState, newId, today, useStore, usesOfFile } from '../store/store.ts';
import type { Media as File } from '../store/types.ts';
import { FocusDialog, PhotoPicker, Pic, setMedia, smallOf, UploadButton } from '../ui/fields.tsx';
import { Screen } from '../ui/Layout.tsx';
import { photoNotes, UploadList, uploads, useUploads } from '../ui/Uploads.tsx';
import { uploadPicture } from '../ui/upload.ts';
import { useTab } from '../ui/useTab.ts';

const typeName = { photo: 'Photo', screenshot: 'Screenshot', file: 'File' };
export const sizeText = (bytes: number) =>
  !bytes
    ? 'Size not known'
    : bytes < 1_000_000
      ? `${Math.max(1, Math.round(bytes / 1000))} KB`
      : `${(bytes / 1_000_000).toFixed(1)} MB`;
const sides = (m: File) => (m.width ? `${m.width} by ${m.height}` : 'PDF');
const all = 'image/jpeg,image/png,image/webp,image/svg+xml';

function usePlaces() {
  const { draft, resumes } = useStore();
  return (m: File) => [
    ...usesOfFile(draft, m.id).map((i) => ({
      key: i.id,
      text: titleOf(i, draft),
      where: placeOf(i.kind).name,
      path: pathOf(i),
    })),
    ...resumes
      .filter((r) => r.file === m.id)
      .map((r) => ({ key: r.id, text: r.name, where: 'Resume', path: '/resume' })),
  ];
}

/** Shows another file in every place that shows this one. */
function replaceEverywhere(from: string, to: string) {
  const { draft, resumes } = getState();
  const swap = (text: string) => text.replaceAll(`"media":"${from}"`, `"media":"${to}"`);
  change({
    draft: draft.map((i) => {
      const old = JSON.stringify(i.data);
      const now = swap(old);
      return now === old ? i : { ...i, data: JSON.parse(now) };
    }),
    resumes: resumes.map((r) => (r.file === from ? { ...r, file: to } : r)),
  });
}

const shapes = [
  ['square', 'Square', 1],
  ['wide', 'Wide, 16 by 9', 16 / 9],
  ['photo', 'Photo, 4 by 3', 4 / 3],
  ['tall', 'Tall, 3 by 4', 3 / 4],
] as const;
/** Cuts a photo around its focus point. The original file stays in Media. */
function CropDialog({ media, onClose }: { media: File; onClose: () => void }) {
  const [shape, setShape] = useState<(typeof shapes)[number][0]>('square');
  const [failed, setFailed] = useState('');
  const [working, setWorking] = useState(false);
  const toast = useToast();
  const by = shapes.find(([v]) => v === shape)?.[2] ?? 1;
  const width = Math.min(media.width, Math.round(media.height * by));
  const height = Math.min(media.height, Math.round(media.width / by));
  const cut = async () => {
    setWorking(true);
    setFailed('');
    try {
      const image = new Image();
      image.src = media.path;
      await image.decode().catch(() => {
        throw new Error('The photo didn’t open. Check your connection and try again.');
      });
      const canvas = document.createElement('canvas');
      // The file can be larger or smaller than the size it was saved with.
      const real = image.naturalWidth / media.width;
      canvas.width = Math.round(width * real);
      canvas.height = Math.round(height * real);
      canvas
        .getContext('2d')
        ?.drawImage(
          image,
          (media.width - width) * media.focus_x * real,
          (media.height - height) * media.focus_y * real,
          width * real,
          height * real,
          0,
          0,
          canvas.width,
          canvas.height,
        );
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
      if (!blob) throw new Error('The photo could not be cropped. Try again.');
      const name = media.name.replace(/(\.\w+)?$/, `-${shape}.webp`);
      const { id } = await uploadPicture(blob, name, { description: media.description });
      replaceEverywhere(media.id, id);
      toast({ text: `“${name}” is used now. The original is still in Media.` });
      onClose();
    } catch (error) {
      setFailed((error as Error).message);
      setWorking(false);
    }
  };
  return (
    <Overlay name="Crop" width={640} onClose={onClose}>
      <OverlayTitle onClose={onClose}>Crop</OverlayTitle>
      <div className="flex flex-wrap items-start gap-6">
        <span
          className="block w-[260px] max-w-full rounded-lg"
          style={{
            aspectRatio: by,
            background: `url("${media.path}") ${media.focus_x * 100}% ${media.focus_y * 100}% / cover`,
          }}
        />
        <div className="flex min-w-[200px] flex-1 flex-col gap-3">
          <Radios
            label="Shape"
            value={shape}
            choices={shapes.map(([v, text]) => [v, text] as const)}
            onChange={setShape}
          />
          <span className="small">
            {width} by {height} px. The focus point decides which part stays.
          </span>
        </div>
      </div>
      {failed && <Notice is="wrong">{failed}</Notice>}
      <div className="flex justify-end gap-3">
        <Button look="quiet" onClick={onClose}>
          Cancel
        </Button>
        <Button look="main" disabled={working} onClick={cut}>
          {working ? 'Saving the crop' : 'Crop it'}
        </Button>
      </div>
    </Overlay>
  );
}

type Doing = 'crop' | 'focus' | 'replace' | 'delete' | null;
/** The dialogs of one file, shared by the details and the list. */
function FileDialogs({
  media,
  doing,
  onDo,
  onGone,
}: {
  media: File;
  doing: Doing;
  onDo: (doing: Doing) => void;
  onGone: () => void;
}) {
  const toast = useToast();
  const go = useNavigate();
  const places = usePlaces()(media);
  const remove = () => {
    const { media: files, trash } = getState();
    const gone = {
      id: newId(),
      when: today(),
      name: media.name,
      what: typeName[media.type],
      media,
    };
    change({ media: files.filter((m) => m.id !== media.id), trash: [gone, ...trash] });
    onGone();
    toast({
      text: `“${media.name}” moved to trash. It stays there for 30 days.`,
      icon: Trash2,
      action: 'Undo',
      onAction: () => {
        const now = getState();
        change({
          media: [...now.media, media],
          trash: now.trash.filter((t) => t.id !== gone.id),
        });
      },
    });
  };
  if (doing === 'crop') return <CropDialog media={media} onClose={() => onDo(null)} />;
  if (doing === 'focus') return <FocusDialog media={media} onClose={() => onDo(null)} />;
  if (doing === 'replace') {
    return (
      <PhotoPicker
        value={null}
        onClose={() => onDo(null)}
        onPick={(id) => {
          if (id !== media.id) replaceEverywhere(media.id, id);
          onDo(null);
          toast({ text: `Replaced in ${count(places.length, 'place')}` });
        }}
      />
    );
  }
  if (doing !== 'delete') return null;
  if (!places.length) {
    return (
      <Ask
        title={`Move ${media.name} to trash?`}
        text="It is not used anywhere. It stays in the trash for 30 days."
        no="Keep it"
        yes="Move to trash"
        sure
        onNo={() => onDo(null)}
        onYes={remove}
      />
    );
  }
  return (
    <Ask
      title={`${media.name} is used in ${count(places.length, 'place')}`}
      text="If you delete it, these places will show a plain colour instead."
      no="Keep it"
      yes="Move to trash"
      sure
      onNo={() => onDo(null)}
      onYes={remove}
      between={
        media.type !== 'file' && <Button onClick={() => onDo('replace')}>Replace instead</Button>
      }
    >
      <div>
        {places.map((p) => (
          <Line key={p.key} text={p.text} sub={p.where} light>
            <TextButton onClick={() => go(p.path)}>Open</TextButton>
          </Line>
        ))}
      </div>
    </Ask>
  );
}

function Details({ media, onGone }: { media: File; onGone: () => void }) {
  const go = useNavigate();
  const places = usePlaces()(media);
  const [doing, setDoing] = useState<Doing>(null);
  const [naming, setNaming] = useState(false);
  const picture = media.type !== 'file';
  const line = (name: string, value: string) => (
    <Line text={name}>
      <span className="small text-right">{value}</span>
    </Line>
  );
  return (
    <>
      {picture ? (
        <img
          src={media.path}
          alt=""
          className="max-h-[260px] w-full rounded-lg bg-mist object-contain"
        />
      ) : (
        <Pic media={media} height={190} />
      )}
      {naming ? (
        <TextField
          label="File name"
          value={media.name}
          autoFocus
          hint="Press Enter when you are done."
          onChange={(name) => setMedia(media.id, { name })}
          onEnter={() => setNaming(false)}
        />
      ) : (
        <h2 className="break-words">{media.name}</h2>
      )}
      {picture && (
        <TextField
          label="Description"
          value={media.description}
          limit={125}
          long
          height={70}
          wrong={media.description ? undefined : 'Add a description.'}
          hint="Good example: “Six students beside a camera on a tripod, laughing.”"
          onChange={(description) => setMedia(media.id, { description })}
        />
      )}
      <div>
        {line('Size', sizeText(media.bytes))}
        {picture && line('Dimensions', `${sides(media)} px`)}
        {line('Added', media.added ? dayText(media.added) : 'With the first version')}
        <Line text="Used in">
          <span className="flex flex-col items-end">
            {places.length ? (
              places.map((p) => (
                <TextButton key={p.key} className="text-right" onClick={() => go(p.path)}>
                  {p.text}
                </TextButton>
              ))
            ) : (
              <span className="small">Not used</span>
            )}
          </span>
        </Line>
      </div>
      <div className="flex flex-wrap gap-2">
        {picture && (
          <>
            <Button icon={Crop} onClick={() => setDoing('crop')}>
              Crop
            </Button>
            <Button icon={Crosshair} onClick={() => setDoing('focus')}>
              Focus point
            </Button>
            <Button icon={Replace} disabled={!places.length} onClick={() => setDoing('replace')}>
              Replace everywhere
            </Button>
          </>
        )}
        <Button look="quiet" icon={Pencil} onClick={() => setNaming(!naming)}>
          {naming ? 'Keep this name' : 'Rename'}
        </Button>
        <Button look="quiet" icon={Download} onClick={() => save(media)}>
          Download
        </Button>
        <Button look="delete" icon={Trash2} onClick={() => setDoing('delete')}>
          Delete
        </Button>
      </div>
      <FileDialogs media={media} doing={doing} onDo={setDoing} onGone={onGone} />
    </>
  );
}
export function save({ name, path }: Pick<File, 'name' | 'path'>) {
  const link = document.createElement('a');
  link.href = path;
  link.download = name;
  link.click();
}

function Uploading({ onClose }: { onClose: () => void }) {
  const jobs = useUploads();
  const close = () => {
    uploads.clear();
    onClose();
  };
  return (
    <Overlay name="Upload" width={620} onClose={close}>
      <OverlayTitle onClose={close}>Upload</OverlayTitle>
      {jobs.length > 0 && <UploadList jobs={jobs} />}
      <span className="small">
        JPG, PNG, WebP or SVG, up to 50 MB each. PDF files go under Resume.
      </span>
      {photoNotes}
      <div className="flex justify-end gap-3">
        <UploadButton types={all} onFiles={uploads.add}>
          {jobs.length ? 'Add more' : 'Choose files'}
        </UploadButton>
        <Button look="main" disabled={!jobs.length} onClick={close}>
          Done
        </Button>
      </div>
    </Overlay>
  );
}

function ListLine({ media, onOpen }: { media: File; onOpen: () => void }) {
  const places = usePlaces()(media);
  const [doing, setDoing] = useState<Doing>(null);
  const picture = media.type !== 'file';
  return (
    <div className="line">
      <Thumb src={picture ? smallOf(media) : undefined} icon={picture ? ImageIcon : FileText} />
      <button type="button" className="min-w-0 flex-1 text-left" onClick={onOpen}>
        <span className="block font-medium break-words">{media.name}</span>
        {picture && !media.description && (
          <span className="small block text-[#8f2f1e]">No description</span>
        )}
      </button>
      <span className="small w-[90px]">{typeName[media.type]}</span>
      <span className="small w-[90px]">{sizeText(media.bytes)}</span>
      <span className="small w-[110px]">{sides(media)}</span>
      <span className="small w-[170px]">
        {places.length > 1 ? count(places.length, 'place') : (places[0]?.text ?? 'Not used')}
      </span>
      <More
        name={media.name}
        actions={[
          { icon: Pencil, text: 'Open', onClick: onOpen },
          picture && { icon: Crosshair, text: 'Focus point', onClick: () => setDoing('focus') },
          { icon: Download, text: 'Download', onClick: () => save(media) },
          { icon: Trash2, text: 'Move to trash', red: true, onClick: () => setDoing('delete') },
        ]}
      />
      <FileDialogs media={media} doing={doing} onDo={setDoing} onGone={() => {}} />
    </div>
  );
}

const filters = [
  ['all', 'All'],
  ['photo', 'Photos'],
  ['screenshot', 'Screenshots'],
  ['file', 'Files'],
  ['unused', 'Not used'],
  ['silent', 'No description'],
] as const;
type Filter = (typeof filters)[number][0];

export function MediaScreen() {
  const { media } = useStore();
  const placesOf = usePlaces();
  const phone = usePhone();
  const go = useNavigate();
  const [show, setShow] = useTab<Filter>('all', 'show');
  const [look, setLook] = useTab<'grid' | 'list'>('grid', 'look');
  const [id, setId] = useTab<string>('', 'file');
  const [text, setText] = useState('');
  const [uploading, setUploading] = useState(false);
  const fits: Record<Filter, (m: File) => boolean> = {
    all: () => true,
    photo: (m) => m.type === 'photo',
    screenshot: (m) => m.type === 'screenshot',
    file: (m) => m.type === 'file',
    unused: (m) => !placesOf(m).length,
    silent: (m) => m.type !== 'file' && !m.description,
  };
  const files = [...media].sort((a, b) => b.added.localeCompare(a.added));
  const words = text.trim().toLowerCase();
  const shown = files.filter(
    (m) => fits[show](m) && `${m.name} ${m.description}`.toLowerCase().includes(words),
  );
  const open = media.find((m) => m.id === id) ?? (phone || look === 'list' ? undefined : shown[0]);
  const [params] = useSearchParams();
  const full = params.get('state') === 'full';
  const used = full ? 4.6e9 : media.reduce((sum, m) => sum + (m.stored ?? 0), 0);

  if (phone && open) {
    return (
      <Screen
        title="File"
        phone={{
          back: () => setId(''),
          tab: false,
          actions: (
            <Button look="main" onClick={() => setId('')}>
              Done
            </Button>
          ),
        }}
      >
        <Details key={open.id} media={open} onGone={() => setId('')} />
      </Screen>
    );
  }
  const chips = (
    <div className="flex flex-wrap gap-2">
      {filters
        .filter(([v]) => !phone || v === 'all' || v === show || media.some(fits[v]))
        .map(([v, name]) => (
          <Chip key={v} on={v === show} onClick={() => setShow(v)}>
            {v === 'all'
              ? `${name} ${media.length}`
              : v === 'silent'
                ? `${name}, ${media.filter(fits[v]).length}`
                : name}
          </Chip>
        ))}
    </div>
  );
  const find = (
    <TextField
      label="Find a file"
      hideLabel
      icon={Search}
      placeholder="Find a file"
      value={text}
      onChange={setText}
    />
  );
  const looks = (
    <Segments
      name="How files are shown"
      value={look}
      options={[
        { value: 'grid', text: 'Grid', icon: LayoutGrid },
        { value: 'list', text: 'List', icon: List },
      ]}
      onChange={setLook}
    />
  );
  const none = media.length ? (
    <p>No file fits. Try another word or show all files.</p>
  ) : (
    <Empty
      icon={ImageIcon}
      title="No files yet"
      text="Add photos and screenshots here, or from any page that needs one."
    >
      <Button look="main" icon={Upload} onClick={() => setUploading(true)}>
        Upload files
      </Button>
    </Empty>
  );
  const grid = (
    <div className="grid grid-cols-2 items-start gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
      {shown.map((m) => (
        <button
          key={m.id}
          type="button"
          className="card p-2.5"
          aria-pressed={m.id === open?.id}
          onClick={() => setId(m.id)}
        >
          <Pic media={m} height={phone ? 110 : 120} />
          <span className="min-w-0">
            <span className="block text-sm font-medium break-words">{m.name}</span>
            <span className="small block">
              {typeName[m.type]}, {m.bytes ? sizeText(m.bytes) : sides(m)}
            </span>
          </span>
          {m.type !== 'file' && !m.description && (
            <span className="flex">
              <Status is="problem">No description</Status>
            </span>
          )}
        </button>
      ))}
    </div>
  );
  const storage = media.length > 0 && (
    <Panel>
      {used > 4e9 && (
        <Notice is="warning">
          Storage is nearly full. Delete files you don’t use, then empty the trash to make room.
        </Notice>
      )}
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-medium">Storage</span>
        <span className="small">
          {full
            ? '4.6 of 5 GB used (example)'
            : used
              ? `${sizeText(used)} of 5 GB used`
              : '5 GB in total'}
        </span>
      </div>
      <Progress done={Math.max(1, (used / 5e9) * 100)} name="Storage used" />
      <TextButton className="self-start" onClick={() => setShow('unused')}>
        Show files that aren’t used
      </TextButton>
    </Panel>
  );
  const upload = (
    <Button look="main" icon={Upload} onClick={() => setUploading(true)}>
      Upload
    </Button>
  );
  const box = uploading && <Uploading onClose={() => setUploading(false)} />;
  if (phone) {
    return (
      <Screen
        title="Media"
        phone={{
          back: '/more',
          tab: 'More',
          actions: (
            <>
              <UploadButton
                icon={Camera}
                camera
                onFiles={(f) => {
                  uploads.add(f);
                  setUploading(true);
                }}
              >
                Take a photo
              </UploadButton>
              {upload}
            </>
          ),
        }}
      >
        {find}
        {chips}
        {shown.length ? grid : none}
        {storage}
        {box}
      </Screen>
    );
  }
  if (look === 'list') {
    return (
      <Screen
        title="Media"
        right={
          <>
            {looks}
            {upload}
          </>
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          {chips}
          <div className="w-[280px]">{find}</div>
        </div>
        {shown.length ? (
          <div className="panel gap-0 px-4 py-1">
            {shown.map((m) => (
              <ListLine key={m.id} media={m} onOpen={() => go(`/media?file=${m.id}`)} />
            ))}
          </div>
        ) : (
          none
        )}
        {storage}
        {box}
      </Screen>
    );
  }
  return (
    <Screen title="Media" right={upload} flush>
      <div className="editor">
        <div className="editor-form">
          {chips}
          <div className="flex items-center justify-between gap-3">
            <div className="w-[280px]">{find}</div>
            {looks}
          </div>
          {shown.length ? grid : none}
          {storage}
        </div>
        {open && (
          <div className="editor-side editor-settings !w-[384px]">
            <Details key={open.id} media={open} onGone={() => setId('')} />
          </div>
        )}
      </div>
      {box}
    </Screen>
  );
}
