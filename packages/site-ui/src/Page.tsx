import type { Site } from '@portfolio/content';
import { type ReactNode, useEffect } from 'react';
import { Frame } from './Frame.tsx';
import { Button } from './parts.tsx';

const tidy = (path: string) => (path.length > 1 ? path.replace(/\/+$/, '') : path);

/** Stands in for the sections until they are built. */
function Empty({ title }: { title: string }) {
  return (
    <section className="note note-page">
      <h1 className="t-display">{title}</h1>
    </section>
  );
}

function NotFound({ site }: { site: Site }) {
  const { heading, text, button } = site.notFound;
  return (
    <section className="note note-page">
      <h1 className="t-display">{heading}</h1>
      {text && <p className="t-lead">{text}</p>}
      {button && <Button go={button} look="main" />}
    </section>
  );
}

export function BackSoon({ site }: { site: Site }) {
  return (
    <main className="note note-soon">
      <span className="leaf" />
      <h1 className="t-display">Back soon</h1>
      <p className="t-lead">{site.backSoon}</p>
      <div className="buttons">
        {site.email && <Button go={{ text: 'Email me', href: site.email, look: 'main' }} />}
        {site.resume && (
          <Button go={{ text: 'Download resume', href: site.resume, look: 'second' }} />
        )}
      </div>
    </main>
  );
}

/** What belongs to an address. */
export function find(site: Site, address: string): Found {
  const path = tidy(address);
  const page = site.pages.find((p) => p.path === path);
  if (page) {
    const { title, description } = page;
    return { title, description, content: <Empty title={title} /> };
  }
  const { heading, text } = site.notFound;
  return { title: heading, description: text, content: <NotFound site={site} /> };
}
type Found = { title: string; description: string; content: ReactNode };

export function Page({ site, path }: { site: Site; path: string }) {
  const { title, description, content } = find(site, path);
  const whole = title.includes(site.name) ? title : `${title}, ${site.name}`;

  useEffect(() => {
    document.title = whole;
    document.querySelector('meta[name="description"]')?.setAttribute('content', description);
  }, [whole, description]);

  if (site.status === 'back-soon') return <BackSoon site={site} />;
  return <Frame site={site}>{content}</Frame>;
}
