import { type Go, type Picture, readParts, type Word } from '@portfolio/content';
import type { CSSProperties, ReactNode } from 'react';

/** The parts that every section uses. */

const outside = (href: string) => /^https?:/.test(href);
/** A file to read gets its own tab, so the website stays open. */
const toRead = (href: string) => href.endsWith('.pdf?open');

export function Anchor({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <a
      href={href}
      className={className}
      {...(outside(href) && { rel: 'noopener' })}
      {...(toRead(href) && { rel: 'noopener', target: '_blank' })}
    >
      {children}
    </a>
  );
}

export function Button({ go, look = go.look }: { go: Go; look?: 'main' | 'second' | 'light' }) {
  return (
    <Anchor href={go.href} className={`button button-${look}`}>
      {go.text}
    </Anchor>
  );
}

export function TextLink({ text, href }: { text: string; href: string }) {
  return (
    <Anchor href={href} className="text-link">
      {text}
    </Anchor>
  );
}

/** A picture in the right size for each screen. Its box gives the shape, and focus what stays in view. */
export function Photo({
  picture,
  sizes,
  className = '',
  first = false,
  style,
}: {
  picture: Picture;
  /** How wide it is drawn, in the words of the HTML sizes attribute. */
  sizes: string;
  className?: string;
  /** For the first picture of a page, which should not wait. */
  first?: boolean;
  style?: CSSProperties;
}) {
  return (
    <img
      className={`photo ${className}`}
      src={picture.src}
      srcSet={picture.srcSet || undefined}
      sizes={picture.srcSet ? sizes : undefined}
      width={picture.width}
      height={picture.height}
      alt={picture.alt}
      loading={first ? 'eager' : 'lazy'}
      fetchPriority={first ? 'high' : 'auto'}
      decoding="async"
      style={{ objectPosition: picture.focus, ...style }}
    />
  );
}

/** Where a video can be watched, and the address of its player. */
export function videoOf(address: string) {
  const youtube = address.match(/(?:youtu\.be\/|v=|shorts\/|embed\/)([\w-]{11})/)?.[1];
  const vimeo = address.match(/vimeo\.com\/(?:video\/)?(\d+)/)?.[1];
  if (youtube) {
    return {
      from: 'YouTube',
      href: `https://www.youtube.com/watch?v=${youtube}`,
      player: `https://www.youtube-nocookie.com/embed/${youtube}?autoplay=1`,
    };
  }
  if (vimeo) {
    return {
      from: 'Vimeo',
      href: `https://vimeo.com/${vimeo}`,
      player: `https://player.vimeo.com/video/${vimeo}?autoplay=1&dnt=1`,
    };
  }
  return { from: '', href: address, player: null };
}

/** A titled text, as used for details, decisions and facts. */
export function Titled({ title, text }: { title: string; text: string }) {
  return (
    <div className="titled">
      <h3 className="t-h3">{title}</h3>
      <p>{text}</p>
    </div>
  );
}

export const joined = (words: string[]) =>
  words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')}, and ${words.at(-1)}`;

const inline = (words: Word[]): ReactNode =>
  words.map((w, i) => {
    const key = `${i}`;
    if (w.is === 'text') return w.text;
    if (w.is === 'bold') return <strong key={key}>{inline(w.words)}</strong>;
    if (w.is === 'italic') return <em key={key}>{inline(w.words)}</em>;
    return (
      <Anchor key={key} href={w.href} className="text-link">
        {inline(w.words)}
      </Anchor>
    );
  });

/** Text that may hold bold, italic, links and lists. One plain line is one paragraph, as before. */
export function Words({ text, className }: { text: string; className?: string }) {
  const parts = readParts(text);
  const [first] = parts;
  if (parts.length === 1 && first?.is === 'text' && first.lines.length === 1) {
    return <p className={className}>{inline(first.lines[0] ?? [])}</p>;
  }
  return (
    <div className={className}>
      {parts.map((p, i) => {
        const key = `${i}`;
        const lines = p.lines.map((l, n) => ({ key: `${n}`, words: inline(l) }));
        if (p.is === 'text') return lines.map((l) => <p key={key + l.key}>{l.words}</p>);
        return (
          <ul key={key} className="words-list">
            {lines.map((l) => (
              <li key={l.key}>{l.words}</li>
            ))}
          </ul>
        );
      })}
    </div>
  );
}
