import type { Site } from '@portfolio/content';
import { type ReactNode, useEffect, useRef, useSyncExternalStore } from 'react';
import { Anchor, Button, Photo } from './parts.tsx';
import { useToday } from './today.ts';

function Menu({ site }: { site: Site }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = () => dialog.current?.close();

  useEffect(() => {
    // Turning a tablet can make room for the normal menu.
    const wide = window.matchMedia('(min-width: 1024px)');
    const change = () => wide.matches && dialog.current?.close();
    wide.addEventListener('change', change);
    return () => wide.removeEventListener('change', change);
  }, []);

  return (
    <>
      <button
        type="button"
        className="menu-button"
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        Menu
      </button>
      <dialog ref={dialog} className="menu" aria-label="Menu">
        <div className="menu-top">
          <span className="site-name">{site.header.name}</span>
          <button type="button" className="menu-button menu-close" onClick={close}>
            Close
          </button>
        </div>
        <nav aria-label="Main">
          <ul>
            {site.header.menu.map((m) => (
              <li key={m.text}>
                <a href={m.href} onClick={close}>
                  {m.text}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </dialog>
    </>
  );
}

/** One line above the header. It comes and goes on its days, without publishing again. */
export function Announcement({ site, always = false }: { site: Site; always?: boolean }) {
  const today = useToday(site);
  const bar = site.announcement;
  if (!bar) return null;
  const { text, href, from, until } = bar;
  if (!always && ((from && today < from) || (until && today > until))) return null;
  return (
    <aside className="announcement" aria-label="Announcement">
      {href ? <Anchor href={href}>{text}</Anchor> : text}
    </aside>
  );
}

export function Header({ site }: { site: Site }) {
  const { name, logo, menu, button } = site.header;
  // More than seven don't fit beside the button on a small laptop.
  const first = menu.length > 7 ? menu.slice(0, 6) : menu;
  const rest = menu.slice(first.length);
  return (
    <header className="site-header">
      <Anchor href="/" className="site-name">
        {logo ? (
          <Photo picture={{ ...logo, alt: name }} sizes="240px" first className="site-logo" />
        ) : (
          name
        )}
      </Anchor>
      <nav className="site-links" aria-label="Main">
        <ul>
          {first.map((m) => (
            <li key={m.text}>
              <a href={m.href}>{m.text}</a>
            </li>
          ))}
          {rest.length > 0 && (
            <li>
              <details
                className="more-links"
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false;
                }}
              >
                <summary>More</summary>
                <ul>
                  {rest.map((m) => (
                    <li key={m.text}>
                      <a href={m.href}>{m.text}</a>
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          )}
        </ul>
      </nav>
      <div className="site-actions">
        {button && <Button go={button} look="second" />}
        <Menu site={site} />
      </div>
    </header>
  );
}

const never = () => () => {};

/** This year. A ready page first shows the year it was made in, so waking it up finds the same text. */
const useYear = () =>
  useSyncExternalStore(
    never,
    () => new Date().getFullYear(),
    () =>
      typeof document === 'undefined'
        ? new Date().getFullYear()
        : Number(document.documentElement.dataset.year),
  );

export function Footer({ site }: { site: Site }) {
  const { left, right, year, links } = site.footer;
  const now = useYear();
  return (
    <footer className="site-footer t-small">
      <p>{left}</p>
      {links.length > 0 && (
        <ul>
          {links.map((l) => (
            <li key={l.text}>
              <Anchor href={l.href}>{l.text}</Anchor>
            </li>
          ))}
        </ul>
      )}
      <p className="site-made">
        {right}
        {year && right && `, ${now}`}
      </p>
    </footer>
  );
}

/** The kinds of movement that are switched on, for the styles to read. */
const moves = (m: Site['movement']) =>
  [
    m.amount !== 'off' && m.smoothScroll && 'smooth',
    m.amount === 'full' && m.holdProjects && 'hold',
    m.amount !== 'off' && m.drawStems && 'stems',
    m.amount !== 'off' && m.openPhotos && 'photos',
    m.amount !== 'off' && m.hover && 'hover',
  ]
    .filter(Boolean)
    .join(' ');

/** The header and footer around every page. */
export function Frame({ site, children }: { site: Site; children: ReactNode }) {
  return (
    <div className="site" data-move={moves(site.movement)}>
      <a href="#content" className="skip button button-main">
        Skip to the content
      </a>
      <Announcement site={site} />
      <Header site={site} />
      <main id="content" tabIndex={-1}>
        {children}
      </main>
      <Footer site={site} />
    </div>
  );
}
