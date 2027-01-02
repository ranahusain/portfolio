import { countVisit, Page } from '@portfolio/site-ui';
import type { Wake } from '@portfolio/site-ui/publish';
import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('The page has no #root element.');

const ready = document.getElementById('wake')?.textContent;
if (ready) {
  const { site, path } = JSON.parse(ready) as Wake;
  hydrateRoot(
    root,
    <StrictMode>
      <Page site={site} path={path} />
    </StrictMode>,
  );
  countVisit(path);
} else {
  // Nothing is published here, such as on your own computer.
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
