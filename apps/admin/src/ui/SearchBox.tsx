import { Icon, TextField } from '@portfolio/admin-ui';
import { Search } from 'lucide-react';
import { type KeyboardEvent, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { pathOf, placeOf, places, subOf, titleOf } from '../store/names.ts';
import { getState, useStore } from '../store/store.ts';

type Found = { key: string; group: string; title: string; sub: string; path: string };
const plain = (t: string) =>
  t
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9 ]/g, '');

function search(text: string): Found[] {
  const words = plain(text).trim();
  if (!words) return [];
  const { draft } = getState();
  const screens = places
    .filter((p) => plain(p.name).includes(words))
    .map((p) => ({ key: p.path, group: 'Screens', title: p.name, sub: 'Screen', path: p.path }));
  const items = draft
    .filter((i) => !['section', 'theme', 'photo'].includes(i.kind))
    .map((i) => ({ i, title: titleOf(i, draft), all: plain(JSON.stringify(i.data)) }))
    .filter(({ title, all }) => plain(title).includes(words) || all.includes(words))
    .sort((a, b) => Number(plain(b.title).includes(words)) - Number(plain(a.title).includes(words)))
    .map(({ i, title }) => ({
      key: i.id,
      group: placeOf(i.kind).name,
      title,
      sub: subOf(i),
      path: pathOf(i),
    }));
  const groups = Map.groupBy([...items, ...screens].slice(0, 12), (f) => f.group);
  return [...groups.values()].flat();
}

export function SearchBox({ onDone }: { onDone: () => void }) {
  const [text, setText] = useState('');
  const [at, setAt] = useState(0);
  const go = useNavigate();
  const { draft } = useStore();
  const found = useMemo(() => search(text), [text, draft]);
  const open = (path: string | undefined) => {
    if (!path) return;
    onDone();
    go(path);
  };
  const key = (e: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!step || !found.length) return;
    e.preventDefault();
    setAt((at + step + found.length) % found.length);
  };
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: moves through the results below the field
    <div className="flex flex-col gap-2" onKeyDown={key}>
      <TextField
        label="Find a project, role or page"
        hideLabel
        icon={Search}
        placeholder="Find a project, role or page"
        value={text}
        autoFocus
        onChange={(t) => {
          setText(t);
          setAt(0);
        }}
        onEnter={() => open(found[at]?.path)}
      />
      {found.map((f, i) => (
        <div key={f.key}>
          {f.group !== found[i - 1]?.group && <div className="small px-3 pt-1.5">{f.group}</div>}
          <button
            type="button"
            className={`flex min-h-[52px] w-full items-center gap-3 rounded-lg px-3 py-1.5 ${i === at ? 'bg-[#edf2e5]' : ''}`}
            onClick={() => open(f.path)}
            onPointerEnter={() => setAt(i)}
          >
            <Icon of={places.find((p) => p.name === f.group)?.icon ?? Search} />
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{f.title}</span>
              <span className="small block">{f.sub}</span>
            </span>
            {i === at && <span className="small">Press Enter</span>}
          </button>
        </div>
      ))}
      {text.trim() && !found.length && (
        <div className="flex flex-col gap-2 px-3 py-5" role="status">
          <h3>Nothing matches “{text.trim()}”</h3>
          <p>Check the spelling, or try a project, role or page name.</p>
          <button type="button" className="link self-start" onClick={() => open('/pages')}>
            See all pages
          </button>
        </div>
      )}
    </div>
  );
}
