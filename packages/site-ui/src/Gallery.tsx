import { collageRows, type Picture, type SiteAlbum, type Slot } from '@portfolio/content';
import { type KeyboardEvent, type MouseEvent, type TouchEvent, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Anchor, Photo } from './parts.tsx';
import { Section } from './Section.tsx';

const arrows = {
  back: 'M15 5L8 12L15 19',
  next: 'M9 5L16 12L9 19',
  close: 'M6 6L18 18M18 6L6 18',
  left: 'M20 12H5M11 6L5 12L11 18',
};
const Icon = ({ name }: { name: keyof typeof arrows }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
    <path d={arrows[name]} />
  </svg>
);

/** Runs a change with the photo moving between its two places, where the browser can. */
function moving(photo: HTMLElement | null | undefined, change: () => HTMLElement | null) {
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!photo || calm || !document.startViewTransition || !photo.closest('[data-move~="photos"]')) {
    change();
    return;
  }
  photo.style.viewTransitionName = 'photo';
  let after: HTMLElement | null = null;
  const run = document.startViewTransition(() => {
    photo.style.viewTransitionName = '';
    after = change();
    if (after) after.style.viewTransitionName = 'photo';
  });
  const end = () => {
    if (after) after.style.viewTransitionName = '';
  };
  run.finished.then(end, end);
}

/** Gets the large photo ready, so it does not open as an empty box. On a slow line it opens anyway. */
function load(picture: Picture | undefined) {
  if (!picture) return;
  const image = new Image();
  image.sizes = '100vw';
  image.srcset = picture.srcSet;
  image.src = picture.src;
  const late = new Promise((done) => setTimeout(done, 600));
  return Promise.race([image.decode().catch(() => {}), late]);
}

/** The photos of a collage or an album. Pressing one opens it over the whole screen. */
export function useViewer(slots: Slot[]) {
  const dialog = useRef<HTMLDialogElement>(null);
  const large = useRef<HTMLDivElement>(null);
  const buttons = useRef(new Map<number, HTMLButtonElement>());
  const touch = useRef<number | null>(null);
  const [at, setAt] = useState(0);
  // The large photo is only loaded for someone who opens it.
  const [used, setUsed] = useState(false);
  const shown = slots.flatMap((s, i) => (s.picture ? [{ ...s, picture: s.picture, i }] : []));
  const now = shown[at];

  const small = (i: number | undefined) =>
    i === undefined ? null : (buttons.current.get(i)?.querySelector('img') ?? null);
  const beside = (n: number) => shown[(n + shown.length) % shown.length]?.picture;
  const open = async (i: number) => {
    const n = shown.findIndex((s) => s.i === i);
    await load(shown[n]?.picture);
    moving(small(i), () => {
      flushSync(() => {
        setAt(n);
        setUsed(true);
      });
      dialog.current?.showModal();
      return large.current?.querySelector('img') ?? null;
    });
    load(beside(n + 1));
    load(beside(n - 1));
  };
  const close = () =>
    moving(large.current?.querySelector('img'), () => {
      dialog.current?.close();
      const from = now && buttons.current.get(now.i);
      from?.focus();
      return small(now?.i);
    });
  const move = (by: number) => {
    setAt((at + by + shown.length) % shown.length);
    load(beside(at + by * 2));
  };

  const keys = (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft') move(-1);
    if (e.key === 'ArrowRight') move(1);
  };
  const outside = (e: MouseEvent) => {
    if (e.target === dialog.current || e.target === large.current) close();
  };
  const swipe = (e: TouchEvent) => {
    const from = touch.current;
    touch.current = null;
    const by = (e.changedTouches[0]?.clientX ?? 0) - (from ?? 0);
    if (from !== null && Math.abs(by) > 50 && shown.length > 1) move(by > 0 ? -1 : 1);
  };

  const button = (slot: Slot, i: number, sizes: string) =>
    slot.picture && (
      <button
        type="button"
        className="place-box"
        ref={(el) => {
          if (el) buttons.current.set(i, el);
          else buttons.current.delete(i);
        }}
        onClick={() => open(i)}
        aria-label={`Open photo: ${slot.picture.alt}`}
      >
        <Photo picture={slot.picture} sizes={sizes} />
      </button>
    );
  const place = (slot: Slot, i: number, sizes: string) => (
    <figure key={i} className={`place place-${i + 1}`}>
      {button(slot, i, sizes) ?? <div className="place-box" />}
      {slot.caption && <figcaption className="t-small soft">{slot.caption}</figcaption>}
    </figure>
  );

  const viewer = now && (
    <dialog
      ref={dialog}
      className="viewer"
      aria-label="Photo"
      onKeyDown={keys}
      onClick={outside}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onTouchStart={(e) => {
        touch.current = e.touches.length === 1 ? (e.touches[0]?.clientX ?? null) : null;
      }}
      onTouchEnd={swipe}
    >
      <p className="viewer-count" aria-live="polite">
        {at + 1} of {shown.length}
      </p>
      <button type="button" className="viewer-close" onClick={close} aria-label="Close">
        <Icon name="close" />
      </button>
      <div ref={large} className="viewer-photo">
        {used && <Photo key={now.picture.src} picture={now.picture} sizes="100vw" first />}
      </div>
      {shown.length > 1 && (
        <>
          <button type="button" className="viewer-back" onClick={() => move(-1)}>
            <Icon name="back" />
            <span className="hidden-text">Previous photo</span>
          </button>
          <button type="button" className="viewer-next" onClick={() => move(1)}>
            <Icon name="next" />
            <span className="hidden-text">Next photo</span>
          </button>
        </>
      )}
      <p className="viewer-caption">{now.caption}</p>
    </dialog>
  );
  return { place, button, viewer };
}

/** With 8 photos it is the arrangement from the design. Other numbers make full rows. */
export function Collage({ slots }: { slots: Slot[] }) {
  const { place, viewer } = useViewer(slots);
  if (!slots.length) return null;
  const places = slots.map((s, i) => place(s, i, '(width < 640px) 100vw, 700px'));
  if (slots.length !== 8) {
    return (
      <div className="collage collage-rows">
        {collageRows(slots.length).map((row) => (
          <div key={row[0]?.at} className="collage-row">
            {row.map(({ at, wide }) => (
              <div
                key={at}
                // On a phone this one would be alone in the last row.
                className={`collage-cell ${at === slots.length - 1 && at % 2 ? 'collage-last' : ''}`}
                style={{ flexGrow: wide }}
              >
                {places[at]}
              </div>
            ))}
          </div>
        ))}
        {viewer}
      </div>
    );
  }
  const [stage, tech, team, competition, university, behind, committee, favourite] = places;
  return (
    <div className="collage collage-eight">
      <div className="collage-left">
        {stage}
        <div className="collage-row">
          {university}
          <div className="collage-stack">
            {behind}
            {committee}
          </div>
        </div>
      </div>
      <div className="collage-right">
        {tech}
        <div className="collage-row">
          {team}
          {competition}
        </div>
        {favourite}
      </div>
      {viewer}
    </div>
  );
}

export function Album({ album, next }: { album: SiteAlbum; next: SiteAlbum | undefined }) {
  const { place, viewer } = useViewer(album.photos);
  return (
    <Section look={{ background: 'paper' }} name="album">
      <Anchor href="/gallery" className="album-back">
        <Icon name="left" />
        Gallery
      </Anchor>
      <h1 className="t-h1">{album.name}</h1>
      {album.story && <p className="t-lead soft">{album.story}</p>}
      {album.about && <p className="t-small soft">{album.about}</p>}
      <div className="album-photos">
        {album.photos.map((s, i) => place(s, i, '(width < 640px) 100vw, 850px'))}
      </div>
      {viewer}
      {next && (
        <Anchor href={next.path} className="next-link album-next">
          <span>
            <span className="t-small soft">Next album</span>
            <span className="t-h3">{next.name}</span>
          </span>
          <Icon name="next" />
        </Anchor>
      )}
    </Section>
  );
}
