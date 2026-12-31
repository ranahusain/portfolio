import type { Site } from '@portfolio/content';
import { type ReactNode, useEffect } from 'react';
import { Frame } from './Frame.tsx';
import { Album } from './Gallery.tsx';
import { Button } from './parts.tsx';
import { Story } from './Story.tsx';
import { AnySection } from './sections.tsx';

const tidy = (path: string) => (path.length > 1 ? path.replace(/\/+$/, '') : path);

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
    const { title, description, sections } = page;
    const content = sections.map((s) => <AnySection key={s.key} s={s} site={site} />);
    return { title, description, content };
  }
  const story = site.stories.find((s) => s.path === path);
  if (story) return { ...story, content: <Story story={story} /> };
  const at = site.albums.findIndex((a) => a.path === path);
  const album = site.albums[at];
  if (album) {
    const next = site.albums[(at + 1) % site.albums.length];
    return {
      title: album.name,
      description: album.story,
      content: <Album album={album} next={next === album ? undefined : next} />,
    };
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
