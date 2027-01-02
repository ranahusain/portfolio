import type { Shot, SiteProject, SiteSection } from '@portfolio/content';
import type { CSSProperties } from 'react';
import { Button, joined, Photo, TextLink, Titled, Words } from './parts.tsx';
import { Section } from './Section.tsx';

type Links = SiteProject['links'];

/** The two most useful links. With a demo, the live site can wait for the project page. */
function useful(links: Links) {
  const order = ['demo', 'live', 'code', 'video', 'custom'];
  const demo = links.some((l) => l.use === 'demo');
  return links
    .filter((l) => !(demo && l.use === 'live'))
    .sort((a, b) => order.indexOf(a.use) - order.indexOf(b.use))
    .slice(0, 2);
}

/** An illustration can have its own version for phones. A real phone screenshot lies on top instead. */
function Pictures({ p }: { p: SiteProject }) {
  const { screenshot, phoneScreenshot } = p;
  if (!screenshot) return null;
  if (screenshot.illustration) {
    const forPhones = phoneScreenshot?.illustration ? phoneScreenshot : null;
    return (
      <div className="shots shots-drawn">
        {forPhones && <Photo picture={forPhones} sizes="100vw" className="shot shot-only-phones" />}
        <Photo
          picture={screenshot}
          sizes="(width < 1024px) 100vw, 760px"
          className={`shot ${forPhones ? 'shot-not-phones' : ''}`}
        />
      </div>
    );
  }
  const second: Shot | undefined = p.pictures[0];
  return (
    <div className="shots" style={shape(screenshot)}>
      <Photo picture={screenshot} sizes="(width < 1024px) 100vw, 980px" className="shot" />
      {phoneScreenshot && !phoneScreenshot.illustration ? (
        <Photo picture={phoneScreenshot} sizes="240px" className="shot shot-phone" />
      ) : (
        second && (
          <Photo
            picture={second}
            sizes="(width < 640px) 70vw, 480px"
            className="shot shot-second"
          />
        )
      )}
    </div>
  );
}
const shape = (p: Shot): CSSProperties => ({ '--shape': `${p.width} / ${p.height}` });

const stepTones = ['mist', 'sage-light', 'sage', 'stone', 'pollen', 'mist'];

export function Project({ s }: { s: Extract<SiteSection, { type: 'project' }> }) {
  const p = s.project;
  const links = useful(p.links);
  const saysTools = p.details.some((d) => d.title === 'Built with');
  const saysPart = p.details.some((d) => d.title === 'What I built');
  const short = Boolean(p.phoneDescription);
  return (
    <Section look={s} name="project">
      <div
        className={`project-main project-${p.layout} ${p.screenshot ? '' : 'project-plain'}`}
        data-drawn={p.screenshot?.illustration || undefined}
      >
        <div className="project-text">
          <h2 className="t-h1">{p.name}</h2>
          {p.summary && <p className="t-lead">{p.summary}</p>}
          {p.description && (
            <Words className={`soft ${short ? 'not-phones' : ''}`} text={p.description} />
          )}
          {short && <p className="soft only-phones">{p.phoneDescription}</p>}
          {p.part && !saysPart && <p className="t-small accent">{p.part}</p>}
          {(p.story || links.length > 0) && (
            <div className="project-links" data-project>
              {p.story && (
                <Button go={{ text: 'Read the case study', href: p.story, look: 'main' }} />
              )}
              {links.map((l) => (
                <TextLink key={l.text} {...l} />
              ))}
            </div>
          )}
        </div>
        <Pictures p={p} />
      </div>
      {p.details.length > 0 && (
        <div
          className={`details ${short ? 'not-phones' : ''}`}
          style={{ '--count': Math.min(p.details.length, 4) }}
        >
          {p.details.map((d) => (
            <Titled key={d.title} {...d} />
          ))}
        </div>
      )}
      {p.results.length > 0 && (
        <dl className="project-results">
          {p.results.map((r) => (
            <div key={r.label}>
              <dt className="soft">{r.label}</dt>
              <dd className="t-h1">{r.number}</dd>
            </div>
          ))}
        </dl>
      )}
      {p.steps.length > 0 && (
        <div className={`project-steps ${short ? 'not-phones' : ''}`}>
          {p.stepsHeading && <h3 className="t-h2">{p.stepsHeading}</h3>}
          <ol style={{ '--count': p.steps.length }}>
            {p.steps.map((step, i) => {
              const last = i === p.steps.length - 1;
              return (
                <li
                  key={step.title}
                  data-tone={last ? 'forest' : stepTones[i % stepTones.length]}
                  data-dark={last || undefined}
                >
                  <h4 className="t-h3">{step.title}</h4>
                  <p className="t-small">{step.text}</p>
                </li>
              );
            })}
          </ol>
        </div>
      )}
      {!saysTools && p.tools.length > 0 && (
        <p className={`soft project-tools ${short ? 'not-phones' : ''}`}>
          Built with {joined(p.tools)}.
        </p>
      )}
    </Section>
  );
}

export function ProjectPair({ s }: { s: Extract<SiteSection, { type: 'project-pair' }> }) {
  return (
    <Section look={s} name="pair">
      {s.projects.map((p) => (
        <article key={p.id}>
          {p.screenshot && (
            <Photo
              picture={p.screenshot}
              sizes="(width < 640px) 100vw, 620px"
              className="pair-picture"
            />
          )}
          <h2 className="t-h2">{p.name}</h2>
          {p.summary && <p className="t-lead">{p.summary}</p>}
          {p.description && <Words className="soft" text={p.description} />}
          {p.tools.length > 0 && <p className="soft">Built with {joined(p.tools)}.</p>}
          {(p.story || p.links.length > 0) && (
            <div className="project-links" data-project>
              {p.story && <TextLink text="Read the case study" href={p.story} />}
              {useful(p.links).map((l) => (
                <TextLink key={l.text} {...l} />
              ))}
            </div>
          )}
        </article>
      ))}
    </Section>
  );
}
