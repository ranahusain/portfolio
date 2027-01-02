import type { SiteSection } from '@portfolio/content';
import { useState } from 'react';
import { Photo, videoOf } from './parts.tsx';

type Cover = Extract<SiteSection, { type: 'video' }>['cover'];

/** A video that loads nothing from YouTube or Vimeo before it is pressed. */
export function Player({
  title,
  address,
  cover,
}: {
  title: string;
  address: string;
  cover?: Cover;
}) {
  const [playing, setPlaying] = useState(false);
  const { from, href, player } = videoOf(address);
  const inside = (
    <>
      {cover && <Photo picture={cover} sizes="(width < 1280px) 100vw, 1280px" />}
      <span className="play">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 3.5 20 12 6 20.5Z" />
        </svg>
      </span>
    </>
  );
  return (
    <div className="added-words">
      <div className="video">
        {playing && player ? (
          <iframe
            src={player}
            title={title}
            allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
            allowFullScreen
          />
        ) : player ? (
          <button type="button" aria-label={`Play “${title}”`} onClick={() => setPlaying(true)}>
            {inside}
          </button>
        ) : (
          <a href={href} rel="noopener" aria-label={`Watch “${title}”`}>
            {inside}
          </a>
        )}
      </div>
      {from && <p className="t-small soft">Opens from {from} only after you press play.</p>}
    </div>
  );
}
