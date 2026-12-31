import type { Site } from '@portfolio/content';
import { type ReactNode, useEffect, useRef } from 'react';
import { Anchor, Button } from './parts.tsx';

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

export function Header({ site }: { site: Site }) {
  const { name, menu, button } = site.header;
  return (
    <header className="site-header">
      <Anchor href="/" className="site-name">
        {name}
      </Anchor>
      <nav className="site-links" aria-label="Main">
        <ul>
          {menu.map((m) => (
            <li key={m.text}>
              <a href={m.href}>{m.text}</a>
            </li>
          ))}
        </ul>
      </nav>
      <div className="site-actions">
        {button && <Button go={button} look="second" />}
        <Menu site={site} />
      </div>
    </header>
  );
}

export function Footer({ site }: { site: Site }) {
  const { left, right, year, links } = site.footer;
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
        {year && right && `, ${new Date().getFullYear()}`}
      </p>
    </footer>
  );
}

/** The kinds of movement that are switched on, for the styles to read. */
const moves = (m: Site['movement']) =>
  [
    m.amount === 'full' && m.holdProjects && 'hold',
    m.amount !== 'off' && m.drawStems && 'stems',
    m.amount !== 'off' && m.openPhotos && 'photos',
    m.hover && 'hover',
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
      <Header site={site} />
      <main id="content" tabIndex={-1}>
        {children}
      </main>
      <Footer site={site} />
    </div>
  );
}
