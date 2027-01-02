import { openResume, type Site } from '@portfolio/content';
import { type ReactNode, useEffect, useId, useState } from 'react';
import { Frame } from './Frame.tsx';
import { Album } from './Gallery.tsx';
import { Anchor, Button } from './parts.tsx';
import { Story } from './Story.tsx';
import { AnySection } from './sections.tsx';
import stack from './stack.webp';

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

/** To read it now, or to keep it. */
function ResumeButtons({ site: { resume } }: { site: Site }) {
  return (
    resume && (
      <>
        <Button go={{ text: 'View resume', href: openResume(resume), look: 'second' }} />
        <Button go={{ text: 'Download resume', href: resume, look: 'second' }} />
      </>
    )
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
        <ResumeButtons site={site} />
      </div>
    </main>
  );
}

/** These draw the main heading of a page themselves. */
const titled = new Set<string>(['hero', 'all-projects', 'albums']);

/** What an answer to the password can be. The server gives these. */
type Trouble = 'wrong' | 'too-many' | 'offline';
const troubles: Record<Trouble, string> = {
  wrong: 'That password isn’t right. Check for capital letters and try again.',
  'too-many': 'Too many wrong tries. Wait 15 minutes, then try again.',
  offline: 'That didn’t work. Check your internet and try again.',
};

/** The password page on the website itself. The server looks at the password. */
function Door({ site }: { site: Site }) {
  const [trouble, setTrouble] = useState<Trouble | null>(null);
  const open = async (password: string) => {
    setTrouble(null);
    const status = await fetch('/api/open', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    }).then(
      (res) => res.status,
      () => 0,
    );
    if (status === 200) location.reload();
    else setTrouble(status === 401 ? 'wrong' : status === 429 ? 'too-many' : 'offline');
  };
  return <PrivatePage site={site} trouble={trouble} onOpen={open} />;
}

/** Shown to everyone without the password. */
export function PrivatePage({
  site,
  trouble = null,
  onOpen,
}: {
  site: Site;
  trouble?: Trouble | null;
  onOpen?: (password: string) => void;
}) {
  const id = useId();
  const [shown, setShown] = useState(false);
  const [first = site.name] = site.name.split(' ');
  return (
    <div className="site">
      <header className="site-header">
        <span className="site-name">{site.header.name}</span>
      </header>
      <main className="private">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onOpen?.(String(new FormData(e.currentTarget).get('password') ?? ''));
          }}
        >
          <h1 className="t-display">This site is private for now</h1>
          <p className="t-lead private-lead">Type the password {first} gave you.</p>
          <div className="private-field">
            <label className="t-label" htmlFor={id}>
              Password
            </label>
            <span className="private-box">
              <input
                id={id}
                name="password"
                type={shown ? 'text' : 'password'}
                autoComplete="current-password"
                required
                aria-invalid={Boolean(trouble)}
                aria-describedby={trouble ? `${id}-error` : undefined}
              />
              <button
                type="button"
                aria-label={shown ? 'Hide the password' : 'Show the password'}
                aria-pressed={shown}
                onClick={() => setShown(!shown)}
              >
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                  <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
              </button>
            </span>
            <div role="alert">
              {trouble && (
                <p id={`${id}-error`} className="t-small private-error">
                  {troubles[trouble]}
                </p>
              )}
            </div>
          </div>
          <div className="buttons">
            <button type="submit" className="button button-main" disabled={trouble === 'too-many'}>
              Open the site
            </button>
            <ResumeButtons site={site} />
          </div>
          {site.email && (
            <p className="t-small private-lead">
              No password? Write to{' '}
              <Anchor href={site.email} className="private-mail">
                {site.email.replace('mailto:', '')}
              </Anchor>
            </p>
          )}
        </form>
        <div className="private-picture">
          <img src={stack} alt="" />
        </div>
      </main>
    </div>
  );
}

/** The title for the browser tab and for search engines. */
export const wholeTitle = (site: Site, title: string) =>
  title.includes(site.name) ? title : `${title}, ${site.name}`;

/** What belongs to an address. */
export function find(site: Site, address: string): Found {
  const path = tidy(address);
  const page = site.pages.find((p) => p.path === path);
  if (page) {
    const { title, description, sections } = page;
    const content = (
      <>
        {!sections.some((s) => titled.has(s.type)) && <h1 className="hidden-text">{title}</h1>}
        {sections.map((s) => (
          <AnySection key={s.key} s={s} site={site} />
        ))}
      </>
    );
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
  const whole = site.status === 'online' ? wholeTitle(site, title) : site.name;

  useEffect(() => {
    document.title = whole;
    document.querySelector('meta[name="description"]')?.setAttribute('content', description);
  }, [whole, description]);

  const look = site.theme && <style>{site.theme}</style>;
  return (
    <>
      {look}
      {site.status === 'back-soon' ? (
        <BackSoon site={site} />
      ) : site.status === 'private' ? (
        <Door site={site} />
      ) : (
        <Frame site={site}>{content}</Frame>
      )}
    </>
  );
}
