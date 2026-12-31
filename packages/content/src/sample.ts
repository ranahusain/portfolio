import type { MediaRow, Row } from './site.ts';

/** Made-up content for tests: a person who does not exist, with every part of the website filled. */

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

/** One of each section that can be added to any page, with its layouts. */
export function added(photo: { media: string } | null) {
  const to = (text: string) => ({ text, link: { to: 'web', address: 'https://example.com/' } });
  const titled = (words: string[]) =>
    words.map((title) => ({ title, text: `A few words about ${title.toLowerCase()}.` }));
  return [
    {
      type: 'text',
      heading: 'How the library counts seeds',
      paragraphs: ['Each visitor adds one packet.', 'A packet needs **five** seeds.'],
      layouts: ['beside', 'one-column'],
    },
    {
      type: 'text-photo',
      background: 'mist',
      heading: 'Based in a small town',
      text: 'The library is open on market days.',
      photo,
      button: to('Email me'),
      layouts: ['photo-right', 'photo-left', 'photo-above'],
    },
    {
      type: 'photo-row',
      heading: 'Moments from this year',
      photos: photo
        ? ['On stage', 'Market', 'Team'].map((caption) => ({ file: photo, caption }))
        : [],
      layouts: ['first-larger', 'same', 'one-tall'],
    },
    {
      type: 'quote',
      background: 'sage-light',
      quote: 'The seeds came up, all of them.',
      name: 'Omar Haddad',
      role: 'gardener',
      photo,
      layouts: ['large', 'with-photo'],
    },
    {
      type: 'numbers',
      background: 'forest',
      heading: 'In numbers',
      numbers: [
        { number: '5', label: 'shelves' },
        { number: '3', label: 'people in the team' },
        { number: '2027', label: 'the year we open' },
      ],
      layouts: ['side-by-side', 'stacked'],
    },
    {
      type: 'steps',
      heading: 'How a packet travels',
      steps: titled(['Pick', 'Dry', 'Pack', 'Share']),
      layouts: ['stem-across', 'stem-down', 'blocks'],
    },
    {
      type: 'list',
      background: 'mist',
      heading: 'What the library does',
      items: titled(['Keeps every packet', 'Shows a date', 'Waits for spring', 'Needs no account']),
      layouts: ['beside', 'two-columns'],
    },
    {
      type: 'cards',
      heading: 'Three kinds of seeds',
      cards: titled(['Flowers', 'Vegetables', 'Trees']).map((c) => ({ ...c, button: to('Open') })),
      layouts: ['first-wider', 'rows'],
    },
    {
      type: 'video',
      title: 'A walk through the library',
      text: 'Two minutes between the shelves.',
      address: 'https://www.youtube.com/watch?v=aaaaaaaaaaa',
      layouts: ['wide', 'beside'],
    },
    {
      type: 'code-link',
      background: 'mist',
      heading: 'Read the code',
      text: 'Everything is public.',
      link: { to: 'web', address: 'https://github.com/example/seeds' },
      layouts: ['panel', 'row'],
    },
    {
      type: 'button-strip',
      background: 'pollen',
      heading: 'Want the short version?',
      buttons: [to('Download'), { ...to('Write'), look: 'second' }],
      layouts: ['one-line', 'centred'],
    },
    {
      type: 'columns',
      background: 'stone',
      heading: 'At a glance',
      columns: titled(['Study', 'Place', 'Open to']),
      layouts: ['equal', 'first-wider'],
    },
  ];
}

export function sample({
  milestones = 11,
  pictures = true,
  long = false,
  layout = 0,
  section: also = {},
}: {
  milestones?: number;
  pictures?: boolean;
  long?: boolean;
  /** Which layout the added sections have: 0, 1 or 2. */
  layout?: 0 | 1 | 2;
  /** Other settings for a section of the homepage, by its type. */
  section?: Record<string, object>;
} = {}) {
  const rows: Row[] = [];
  let count = 0;
  const add = (kind: string, data: object, more: Partial<Row> = {}) => {
    const row = {
      id: id(++count),
      kind,
      parent_id: null,
      slug: null,
      position: count,
      hidden: false,
    };
    rows.push({ ...row, data, ...more });
    return row.id;
  };
  const media: MediaRow[] = pictures
    ? [1, 2].map((n) => ({
        id: id(900 + n),
        description: `Sample picture ${n}`,
        width: n === 1 ? 1200 : 780,
        height: n === 1 ? 800 : 1688,
        focus_x: 0.5,
        focus_y: 0.25,
        path: `sample-${n}/large.webp`,
        sizes: [{ width: 360, path: `sample-${n}/small.webp` }],
      }))
    : [];
  const wide = { media: id(901) };
  const tall = { media: id(902) };
  const name = long
    ? 'Internationalisierungsplattform für Nachbarschaftsbüchereien und Lesekreise'
    : 'Seed Library';

  const home = add('page', { name: 'Home', use: 'home' }, { slug: '' });
  const projectsPage = add(
    'page',
    { name: 'All projects', use: 'all-projects' },
    { slug: 'projects' },
  );
  const gallery = add('page', { name: 'Gallery', use: 'gallery' }, { slug: 'gallery' });
  add('page', { name: 'Page not found', use: 'not-found' });
  const type = add('project-type', { name: 'Own product' });
  const layer = add('skill-layer', { name: 'Interface', surface: 'screen', colour: 'paper' });
  const tool = add('tool', { name: 'React' }, { parent_id: layer });
  add('language', { name: 'TypeScript' });
  const project = add(
    'project',
    {
      name,
      summary: 'A place to swap seeds with people nearby.',
      description: 'Neighbours list what they have, and ask for what they need.',
      type: { item: type },
      tools: [{ item: tool }],
      screenshot: { file: wide },
      phoneScreenshot: { file: tall },
      details: [{ title: 'What I built', text: 'All of it.' }],
      showSteps: true,
      stepsHeading: 'How a swap works',
      steps: [
        { title: 'List', text: 'Say what you have.' },
        { title: 'Swap', text: 'Meet at the library.' },
      ],
      links: [
        { use: 'code', name: 'Code', link: { to: 'web', address: 'https://example.com/code' } },
      ],
    },
    { slug: 'seed-library' },
  );
  const plain = add(
    'project',
    { name: 'Tide Times', type: { item: type } },
    { slug: 'tide-times' },
  );
  add(
    'case-study',
    {
      blocks: [
        { type: 'heading', heading: name, lead: 'Swapping seeds with people nearby.' },
        { type: 'facts', facts: [{ title: 'When', text: 'Spring 2025' }] },
        { type: 'two-pictures', pictures: [{ file: wide }, { file: tall }] },
        { type: 'text', heading: 'Why', text: 'First words.\n\nMore words.' },
        { type: 'diagram', heading: 'Parts', boxes: [{ title: 'App' }, { title: 'Data' }] },
        {
          type: 'decisions',
          heading: 'Choices',
          decisions: [{ title: 'No accounts', text: 'Less to do.' }],
        },
        { type: 'next-project', project: { item: plain } },
      ],
    },
    { parent_id: project },
  );
  add('hero', {
    headline: 'I make small, useful websites.',
    intro: 'I’m Sara Malik.',
    photo: wide,
  });
  add('about', { heading: 'About Sara', lead: 'I like plants.', paragraphs: ['And databases.'] });
  add('step', { title: 'Ask', text: 'Talk to people first.' });
  add('role', {
    title: long ? 'Senior Associate Community Librarian and Volunteer Coordinator' : 'Volunteer',
    organisation: 'Town library',
    start: { year: 2024, month: 3 },
    description: 'Ran the seed shelf.',
  });
  for (let i = 0; i < milestones; i++) {
    add('milestone', { title: `Milestone ${i + 1}`, date: { year: 1980 + i } });
  }
  const awards = add('award-group', { name: 'Awards' });
  add('award', { title: 'Best small website', by: 'Town council' }, { parent_id: awards });
  add('award-group', { name: 'Empty group' });
  const album = add('album', { name: 'Seed day', type: 'other' }, { slug: 'seed-day' });
  const photo = add('photo', { file: wide, caption: 'The seed shelf' }, { parent_id: album });
  add('contact', {
    heading: 'Say hello',
    details: [{ name: 'Email', link: { to: 'email', address: 'sara@example.com' } }],
  });
  add('social-link', { name: 'Email', link: { to: 'email', address: 'sara@example.com' } });
  add('form', {
    fields: [
      { name: 'Your name', type: 'short', needed: true },
      { name: 'Email', type: 'email', needed: true },
      { name: 'Message', type: 'long', needed: true },
    ],
  });
  const section = (page: string, data: { type: string; [more: string]: unknown }) =>
    add('section', { ...data, ...also[data.type] }, { parent_id: page });
  section(home, { type: 'hero' });
  const about = section(home, { type: 'about', linkName: 'about' });
  section(home, { type: 'how-i-work', heading: 'How I work' });
  section(home, { type: 'projects-heading', heading: 'Projects' });
  section(home, { type: 'project', project: { item: project }, background: 'forest' });
  section(home, { type: 'project-pair', projects: [{ item: plain }, { item: project }] });
  section(home, { type: 'skills', heading: 'Skills' });
  section(home, { type: 'experience', heading: 'Experience' });
  section(home, { type: 'timeline', heading: 'Timeline' });
  section(home, { type: 'recognition', heading: 'Recognition' });
  section(home, { type: 'gallery', heading: 'Photos', photos: [{ item: photo }] });
  section(home, { type: 'contact' });
  section(projectsPage, { type: 'all-projects', heading: 'All projects' });
  section(gallery, { type: 'albums', heading: 'Gallery' });
  const extra = add('page', { name: 'Garden notes' }, { slug: 'garden-notes' });
  for (const { layouts, ...data } of added(pictures ? { media: id(901) } : null)) {
    const last = layouts.length - 1;
    section(extra, Object.assign(data, { layout: layouts[Math.min(layout, last)] }));
  }
  add('header', {
    name: 'Sara Malik',
    menu: [{ text: 'About', link: { to: 'section', section: { item: about } } }],
    button: { text: 'Download resume', link: { to: 'file', file: 'main-resume' } },
  });
  add('footer', { left: 'Sara Malik' });
  add('settings', { siteName: 'Sara Malik', notFound: { heading: 'Nothing grows here' } });
  return { rows, media };
}
