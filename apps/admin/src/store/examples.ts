import { schemas } from '@portfolio/content';
import type { Item, Media, Message, State, Trashed } from './types.ts';

/** Made-up content, marked as an example wherever it is shown. */

const ago = (days: number, hours = 0) =>
  new Date(Date.now() - (days * 24 + hours) * 3_600_000).toISOString();

const message = (
  n: string,
  when: string,
  label: string,
  text: string[],
  more: Partial<Message> = {},
): Message => ({
  id: `message-${n}`,
  name: `Example person ${n}`,
  email: `person.${n}@example.com`,
  when,
  label,
  text,
  unread: false,
  saved: false,
  replied: false,
  place: 'inbox',
  note: '',
  ...more,
});

export const exampleMessages: Message[] = [
  message(
    'one',
    ago(0, 2),
    'Internship',
    [
      'Can we talk about a remote internship?',
      'This is an example message. We are a small team that works remotely, and we are looking for a full-stack intern from March.',
      'I liked how the Jawab Aya? case study explains your choices. Can we talk next week?',
    ],
    { unread: true, saved: true, note: 'Read their website before replying.' },
  ),
  message('two', ago(1), 'Freelance', ['I run a small shop and need a website.'], { unread: true }),
  message('three', ago(4), 'Other', ['Nice work on ScholarMap.'], { unread: true }),
  message('four', ago(8), 'Job', ['We have a junior full-stack role open.'], {
    saved: true,
    replied: true,
    repliedOn: ago(6),
  }),
  message('five', ago(13), 'Other', ['Could you host our tech event in March?']),
  message('seven', ago(3), 'Other', ['Buy 10,000 followers today.'], { place: 'spam' }),
  message('eight', ago(5), 'Other', ['Your website has 12 errors.'], { place: 'spam' }),
];

const id = (n: number) => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const item = (n: number, kind: Item['kind'], data: object, more: Partial<Item> = {}) =>
  ({
    id: id(n),
    kind,
    parent_id: null,
    slug: null,
    position: 1000 + n,
    hidden: false,
    ...more,
    data: schemas[kind].parse(data),
  }) as Item;

export const exampleTrash = (items: Item[]): Trashed[] => [
  {
    id: 'trash-one',
    when: ago(11),
    name: 'Example project',
    what: 'Project',
    items: [
      item(
        1,
        'project',
        {
          name: 'Example project',
          summary: 'Made up, to show how the trash works.',
          type: { item: items.find((i) => i.kind === 'project-type')?.id ?? id(2) },
        },
        { slug: 'example-project' },
      ),
    ],
  },
  {
    id: 'trash-two',
    when: ago(27),
    name: 'Example person six',
    what: 'Message',
    message: message('six', ago(27), 'Other', ['An example message that was deleted.']),
  },
];

const tints = ['#B4C4A4', '#E9E2D3', '#DDE5D1', '#EEF1E8', '#E9C25A', '#C9D6BC'];
const drawn = (n: number): Media => ({
  id: id(500 + n),
  name: `example-photo-${n + 1}.svg`,
  type: 'photo',
  description: n % 6 ? `Example photo ${n + 1}, a plain colour` : '',
  width: 1200,
  height: n % 3 ? 900 : 1500,
  focus_x: 0.5,
  focus_y: 0.4,
  path: `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="${n % 3 ? 900 : 1500}"><rect width="100%" height="100%" fill="${tints[n % tints.length]}"/></svg>`,
  )}`,
  sizes: [],
  bytes: 0,
  added: ago(n),
});

/** Albums with plain colours, to see how the gallery looks before the real photos are there. */
export function exampleAlbums(state: State): Pick<State, 'draft' | 'media'> {
  const albums = [
    ['Videography society event', 'society', 8, false],
    ['Hostel mess planning day', 'team', 4, false],
    ['Tech event', 'tech-event', 6, false],
    ['On stage', 'hosting', 5, false],
    ['University sports week', 'other', 3, true],
  ] as const;
  const media: Media[] = [];
  const items: Item[] = [];
  albums.forEach(([name, type, count, hidden], a) => {
    const photos = Array.from({ length: count }, (_, i) => {
      const file = drawn(media.length);
      media.push(file);
      const data = { file: { media: file.id }, caption: `Example photo ${i + 1}` };
      return item(200 + media.length, 'photo', data, { parent_id: id(100 + a) });
    });
    items.push(
      item(
        100 + a,
        'album',
        { name, type, story: 'Example text: what happened, and what you did there.' },
        { slug: name.toLowerCase().replaceAll(' ', '-'), hidden },
      ),
      ...photos,
    );
  });
  const known = new Set([...state.draft, ...state.media].map((i) => i.id));
  return {
    draft: [...state.draft, ...items.filter((i) => !known.has(i.id))],
    media: [...state.media, ...media.filter((m) => !known.has(m.id))],
  };
}
