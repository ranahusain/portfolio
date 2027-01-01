import type { Kind, Link, Picture, Site, SiteBlock, When } from '@portfolio/content';
import { schemas } from '@portfolio/content';
import type { Item, Media } from './types.ts';

/**
 * Until signing in works, the admin only knows what every visitor can see. This turns the public
 * website back into items, so the editors already work with the real rules and shapes.
 */

const months = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');

export function readDate(text: string): When | null {
  const year = Number(/\b(19|20)\d\d\b/.exec(text)?.[0]);
  if (!year) return null;
  const word = text.trim().slice(0, 3).toLowerCase();
  const month = months.indexOf(word) + 1;
  if (month) return { year, month };
  const season = (['spring', 'summer', 'autumn', 'winter'] as const).find((s) =>
    s.startsWith(word),
  );
  return season ? { year, season } : { year };
}

function readRange(text: string): { start: When | null; end: When | 'now' | null } {
  const [from = '', to] = text.split(' to ');
  const end = to === 'now' ? 'now' : to ? readDate(to) : null;
  const year = end && end !== 'now' ? end.year : '';
  return { start: readDate(from) ?? readDate(`${from} ${year}`), end };
}

export function fromSite(site: Site) {
  const items: Item[] = [];
  const media = new Map<string, Media>();
  let count = 0;
  const newId = () => `00000000-0000-4000-8000-${String(++count).padStart(12, '0')}`;

  const add = <K extends Kind>(kind: K, data: object, more: Partial<Item> = {}) => {
    const read = schemas[kind].parse(data) as Item<K>['data'];
    const item = {
      id: newId(),
      kind,
      parent_id: null,
      slug: null,
      position: items.length,
      hidden: false,
      ...more,
      data: read,
    } as Item<K>;
    items.push(item as unknown as Item);
    return item.id;
  };

  const file = (p: Picture | null) => {
    if (!p) return null;
    const known = media.get(p.src);
    if (known) return { media: known.id };
    const name = p.src.split('/').at(-2) ?? 'picture';
    const [x = 50, y = 50] = p.focus.split(' ').map(Number.parseFloat);
    const id = newId();
    media.set(p.src, {
      id,
      description: p.alt,
      width: p.width,
      height: p.height,
      focus_x: x / 100,
      focus_y: y / 100,
      path: p.src,
      sizes: p.srcSet
        .split(', ')
        .filter(Boolean)
        .map((s) => {
          const [path = '', width = ''] = s.split(' ');
          return { path, width: Number.parseInt(width, 10) };
        }),
      name: `${name}.webp`,
      type: name.includes('portrait') ? 'photo' : 'screenshot',
      bytes: 0,
      added: '',
    });
    return { media: id };
  };
  const shot = (p: (Picture & { illustration: boolean }) | null) => {
    const found = file(p);
    return found && { file: found, illustration: Boolean(p?.illustration) };
  };

  const slugOf = (path: string) => path.slice(1);
  const pages = new Map(site.pages.map((p) => [p.path, newId()]));
  const link = (href: string): Link | null => {
    if (href.startsWith('mailto:')) return { to: 'email', address: href.slice(7) };
    if (/^https?:/.test(href)) return { to: 'web', address: href };
    const [path = '/', part] = href.split('#');
    const project = site.projects.find((p) => p.story === path);
    if (project) return { to: 'project', project: { item: project.id } };
    const page = site.pages.find((p) => p.path === path);
    const section = part && page?.sections.find((s) => s.id === part);
    if (section) return { to: 'section', section: { item: section.key } };
    const id = pages.get(path);
    return id ? { to: 'page', page: { item: id } } : null;
  };
  type Button = { text: string; href: string; look?: 'main' | 'second' };
  const button = (b: Button | null) =>
    b && { text: b.text, link: link(b.href), look: b.look ?? 'second' };
  // Resume buttons disappear from the website while there is no resume.
  const resume = { text: 'Download resume', link: { to: 'file', file: 'main-resume' } };
  const withResume = <T>(list: T[]) =>
    site.resume ? list : [...list, { ...resume, look: 'second' }];

  /* Projects */

  const types = new Map<string, string>();
  const tools = new Map<string, string>();
  const layers = site.pages
    .flatMap((p) => p.sections)
    .flatMap((s) => (s.type === 'skills' ? s.layers.map((l) => ({ ...l })) : []));
  for (const { tools: inside, ...layer } of layers) {
    const parent_id = add('skill-layer', layer);
    for (const name of inside) tools.set(name, add('tool', { name }, { parent_id }));
  }
  const tool = (name: string) => {
    const id = tools.get(name) ?? add('tool', { name });
    tools.set(name, id);
    return { item: id };
  };
  for (const p of site.projects) {
    if (p.type && !types.has(p.type)) types.set(p.type, add('project-type', { name: p.type }));
    const type = types.get(p.type);
    add(
      'project',
      {
        name: p.name,
        summary: p.summary,
        description: p.description,
        phoneDescription: p.phoneDescription,
        part: p.part,
        layout: p.layout,
        colour: p.colour,
        type: type ? { item: type } : null,
        screenshot: shot(p.screenshot),
        phoneScreenshot: shot(p.phoneScreenshot),
        pictures: p.pictures.map(shot),
        details: p.details,
        showSteps: p.steps.length > 0,
        stepsHeading: p.stepsHeading,
        steps: p.steps,
        tools: p.tools.map(tool),
        links: p.links.map((l) => ({ use: l.use, name: l.text, link: link(l.href) })),
      },
      {
        id: p.id,
        slug: p.story?.split('/').at(-1) ?? p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      },
    );
  }
  const block = (b: SiteBlock) => {
    switch (b.type) {
      case 'text':
      case 'big-picture':
        return { ...b, picture: shot(b.picture) };
      case 'two-pictures':
      case 'phone-pictures':
        return { ...b, pictures: b.pictures.map(shot) };
      case 'buttons':
        return { ...b, buttons: b.buttons.map(button) };
      case 'next-project': {
        const next = site.projects.find((p) => p.name === b.project.name);
        return { ...b, project: next ? { item: next.id } : null };
      }
      default:
        return b;
    }
  };
  for (const s of site.stories) {
    const project = site.projects.find((p) => p.story === s.path);
    if (!project) continue;
    const search = { searchTitle: s.title, searchDescription: s.description };
    add('case-study', { blocks: s.blocks.map(block), ...search }, { parent_id: project.id });
  }

  /* Pages, sections and what is inside them */

  for (const page of site.pages) {
    const { path, use, title, description } = page;
    const names = { home: 'Home', 'all-projects': 'All projects', gallery: 'Gallery' };
    const parent_id = add(
      'page',
      {
        name: use === 'not-found' ? 'Page not found' : (names[use as keyof typeof names] ?? title),
        use,
        searchTitle: title,
        searchDescription: description,
      },
      { id: pages.get(path) ?? newId(), slug: slugOf(path) },
    );
    for (const s of page.sections) {
      const { key, id: linkName, background, space, showOn, type } = s;
      const look = { type, linkName, background, space, showOn };
      let more = {};
      switch (s.type) {
        case 'hero':
          add('hero', {
            headline: s.headline,
            intro: s.intro,
            buttons: withResume(s.buttons.map(button)),
            photo: file(s.photo),
            layout: s.layout,
            corners: s.corners,
            availability: { show: Boolean(s.availability), text: s.availability },
          });
          break;
        case 'about':
          add('about', {
            heading: s.heading,
            lead: s.lead,
            paragraphs: s.paragraphs,
            showFacts: s.facts.length > 0,
            facts: s.facts,
          });
          break;
        case 'how-i-work':
          for (const step of s.steps) add('step', step);
          more = { heading: s.heading };
          break;
        case 'project':
          more = { project: { item: s.project.id } };
          break;
        case 'project-pair':
          more = { projects: s.projects.map((p) => ({ item: p.id })) };
          break;
        case 'skills':
          for (const name of s.languages) add('language', { name });
          more = { heading: s.heading, intro: s.intro };
          break;
        case 'experience':
          for (const { title, where, dates, description: about, type: kind } of s.roles) {
            const [organisation, place] = where.split(', ');
            const said = { title, description: about, type: kind };
            add('role', { ...said, organisation, place: place ?? '', ...readRange(dates) });
          }
          more = { heading: s.heading, showFirst: s.showFirst, grouped: s.grouped };
          break;
        case 'timeline':
          for (const m of s.milestones) {
            const to = m.href && link(m.href);
            add('milestone', { date: readDate(m.when), title: m.title, link: to || null });
          }
          more = { heading: s.heading, display: s.byYear ? 'by-year' : 'sideways' };
          break;
        case 'recognition': {
          let award: string | null = null;
          for (const g of s.groups) {
            const group = add('award-group', { name: g.name });
            for (const { text } of g.awards) {
              const [name = '', by = '', date = ''] = text.split(', ');
              add('award', { title: name, by, date: readDate(date) }, { parent_id: group });
            }
          }
          for (const name of ['Competitions', 'Awards', 'Academic']) {
            if (s.groups.some((g) => g.name === name)) continue;
            const group = add('award-group', { name });
            if (name !== 'Academic' || !s.highlight) continue;
            award = add('award', { title: s.highlight.title }, { parent_id: group });
          }
          const highlight = s.highlight
            ? {
                ...s.highlight,
                photo: file(s.highlight.photo),
                award: award && { item: award },
              }
            : { show: false };
          more = { heading: s.heading, highlight };
          break;
        }
        case 'contact': {
          const details = s.links.map((l) => ({ name: l.name, link: link(l.href) }));
          const { heading, intro, place, overlap } = s;
          add('contact', {
            heading,
            intro,
            place,
            overlap,
            details: [...details, { name: 'Resume', link: resume.link }],
          });
          add('form', s.form ? { show: true, ...s.form } : { show: false });
          for (const l of s.links) add('social-link', { name: l.name, link: link(l.href) });
          break;
        }
        case 'gallery':
          more = { heading: s.heading, intro: s.intro };
          break;
        case 'projects-heading':
        case 'all-projects':
        case 'albums':
          more = { heading: s.heading, intro: s.intro };
      }
      add('section', { ...look, ...more }, { id: key, parent_id });
    }
  }

  /* Around every page */

  const { header, footer, notFound } = site;
  add('header', {
    name: header.name,
    menu: header.menu.map((m) => ({ text: m.text, link: link(m.href) })),
    button: button(header.button) ?? { ...resume, look: 'second' },
  });
  add('footer', {
    ...footer,
    links: footer.links.map((l) => ({ text: l.text, link: link(l.href) })),
  });
  add('announcement', {});
  const { amount, smoothScroll, holdProjects, drawStems, openPhotos, hover, stack } = site.movement;
  add('movement', { amount, smoothScroll, holdProjects, drawStems, openPhotos, hover, stack });
  add('sharing', {});
  add('settings', {
    siteName: site.name,
    status: site.status,
    backSoon: site.backSoon,
    notFound: { ...notFound, button: button(notFound.button) },
  });
  add('theme', { ...themes[0], inUse: true });
  return { items, media: [...media.values()] };
}

const theme = (name: string, codes: string) => {
  const names = 'paper mist sage-light stone sage moss forest deep pollen ink body'.split(' ');
  const colours = codes.split(' ').map((c, i) => [names[i], `#${c}`]);
  return { name, colours: Object.fromEntries(colours) as Item<'theme'>['data']['colours'] };
};
/** The four starting points of the Theme screen. */
export const themes = [
  theme(
    'Natural Modern',
    'FBFAF6 EEF1E8 DDE5D1 E9E2D3 B4C4A4 4F6E4B 1F4431 15301F E9C25A 17251D 46544A',
  ),
  theme('River', 'F7FAFA E6EFF0 D3E3E4 E6E3DA A3C1C5 3F6E78 173F4A 0F2C34 E8A66B 14262B 43555A'),
  theme('Clay', 'FBF8F4 F4EAE2 EBD9CB E6DCCB D2AE96 9A5B41 4A2A20 331C15 7D8F6A 2A1A14 5B4840'),
  theme(
    'Night garden',
    '121C16 18251D 1E2E24 2A3328 3F5A45 7FA27A DDE5D1 C9D6BC E9C25A F4F6EE C6D3BE',
  ),
] as const;
