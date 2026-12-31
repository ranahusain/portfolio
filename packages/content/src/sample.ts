import type { MediaRow, Row } from './site.ts';

/** Made-up content for tests: a person who does not exist, with every part of the website filled. */

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export function sample({
  milestones = 11,
  pictures = true,
  long = false,
}: {
  milestones?: number;
  pictures?: boolean;
  long?: boolean;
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
  const section = (page: string, data: object) => add('section', data, { parent_id: page });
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
  add('header', {
    name: 'Sara Malik',
    menu: [{ text: 'About', link: { to: 'section', section: { item: about } } }],
    button: { text: 'Download resume', link: { to: 'file', file: 'main-resume' } },
  });
  add('footer', { left: 'Sara Malik' });
  add('settings', { siteName: 'Sara Malik', notFound: { heading: 'Nothing grows here' } });
  return { rows, media };
}
