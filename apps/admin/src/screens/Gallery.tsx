import {
  Button,
  Chip,
  Empty,
  Grab,
  Group,
  Icon,
  IconButton,
  More,
  Notice,
  Overlay,
  OverlayTitle,
  Panel,
  type Place,
  Segments,
  SelectField,
  SortList,
  Status,
  Tabs,
  TextButton,
  TextField,
  Toggle,
  usePhone,
  useToast,
} from '@portfolio/admin-ui';
import { collageRows } from '@portfolio/content';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Eye,
  EyeOff,
  FolderInput,
  Image as ImageIcon,
  Images,
  ListChecks,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { type CSSProperties, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { count, slugFrom } from '../store/names.ts';
import {
  add,
  find,
  freeSlug,
  getState,
  itemsOf,
  movePhotos,
  order,
  setItem,
  undo,
  useStore,
} from '../store/store.ts';
import type { Item, Media } from '../store/types.ts';
import { useActions, useCreate } from '../ui/actions.ts';
import { ItemFoot, ItemStatus, PhonePreview, PreviewColumn } from '../ui/Editor.tsx';
import { bind, FocusDialog, setMedia, smallOf, UploadButton } from '../ui/fields.tsx';
import { useRowActions } from '../ui/ItemList.tsx';
import { Saved, Screen } from '../ui/Layout.tsx';
import {
  failedUpload,
  isBusy,
  type Job,
  photoNotes,
  UploadList,
  uploads,
  useUploads,
} from '../ui/Uploads.tsx';
import { useTab } from '../ui/useTab.ts';

type Album = Item<'album'>;
type Photo = Item<'photo'>;
export const albumTypes = [
  ['hosting', 'Hosting'],
  ['tech-event', 'Tech event'],
  ['competition', 'Competition'],
  ['society', 'Society'],
  ['team', 'Team'],
  ['other', 'Other'],
] as const;
const typeName = Object.fromEntries(albumTypes);

const usePhotos = () => {
  const { draft, media } = useStore();
  const photos = useMemo(() => itemsOf(draft, 'photo'), [draft]);
  const files = useMemo(() => new Map(media.map((m) => [m.id, m])), [media]);
  const fileOf = (p: Photo | undefined) => files.get(p?.data.file.media ?? '');
  return { draft, media, photos, fileOf };
};

/* Uploading --------------------------------------------------------------- */

/** Where new photos go, while they are being read. */
function Uploading({
  to,
  example,
  onClose,
}: {
  to?: string | undefined;
  /** Shows a moment instead of real files. */
  example?: Job[] | undefined;
  onClose: () => void;
}) {
  const { draft } = useStore();
  const mine = useUploads();
  const jobs = example ?? mine;
  const phone = usePhone();
  const go = useNavigate();
  const albums = itemsOf(draft, 'album');
  const [album, setAlbum] = useState(to ?? 'new');
  const [name, setName] = useState('');
  const ready = jobs.filter((j) => j.state === 'done');
  const working = jobs.some((j) => j.state === 'waiting' || isBusy(j));
  const finish = () => {
    const title = name.trim() || 'New album';
    const id =
      album === 'new'
        ? add('album', { name: title }, { slug: freeSlug('album', slugFrom(title) || 'album') })
        : album;
    for (const { media } of ready) {
      if (media) add('photo', { file: { media: media.id } }, { parent_id: id });
    }
    uploads.clear();
    onClose();
    go(`/gallery/${id}`);
  };
  const body = (
    <>
      {jobs.length > 0 && <UploadList jobs={jobs} />}
      <SelectField
        label="Put them in"
        value={album}
        choices={[
          ['new', 'New album'],
          ...albums.map((a) => [a.id, a.data.name || 'Album without a name'] as const),
        ]}
        onChange={setAlbum}
      />
      {album === 'new' && (
        <TextField
          label="Name of the new album"
          value={name}
          limit={50}
          placeholder="For example, On stage"
          onChange={setName}
        />
      )}
      {photoNotes}
    </>
  );
  const more = (
    <UploadButton icon={jobs.length ? Plus : Upload} onFiles={uploads.add}>
      {jobs.length ? 'Add more' : 'Choose photos'}
    </UploadButton>
  );
  const end = (
    <Button look="main" disabled={!ready.length || working || Boolean(example)} onClick={finish}>
      Continue
    </Button>
  );
  if (phone) {
    return (
      <Screen
        title="Upload photos"
        phone={{
          back: onClose,
          close: true,
          tab: false,
          actions: (
            <>
              {more}
              {end}
            </>
          ),
        }}
      >
        {body}
      </Screen>
    );
  }
  return (
    <Overlay name="Upload photos" width={620} onClose={onClose}>
      <OverlayTitle onClose={onClose}>Upload photos</OverlayTitle>
      {body}
      <div className="flex justify-end gap-3">
        {more}
        {end}
      </div>
    </Overlay>
  );
}

/* Albums ------------------------------------------------------------------ */

function Card({ album }: { album: Album }) {
  const { photos, fileOf } = usePhotos();
  const go = useNavigate();
  const actions = useRowActions();
  const inside = photos.filter((p) => p.parent_id === album.id);
  const cover = fileOf(inside.find((p) => p.id === album.data.cover?.item) ?? inside[0]);
  const name = album.data.name || 'Album without a name';
  const open = () => go(`/gallery/${album.id}`);
  const all = itemsOf(getState().draft, 'album').map((a) => a.id);
  const at = all.indexOf(album.id);
  const move = (by: number) => {
    const ids = all.filter((id) => id !== album.id);
    ids.splice(at + by, 0, album.id);
    order(ids);
  };
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <button
        type="button"
        aria-label={`Open ${name}`}
        className="flex h-[170px] items-center justify-center rounded-[32px_6px] bg-sage-light text-forest"
        style={cover && photoLook(cover)}
        onClick={open}
      >
        {!cover && <Icon of={ImageIcon} size={26} />}
      </button>
      <div className="flex items-start gap-2">
        <button type="button" className="min-w-0 flex-1 text-left" onClick={open}>
          <span className="block font-medium break-words">{name}</span>
          <span className="small block">
            {count(inside.length, 'photo')}, {typeName[album.data.type]?.toLowerCase()}
          </span>
        </button>
        <More
          name={name}
          actions={actions(album as Item, {
            place: {
              up: at > 0 ? () => move(-1) : undefined,
              down: at < all.length - 1 ? () => move(1) : undefined,
            },
            first: [{ icon: Pencil, text: 'Edit', onClick: open }],
          })}
        />
      </div>
      <span className="flex">
        <ItemStatus item={album as Item} />
      </span>
    </div>
  );
}
const photoLook = (m: Media): CSSProperties => ({
  background: `var(--color-mist) url("${smallOf(m)}") ${m.focus_x * 100}% ${m.focus_y * 100}% / cover`,
});

function Albums({ onUpload }: { onUpload: () => void }) {
  const { draft } = useStore();
  const create = useCreate();
  const [type, setType] = useTab<string>('all', 'type');
  const albums = itemsOf(draft, 'album');
  const shown = albums.filter((a) => type === 'all' || a.data.type === type);
  if (!albums.length) {
    return (
      <Empty
        icon={Images}
        title="No albums yet"
        text="Add photos from your last event to start one."
      >
        <div className="flex flex-wrap justify-center gap-3">
          <Button look="main" icon={Upload} onClick={onUpload}>
            Upload photos
          </Button>
          <Button icon={Plus} onClick={() => create('album')}>
            New album
          </Button>
        </div>
      </Empty>
    );
  }
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Chip on={type === 'all'} onClick={() => setType('all')}>
          All types
        </Chip>
        {albumTypes.map(([v, text]) => (
          <Chip key={v} on={type === v} onClick={() => setType(v)}>
            {text}
          </Chip>
        ))}
      </div>
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {shown.map((a) => (
          <Card key={a.id} album={a} />
        ))}
        <button
          type="button"
          className="empty min-h-[170px] self-start"
          onClick={() => create('album')}
        >
          <Icon of={Plus} size={26} />
          <span className="font-medium">New album</span>
        </button>
      </div>
    </>
  );
}

/* Photos ------------------------------------------------------------------ */

function Tile({
  photo,
  file,
  height,
  on,
  picked,
  place,
  onOpen,
}: {
  photo: Photo;
  file: Media | undefined;
  height: number;
  on?: boolean;
  /** Ticked, while several are chosen. */
  picked?: boolean | undefined;
  place?: Place;
  onOpen: () => void;
}) {
  const name = photo.data.caption || file?.description || file?.name || 'Photo';
  return (
    <div
      ref={place?.box.ref}
      style={place?.box.style}
      className={`relative min-w-0 ${place?.box.dragging ? 'z-10 opacity-80' : ''} ${photo.hidden ? 'opacity-70' : ''}`}
    >
      <button
        type="button"
        aria-label={name}
        aria-pressed={picked ?? on}
        className="block w-full rounded-[10px] bg-sage-light aria-pressed:shadow-[0_0_0_3px_#2c6bb3]"
        style={{ height }}
        onClick={onOpen}
      >
        {file && <Thumb file={file} />}
      </button>
      {(photo.hidden || (file && !file.description)) && (
        <span className="pointer-events-none absolute bottom-2 left-2 max-w-[calc(100%-16px)]">
          {photo.hidden ? <Status is="hidden" /> : <Status is="problem">No description</Status>}
        </span>
      )}
      {picked && (
        <span className="pointer-events-none absolute top-2 right-2 flex size-6 items-center justify-center rounded-md bg-forest text-white">
          <Icon of={Check} size={16} />
        </span>
      )}
      {place && picked === undefined && (
        <span className="absolute top-1 left-1 rounded-lg bg-white/90">
          <Grab name={name} place={place} />
        </span>
      )}
    </div>
  );
}

/** Loads only when it is almost in view, so 200 photos stay quick. */
const Thumb = ({ file }: { file: Media }) => (
  <img
    src={smallOf(file)}
    alt=""
    loading="lazy"
    decoding="async"
    draggable={false}
    className="block size-full rounded-[inherit] object-cover"
    style={{ objectPosition: `${file.focus_x * 100}% ${file.focus_y * 100}%` }}
  />
);

const page = 30;
function AllPhotos() {
  const { photos, fileOf, media } = usePhotos();
  const go = useNavigate();
  const [most, setMost] = useState(page);
  const end = useRef<HTMLDivElement>(null);
  const [month, setMonth] = useState('all');
  const monthOf = (p: Photo) => fileOf(p)?.added.slice(0, 7) ?? '';
  const months = [...new Set(photos.map(monthOf))].filter(Boolean).sort().reverse();
  const none = photos.filter((p) => fileOf(p)?.description === '');
  const added = (p: Photo) => fileOf(p)?.added ?? '';
  const shown = photos
    .filter((p) => month === 'all' || monthOf(p) === month)
    .sort((a, b) => added(b).localeCompare(added(a)));
  const left = shown.length > most;
  // Starts again after each part, in case the end is still in view.
  useEffect(() => {
    const here = end.current;
    if (!here || !left) return;
    const watch = new IntersectionObserver(
      (seen) => seen.some((s) => s.isIntersecting) && setMost(most + page),
      { rootMargin: '600px' },
    );
    watch.observe(here);
    return () => watch.disconnect();
  }, [left, most]);
  const [first] = none;
  if (!photos.length) {
    return (
      <Empty
        icon={Images}
        title="No photos in albums"
        text={
          media.length
            ? 'Photos you use elsewhere on the site are in Media.'
            : 'Upload some from your phone or computer.'
        }
      />
    );
  }
  return (
    <>
      {first && (
        <Notice
          is="warning"
          action={none.length === 1 ? 'Describe it' : 'Describe them one by one'}
          onAction={() => go(`/gallery/${first.parent_id}/${first.id}?describe=1`)}
        >
          {count(none.length, 'photo has', 'photos have')} no description. People who use a screen
          reader will miss {none.length === 1 ? 'it' : 'them'}.
        </Notice>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="font-medium">All photos, {photos.length}</span>
        <div className="flex items-center gap-2">
          {months.length > 1 && (
            <SelectField
              label="Month they were added"
              hideLabel
              value={month}
              choices={[
                ['all', 'Any month'],
                ...months.map(
                  (m) =>
                    [
                      m,
                      new Date(`${m}-15`).toLocaleDateString('en-GB', {
                        month: 'long',
                        year: 'numeric',
                      }),
                    ] as const,
                ),
              ]}
              onChange={setMonth}
            />
          )}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-6">
        {shown.slice(0, most).map((p) => (
          <Tile
            key={p.id}
            photo={p}
            file={fileOf(p)}
            height={120}
            onOpen={() => go(`/gallery/${p.parent_id}/${p.id}`)}
          />
        ))}
      </div>
      {left && (
        <div ref={end} className="flex flex-wrap items-center gap-3">
          <span className="small">
            Showing {most} of {shown.length}. More load as you scroll.
          </span>
          <Button onClick={() => setMost(most + page)}>Show more</Button>
        </div>
      )}
    </>
  );
}

function PhotoForm({ photo }: { photo: Photo }) {
  const { draft, photos, fileOf } = usePhotos();
  const act = useActions();
  const go = useNavigate();
  const toast = useToast();
  const beside = photos.filter((p) => p.parent_id === photo.parent_id).map((p) => p.id);
  const at = beside.indexOf(photo.id);
  const move = (by: number) => {
    const ids = beside.filter((id) => id !== photo.id);
    ids.splice(at + by, 0, photo.id);
    order(ids);
  };
  const [focus, setFocus] = useState(false);
  const file = fileOf(photo);
  const album = find(draft, photo.parent_id) as unknown as Album | undefined;
  const cover = album?.data.cover?.item === photo.id;
  return (
    <>
      <TextField {...bind(photo as Item).text('caption', 'Caption')} />
      {file && (
        <TextField
          label="Description"
          value={file.description}
          limit={125}
          long
          height={70}
          wrong={
            file.description
              ? undefined
              : 'Describe the photo for people who can’t see it, such as “Six students beside a camera on a tripod”.'
          }
          onChange={(description) => setMedia(file.id, { description })}
        />
      )}
      <SelectField
        label="Album"
        value={photo.parent_id ?? ''}
        choices={itemsOf(draft, 'album').map(
          (a) => [a.id, a.data.name || 'Album without a name'] as const,
        )}
        onChange={(id: string) => {
          movePhotos([photo.id], id);
          go(`/gallery/${id}/${photo.id}`, { replace: true });
          toast({ text: 'Photo moved to the other album' });
        }}
      />
      <Toggle
        label="Show this photo"
        hint="Hidden photos also leave the homepage."
        on={!photo.hidden}
        onChange={(on) => setItem(photo.id, { hidden: !on })}
      />
      <div className="flex flex-wrap gap-2">
        <Button icon={Crosshair} disabled={!file} onClick={() => setFocus(true)}>
          Focus point
        </Button>
        {beside.length > 1 && (
          <>
            <Button look="quiet" icon={ArrowLeft} disabled={at < 1} onClick={() => move(-1)}>
              Move earlier
            </Button>
            <Button
              look="quiet"
              icon={ArrowRight}
              disabled={at > beside.length - 2}
              onClick={() => move(1)}
            >
              Move later
            </Button>
          </>
        )}
        <Button
          look="quiet"
          disabled={cover || !album}
          onClick={() => album && bind(album as Item).set('cover', { item: photo.id })}
        >
          {cover ? 'This is the cover' : 'Make it the cover'}
        </Button>
        <Button
          look="quiet"
          icon={Trash2}
          onClick={() => act.remove([photo as Item], `/gallery/${photo.parent_id}`)}
        >
          Move to trash
        </Button>
      </div>
      {focus && file && <FocusDialog media={file} onClose={() => setFocus(false)} />}
    </>
  );
}

function AlbumForm({ album }: { album: Album }) {
  const b = bind(album as Item);
  const { live } = useStore();
  const [typed, setSlug] = useState<string | null>(null);
  const slug = typed ?? album.slug ?? '';
  const oldName = useRef(album.data.name);
  const isNew = !live.some((i) => i.id === album.id);
  // Until the album is published, an address made from the name follows the name.
  const follow = () => {
    const old = slugFrom(oldName.current) || 'album';
    const wish = slugFrom(album.data.name);
    const made = album.slug === old || album.slug?.replace(/-\d+$/, '') === old;
    if (isNew && made && wish && wish !== old) {
      setItem(album.id, { slug: freeSlug('album', wish, album.id) });
      setSlug(null);
    }
    oldName.current = album.data.name;
  };
  const taken = slug !== album.slug && freeSlug('album', slug, album.id) !== slug;
  return (
    <>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: it only notices that you left the field */}
      <div onBlur={follow}>
        <TextField {...b.text('name', 'Album name', 'Give the album a name.')} />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <TextField
          label="Date"
          type="date"
          value={album.data.date ?? ''}
          onChange={(v) => b.set('date', v || null)}
        />
        <SelectField label="Type" choices={albumTypes} {...b.pick<Album['data']['type']>('type')} />
      </div>
      <TextField {...b.text('place', 'Place')} />
      <TextField {...b.text('story', 'Short story')} long height={80} />
      <TextField
        label="Page address"
        value={slug}
        hint={`${location.host}/gallery/${album.slug}`}
        wrong={
          taken
            ? 'Another album has this address.'
            : slug
              ? undefined
              : 'Write an address, such as tech-event.'
        }
        onChange={(v) => {
          const next = v.toLowerCase().replace(/[^a-z0-9-]+/g, '-');
          setSlug(next);
          if (next && freeSlug('album', next, album.id) === next) setItem(album.id, { slug: next });
        }}
      />
      <Toggle
        label="Show this album"
        hint="Photos you chose for the homepage stay there."
        on={!album.hidden}
        onChange={(on) => setItem(album.id, { hidden: !on })}
      />
      <ItemFoot item={album as Item} noun="album" />
    </>
  );
}

function AlbumScreen({ album, photo }: { album: Album; photo: Photo | undefined }) {
  const { photos, fileOf, draft } = usePhotos();
  const phone = usePhone();
  const go = useNavigate();
  const act = useActions();
  const toast = useToast();
  const [picked, setPicked] = useState<string[] | null>(null);
  const [shown, setShown] = useState<'preview' | 'upload' | null>(null);
  const [focus, setFocus] = useState<Media | null>(null);
  const inside = photos.filter((p) => p.parent_id === album.id);
  const name = album.data.name || 'Album without a name';
  const at = photo ? inside.findIndex((p) => p.id === photo.id) : -1;
  // From "Describe them one by one", the next photo is the next one without words.
  const describing = useSearchParams()[0].has('describe');
  const silent = photos.filter((p) => fileOf(p)?.description === '' && p.id !== photo?.id);
  const left = silent.length + (fileOf(photo)?.description ? 0 : 1);
  const next = describing ? silent[0] : inside[at + 1];
  const open = (p: Photo) =>
    go(`/gallery/${p.parent_id}/${p.id}${describing ? '?describe=1' : ''}`);
  const back = describing ? '/gallery?tab=photos' : `/gallery/${album.id}`;
  const site = { path: `/gallery/${album.slug}` };

  if (shown === 'upload') {
    if (phone) return <Uploading to={album.id} onClose={() => setShown(null)} />;
  }
  if (shown === 'preview') {
    if (phone) return <PhonePreview shown={site} onClose={() => setShown(null)} />;
  }

  if (phone && photo) {
    const file = fileOf(photo);
    return (
      <Screen
        title="Photo"
        phone={{
          title: describing
            ? left
              ? `${count(left, 'photo')} to describe`
              : 'All photos have words'
            : `Photo ${at + 1} of ${inside.length}`,
          back,
          tab: false,
          right: (
            <IconButton
              icon={Trash2}
              name="Move to trash"
              onClick={() => act.remove([photo as Item], `/gallery/${album.id}`)}
            />
          ),
          actions: (
            <>
              <Button disabled={!next} onClick={() => next && open(next)}>
                Next photo
              </Button>
              <Button look="main" onClick={() => go(back)}>
                Done
              </Button>
            </>
          ),
        }}
      >
        {file && (
          <button
            type="button"
            className="relative block overflow-hidden rounded-xl bg-sage-light"
            aria-label="Change the part that stays in view"
            onClick={() => setFocus(file)}
          >
            <img src={file.path} alt="" className="mx-auto max-h-[300px] w-full object-contain" />
          </button>
        )}
        <span className="small">Tap the photo to choose the part that must stay in view.</span>
        <PhotoForm key={photo.id} photo={photo} />
        {focus && <FocusDialog media={focus} onClose={() => setFocus(null)} />}
      </Screen>
    );
  }

  const chosen = inside.filter((p) => picked?.includes(p.id));
  const several = picked && (
    <div className="card flex-row flex-wrap items-center gap-2" role="status">
      <span className="flex-1 font-medium">{count(picked.length, 'photo')} chosen</span>
      <SelectField
        label="Move them to"
        hideLabel
        icon={FolderInput}
        value=""
        empty="Move to another album"
        choices={itemsOf(draft, 'album')
          .filter((a) => a.id !== album.id)
          .map((a) => [a.id, a.data.name || 'Album without a name'] as const)}
        onChange={(to: string) => {
          if (!picked.length) return;
          movePhotos(picked, to);
          toast({
            text: `${count(picked.length, 'photo')} moved`,
            action: 'Undo',
            onAction: undo,
          });
          setPicked(null);
        }}
      />
      <Button
        icon={chosen.every((p) => p.hidden) && chosen.length ? Eye : EyeOff}
        disabled={!chosen.length}
        onClick={() => {
          act.hide(chosen as Item[], !chosen.every((p) => p.hidden));
          setPicked(null);
        }}
      >
        {chosen.every((p) => p.hidden) && chosen.length ? 'Show' : 'Hide'}
      </Button>
      <Button
        icon={Trash2}
        disabled={!picked.length}
        onClick={() => {
          act.remove(chosen as Item[]);
          setPicked(null);
        }}
      >
        Move to trash
      </Button>
    </div>
  );
  const grid = inside.length ? (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="small">
          {count(inside.length, 'photo')}.{inside.length > 1 && ' Drag to change the order.'}
        </span>
        <div className="flex flex-wrap gap-2">
          <Button
            look="quiet"
            icon={picked ? X : ListChecks}
            onClick={() => setPicked(picked ? null : [])}
          >
            {picked ? 'Stop choosing' : 'Select several'}
          </Button>
          <Button icon={Upload} onClick={() => setShown('upload')}>
            Upload
          </Button>
        </div>
      </div>
      {several}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        <SortList items={inside} idOf={(p) => p.id} onMove={(list) => order(list.map((p) => p.id))}>
          {(p, place) => (
            <Tile
              key={p.id}
              photo={p}
              file={fileOf(p)}
              height={138}
              place={place}
              on={p.id === photo?.id}
              picked={picked?.includes(p.id)}
              onOpen={() =>
                picked
                  ? setPicked(
                      picked.includes(p.id) ? picked.filter((x) => x !== p.id) : [...picked, p.id],
                    )
                  : open(p)
              }
            />
          )}
        </SortList>
      </div>
    </>
  ) : (
    <Empty
      icon={Images}
      title="This album has no photos"
      text="Add some from your phone or computer."
    >
      <Button look="main" icon={Upload} onClick={() => setShown('upload')}>
        Upload photos
      </Button>
    </Empty>
  );
  const status = (
    <div className="flex flex-wrap items-center gap-2">
      <ItemStatus item={album as Item} />
      <Saved />
    </div>
  );
  if (phone) {
    return (
      <Screen
        title={name}
        phone={{
          back: '/gallery',
          tab: false,
          right: (
            <IconButton
              icon={Trash2}
              name="Move the album to trash"
              onClick={() => act.remove([album as Item], '/gallery')}
            />
          ),
          actions: (
            <>
              <Button onClick={() => setShown('preview')}>Preview</Button>
              <Button look="main" onClick={() => go('/publish')}>
                Publish
              </Button>
            </>
          ),
        }}
      >
        {status}
        {grid}
        <h2>Album</h2>
        <AlbumForm key={album.id} album={album} />
      </Screen>
    );
  }
  return (
    <Screen
      title={name}
      flush
      right={
        <>
          <Button look="quiet" onClick={() => go('/gallery')}>
            All albums
          </Button>
          <IconButton boxed icon={Eye} name="Preview" onClick={() => setShown('preview')} />
          <IconButton
            boxed
            icon={Trash2}
            name="Move the album to trash"
            onClick={() => act.remove([album as Item], '/gallery')}
          />
        </>
      }
    >
      <div className="editor">
        <div className="editor-form">
          {status}
          {grid}
        </div>
        <div className="editor-side editor-settings !w-[400px]">
          {photo && (
            <>
              <div className="flex items-center justify-between">
                <h2>Photo</h2>
                <span className="flex">
                  <IconButton
                    icon={ChevronLeft}
                    name="Photo before"
                    disabled={at < 1}
                    onClick={() => inside[at - 1] && open(inside[at - 1] as Photo)}
                  />
                  <IconButton
                    icon={ChevronRight}
                    name="Next photo"
                    disabled={!next}
                    onClick={() => next && open(next)}
                  />
                  <IconButton
                    icon={X}
                    name="Close the photo"
                    onClick={() => go(`/gallery/${album.id}`)}
                  />
                </span>
              </div>
              <PhotoForm key={photo.id} photo={photo} />
              <h2 className="border-t border-[var(--line)] pt-4">Album</h2>
            </>
          )}
          {!photo && <h2>Album</h2>}
          <AlbumForm key={album.id} album={album} />
        </div>
      </div>
      {shown === 'upload' && <Uploading to={album.id} onClose={() => setShown(null)} />}
      {shown === 'preview' && (
        <Overlay name="Preview" width={1040} onClose={() => setShown(null)}>
          <OverlayTitle onClose={() => setShown(null)}>{name}</OverlayTitle>
          <div className="flex justify-center">
            <PreviewColumn shown={site} width={960} height={560} />
          </div>
        </Overlay>
      )}
    </Screen>
  );
}

/* The homepage ------------------------------------------------------------ */

/** The same arrangement as on the website, small. */
const spans: Record<number, string[]> = {
  8: ['1/1/3/4', '1/4/2/7', '2/4/3/6', '2/6/3/7', '3/1/5/3', '3/3/4/4', '4/3/5/4', '3/4/5/7'],
};
/** The places of a collage in the arrangement of the website. */
function Sheet({
  count: n,
  gap,
  row,
  children,
}: {
  count: number;
  gap: number;
  /** How high a row is. The first one is higher. */
  row: number;
  children: (i: number, style: CSSProperties) => ReactNode;
}) {
  if (n === 8) {
    const style = { gridTemplateColumns: 'repeat(6, 1fr)', gridAutoRows: row * 0.75, gap };
    return (
      <span className="grid w-full" style={style}>
        {spans[8]?.map((gridArea, i) => children(i, { gridArea }))}
      </span>
    );
  }
  return (
    <span className="flex w-full flex-col" style={{ gap }}>
      {collageRows(n).map((places, r) => (
        <span key={places[0]?.at} className="flex" style={{ gap, height: r ? row : row * 1.4 }}>
          {places.map(({ at, wide }) => children(at, { flex: `${wide} 1 0`, minWidth: 0 }))}
        </span>
      ))}
    </span>
  );
}
const tints = ['sage', 'stone', 'sage-light', 'mist', 'stone', 'sage-light', 'sage', 'pollen'];

function Homepage({ section }: { section: Item<'section'> }) {
  const { photos, fileOf } = usePhotos();
  const phone = usePhone();
  const go = useNavigate();
  const [at, setAt] = useState(0);
  const [all, setAll] = useState(false);
  // On a phone the photos open over the collage.
  const [choosing, setChoosing] = useState(false);
  const b = bind(section as Item);
  if (section.data.type !== 'gallery') return null;
  const { collage, photos: chosen } = section.data;
  const slots = Array.from({ length: collage }, (_, i) => chosen[i] ?? null);
  const put = (i: number, id: string | null) =>
    b.set(
      'photos',
      slots.map((s, n) =>
        n === i ? id && { item: id } : s?.item === id && id !== null ? (slots[i] ?? null) : s,
      ),
    );
  const now = photos.find((p) => p.id === slots[at]?.item);
  const added = (p: Photo) => fileOf(p)?.added ?? '';
  const newest = photos.filter((p) => !p.hidden).sort((x, y) => added(y).localeCompare(added(x)));
  const pick = (
    <>
      <p className="-mt-2">
        {phone ? 'Choose a photo for this space.' : 'Drag a photo here, or choose one below.'}
      </p>
      {newest.length ? (
        <div className="grid grid-cols-3 gap-2">
          {(all ? newest : newest.slice(0, 9)).map((p) => {
            const file = fileOf(p);
            return (
              <button
                key={p.id}
                type="button"
                draggable
                aria-pressed={p.id === now?.id}
                aria-label={p.data.caption || file?.description || 'Photo'}
                className="h-[84px] rounded-[10px] bg-sage-light aria-pressed:shadow-[0_0_0_3px_#2c6bb3]"
                onDragStart={(e) => e.dataTransfer.setData('text/plain', p.id)}
                onClick={() => {
                  put(at, p.id);
                  setChoosing(false);
                }}
              >
                {file && <Thumb file={file} />}
              </button>
            );
          })}
        </div>
      ) : (
        <Notice action="Go to Albums" onAction={() => go('/gallery')}>
          The photos come from your albums. Add an album first.
        </Notice>
      )}
      <div className="flex flex-wrap gap-4">
        {newest.length > 9 && !all && (
          <TextButton onClick={() => setAll(true)}>See all photos</TextButton>
        )}
        {slots[at] && (
          <TextButton
            onClick={() => {
              put(at, null);
              setChoosing(false);
            }}
          >
            Leave this space empty
          </TextButton>
        )}
      </div>
    </>
  );
  return (
    <div className="flex items-start gap-6 max-lg:flex-col max-lg:items-stretch">
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <ItemStatus item={section as Item} />
          <Saved />
        </div>
        <Group label="Collage">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {([4, 6, 8, 10] as const).map((n) => (
              <button
                key={n}
                type="button"
                className="card p-2.5"
                aria-pressed={n === collage}
                onClick={() => {
                  b.set('collage', n);
                  setAt(Math.min(at, n - 1));
                }}
              >
                <Sheet count={n} gap={3} row={22}>
                  {(i, style) => (
                    <span
                      key={i}
                      className="rounded-[7px_2px]"
                      style={{ ...style, background: `var(--color-${tints[i % 8]})` }}
                    />
                  )}
                </Sheet>
                <span className="mt-auto text-sm font-medium">{n} photos</span>
              </button>
            ))}
          </div>
        </Group>
        {phone && <span className="small">Tap a space to choose its photo.</span>}
        <div className={phone ? '' : 'panel'}>
          <Sheet count={collage} gap={phone ? 8 : 14} row={phone ? 96 : 170}>
            {(i, style) => {
              const photo = photos.find((p) => p.id === slots[i]?.item);
              const file = fileOf(photo);
              return (
                <button
                  key={i}
                  type="button"
                  aria-pressed={i === at}
                  aria-label={`Space ${i + 1}, ${photo ? photo.data.caption || 'with a photo' : 'empty'}`}
                  className="small flex items-center justify-center rounded-[24px_6px] text-forest aria-pressed:shadow-[0_0_0_3px_#2c6bb3]"
                  style={{
                    ...style,
                    background: `var(--color-${tints[i % 8]})`,
                    ...(file && photoLook(file)),
                  }}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const id = e.dataTransfer.getData('text/plain');
                    if (photos.some((p) => p.id === id)) put(i, id);
                    setAt(i);
                  }}
                  onClick={() => {
                    setAt(i);
                    setChoosing(true);
                  }}
                >
                  {!file && (phone ? i + 1 : `Space ${i + 1}`)}
                </button>
              );
            }}
          </Sheet>
        </div>
        <Notice>
          Visitors only see the spaces with a photo. With none, this part shows only its text.
        </Notice>
      </div>
      <div className="flex flex-col gap-4 lg:w-[380px]">
        {!phone && <Panel title={`Space ${at + 1}`}>{pick}</Panel>}
        {phone && choosing && (
          <Overlay as="sheet" name={`Space ${at + 1}`} onClose={() => setChoosing(false)}>
            <h2 className="dialog-title">Space {at + 1}</h2>
            {pick}
          </Overlay>
        )}
        <Panel title="Text">
          <TextField {...b.text('heading', 'Heading')} long height={70} />
          <TextField {...b.text('intro', 'Intro')} long height={92} />
        </Panel>
      </div>
    </div>
  );
}

/* The screen -------------------------------------------------------------- */

export function Gallery() {
  const { draft, photos } = usePhotos();
  const { album: albumId, photo: photoId } = useParams();
  const [tab, setTab] = useTab<'albums' | 'photos' | 'homepage'>('albums');
  const [params] = useSearchParams();
  const example = params.get('state') === 'upload-failed' ? failedUpload : undefined;
  const [shown, setShown] = useState<'upload' | 'preview' | null>(example ? 'upload' : null);
  const phone = usePhone();
  const go = useNavigate();
  const album = itemsOf(draft, 'album').find((a) => a.id === albumId);
  if (album) {
    const photo = photos.find((p) => p.id === photoId && p.parent_id === album.id);
    return <AlbumScreen key={album.id} album={album} photo={photo} />;
  }
  const section = itemsOf(draft, 'section').find((s) => s.data.type === 'gallery');
  if (phone && shown === 'upload') {
    return <Uploading example={example} onClose={() => setShown(null)} />;
  }
  if (phone && shown === 'preview') {
    return <PhonePreview shown={{ only: ['gallery'] }} onClose={() => setShown(null)} />;
  }
  let body: ReactNode;
  if (tab === 'albums') body = <Albums onUpload={() => setShown('upload')} />;
  else if (tab === 'photos') body = <AllPhotos />;
  else if (section) body = <Homepage section={section} />;
  else {
    body = (
      <Notice action="Go to Pages" onAction={() => go('/pages')}>
        No page shows photos now. Add the “Beyond the code” section to a page first.
      </Notice>
    );
  }
  return (
    <Screen
      title="Gallery"
      right={
        tab !== 'homepage' ? (
          <Button look="main" icon={Upload} onClick={() => setShown('upload')}>
            Upload photos
          </Button>
        ) : (
          <Button icon={Eye} onClick={() => go('/publish?show=site')}>
            Preview the site
          </Button>
        )
      }
      phone={{
        back: '/content',
        ...(tab === 'homepage' && {
          tab: false,
          actions: (
            <>
              <Button onClick={() => setShown('preview')}>Preview</Button>
              <Button look="main" onClick={() => go('/publish')}>
                Publish
              </Button>
            </>
          ),
        }),
      }}
    >
      {phone ? (
        <Segments
          name="Gallery"
          wide
          value={tab}
          options={[
            ['albums', 'Albums'],
            ['photos', 'All photos'],
            ['homepage', 'Homepage'],
          ]}
          onChange={setTab}
        />
      ) : (
        <Tabs
          name="Gallery"
          value={tab}
          tabs={[
            ['albums', 'Albums'],
            ['photos', `All photos, ${photos.length}`],
            ['homepage', 'Homepage'],
          ]}
          onChange={setTab}
        />
      )}
      {phone && tab === 'albums' && (
        <Button look="main" icon={Camera} wide onClick={() => setShown('upload')}>
          Upload photos
        </Button>
      )}
      {body}
      {!phone && shown === 'upload' && (
        <Uploading example={example} onClose={() => setShown(null)} />
      )}
    </Screen>
  );
}
