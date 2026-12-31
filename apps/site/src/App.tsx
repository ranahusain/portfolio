import type { Site } from '@portfolio/content';
import { Page } from '@portfolio/site-ui';
import { useEffect, useState } from 'react';

/** Reads the content in the browser. Published pages will arrive as ready HTML instead. */
export function App() {
  const [site, setSite] = useState<Site | 'waiting' | 'failed'>('waiting');

  useEffect(() => {
    fetch('/api/site')
      .then(async (res) => (res.ok ? ((await res.json()) as Site) : 'failed'))
      .then(setSite, () => setSite('failed'));
  }, []);

  // The browser looked for the #part before it was there.
  useEffect(() => {
    if (typeof site === 'string' || !location.hash) return;
    document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' });
  }, [site]);

  if (site === 'waiting') return null;
  if (site === 'failed') {
    return (
      <main className="mx-auto max-w-xl px-5 py-24">
        <h1 className="t-h2">Hussain Ashraf</h1>
        <p className="mt-4">This page did not load. Please try again in a minute.</p>
      </main>
    );
  }
  return <Page site={site} path={location.pathname} />;
}
