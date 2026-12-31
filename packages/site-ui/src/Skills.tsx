import type { SiteSection } from '@portfolio/content';
import { joined } from './parts.tsx';
import { Section } from './Section.tsx';
import stack from './stack.webp';

type Skill = Extract<SiteSection, { type: 'skills' }>;
export function Skills({ s }: { s: Skill }) {
  return (
    <Section look={s} name="skills">
      <div className="skills-top">
        <h2 className="t-h1">{s.heading}</h2>
        {s.intro && <p className="soft">{s.intro}</p>}
      </div>
      <div className="skills-main">
        <div className="stack">
          <img
            src={stack}
            width={1100}
            height={1424}
            loading="lazy"
            decoding="async"
            alt="Five layers floating above each other, one for each part of the stack"
          />
        </div>
        <ol className="layers">
          {s.layers.map((l) => (
            <li key={l.name}>
              <h3 className="t-h3">{l.name}</h3>
              <p className="soft">{l.tools.join(', ')}</p>
            </li>
          ))}
        </ol>
      </div>
      {s.languages.length > 0 && <p className="languages">Languages: {joined(s.languages)}</p>}
    </Section>
  );
}
