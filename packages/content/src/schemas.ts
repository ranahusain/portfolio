import { z } from 'zod';
import { when } from './dates.ts';
import {
  button,
  file,
  hex,
  link,
  list,
  maybeFile,
  maybeLink,
  must,
  mustText,
  off,
  on,
  oneOf,
  ref,
  text,
  tone,
  wanted,
} from './fields.ts';
import type { Kind } from './kinds.ts';

const maybeDate = when.nullable().default(null);
const wantedDate = wanted(maybeDate);
const day = z.iso.date().nullable().default(null);
const video = z
  .url({ protocol: /^https$/ })
  .nullable()
  .default(null);
const titled = (title: number, words: number) =>
  z.strictObject({ title: mustText(title), text: text(words) });
const picture = z.strictObject({ file, illustration: off });

/* Sections ---------------------------------------------------------------- */

const look = {
  background: tone.default('paper'),
  space: oneOf('normal', 'small', 'large'),
  showOn: oneOf('everywhere', 'phones', 'computers'),
  linkName: z
    .string()
    .regex(/^([a-z0-9]+(-[a-z0-9]+)*)?$/)
    .default(''),
};
const section = z.discriminatedUnion('type', [
  // The parts of the homepage. Hero, About and Contact have their own editors.
  z.strictObject({ type: z.literal('hero'), ...look }),
  z.strictObject({ type: z.literal('about'), ...look }),
  z.strictObject({ type: z.literal('how-i-work'), heading: mustText(40), ...look }),
  z.strictObject({
    type: z.literal('projects-heading'),
    heading: mustText(70),
    intro: text(160),
    ...look,
  }),
  z.strictObject({ type: z.literal('project'), project: ref('project'), ...look }),
  z.strictObject({ type: z.literal('project-pair'), projects: list(ref('project'), 2), ...look }),
  z.strictObject({ type: z.literal('skills'), heading: mustText(50), intro: text(160), ...look }),
  z.strictObject({
    type: z.literal('experience'),
    heading: mustText(50),
    order: oneOf('mine', 'newest'),
    grouped: off,
    showFirst: z.int().min(1).max(50).default(5),
    ...look,
  }),
  z.strictObject({
    type: z.literal('timeline'),
    heading: mustText(40),
    display: oneOf('sideways', 'key-first', 'by-year'),
    ...look,
  }),
  z.strictObject({
    type: z.literal('recognition'),
    heading: mustText(40),
    highlight: z
      .strictObject({
        show: on,
        award: ref('award').nullable().default(null),
        title: text(24),
        text: text(110),
        photo: maybeFile,
        background: tone.default('pollen'),
      })
      .prefault({}),
    ...look,
  }),
  z.strictObject({
    type: z.literal('gallery'),
    heading: mustText(70),
    intro: text(160),
    collage: z.literal([4, 6, 8, 10]).default(6),
    photos: list(ref('photo').nullable(), 10),
    ...look,
  }),
  z.strictObject({ type: z.literal('contact'), ...look }),
  // The other built-in pages.
  z.strictObject({
    type: z.literal('all-projects'),
    heading: mustText(70),
    intro: text(160),
    ...look,
  }),
  z.strictObject({ type: z.literal('albums'), heading: mustText(70), intro: text(160), ...look }),
  // The 12 that can be added to any page.
  z.strictObject({
    type: z.literal('text'),
    heading: text(70),
    paragraphs: list(mustText(400)),
    layout: oneOf('beside', 'one-column'),
    ...look,
  }),
  z.strictObject({
    type: z.literal('text-photo'),
    heading: text(70),
    text: mustText(400),
    photo: must(maybeFile),
    button: button.nullable().default(null),
    layout: oneOf('photo-right', 'photo-left', 'photo-above'),
    ...look,
  }),
  z.strictObject({
    type: z.literal('photo-row'),
    heading: text(70),
    photos: list(z.strictObject({ file, caption: text(80) }), 6),
    layout: oneOf('first-larger', 'same', 'one-tall'),
    ...look,
  }),
  z.strictObject({
    type: z.literal('quote'),
    quote: mustText(240),
    name: mustText(40),
    role: text(60),
    photo: maybeFile,
    layout: oneOf('large', 'with-photo'),
    ...look,
  }),
  z.strictObject({
    type: z.literal('numbers'),
    heading: text(70),
    numbers: list(z.strictObject({ number: mustText(12), label: mustText(60) }), 6),
    layout: oneOf('side-by-side', 'stacked'),
    ...look,
  }),
  z.strictObject({
    type: z.literal('steps'),
    heading: text(70),
    steps: list(titled(30, 110), 7),
    layout: oneOf('stem-across', 'stem-down', 'blocks'),
    ...look,
  }),
  z.strictObject({
    type: z.literal('list'),
    heading: text(70),
    items: list(titled(60, 140), 20),
    layout: oneOf('beside', 'two-columns'),
    ...look,
  }),
  z.strictObject({
    type: z.literal('cards'),
    heading: text(70),
    cards: list(
      z.strictObject({
        title: mustText(40),
        text: text(140),
        button: button.nullable().default(null),
      }),
      9,
    ),
    layout: oneOf('first-wider', 'rows'),
    ...look,
  }),
  z.strictObject({
    type: z.literal('video'),
    title: mustText(70),
    text: text(160),
    address: must(video),
    cover: maybeFile,
    layout: oneOf('wide', 'beside'),
    ...look,
  }),
  z.strictObject({
    type: z.literal('code-link'),
    heading: mustText(70),
    text: text(160),
    link: must(maybeLink),
    layout: oneOf('panel', 'row'),
    ...look,
  }),
  z.strictObject({
    type: z.literal('button-strip'),
    heading: text(70),
    buttons: list(button, 3),
    layout: oneOf('one-line', 'centred'),
    ...look,
  }),
  z.strictObject({
    type: z.literal('columns'),
    heading: text(70),
    columns: list(titled(40, 240), 3),
    layout: oneOf('equal', 'first-wider'),
    ...look,
  }),
]);

/* Case study -------------------------------------------------------------- */

const base = { hidden: off, background: tone.default('paper') };
const block = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('heading'),
    heading: mustText(70),
    lead: text(220),
    layout: oneOf('left', 'centred'),
    ...base,
  }),
  z.strictObject({
    type: z.literal('text'),
    heading: text(70),
    // An empty line starts a new paragraph. The first one is larger.
    text: mustText(1200),
    note: text(120),
    picture: picture.nullable().default(null),
    layout: oneOf('beside', 'swapped', 'one-column'),
    ...base,
  }),
  z.strictObject({
    type: z.literal('big-picture'),
    picture: picture.nullable().default(null),
    caption: text(120),
    layout: oneOf('normal', 'wide', 'small'),
    ...base,
  }),
  z.strictObject({
    type: z.literal('two-pictures'),
    pictures: list(picture, 2),
    caption: text(120),
    layout: oneOf('overlap', 'same', 'stacked'),
    ...base,
  }),
  z.strictObject({
    type: z.literal('phone-pictures'),
    pictures: list(picture, 4),
    caption: text(120),
    layout: oneOf('row', 'steps'),
    ...base,
  }),
  z.strictObject({
    type: z.literal('facts'),
    heading: text(70),
    facts: list(titled(40, 200), 12),
    layout: oneOf('beside', 'columns'),
    ...base,
  }),
  z.strictObject({
    type: z.literal('quote'),
    quote: mustText(240),
    name: mustText(40),
    role: text(60),
    layout: oneOf('large', 'centred'),
    ...base,
  }),
  z.strictObject({
    type: z.literal('steps'),
    heading: text(70),
    steps: list(titled(30, 110), 7),
    layout: oneOf('down', 'across'),
    ...base,
  }),
  z.strictObject({
    type: z.literal('decisions'),
    heading: mustText(40),
    decisions: list(titled(40, 160), 3),
    layout: oneOf('columns', 'list'),
    ...base,
  }),
  z.strictObject({
    type: z.literal('diagram'),
    heading: mustText(40),
    intro: text(160),
    boxes: list(titled(30, 60), 7),
    layout: oneOf('row', 'column', 'circle'),
    note: text(120),
    ...base,
  }),
  z.strictObject({
    type: z.literal('problem-solution'),
    problem: mustText(400),
    solution: mustText(400),
    layout: oneOf('beside', 'stacked'),
    ...base,
  }),
  z.strictObject({
    type: z.literal('results'),
    heading: mustText(40),
    text: text(400),
    numbers: list(z.strictObject({ number: mustText(12), label: mustText(60) }), 6),
    layout: oneOf('under', 'beside'),
    ...base,
  }),
  z.strictObject({
    type: z.literal('code'),
    heading: text(70),
    code: mustText(3000),
    language: text(20),
    layout: oneOf('under', 'beside'),
    ...base,
  }),
  z.strictObject({
    type: z.literal('video'),
    title: mustText(70),
    address: must(video),
    layout: oneOf('button', 'player'),
    ...base,
  }),
  z.strictObject({
    type: z.literal('buttons'),
    heading: text(40),
    buttons: list(button, 3),
    layout: oneOf('left', 'centred'),
    ...base,
  }),
  z.strictObject({
    type: z.literal('next-project'),
    project: ref('project').nullable().default(null),
    layout: oneOf('line', 'card'),
    ...base,
  }),
]);

/* Every kind -------------------------------------------------------------- */

const search = {
  searchTitle: text(60),
  searchDescription: text(155),
  sharePicture: maybeFile,
  searchable: on,
};

export const schemas = {
  page: z.strictObject({
    name: mustText(40),
    use: oneOf('custom', 'home', 'all-projects', 'gallery', 'not-found'),
    ...search,
  }),
  section,
  hero: z.strictObject({
    headline: mustText(80),
    intro: text(180),
    buttons: list(button, 3),
    photo: maybeFile,
    layout: oneOf('photo-right', 'photo-left', 'no-photo'),
    corners: oneOf('leaf', 'soft', 'square'),
    availability: z
      .strictObject({
        show: off,
        state: oneOf('open', 'from-date', 'not-looking'),
        from: day,
        text: text(50),
      })
      .prefault({}),
    versions: list(
      z.strictObject({
        name: mustText(40),
        headline: mustText(80),
        intro: text(180),
        /** The day it was saved. */
        saved: day,
      }),
      5,
    ),
  }),
  about: z.strictObject({
    heading: mustText(60),
    lead: text(220),
    paragraphs: list(mustText(400)),
    photo: maybeFile,
    showFacts: off,
    facts: list(z.strictObject({ name: mustText(24), value: mustText(60) }), 10),
  }),
  step: z.strictObject({ title: mustText(30), text: mustText(110), leaf: tone.default('sage') }),
  project: z.strictObject({
    name: mustText(40),
    summary: mustText(90),
    description: text(260),
    // A shorter text for phones, which also hides the details and steps there.
    phoneDescription: text(260),
    type: must(ref('project-type').nullable().default(null)),
    start: wantedDate,
    end: z
      .union([when, z.literal('now')])
      .nullable()
      .default(null),
    team: z.int().min(1).max(100).nullable().default(null),
    part: text(140),
    layout: oneOf('text-left', 'text-right', 'wide', 'side-by-side'),
    colour: hex.nullable().default(null),
    screenshot: picture.nullable().default(null),
    phoneScreenshot: picture.nullable().default(null),
    pictures: list(picture, 20),
    video,
    details: list(titled(40, 160), 12),
    showSteps: off,
    stepsHeading: text(40),
    steps: list(titled(24, 110), 7),
    tools: list(ref('tool'), 40),
    links: list(
      z.strictObject({
        use: oneOf('live', 'demo', 'code', 'video', 'custom'),
        name: mustText(24),
        link,
        hidden: off,
      }),
      10,
    ),
    results: list(z.strictObject({ number: mustText(12), label: mustText(60) }), 6),
  }),
  'project-type': z.strictObject({ name: mustText(24) }),
  tool: z.strictObject({ name: mustText(30) }),
  'case-study': z.strictObject({ blocks: list(block, 60), ...search }),
  'skill-layer': z.strictObject({
    name: mustText(28),
    colour: tone.default('sage'),
    surface: oneOf('plain', 'screen', 'pipes', 'ring', 'discs'),
  }),
  language: z.strictObject({ name: mustText(24) }),
  role: z.strictObject({
    title: mustText(60),
    organisation: mustText(60),
    place: text(40),
    how: z.enum(['on-site', 'remote', 'both']).nullable().default(null),
    type: oneOf('work', 'freelance', 'teaching', 'leadership'),
    start: wantedDate,
    end: wanted(
      z
        .union([when, z.literal('now')])
        .nullable()
        .default(null),
    ),
    description: text(240),
    tools: list(ref('tool'), 40),
    proof: maybeFile,
    proofPublic: off,
    link: maybeLink,
    onTimeline: off,
  }),
  milestone: z.strictObject({
    date: wantedDate,
    title: mustText(60),
    text: text(140),
    type: oneOf('study', 'work', 'project', 'leadership', 'award', 'event'),
    key: off,
    photo: maybeFile,
    link: maybeLink,
    // Set when it came from Experience, Projects or Recognition.
    from: ref('role', 'project', 'award').nullable().default(null),
  }),
  award: z.strictObject({
    title: mustText(70),
    by: text(60),
    date: maybeDate,
    // For something won several times, such as Dean's List.
    terms: list(when, 20),
    result: text(40),
    /** One sentence, shown beside the picture. */
    text: text(160),
    link: maybeLink,
    proof: maybeFile,
    /** Visitors see the picture, and can open it. */
    proofPublic: off,
    expires: maybeDate,
    onTimeline: off,
  }),
  'award-group': z.strictObject({ name: mustText(30) }),
  album: z.strictObject({
    name: mustText(50),
    date: day,
    place: text(60),
    story: text(200),
    type: oneOf('hosting', 'tech-event', 'competition', 'society', 'team', 'other'),
    cover: ref('photo').nullable().default(null),
  }),
  photo: z.strictObject({ file, caption: text(80) }),
  contact: z.strictObject({
    heading: mustText(50),
    intro: text(160),
    place: text(60),
    overlap: text(40),
    details: list(z.strictObject({ name: mustText(24), link, hidden: off }), 10),
    // Kept apart, so it is never shown by accident.
    phone: z.strictObject({ number: text(20), show: off }).prefault({}),
  }),
  form: z.strictObject({
    show: on,
    fields: list(
      z.strictObject({
        name: mustText(40),
        type: oneOf('short', 'long', 'email', 'choice'),
        needed: off,
        choices: list(mustText(40), 12),
      }),
      10,
    ),
    button: mustText(24),
    thanks: mustText(140),
    failed: mustText(140),
    emailAlert: on,
    autoReply: z.strictObject({ on: off, text: text(240) }).prefault({}),
    blockSpam: on,
  }),
  header: z.strictObject({
    name: mustText(28),
    logo: maybeFile,
    menu: list(z.strictObject({ text: mustText(18), link, hidden: off }), 12),
    button: button.nullable().default(null),
  }),
  footer: z.strictObject({
    left: text(60),
    right: text(60),
    // Adds the current year after the right text.
    year: on,
    links: list(z.strictObject({ text: mustText(24), link }), 10),
    /** Shows the social links beside the text. */
    social: off,
  }),
  'social-link': z.strictObject({ name: mustText(24), link }),
  announcement: z.strictObject({
    show: off,
    text: text(70),
    link: maybeLink,
    from: day,
    until: day,
  }),
  theme: z.strictObject({
    name: mustText(30),
    inUse: off,
    colours: z.strictObject({
      paper: hex,
      mist: hex,
      'sage-light': hex,
      stone: hex,
      sage: hex,
      moss: hex,
      forest: hex,
      deep: hex,
      pollen: hex,
      ink: hex,
      body: hex,
    }),
    fonts: oneOf('hedvig-instrument', 'fraunces-figtree', 'newsreader-public'),
    size: oneOf('normal', 'smaller', 'larger'),
    corners: oneOf('leaf', 'soft', 'square'),
    cornerStrength: oneOf('medium', 'small', 'large'),
    // Themes saved before the website could read them say "none" for the soft shadow it always had.
    shadow: z.preprocess((v) => (v === 'none' ? 'soft' : v), oneOf('soft', 'flat', 'stronger')),
    space: oneOf('normal', 'tighter', 'wider'),
  }),
  movement: z.strictObject({
    amount: oneOf('full', 'gentle', 'off'),
    smoothScroll: on,
    holdProjects: on,
    drawStems: on,
    openPhotos: on,
    hover: on,
    stack: z
      .strictObject({
        show: on,
        turn: z.int().min(0).max(15).default(8),
        open: oneOf('wide', 'normal', 'small'),
        phones: oneOf('picture', '3d'),
      })
      .prefault({}),
  }),
  sharing: z.strictObject({ icon: maybeFile, searchable: on }),
  // The site password is not here: everything in items can end up on the website.
  settings: z.strictObject({
    siteName: mustText(40),
    fullName: text(60),
    language: oneOf('en'),
    timeZone: z.string().default('Asia/Karachi'),
    status: oneOf('online', 'back-soon', 'private'),
    backSoon: text(200),
    notFound: z
      .strictObject({
        heading: mustText(40),
        text: text(120),
        button: button.nullable().default(null),
      })
      .prefault({}),
  }),
} satisfies Record<Kind, z.ZodType>;

export type Content<K extends Kind> = z.infer<(typeof schemas)[K]>;
export type Section = Content<'section'>;
export type Block = z.infer<typeof block>;
