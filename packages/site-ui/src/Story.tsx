import type { SiteBlock, SiteStory } from '@portfolio/content';
import { type CSSProperties, Fragment } from 'react';
import { Anchor, Button, Photo, Titled, videoOf } from './parts.tsx';
import { Section } from './Section.tsx';
import { Player } from './Video.tsx';

type Of<T extends SiteBlock['type']> = Extract<SiteBlock, { type: T }>;

/** The first paragraph is larger. An empty line starts a new one. */
function Paragraphs({ text }: { text: string }) {
  const [first, ...more] = text.split(/\n\s*\n/);
  return (
    <>
      <p className="t-lead">{first}</p>
      {more.map((p) => (
        <p key={p} className="soft">
          {p}
        </p>
      ))}
    </>
  );
}

function Pairs({ facts }: { facts: Of<'facts'>['facts'] }) {
  return (
    <dl className="story-facts">
      {facts.map((f) => (
        <div key={f.title}>
          <dt>{f.title}</dt>
          <dd className="soft">{f.text}</dd>
        </div>
      ))}
    </dl>
  );
}

const boxTones = ['paper', 'sage', 'pollen', 'stone', 'mist', 'sage-light', 'paper'];

function Block({ b }: { b: SiteBlock }) {
  switch (b.type) {
    case 'heading':
      return (
        <Section look={b} name={`story-chapter is-${b.layout}`}>
          <h2 className="t-h1">{b.heading}</h2>
          {b.lead && <p className="t-lead">{b.lead}</p>}
        </Section>
      );
    case 'text':
      if (b.picture) {
        return (
          <Section look={b} name={`story-beside is-${b.layout}`}>
            <div className="story-beside-text">
              {b.heading && <h2 className="t-h2">{b.heading}</h2>}
              <Paragraphs text={b.text} />
              {b.note && <p className="t-small soft">{b.note}</p>}
            </div>
            <Photo
              picture={b.picture}
              sizes="(width < 1024px) 100vw, 960px"
              className="story-bleed"
            />
          </Section>
        );
      }
      return (
        <Section look={b} name={`story-text is-${b.layout}`}>
          {b.heading && <h2 className="t-h1">{b.heading}</h2>}
          <div className="story-words">
            <Paragraphs text={b.text} />
            {b.note && <p className="t-small soft">{b.note}</p>}
          </div>
        </Section>
      );
    case 'big-picture':
      return (
        <Section look={b} name={`story-picture is-${b.layout}`}>
          <figure>
            <Photo
              picture={b.picture}
              sizes="(width < 1280px) 100vw, 1120px"
              className="story-main"
            />
            {b.caption && <figcaption className="t-small soft">{b.caption}</figcaption>}
          </figure>
        </Section>
      );
    case 'two-pictures': {
      const [first, second] = b.pictures;
      const phone = b.layout === 'overlap' && second && second.height > second.width;
      return (
        <Section look={b} name={`story-picture is-${b.layout}`}>
          <figure className={phone ? 'story-with-phone' : 'story-pair'}>
            {first && (
              <Photo
                picture={first}
                first
                sizes="(width < 1280px) 100vw, 1120px"
                className="story-main"
              />
            )}
            {second && (
              <Photo
                picture={second}
                sizes={phone ? '250px' : '560px'}
                className={phone ? 'story-phone' : 'story-main'}
              />
            )}
            {b.caption && <figcaption className="t-small soft">{b.caption}</figcaption>}
          </figure>
        </Section>
      );
    }
    case 'phone-pictures':
      return (
        <Section look={b} name={`story-picture is-${b.layout}`}>
          <figure>
            <div className="story-phones">
              {b.pictures.map((p) => (
                <Photo key={p.src} picture={p} sizes="280px" className="story-screen" />
              ))}
            </div>
            {b.caption && <figcaption className="t-small soft">{b.caption}</figcaption>}
          </figure>
        </Section>
      );
    case 'facts':
      return (
        <Section look={b} name={`story-list is-${b.layout}`}>
          {b.heading && <h2 className="t-h1">{b.heading}</h2>}
          <div className="story-items">
            {b.facts.map((f) => (
              <Titled key={f.title} {...f} />
            ))}
          </div>
        </Section>
      );
    case 'quote':
      return (
        <Section look={b} name={`story-quote is-${b.layout}`}>
          <blockquote className="t-h2">{b.quote}</blockquote>
          <p className="t-label">
            <span className="leaf" />
            {[b.name, b.role].filter(Boolean).join(', ')}
          </p>
        </Section>
      );
    case 'steps':
      return (
        <Section look={b} name={`story-list is-${b.layout}`}>
          {b.heading && <h2 className="t-h1">{b.heading}</h2>}
          <ol className="story-items story-steps">
            {b.steps.map((s) => (
              <li key={s.title}>
                <span className="leaf" />
                <Titled {...s} />
              </li>
            ))}
          </ol>
        </Section>
      );
    case 'decisions':
      return (
        <Section look={b} name={`story-decisions is-${b.layout}`}>
          <h2 className="t-h1">{b.heading}</h2>
          <div className="story-columns">
            {b.decisions.map((d) => (
              <Titled key={d.title} {...d} />
            ))}
          </div>
        </Section>
      );
    case 'diagram':
      return (
        <Section look={b} name={`story-diagram is-${b.layout}`}>
          <div className="story-diagram-top">
            <h2 className="t-h1">{b.heading}</h2>
            {b.intro && <p className="soft">{b.intro}</p>}
          </div>
          <ol
            className={`diagram diagram-${b.boxes.length > 4 && b.layout === 'row' ? 'column' : b.layout}`}
            style={{ '--n': b.boxes.length } as CSSProperties}
          >
            {b.boxes.map((x, i) => (
              <Fragment key={x.title}>
                {(i > 0 || b.layout === 'circle') && (
                  <li
                    className="diagram-arrow"
                    aria-hidden="true"
                    style={{ '--i': i - 0.5 } as CSSProperties}
                  >
                    <svg viewBox="0 0 46 18" width="46" height="18" aria-hidden="true">
                      <path d="M1 9H45M37 1L45 9L37 17" />
                    </svg>
                  </li>
                )}
                <li
                  className="diagram-box"
                  data-tone={boxTones[i]}
                  style={{ '--i': i } as CSSProperties}
                >
                  <h3 className="t-h2">{x.title}</h3>
                  <p>{x.text}</p>
                </li>
              </Fragment>
            ))}
          </ol>
          {b.layout === 'circle' && (
            <p className="diagram-again t-small soft">Then it starts again.</p>
          )}
          {b.note && <p className="soft">{b.note}</p>}
        </Section>
      );
    case 'problem-solution':
      return (
        <Section look={b} name={`story-solved is-${b.layout}`}>
          <div>
            <h2 className="t-h2">The problem</h2>
            <p className="soft">{b.problem}</p>
          </div>
          <div>
            <h2 className="t-h2">What I did</h2>
            <p className="soft">{b.solution}</p>
          </div>
        </Section>
      );
    case 'results':
      return (
        <Section look={b} name={`story-results is-${b.layout}`}>
          <h2 className="t-h1">{b.heading}</h2>
          {b.text && <p className="t-lead">{b.text}</p>}
          {b.numbers.length > 0 && (
            <dl>
              {b.numbers.map((n) => (
                <div key={n.label}>
                  <dt className="soft">{n.label}</dt>
                  <dd className="t-display">{n.number}</dd>
                </div>
              ))}
            </dl>
          )}
        </Section>
      );
    case 'code':
      return (
        <Section look={b} name={`story-code is-${b.layout}`}>
          {b.heading && <h2 className="t-h2">{b.heading}</h2>}
          {/* biome-ignore lint/a11y/noNoninteractiveTabindex: a keyboard must be able to scroll it */}
          <pre tabIndex={0}>
            <code>{b.code}</code>
          </pre>
        </Section>
      );
    case 'video': {
      if (b.address && b.layout === 'player') {
        return (
          <Section look={b} name="story-buttons is-player">
            <h2 className="t-h1">{b.title}</h2>
            <Player title={b.title} address={b.address} />
          </Section>
        );
      }
      return b.address ? (
        <Section look={b} name={`story-buttons is-${b.layout}`}>
          <h2 className="t-h1">{b.title}</h2>
          <Button go={{ text: 'Watch the video', href: videoOf(b.address).href, look: 'main' }} />
        </Section>
      ) : null;
    }
    case 'buttons':
      return (
        <Section look={b} name={`story-buttons is-${b.layout}`}>
          {b.heading && <h2 className="t-h1">{b.heading}</h2>}
          <div className="buttons" data-project>
            {b.buttons.map((x) => (
              <Button key={x.text} go={x} />
            ))}
          </div>
        </Section>
      );
    case 'next-project':
      return (
        <Section look={b} name={`story-next is-${b.layout}`}>
          <Anchor href={b.project.href} className="next-link">
            <span className="t-small soft">Next project</span>
            <span className="t-h2">{b.project.name}</span>
          </Anchor>
        </Section>
      );
    default:
      return null;
  }
}

/** A case study. A heading and facts at the start make the top of the page together. */
export function Story({ story }: { story: SiteStory }) {
  const { blocks } = story;
  const first = blocks[0]?.type === 'heading' ? blocks[0] : null;
  const second = blocks[1];
  const facts = first && second?.type === 'facts' && !second.heading ? second : null;
  const rest = blocks.slice(first ? (facts ? 2 : 1) : 0);
  return (
    <>
      <Section look={{ background: first?.background ?? 'paper' }} name="story-top">
        <div className="story-title">
          <Anchor href="/projects" className="text-link">
            Back to all projects
          </Anchor>
          <h1 className="t-display">{first?.heading ?? story.name}</h1>
          {first?.lead && <p className="t-lead">{first.lead}</p>}
        </div>
        {facts && <Pairs facts={facts.facts} />}
      </Section>
      {rest.map((b, i) => (
        <Block key={i} b={b} />
      ))}
    </>
  );
}
