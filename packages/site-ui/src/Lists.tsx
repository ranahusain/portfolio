import type { SiteAlbum, SiteProject, SiteSection } from '@portfolio/content';
import { useState } from 'react';
import { Anchor, Photo, TextLink } from './parts.tsx';
import { Section } from './Section.tsx';

const count = (kinds: string[]) => [...new Set(kinds)].filter(Boolean);

function Filters({
  kinds,
  kind,
  all,
  choose,
}: {
  kinds: string[];
  kind: string;
  all: string;
  choose: (kind: string) => void;
}) {
  if (kinds.length < 2) return null;
  return (
    <fieldset className="chips">
      <legend className="hidden-text">Show</legend>
      {['', ...kinds].map((k) => (
        <button key={k} type="button" aria-pressed={k === kind} onClick={() => choose(k)}>
          {k || all}
        </button>
      ))}
    </fieldset>
  );
}

const isDark = (hex: string) => {
  const [r = 0, g = 0, b = 0] = (hex.match(/\w\w/g) ?? []).map((x) => Number.parseInt(x, 16));
  return r * 0.3 + g * 0.6 + b * 0.1 < 128;
};

function Card({ p }: { p: SiteProject }) {
  const picture = p.screenshot && !p.screenshot.illustration ? p.screenshot : null;
  const code = p.links.find((l) => l.use === 'code') ?? p.links[0];
  const colour = p.colour || '#dde5d1';
  return (
    <li data-project>
      <div
        className="cover"
        style={picture ? undefined : { background: colour, color: isDark(colour) ? '#f4f6ee' : '' }}
      >
        {picture ? (
          <Photo
            picture={picture}
            sizes="(width < 640px) 100vw, 620px"
            style={{ objectPosition: '0 0' }}
          />
        ) : (
          <span className="t-h2" aria-hidden="true">
            {p.name}
          </span>
        )}
      </div>
      <h2 className="t-h3">{p.name}</h2>
      <p className="soft">{p.summary}</p>
      {p.tools.length > 0 && <p className="t-small soft">{p.tools.join(', ')}</p>}
      {p.story ? (
        <TextLink text="Read the case study" href={p.story} />
      ) : p.href ? (
        <TextLink text="See the project" href={p.href} />
      ) : (
        code && <TextLink text={code.text} href={code.href} />
      )}
    </li>
  );
}

export function AllProjects({
  s,
  projects,
}: {
  s: Extract<SiteSection, { type: 'all-projects' }>;
  projects: SiteProject[];
}) {
  const [kind, setKind] = useState('');
  const shown = projects.filter((p) => !kind || p.type === kind);
  return (
    <Section look={s} name="listing">
      <h1 className="t-h1">{s.heading}</h1>
      {s.intro && <p className="t-lead soft">{s.intro}</p>}
      <Filters
        kinds={count(projects.map((p) => p.type))}
        kind={kind}
        all={`All ${projects.length}`}
        choose={setKind}
      />
      <ul className="cards">
        {shown.map((p) => (
          <Card key={p.id} p={p} />
        ))}
      </ul>
    </Section>
  );
}

const photos = (n: number) => `${n} ${n === 1 ? 'photo' : 'photos'}`;

export function Albums({
  s,
  albums,
}: {
  s: Extract<SiteSection, { type: 'albums' }>;
  albums: SiteAlbum[];
}) {
  const [kind, setKind] = useState('');
  const shown = albums.filter((a) => !kind || a.type === kind);
  return (
    <Section look={s} name="listing">
      <h1 className="t-h1">{s.heading}</h1>
      {s.intro && <p className="t-lead soft">{s.intro}</p>}
      <Filters kinds={count(albums.map((a) => a.type))} kind={kind} all="All" choose={setKind} />
      {albums.length ? (
        <ul className="albums">
          {shown.map((a) => (
            <li key={a.path}>
              <Anchor href={a.path}>
                <div className="place-box">
                  {a.cover && <Photo picture={a.cover} sizes="(width < 640px) 100vw, 560px" />}
                </div>
                <h2 className="t-h3">{a.name}</h2>
                <p className="t-small soft">
                  {a.type}, {photos(a.photos.length)}
                </p>
              </Anchor>
            </li>
          ))}
        </ul>
      ) : (
        <p>There are no photos here yet.</p>
      )}
    </Section>
  );
}
