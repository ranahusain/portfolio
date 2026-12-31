import type { Go, Picture, SiteSection } from '@portfolio/content';
import { type ReactNode, useState } from 'react';
import { Button, Photo, TextLink, Titled, videoOf, Words } from './parts.tsx';
import { Section } from './Section.tsx';

/** The 12 sections that can be added to any page. Each has two or three layouts. */

type Of<T extends SiteSection['type']> = Extract<SiteSection, { type: T }>;

const Heading = ({ text, big = false }: { text: string; big?: boolean }) =>
  text ? <h2 className={big ? 't-h1' : 't-h2'}>{text}</h2> : null;

/** The big words on one side, the rest on the other. Without a heading the rest has the whole width. */
const Beside = ({ heading, children }: { heading: string; children: ReactNode }) => (
  <div className={heading ? 'beside' : undefined}>
    <Heading text={heading} big />
    {children}
  </div>
);

function Text({ s }: { s: Of<'text'> }) {
  const [first, ...more] = s.paragraphs;
  const words = (
    <div className="added-words">
      {first && <Words className="t-lead" text={first} />}
      {more.map((p) => (
        <Words key={p} className="soft" text={p} />
      ))}
    </div>
  );
  return (
    <Section look={s} name={`added text-${s.layout}`}>
      {s.layout === 'beside' ? (
        <Beside heading={s.heading}>{words}</Beside>
      ) : (
        <div className="text-column">
          <Heading text={s.heading} />
          {words}
        </div>
      )}
    </Section>
  );
}

/** A photo in its shape. Only a preview has places without a photo. */
function Place({
  picture,
  sizes,
  className,
}: {
  picture: Picture | null;
  sizes: string;
  className: string;
}) {
  return (
    <div className={`added-photo ${className}`}>
      {picture && <Photo picture={picture} sizes={sizes} />}
    </div>
  );
}

function TextPhoto({ s }: { s: Of<'text-photo'> }) {
  const wide = s.layout === 'photo-above';
  return (
    <Section look={s} name={`added text-photo ${s.layout}`}>
      <div className="added-words">
        <Heading text={s.heading} big />
        {s.text && <Words className="t-lead soft" text={s.text} />}
        {s.button && <TextLink {...s.button} />}
      </div>
      {s.photo && (
        <Place
          picture={s.photo.picture}
          className="with-text"
          sizes={wide ? '(width < 1280px) 100vw, 1280px' : '(width < 640px) 100vw, 440px'}
        />
      )}
    </Section>
  );
}

function PhotoRow({ s }: { s: Of<'photo-row'> }) {
  return (
    <Section look={s} name="added">
      <Heading text={s.heading} />
      <div className={`photo-row row-${s.layout}`} data-count={s.photos.length}>
        {s.photos.map((p, i) => (
          <figure key={i}>
            <Place picture={p.picture} className="" sizes="(width < 640px) 100vw, 560px" />
            {p.caption && <figcaption className="t-small soft">{p.caption}</figcaption>}
          </figure>
        ))}
      </div>
    </Section>
  );
}

function Quote({ s }: { s: Of<'quote'> }) {
  const photo = s.layout === 'with-photo' && s.photo;
  return (
    <Section look={s} name="added">
      <figure className={photo ? 'quote quote-photo' : 'quote'}>
        {photo && (
          <Place picture={photo.picture} className="" sizes="(width < 640px) 100vw, 320px" />
        )}
        <div>
          <blockquote className={s.layout === 'large' ? 'quote-large' : 't-h2'}>
            {s.quote}
          </blockquote>
          <figcaption className="t-label">
            <span className="leaf" />
            {[s.name, s.role].filter(Boolean).join(', ')}
          </figcaption>
        </div>
      </figure>
    </Section>
  );
}

function Numbers({ s }: { s: Of<'numbers'> }) {
  return (
    <Section look={s} name="added">
      <Heading text={s.heading} />
      <dl className={`numbers numbers-${s.layout}`}>
        {s.numbers.map((n) => (
          <div key={`${n.number} ${n.label}`}>
            <dt className="t-lead soft">{n.label}</dt>
            <dd>{n.number}</dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}

const leaves = ['sage', 'moss', 'forest', 'pollen'];
const blocks = ['mist', 'sage-light', 'sage', 'forest'];

function Steps({ s }: { s: Of<'steps'> }) {
  if (s.layout === 'blocks') {
    return (
      <Section look={s} name="added">
        <Heading text={s.heading} />
        <ol className="step-blocks">
          {s.steps.map((x, i) => {
            const tone = blocks[i % blocks.length];
            return (
              <li
                key={x.title}
                className="tile"
                data-tone={tone}
                data-dark={tone === 'forest' || undefined}
              >
                <h3 className="t-h3">{x.title}</h3>
                <p>{x.text}</p>
              </li>
            );
          })}
        </ol>
      </Section>
    );
  }
  const list = (
    <ol className={`steps-${s.layout}`}>
      {s.steps.map((x, i) => (
        <li key={x.title}>
          <span className="leaf" data-tone={leaves[i % leaves.length]} />
          <div>
            <h3 className="t-h3">{x.title}</h3>
            <p className="t-small soft">{x.text}</p>
          </div>
        </li>
      ))}
    </ol>
  );
  return (
    <Section look={s} name="added">
      {s.layout === 'stem-down' ? (
        <Beside heading={s.heading}>{list}</Beside>
      ) : (
        <>
          <Heading text={s.heading} />
          {list}
        </>
      )}
    </Section>
  );
}

function List({ s }: { s: Of<'list'> }) {
  const items = (
    <ul className={`list-${s.layout}`}>
      {s.items.map((x) => (
        <li key={x.title}>
          <span className="leaf" />
          <div>
            <h3 className="t-h3">{x.title}</h3>
            {x.text && <p className="soft">{x.text}</p>}
          </div>
        </li>
      ))}
    </ul>
  );
  return (
    <Section look={s} name="added">
      {s.layout === 'beside' ? (
        <Beside heading={s.heading}>{items}</Beside>
      ) : (
        <>
          <Heading text={s.heading} big />
          {items}
        </>
      )}
    </Section>
  );
}

const cardTones = ['sage-light', 'stone', 'sage'];

function Cards({ s }: { s: Of<'cards'> }) {
  const link = (go: Go | null) => go && <TextLink text={go.text} href={go.href} />;
  return (
    <Section look={s} name="added">
      <Heading text={s.heading} />
      <ul className={`added-cards cards-${s.layout}`}>
        {s.cards.map((c, i) => {
          const tone = cardTones[i % cardTones.length];
          return s.layout === 'rows' ? (
            <li key={c.title}>
              <span className="card-shape" data-tone={tone} />
              <h3 className="t-h2">{c.title}</h3>
              <p className="soft">{c.text}</p>
              {link(c.button)}
            </li>
          ) : (
            <li key={c.title} className="tile" data-tone={tone}>
              <h3 className="t-h2">{c.title}</h3>
              {c.text && <p>{c.text}</p>}
              {link(c.button)}
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

/** Nothing comes from the video service before someone presses play. */
function Video({ s }: { s: Of<'video'> }) {
  const [playing, setPlaying] = useState(false);
  const { from, href, player } = videoOf(s.address);
  const inside = (
    <>
      {s.cover && <Photo picture={s.cover} sizes="(width < 1280px) 100vw, 1280px" />}
      <span className="play">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 3.5 20 12 6 20.5Z" />
        </svg>
      </span>
    </>
  );
  return (
    <Section look={s} name={`added video-${s.layout}`}>
      <div className="added-words">
        <Heading text={s.title} big />
        {s.text && <p className="soft">{s.text}</p>}
      </div>
      <div className="added-words">
        <div className="video">
          {playing && player ? (
            <iframe
              src={player}
              title={s.title}
              allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
              allowFullScreen
            />
          ) : player ? (
            <button type="button" aria-label={`Play “${s.title}”`} onClick={() => setPlaying(true)}>
              {inside}
            </button>
          ) : (
            <a href={href} rel="noopener" aria-label={`Watch “${s.title}”`}>
              {inside}
            </a>
          )}
        </div>
        {from && <p className="t-small soft">Opens from {from} only after you press play.</p>}
      </div>
    </Section>
  );
}

function CodeLink({ s }: { s: Of<'code-link'> }) {
  const github = /^https?:\/\/(www\.)?github\.com\//.test(s.href);
  if (s.layout === 'row') {
    return (
      <Section look={s} name="added code-row">
        <div>
          <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
            <path d="m16 18 6-6-6-6M8 6l-6 6 6 6" />
          </svg>
          <div>
            <h2 className="t-h3">{s.heading}</h2>
            {s.text && <p className="t-small soft">{s.text}</p>}
          </div>
          <TextLink text="Read the code" href={s.href} />
        </div>
      </Section>
    );
  }
  return (
    <Section look={s} name="added">
      <div className="code-panel">
        <div>
          <h2 className="t-h2">{s.heading}</h2>
          {s.text && <p className="soft">{s.text}</p>}
          <p className="t-small soft code-address">{s.href.replace(/^https?:\/\/(www\.)?/, '')}</p>
        </div>
        <Button
          go={{ text: github ? 'Open on GitHub' : 'Read the code', href: s.href, look: 'main' }}
        />
      </div>
    </Section>
  );
}

function ButtonStrip({ s }: { s: Of<'button-strip'> }) {
  return (
    <Section look={s} name={`added strip strip-${s.layout}`}>
      <Heading text={s.heading} />
      <div className="buttons">
        {s.buttons.map((b) => (
          <Button key={b.text} go={b} />
        ))}
      </div>
    </Section>
  );
}

function Columns({ s }: { s: Of<'columns'> }) {
  return (
    <Section look={s} name="added">
      <Heading text={s.heading} />
      <div className={`columns columns-${s.layout}`}>
        {s.columns.map((c) => (
          <Titled key={c.title} {...c} />
        ))}
      </div>
    </Section>
  );
}

export function Added({ s }: { s: SiteSection }) {
  switch (s.type) {
    case 'text':
      return <Text s={s} />;
    case 'text-photo':
      return <TextPhoto s={s} />;
    case 'photo-row':
      return <PhotoRow s={s} />;
    case 'quote':
      return <Quote s={s} />;
    case 'numbers':
      return <Numbers s={s} />;
    case 'steps':
      return <Steps s={s} />;
    case 'list':
      return <List s={s} />;
    case 'cards':
      return <Cards s={s} />;
    case 'video':
      return <Video s={s} />;
    case 'code-link':
      return <CodeLink s={s} />;
    case 'button-strip':
      return <ButtonStrip s={s} />;
    case 'columns':
      return <Columns s={s} />;
    default:
      return null;
  }
}
