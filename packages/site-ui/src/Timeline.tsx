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

export function Timeline({ s }: { s: Extract<SiteSection, { type: 'timeline' }> }) {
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
