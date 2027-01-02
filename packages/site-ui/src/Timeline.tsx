import { monthOrder, type Site, type SiteSection } from '@portfolio/content';
import { useState } from 'react';
import { Photo } from './parts.tsx';
import { Section } from './Section.tsx';
import { useToday } from './today.ts';

/** How far the line runs on past its first and last leaf, so its ends stay out of sight. */
const past = 6;

/** A wave with one leaf on every top and bottom, however many there are. */
function wave(count: number) {
  let path = `M${-past} 0`;
  for (let i = -past; i < count - 1 + past; i++) {
    const [from, to] = i % 2 ? [40, 0] : [0, 40];
    path += `C${i + 0.364} ${from} ${i + 0.636} ${to} ${i + 1} ${to}`;
  }
  return path;
}

/** More than this don't fit beside each other. */
const most = 12;

/** One line, or as many equal ones as are needed. Nothing ever has to be scrolled sideways. */
export function lines<T>(milestones: T[]): T[][] {
  const length = Math.ceil(milestones.length / Math.ceil(milestones.length / most));
  const made: T[][] = [];
  for (let i = 0; i < milestones.length; i += length) made.push(milestones.slice(i, i + length));
  return made;
}

type Line = Extract<SiteSection, { type: 'timeline' }>;

/** At most five groups. The oldest years share one, so the newest keep their own. */
export function yearGroups<T extends { year: number }>(milestones: T[]) {
  const years = new Map<number, T[]>();
  for (const m of milestones) years.set(m.year, [...(years.get(m.year) ?? []), m]);
  const all = [...years].map(([year, items]) => ({ from: year, to: year, items }));
  const early = all.splice(0, Math.max(0, all.length - 4));
  const [first] = early;
  if (!first) return all;
  const to = early.at(-1)?.to ?? first.to;
  return [{ from: first.from, to, items: early.flatMap((g) => g.items) }, ...all];
}

function ByYear({ s }: { s: Line }) {
  const groups = yearGroups(s.milestones);
  const now = new Date().getFullYear();
  const open = groups.findLast((g) => g.from <= now) ?? groups[0];
  return (
    <Section look={s} name="years">
      <h2 className="t-h1">{s.heading}</h2>
      <ol>
        {groups.map((g) => (
          <li key={g.from}>
            <details open={g === open}>
              <summary>
                <h3 className="t-h2">{g.from === g.to ? g.from : `${g.from} to ${g.to}`}</h3>
                <span className="t-label">
                  {g.items.length} {g.items.length === 1 ? 'milestone' : 'milestones'}
                </span>
                <span className="t-small years-open">
                  Open to see {g.items.length === 1 ? 'it' : 'them'}
                </span>
              </summary>
              <ul className="t-small">
                {g.items.map((m) => (
                  <li key={`${m.when} ${m.title}`}>
                    {m.href ? <a href={m.href}>{m.title}</a> : m.title}
                    {m.text && <p className="soft">{m.text}</p>}
                    {m.photo && <Photo picture={m.photo} sizes="260px" />}
                  </li>
                ))}
              </ul>
            </details>
          </li>
        ))}
      </ol>
    </Section>
  );
}

export function Timeline({ s, site }: { s: Line; site: Site }) {
  const [all, setAll] = useState(!s.keyFirst);
  const now = monthOrder(useToday(site));
  if (s.byYear) return <ByYear s={s} />;
  const rows = lines(all ? s.milestones : s.milestones.filter((m) => m.key));
  const more = s.keyFirst && s.milestones.some((m) => !m.key);
  return (
    <Section look={s} name="timeline">
      <h2 className="t-h1">{s.heading}</h2>
      {rows.map((row, n) => (
        <div
          key={`${row[0]?.when} ${row[0]?.title}`}
          className="line-window"
          data-close={row.length > 9 || undefined}
        >
          <div className="line" style={{ '--gaps': Math.max(row.length - 1, 1) }}>
            <svg
              className="stem"
              viewBox={`${-past} 0 ${Math.max(row.length - 1, 1) + past * 2} 40`}
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path d={wave(row.length)} />
            </svg>
            <ol start={n * (rows[0]?.length ?? 0) + 1}>
              {row.map((m, i) => (
                <li key={`${m.when} ${m.title}`} style={{ '--i': i }}>
                  <span className="leaf" data-later={m.order > now || undefined} />
                  <div>
                    <h3 className="t-h3">
                      <span className="when-short">{m.short}</span>
                      <span className="when-long">{m.when}</span>
                    </h3>
                    <p>{m.href ? <a href={m.href}>{m.title}</a> : m.title}</p>
                    {m.text && <p className="soft">{m.text}</p>}
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      ))}
      {more && (
        <button type="button" className="button button-second more" onClick={() => setAll(!all)}>
          {all ? 'Show key moments only' : `Show all ${s.milestones.length}`}
        </button>
      )}
    </Section>
  );
}
