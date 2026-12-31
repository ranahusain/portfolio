import type { SiteSection } from '@portfolio/content';
import { Section } from './Section.tsx';

/** A wave with one leaf on every top and bottom, however many there are. It also runs past both ends. */
function wave(count: number) {
  let path = 'M-1 40';
  for (let i = -1; i < count; i++) {
    const [from, to] = i % 2 ? [40, 0] : [0, 40];
    path += `C${i + 0.364} ${from} ${i + 0.636} ${to} ${i + 1} ${to}`;
  }
  return path;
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

export function Timeline({ s }: { s: Line }) {
  if (s.byYear) return <ByYear s={s} />;
  const count = s.milestones.length;
  // More than this don't fit beside each other, so the line can be moved sideways.
  const long = count > 11;
  return (
    <Section look={s} name="timeline">
      <h2 className="t-h1">{s.heading}</h2>
      {/* biome-ignore-start lint/a11y/noNoninteractiveTabindex: a keyboard must be able to scroll it */}
      <div
        className="line-window"
        {...(long && {
          tabIndex: 0,
          role: 'region',
          'aria-label': `${s.heading}, scrolls sideways`,
        })}
      >
        {/* biome-ignore-end lint/a11y/noNoninteractiveTabindex: see above */}
        <div className="line" style={{ '--count': count, '--gaps': Math.max(count - 1, 1) }}>
          <svg
            className="stem"
            viewBox={`-1 0 ${count + 1} 40`}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path d={wave(count)} />
          </svg>
          <ol>
            {s.milestones.map((m, i) => (
              <li key={`${m.when} ${m.title}`} style={{ '--i': i }}>
                <span className="leaf" />
                <div>
                  <h3 className="t-h3">
                    <span className="when-short">{m.short}</span>
                    <span className="when-long">{m.when}</span>
                  </h3>
                  <p>{m.href ? <a href={m.href}>{m.title}</a> : m.title}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </Section>
  );
}
