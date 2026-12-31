import type { Go, Picture } from '@portfolio/content';
import type { CSSProperties, ReactNode } from 'react';

/** The parts that every section uses. */

const outside = (href: string) => /^https?:/.test(href);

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
    <a href={href} className={className} {...(outside(href) && { rel: 'noopener' })}>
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
