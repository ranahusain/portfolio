import { monthOrder, type Site, type SiteSection } from '@portfolio/content';
import { useEffect, useState } from 'react';
import { Added } from './Added.tsx';
import { ContactForm } from './ContactForm.tsx';
import { Collage, useViewer } from './Gallery.tsx';
import { Albums, AllProjects } from './Lists.tsx';
import { Project, ProjectPair } from './Project.tsx';
import { Anchor, Button, Photo, TextLink, Words } from './parts.tsx';
import { Section } from './Section.tsx';
import { Skills } from './Skills.tsx';
import { Timeline } from './Timeline.tsx';
import { useToday } from './today.ts';

type Of<T extends SiteSection['type']> = Extract<SiteSection, { type: T }>;

/** "Open to work from June 2027" becomes "Open to work" on that day, without publishing again. */
function useAvailability({ availability, opens }: Of<'hero'>) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    setOpen(Boolean(opens && opens <= new Date().toLocaleDateString('en-CA')));
  }, [opens]);
  return availability && open ? 'Open to work' : availability;
}

function Hero({ s }: { s: Of<'hero'> }) {
  const availability = useAvailability(s);
  return (
    <Section look={s} name={`hero hero-${s.layout}`}>
      <div className="hero-text">
        <h1 className="t-display headline">{s.headline}</h1>
        {s.intro && <p className="t-lead soft hero-intro">{s.intro}</p>}
        {availability && (
          <p className="t-label hero-open">
            <span className="leaf" />
            {availability}
          </p>
        )}
        {s.buttons.length > 0 && (
          <div className="buttons">
            {s.buttons.map((b) => (
              <Button key={b.text} go={b} />
            ))}
          </div>
        )}
      </div>
      {s.photo && (
        <Photo
          picture={s.photo}
          first
          className={`portrait corners-${s.corners}`}
          sizes="(width < 640px) 100vw, 440px"
        />
      )}
    </Section>
  );
}

function About({ s }: { s: Of<'about'> }) {
  return (
    <Section look={s} name="about">
      <div className="about-side">
        <h2 className="t-h1">{s.heading}</h2>
        {s.photo && (
          <Photo picture={s.photo} className="about-photo" sizes="(width < 640px) 100vw, 560px" />
        )}
      </div>
      <div className="about-text">
        {s.lead && <Words className="t-lead" text={s.lead} />}
        {s.paragraphs.map((p) => (
          <Words key={p} className="soft" text={p} />
        ))}
        {s.facts.length > 0 && (
          <dl className="about-facts">
            {s.facts.map((f) => (
              <div key={f.name}>
                <dt className="t-small soft">{f.name}</dt>
                <dd className="t-label">{f.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </Section>
  );
}

/** One soft wave between two leaves, drawn once for each pair. */
const wave = 'M0 8.3C160 -17.7 260 34.3 420 8.3S680 34.3 840 8.3S1100 34.3 1280 8.3';

function HowIWork({ s }: { s: Of<'how-i-work'> }) {
  return (
    <Section look={s} name="how">
      <h2 className="t-h2">{s.heading}</h2>
      <div className="how-line">
        <svg className="stem" viewBox="0 0 1280 16" preserveAspectRatio="none" aria-hidden="true">
          <path d={wave} />
        </svg>
        <ol className="how-steps" style={{ '--count': s.steps.length }}>
          {s.steps.map((step) => (
            <li key={step.title}>
              <span className="leaf" data-tone={step.leaf} />
              <div>
                <h3 className="t-h3">{step.title}</h3>
                <p className="soft">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </Section>
  );
}

function ProjectsHeading({ s }: { s: Of<'projects-heading'> }) {
  return (
    <Section look={s} name="projects-heading">
      <h2 className="t-h1">{s.heading}</h2>
      {s.intro && <p className="soft">{s.intro}</p>}
    </Section>
  );
}

const roleGroups = [
  { name: 'Work', types: ['work', 'freelance'] },
  { name: 'Teaching', types: ['teaching'] },
  { name: 'Leadership', types: ['leadership'] },
];

function GroupedRoles({ roles }: { roles: Of<'experience'>['roles'] }) {
  return (
    <div className="role-groups">
      {roleGroups.map(({ name, types }) => {
        const inside = roles.filter((r) => types.includes(r.type));
        if (!inside.length) return null;
        return (
          <section key={name} aria-label={name}>
            <h3 className="t-h2">{name}</h3>
            <ol>
              {inside.map((r) => (
                <li key={`${r.title} ${r.where}`}>
                  <h4 className="t-h3">{r.title}</h4>
                  <p className="t-small soft">{[r.where, r.dates].filter(Boolean).join(', ')}</p>
                </li>
              ))}
            </ol>
          </section>
        );
      })}
    </div>
  );
}

function Experience({ s }: { s: Of<'experience'> }) {
  const [all, setAll] = useState(false);
  const shown = all ? s.roles : s.roles.slice(0, s.showFirst);
  if (s.grouped) {
    return (
      <Section look={s} name="experience">
        <h2 className="t-h1">{s.heading}</h2>
        <GroupedRoles roles={s.roles} />
      </Section>
    );
  }
  return (
    <Section look={s} name="experience">
      <h2 className="t-h1">{s.heading}</h2>
      <ol className="roles">
        {shown.map((r) => (
          <li key={`${r.title} ${r.where}`}>
            <div className="role-name">
              <h3 className="t-h3">{r.title}</h3>
              <p className="accent">{r.where}</p>
            </div>
            <p className="soft role-dates">{r.dates}</p>
            <Words className="soft role-text" text={r.description} />
          </li>
        ))}
      </ol>
      {shown.length < s.roles.length && (
        <button type="button" className="button button-second" onClick={() => setAll(true)}>
          Show all roles
        </button>
      )}
    </Section>
  );
}

function Recognition({ s, site }: { s: Of<'recognition'>; site: Site }) {
  const now = monthOrder(useToday(site));
  const valid = (a: { until: number | null }) => !a.until || a.until >= now;
  const { highlight } = s;
  const shown = s.shown.filter(valid);
  const groups = s.groups
    .map((g) => ({ ...g, awards: g.awards.filter(valid) }))
    .filter((g) => g.awards.length);
  // Every certificate opens large, and the arrows go from one to the next.
  const slots = [
    ...(highlight?.photo ? [{ picture: highlight.photo, caption: highlight.title }] : []),
    ...shown.map((a) => ({ picture: a.picture, caption: [a.title, a.from].join(', ') })),
  ];
  const { button, viewer } = useViewer(slots);
  const first = highlight?.photo ? 1 : 0;
  const papers = slots.map((slot, n) =>
    button(slot, n, '(width < 640px) 100vw, (width < 1024px) 50vw, 560px'),
  );
  return (
    <Section look={s} name="recognition">
      <h2 className="t-h1">{s.heading}</h2>
      {highlight && (
        <div
          className="honour"
          data-tone={highlight.background}
          data-dark={['forest', 'moss'].includes(highlight.background) || undefined}
          data-photo={highlight.photo ? '' : undefined}
        >
          <div className="honour-words">
            <h3 className="t-display">{highlight.title}</h3>
            {highlight.text && <p>{highlight.text}</p>}
          </div>
          {highlight.photo && papers[0]}
        </div>
      )}
      {shown.length > 0 && (
        <ul className="papers">
          {shown.map((a, n) => (
            <li key={a.id} className="paper">
              {papers[first + n]}
              <div>
                <h3 className="t-h3">{a.title}</h3>
                {a.from && <p className="t-small soft">{a.from}</p>}
                {a.text && <p>{a.text}</p>}
                {a.href && <TextLink text="Check it" href={a.href} />}
              </div>
            </li>
          ))}
        </ul>
      )}
      {groups.length > 0 && (
        <dl className="honours">
          {groups.map((g) => (
            <div key={g.name}>
              <dt className="t-h3">{g.name}</dt>
              {g.awards.map((a) => (
                <dd key={a.text} className="soft">
                  {a.href ? (
                    <Anchor href={a.href} className="text-link">
                      {a.text}
                    </Anchor>
                  ) : (
                    a.text
                  )}
                </dd>
              ))}
            </div>
          ))}
        </dl>
      )}
      {viewer}
    </Section>
  );
}

function Gallery({ s }: { s: Of<'gallery'> }) {
  return (
    <Section look={s} name="beyond">
      <div className="beyond-top">
        <h2 className="t-h1">{s.heading}</h2>
        {s.intro && <p className="soft">{s.intro}</p>}
      </div>
      <Collage slots={s.photos} />
    </Section>
  );
}

function Contact({ s, email }: { s: Of<'contact'>; email: string | null }) {
  const place = s.place && `I work from ${s.place}.`;
  // Only the hours, or a sentence of your own.
  const hours =
    s.overlap && !/[.!?]$/.test(s.overlap) ? `I’m usually free ${s.overlap}.` : s.overlap;
  return (
    <Section look={s} name="contact">
      <div className="contact-details">
        <h2 className="t-h1">{s.heading}</h2>
        <p className="soft">{[s.intro, place, hours].filter(Boolean).join(' ')}</p>
        <ul>
          {s.links.map((l) => (
            <li key={l.name}>
              <TextLink
                href={l.href}
                text={l.to === 'email' ? l.href.replace('mailto:', '') : l.name}
              />
            </li>
          ))}
        </ul>
        {s.files.map((f) => (
          <Button
            key={f.name}
            go={{ text: `Download ${f.name.toLowerCase()}`, ...f, look: 'main' }}
          />
        ))}
      </div>
      {s.form && <ContactForm form={s.form} email={email} />}
    </Section>
  );
}

export function AnySection({ s, site }: { s: SiteSection; site: Site }) {
  switch (s.type) {
    case 'hero':
      return <Hero s={s} />;
    case 'about':
      return <About s={s} />;
    case 'how-i-work':
      return <HowIWork s={s} />;
    case 'projects-heading':
      return <ProjectsHeading s={s} />;
    case 'project':
      return <Project s={s} />;
    case 'project-pair':
      return <ProjectPair s={s} />;
    case 'skills':
      return <Skills s={s} site={site} />;
    case 'experience':
      return <Experience s={s} />;
    case 'timeline':
      return <Timeline s={s} site={site} />;
    case 'recognition':
      return <Recognition s={s} site={site} />;
    case 'gallery':
      return <Gallery s={s} />;
    case 'contact':
      return <Contact s={s} email={site.email} />;
    case 'all-projects':
      return <AllProjects s={s} projects={site.projects} />;
    case 'albums':
      return <Albums s={s} albums={site.albums} />;
    default:
      return <Added s={s} />;
  }
}
