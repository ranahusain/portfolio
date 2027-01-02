import type { z } from 'zod';
import { dateOrder, dateText, dayIn, rangeText } from './dates.ts';
import type { Link } from './fields.ts';
import type { Kind } from './kinds.ts';
import { type Block, type Content, schemas } from './schemas.ts';
import { themeCss } from './theme.ts';

/** A saved item. The database gives these, and so do the tests. */
export type Row = {
  id: string;
  kind: string;
  parent_id: string | null;
  slug: string | null;
  position: number;
  hidden: boolean;
  data: unknown;
};
export type MediaRow = {
  id: string;
  description: string;
  width: number;
  height: number;
  focus_x: number;
  focus_y: number;
  path: string;
  sizes: { width: number; path: string }[];
};

export type Picture = {
  src: string;
  srcSet: string;
  width: number;
  height: number;
  alt: string;
  focus: string;
};
export type Shot = Picture & { illustration: boolean };
export type Go = { text: string; href: string; look: 'main' | 'second' };
/** A place for a photo. Without a picture it is only drawn in a preview. */
export type Slot = { picture: Picture | null; caption: string };

/** The same file, to read in the browser instead of downloading it. */
export const openResume = (resume: string) => `${resume}?open`;

type Options = {
  /** Where the photos are, such as "/photos/". */
  photos: string;
  /** The address of the main resume. Without one, every resume button disappears. */
  resume?: string | null;
  /** Keeps empty places for photos and empty groups, to see the whole design. */
  preview?: boolean;
  /** The public key of the spam check. The form is left out when it needs one and has none. */
  check?: string;
};

const albumTypes = {
  hosting: 'Hosting',
  'tech-event': 'Tech event',
  competition: 'Competition',
  society: 'Society',
  team: 'Team',
  other: 'Other',
};
const given = <T>(value: T | null | undefined): value is T => value !== null && value !== undefined;

/**
 * Turns saved items into what visitors may see: links have addresses, hidden parts are gone, and
 * so are facts that are still missing. Nothing else leaves the server.
 */
export function buildSite(rows: Row[], media: MediaRow[], options: Options) {
  const { photos, resume = null, preview = false, check = '' } = options;

  type Item<K extends Kind> = Content<K> & { id: string; slug: string; parent: string | null };
  const byKind = new Map<string, unknown[]>();
  for (const row of [...rows].sort((a, b) => a.position - b.position)) {
    if (row.hidden || !(row.kind in schemas)) continue;
    const read = (schemas[row.kind as Kind] as z.ZodType).safeParse(row.data);
    if (!read.success) continue;
    const { id, slug, parent_id: parent } = row;
    const item = { ...(read.data as object), id, slug: slug ?? '', parent };
    byKind.set(row.kind, [...(byKind.get(row.kind) ?? []), item]);
  }
  const all = <K extends Kind>(kind: K) => (byKind.get(kind) ?? []) as Item<K>[];
  const one = <K extends Kind>(kind: K): Content<K> =>
    all(kind)[0] ?? ((schemas[kind] as z.ZodType).parse({}) as Content<K>);
  const get = <K extends Kind>(kind: K, ref: { item: string } | null | undefined) =>
    all(kind).find((item) => item.id === ref?.item);

  /* Pictures */

  const files = new Map(media.map((m) => [m.id, m]));
  const picture = (file: { media: string } | null | undefined): Picture | null => {
    const m = file && files.get(file.media);
    if (!m) return null;
    return {
      src: photos + m.path,
      srcSet: m.sizes.map((s) => `${photos}${s.path} ${s.width}w`).join(', '),
      width: m.width,
      height: m.height,
      alt: m.description,
      focus: `${m.focus_x * 100}% ${m.focus_y * 100}%`,
    };
  };
  const shot = (from: { file: { media: string }; illustration: boolean } | null): Shot | null => {
    const found = picture(from?.file);
    return found && { ...found, illustration: Boolean(from?.illustration) };
  };

  /* Addresses */

  const pagePath = (page: Item<'page'>) => (page.use === 'home' ? '/' : `/${page.slug}`);
  const sectionPath = (section: Item<'section'>) => {
    const page = get('page', section.parent ? { item: section.parent } : null);
    return page && pagePath(page) + (section.linkName ? `#${section.linkName}` : '');
  };
  const story = (project: Item<'project'>) =>
    all('case-study').find((s) => s.parent === project.id && s.blocks.some((b) => !b.hidden));
  /** Its own page, or else the part of the site that shows it. */
  const projectPath = (project: Item<'project'>) => {
    if (project.slug && story(project)) return `/projects/${project.slug}`;
    const shown = all('section').find(
      (s) =>
        (s.type === 'project' && s.project.item === project.id) ||
        (s.type === 'project-pair' && s.projects.some((p) => p.item === project.id)),
    );
    return shown && sectionPath(shown);
  };
  const address = (link: Link | null | undefined): string | null => {
    switch (link?.to) {
      case 'page': {
        const page = get('page', link.page);
        return page ? pagePath(page) : null;
      }
      case 'section': {
        const section = get('section', link.section);
        return (section && sectionPath(section)) ?? null;
      }
      case 'project': {
        const project = get('project', link.project);
        return (project && projectPath(project)) ?? null;
      }
      case 'file':
        if (link.file === 'main-resume') return resume;
        if (link.file === 'open-resume') return resume && openResume(resume);
        return picture(link.file)?.src ?? null;
      case 'email':
        return `mailto:${link.address}`;
      case 'web':
        return link.address;
      default:
        return null;
    }
  };
  type Button = { text: string; link: Link | null; look?: 'main' | 'second'; hidden?: boolean };
  const go = (b: Button | null | undefined): Go | null => {
    const href = b && !b.hidden ? address(b.link) : null;
    return b && href ? { text: b.text, href, look: b.look ?? 'second' } : null;
  };
  const goes = (list: Button[]) => list.map(go).filter(given);

  /* Projects */

  const toolNames = (refs: { item: string }[]) =>
    refs.map((ref) => get('tool', ref)?.name).filter(given);
  const project = (p: Item<'project'>) => {
    const links = p.links
      .map((l) => ({ use: l.use, text: l.name, href: l.hidden ? null : address(l.link) }))
      .filter((l): l is typeof l & { href: string } => Boolean(l.href));
    if (p.video && !links.some((l) => l.use === 'video')) {
      links.push({ use: 'video', text: 'Watch the video', href: p.video });
    }
    return {
      results: p.results,
      id: p.id,
      name: p.name,
      summary: p.summary,
      description: p.description,
      phoneDescription: p.phoneDescription,
      part: p.part,
      layout: p.layout,
      colour: p.colour,
      type: get('project-type', p.type)?.name ?? '',
      screenshot: shot(p.screenshot),
      phoneScreenshot: shot(p.phoneScreenshot),
      pictures: p.pictures.map(shot).filter(given),
      details: p.details,
      stepsHeading: p.stepsHeading,
      steps: p.showSteps ? p.steps : [],
      tools: toolNames(p.tools),
      links,
      story: story(p) ? `/projects/${p.slug}` : null,
      href: projectPath(p) ?? null,
    };
  };
  const projects = all('project').map(project);
  const projectOf = (ref: { item: string } | null) => projects.find((p) => p.id === ref?.item);

  /* Gallery */

  const slot = (photo: Item<'photo'> | undefined): Slot => ({
    picture: picture(photo?.file),
    caption: photo?.caption ?? '',
  });
  const shownSlots = (slots: Slot[]) => (preview ? slots : slots.filter((s) => s.picture));
  const albums = all('album')
    .map((a) => {
      const inside = all('photo').filter((p) => p.parent === a.id);
      const slots = shownSlots(inside.map(slot));
      const cover = slot(inside.find((p) => p.id === a.cover?.item) ?? inside[0]);
      const date = a.date
        ? dateText({ year: Number(a.date.slice(0, 4)), month: Number(a.date.slice(5, 7)) })
        : '';
      return {
        path: `/gallery/${a.slug}`,
        name: a.name,
        type: albumTypes[a.type],
        story: a.story,
        about: [date, a.place].filter(Boolean).join(', '),
        cover: cover.picture,
        photos: slots,
      };
    })
    .filter((a) => preview || a.photos.length);

  /** One photo beside text. A preview keeps its empty place. */
  const place = (file: { media: string } | null): Slot | null => {
    const found = picture(file);
    return found || preview ? { picture: found, caption: '' } : null;
  };

  /* Sections */

  const section = (s: Item<'section'>) => {
    const { background, space, showOn } = s;
    const look = { id: s.linkName, key: s.id, background, space, showOn };
    switch (s.type) {
      case 'hero': {
        const h = one('hero');
        return {
          ...look,
          type: s.type,
          headline: h.headline,
          intro: h.intro,
          buttons: goes(h.buttons),
          photo: h.layout === 'no-photo' ? null : picture(h.photo),
          layout: h.layout,
          corners: h.corners,
          availability: h.availability.show ? h.availability.text : '',
          /** From this day on, visitors see "Open to work". */
          opens: h.availability.state === 'from-date' ? h.availability.from : null,
        };
      }
      case 'about': {
        const a = one('about');
        return {
          ...look,
          type: s.type,
          heading: a.heading,
          lead: a.lead,
          paragraphs: a.paragraphs,
          photo: picture(a.photo),
          facts: a.showFacts ? a.facts : [],
        };
      }
      case 'how-i-work': {
        const steps = all('step').map(({ title, text, leaf }) => ({ title, text, leaf }));
        return steps.length ? { ...look, type: s.type, heading: s.heading, steps } : null;
      }
      case 'projects-heading':
        return { ...look, type: s.type, heading: s.heading, intro: s.intro };
      case 'project': {
        const shown = projectOf(s.project);
        return shown ? { ...look, type: s.type, project: shown } : null;
      }
      case 'project-pair': {
        const pair = s.projects.map(projectOf).filter(given);
        return pair.length ? { ...look, type: s.type, projects: pair } : null;
      }
      case 'skills': {
        const layers = all('skill-layer')
          .map(({ id, name, colour, surface }) => ({
            name,
            colour,
            surface,
            tools: all('tool')
              .filter((t) => t.parent === id)
              .map((t) => t.name),
          }))
          .filter((l) => l.tools.length);
        const languages = all('language').map((l) => l.name);
        const { heading, intro } = s;
        return layers.length ? { ...look, type: s.type, heading, intro, layers, languages } : null;
      }
      case 'experience': {
        const roles = all('role').map((r) => ({
          title: r.title,
          where: [r.organisation, r.place].filter(Boolean).join(', '),
          dates: rangeText(r.start, r.end),
          order: r.start ? dateOrder(r.start) : Number.POSITIVE_INFINITY,
          description: r.description,
          type: r.type,
        }));
        if (s.order === 'newest') roles.sort((a, b) => b.order - a.order);
        if (!roles.length) return null;
        return {
          ...look,
          type: s.type,
          heading: s.heading,
          grouped: s.grouped,
          showFirst: s.showFirst,
          roles: roles.map(({ order: _, ...role }) => role),
        };
      }
      case 'timeline': {
        // Without a date there is no place for it on the line.
        const milestones = all('milestone')
          .flatMap((m) => (m.date ? [{ ...m, date: m.date }] : []))
          .sort((a, b) => dateOrder(a.date) - dateOrder(b.date))
          .map((m) => ({
            year: m.date.year,
            when: dateText(m.date),
            short: dateText(m.date, 'short'),
            order: dateOrder(m.date),
            title: m.title,
            text: m.text,
            photo: picture(m.photo),
            key: m.key,
            href: address(m.link),
          }));
        const { heading, display } = s;
        // Without key moments there is nothing to begin with, so all of them show.
        const keyFirst = display === 'key-first' && milestones.some((m) => m.key);
        return milestones.length
          ? { ...look, type: s.type, heading, byYear: display === 'by-year', keyFirst, milestones }
          : null;
      }
      case 'recognition': {
        const { show, award, title, text, photo, background: tone } = s.highlight;
        const highlight =
          show && title ? { title, text, background: tone, photo: picture(photo) } : null;
        const datesOf = (a: Item<'award'>) =>
          (a.terms.length ? a.terms : [a.date].filter(given)).map((d) => dateText(d));
        // The large card already tells about this one.
        /** After this month visitors don't see it any more. */
        const until = (a: Item<'award'>) =>
          a.expires ? dateOrder(a.expires) + (a.expires.month || a.expires.season ? 0 : 12) : null;
        const others = all('award').filter((a) => !(highlight && a.id === award?.item));
        const shown = others.flatMap((a) => {
          const found = a.proofPublic ? picture(a.proof) : null;
          const from = [a.result, a.by, ...datesOf(a)].filter(Boolean).join(', ');
          return found
            ? [
                {
                  id: a.id,
                  title: a.title,
                  from,
                  text: a.text,
                  href: address(a.link),
                  until: until(a),
                  picture: found,
                },
              ]
            : [];
        });
        const groups = all('award-group')
          .map((g) => ({
            name: g.name,
            awards: others
              .filter((a) => a.parent === g.id && !shown.some((s) => s.id === a.id))
              .map((a) => {
                return {
                  text: [a.title, a.result, a.by, ...datesOf(a)].filter(Boolean).join(', '),
                  href: address(a.link),
                  until: until(a),
                };
              }),
          }))
          .filter((g) => g.awards.length);
        if (!highlight && !groups.length && !shown.length) return null;
        return { ...look, type: s.type, heading: s.heading, highlight, shown, groups };
      }
      case 'gallery': {
        const { heading, intro, collage } = s;
        const chosen = Array.from({ length: collage }, (_, i) => {
          const ref = s.photos[i];
          return slot(ref ? get('photo', ref) : undefined);
        });
        return { ...look, type: s.type, heading, intro, photos: shownSlots(chosen) };
      }
      case 'contact': {
        const c = one('contact');
        const form = one('form');
        const places = c.details.flatMap((d) => {
          const href = d.hidden ? null : address(d.link);
          return href ? [{ name: d.name, href, to: d.link.to as string }] : [];
        });
        const number = c.phone.show ? c.phone.number.trim() : '';
        if (number) {
          places.push({ name: number, href: `tel:${number.replace(/[^\d+]/g, '')}`, to: 'phone' });
        }
        return {
          ...look,
          type: s.type,
          heading: c.heading,
          intro: c.intro,
          place: c.place,
          overlap: c.overlap,
          links: places.filter((p) => p.to !== 'file'),
          files: places.filter((p) => p.to === 'file'),
          form:
            form.show && (preview || check || !form.blockSpam)
              ? {
                  fields: form.fields,
                  button: form.button,
                  thanks: form.thanks,
                  failed: form.failed,
                  check: form.blockSpam ? check : '',
                }
              : null,
        };
      }
      case 'all-projects':
        return { ...look, type: s.type, heading: s.heading, intro: s.intro };
      case 'albums':
        return { ...look, type: s.type, heading: s.heading, intro: s.intro };
      // The 12 that can be added to any page. One without its main part is not drawn.
      case 'text': {
        const paragraphs = s.paragraphs.filter((p) => p.trim());
        const { type, heading, layout } = s;
        return paragraphs.length ? { ...look, type, heading, layout, paragraphs } : null;
      }
      case 'text-photo': {
        const { type, heading, text, layout } = s;
        const photo = place(s.photo);
        if (!text && !photo?.picture) return null;
        return { ...look, type, heading, text, layout, photo, button: go(s.button) };
      }
      case 'photo-row': {
        const { type, heading, layout } = s;
        const chosen = s.photos.map((p) => ({ picture: picture(p.file), caption: p.caption }));
        const found = chosen.filter((p) => p.picture);
        const empty = [1, 2, 3].map(() => ({ picture: null, caption: '' }));
        const slots: Slot[] = found.length || !preview ? found : empty;
        return slots.length ? { ...look, type, heading, layout, photos: slots } : null;
      }
      case 'quote': {
        const { type, quote, name, role, layout } = s;
        const photo = layout === 'with-photo' ? place(s.photo) : null;
        return quote ? { ...look, type, quote, name, role, layout, photo } : null;
      }
      case 'numbers': {
        const { type, heading, layout } = s;
        const numbers = s.numbers.filter((n) => n.number);
        return numbers.length ? { ...look, type, heading, layout, numbers } : null;
      }
      case 'steps': {
        const { type, heading, layout } = s;
        const steps = s.steps.filter((x) => x.title);
        return steps.length ? { ...look, type, heading, layout, steps } : null;
      }
      case 'list': {
        const { type, heading, layout } = s;
        const items = s.items.filter((x) => x.title);
        return items.length ? { ...look, type, heading, layout, items } : null;
      }
      case 'cards': {
        const { type, heading, layout } = s;
        const cards = s.cards
          .filter((c) => c.title)
          .map((c) => ({ title: c.title, text: c.text, button: go(c.button) }));
        return cards.length ? { ...look, type, heading, layout, cards } : null;
      }
      case 'video': {
        const { type, title, text, address: video, layout } = s;
        if (!title || !video) return null;
        return { ...look, type, title, text, layout, address: video, cover: picture(s.cover) };
      }
      case 'code-link': {
        const { type, heading, text, layout } = s;
        const href = address(s.link);
        return heading && href ? { ...look, type, heading, text, layout, href } : null;
      }
      case 'button-strip': {
        const { type, heading, layout } = s;
        const buttons = goes(s.buttons);
        return buttons.length ? { ...look, type, heading, layout, buttons } : null;
      }
      case 'columns': {
        const { type, heading, layout } = s;
        const columns = s.columns.filter((c) => c.title);
        return columns.length ? { ...look, type, heading, layout, columns } : null;
      }
      default:
        return null;
    }
  };

  const pages = all('page').map((page) => ({
    path: page.use === 'not-found' ? '' : pagePath(page),
    use: page.use,
    name: page.name,
    title: page.searchTitle || page.name,
    description: page.searchDescription,
    share: picture(page.sharePicture),
    searchable: page.searchable,
    sections: all('section')
      .filter((s) => s.parent === page.id)
      .map(section)
      .filter(given),
  }));

  /* Case studies */

  const block = (b: Block, from: string) => {
    switch (b.type) {
      case 'big-picture': {
        const found = shot(b.picture);
        return found && { ...b, picture: found };
      }
      case 'text':
        return { ...b, picture: shot(b.picture) };
      case 'two-pictures':
      case 'phone-pictures': {
        const found = b.pictures.map(shot).filter(given);
        return found.length ? { ...b, pictures: found } : null;
      }
      case 'buttons': {
        const found = goes(b.buttons);
        return found.length ? { ...b, buttons: found } : null;
      }
      case 'next-project': {
        const at = projects.findIndex((p) => p.id === from);
        // Without a choice, the next one that has a case study. After the last comes the first.
        const after = [...projects.slice(at + 1), ...projects.slice(0, Math.max(at, 0))];
        const next = b.project ? projectOf(b.project) : after.find((p) => p.href);
        return next?.href ? { ...b, project: { name: next.name, href: next.href } } : null;
      }
      default:
        return b;
    }
  };
  const stories = all('project').flatMap((p) => {
    const found = story(p);
    if (!found || !p.slug) return [];
    return {
      path: `/projects/${p.slug}`,
      name: p.name,
      title: found.searchTitle || p.name,
      description: found.searchDescription || p.summary,
      share: picture(found.sharePicture),
      searchable: found.searchable,
      blocks: found.blocks
        .filter((b) => !b.hidden)
        .map((b) => block(b, p.id))
        .filter(given),
    };
  });

  /* Around every page */

  const header = one('header');
  const footer = one('footer');
  const settings = one('settings');
  const movement = one('movement');
  const bar = one('announcement');
  const themes = all('theme');
  const theme = themes.find((t) => t.inUse) ?? themes[0];
  const email = all('social-link').find((s) => s.link.to === 'email');
  return {
    name: settings.siteName,
    /** Off keeps the whole site out of search engines. */
    searchable: one('sharing').searchable,
    icon: picture(one('sharing').icon)?.src ?? null,
    /** Where else this person is, for search engines. */
    profiles: all('social-link').flatMap((s) => (s.link.to === 'web' ? [s.link.address] : [])),
    status: settings.status,
    /** The day these pages were made. The browser then looks what day it is now. */
    today: dayIn(settings.timeZone),
    timeZone: settings.timeZone,
    announcement:
      bar.show && bar.text
        ? { text: bar.text, href: address(bar.link), from: bar.from, until: bar.until }
        : null,
    /** Styles for the chosen theme. Empty for the original look. */
    theme: themeCss(theme),
    fonts: theme?.fonts ?? 'hedvig-instrument',
    backSoon: settings.backSoon,
    notFound: { ...settings.notFound, button: go(settings.notFound.button) },
    email: email ? address(email.link) : null,
    resume,
    header: {
      name: header.name,
      logo: picture(header.logo),
      menu: header.menu.flatMap((m) => {
        const href = m.hidden ? null : address(m.link);
        return href ? [{ text: m.text, href }] : [];
      }),
      button: go(header.button),
    },
    footer: {
      left: footer.left,
      right: footer.right,
      year: footer.year,
      links: [
        ...goes(footer.links),
        ...(footer.social
          ? goes(all('social-link').map(({ name, link }) => ({ text: name, link })))
          : []),
      ],
    },
    movement,
    pages,
    projects,
    stories,
    albums,
  };
}

export type Site = ReturnType<typeof buildSite>;
export type SitePage = Site['pages'][number];
export type SiteSection = SitePage['sections'][number];
export type SiteProject = Site['projects'][number];
export type SiteStory = Site['stories'][number];
export type SiteBlock = SiteStory['blocks'][number];
export type SiteAlbum = Site['albums'][number];
