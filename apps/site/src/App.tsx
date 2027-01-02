import type { Site } from '@portfolio/content';
import { Page } from '@portfolio/site-ui';
import { useEffect, useState } from 'react';

/** A private preview has its code in the address: /p/<code>, and then the normal path. */
const inPreview = location.pathname.match(/^\/p\/([\w-]+)(\/.*)?$/);
const start = inPreview ? `/p/${inPreview[1]}` : '';
const path = inPreview ? (inPreview[2] ?? '/') : location.pathname;

/** Links stay inside the preview. Files and other websites open as always. */
function stayInside(e: MouseEvent) {
  const link = (e.target as Element).closest('a');
  const to = link?.getAttribute('href') ?? '';
  if (!link || !/^\/(?!\/|resume\/|photos\/)/.test(to) || to.startsWith(`${start}/`)) return;
  link.href = start + to;
}

/** Reads the draft in the browser. Published pages arrive as ready HTML instead. */
export function App() {
  const [site, setSite] = useState<Site | 'waiting' | 'failed' | 'closed'>('waiting');

  useEffect(() => {
    fetch(inPreview ? `/api/preview/${inPreview[1]}` : '/api/site')
      .then(async (res) => {
        if (res.ok) {
          const site = (await res.json()) as Site;
          // The link of a preview is a key already, so it needs no password on top.
          return inPreview && site.status === 'private'
            ? { ...site, status: 'online' as const }
            : site;
        }
        return inPreview && res.status === 404 ? 'closed' : 'failed';
      })
      .then(setSite, () => setSite('failed'));
  }, []);

  useEffect(() => {
    if (!inPreview) return;
    // Before the click, so opening in a new tab works too.
    for (const name of ['pointerdown', 'keydown', 'click'] as const) {
      document.addEventListener(name, stayInside as EventListener, true);
    }
  }, []);

  // The browser looked for the #part before it was there.
  useEffect(() => {
    if (typeof site === 'string' || !location.hash) return;
    document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' });
  }, [site]);

  if (site === 'waiting') return null;
  if (site === 'closed') {
    return (
      <main className="mx-auto max-w-xl px-5 py-24">
        <h1 className="t-h2">This preview is closed</h1>
        <p className="mt-4">
          Ask for a new link, or{' '}
          <a href="/" className="text-link">
            visit the site
          </a>
          .
        </p>
      </main>
    );
  }
  if (site === 'failed') {
    return (
      <main className="mx-auto max-w-xl px-5 py-24">
        <h1 className="t-h2">Hussain Ashraf</h1>
        <p className="mt-4">This page did not load. Please try again in a minute.</p>
      </main>
    );
  }
  return <Page site={site} path={path} />;
}
