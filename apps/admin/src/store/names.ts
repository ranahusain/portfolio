import { dateText, type Kind, type Link, rangeText, type Section } from '@portfolio/content';
import {
  AlignLeft,
  ArchiveRestore,
  Award,
  Briefcase,
  ChartLine,
  Files,
  FileText,
  FolderKanban,
  History,
  Image,
  Images,
  Inbox,
  Layers,
  LayoutDashboard,
  type LucideIcon,
  Mail,
  Palette,
  PanelTop,
  Search,
  Settings,
  ShieldCheck,
  Sparkle,
  Sprout,
  UserRound,
  Users,
  Wind,
} from 'lucide-react';
import type { Item, State } from './types.ts';

export type Place = { name: string; path: string; icon: LucideIcon };
export type Group = { name: string; icon: LucideIcon; places: Place[] };

const place = (name: string, path: string, icon: LucideIcon): Place => ({ name, path, icon });
export const dashboard = place('Dashboard', '/', LayoutDashboard);
export const groups: Group[] = [
  {
    name: 'Pages',
    icon: Files,
    places: [
      place('Pages', '/pages', Files),
      place('Header and footer', '/header-and-footer', PanelTop),
    ],
  },
  {
    name: 'Content',
    icon: Layers,
    places: [
      place('Hero', '/hero', Sparkle),
      place('About', '/about', UserRound),
      place('Projects', '/projects', FolderKanban),
      place('Skills', '/skills', Layers),
      place('Experience', '/experience', Briefcase),
      place('Timeline', '/timeline', Sprout),
      place('Recognition', '/recognition', Award),
      place('Gallery', '/gallery', Images),
      place('Contact', '/contact', Mail),
    ],
  },
  {
    name: 'Files',
    icon: Image,
    places: [place('Media', '/media', Image), place('Resume', '/resume', FileText)],
  },
  {
    name: 'Look',
    icon: Palette,
    places: [place('Theme', '/theme', Palette), place('Movement', '/movement', Wind)],
  },
  {
    name: 'Visitors',
    icon: Users,
    places: [
      place('Messages', '/messages', Inbox),
      place('Search and sharing', '/search-and-sharing', Search),
      place('Visitor numbers', '/visitor-numbers', ChartLine),
    ],
  },
  {
    name: 'Safety',
    icon: ShieldCheck,
    places: [
      place('History', '/history', History),
      place('Trash and backup', '/trash-and-backup', ArchiveRestore),
      place('Settings', '/settings', Settings),
    ],
  },
];
export const places = [dashboard, ...groups.flatMap((g) => g.places)];

/** What each kind is called, and where it is edited. */
const kinds: Record<Kind, [what: string, place: string, path?: (i: Item) => string]> = {
  page: ['Page', 'Pages', (i) => `/pages/${i.id}`],
  section: ['Section', 'Pages', (i) => `/pages/${i.parent_id}/${i.id}`],
  hero: ['Hero', 'Hero'],
  about: ['About', 'About'],
  step: ['Step', 'About', () => '/about?tab=how-i-work'],
  project: ['Project', 'Projects', (i) => `/projects/${i.id}`],
  'project-type': ['Project type', 'Projects', () => '/projects?show=types'],
  tool: ['Tool', 'Skills'],
  'case-study': ['Case study', 'Projects', (i) => `/projects/${i.parent_id}/case-study`],
  'skill-layer': ['Layer', 'Skills', (i) => `/skills/${i.id}`],
  language: ['Language', 'Skills', () => '/skills?tab=languages'],
  role: ['Role', 'Experience', (i) => `/experience/${i.id}`],
  milestone: ['Milestone', 'Timeline', (i) => `/timeline/${i.id}`],
  award: ['Award', 'Recognition', (i) => `/recognition/${i.id}`],
  'award-group': ['Group', 'Recognition'],
  album: ['Album', 'Gallery', (i) => `/gallery/${i.id}`],
  photo: ['Photo', 'Gallery', (i) => `/gallery/${i.parent_id}/${i.id}`],
  contact: ['Contact', 'Contact'],
  form: ['Contact form', 'Contact', () => '/contact?tab=form'],
  header: ['Header', 'Header and footer'],
  footer: ['Footer', 'Header and footer', () => '/header-and-footer?tab=footer'],
  'social-link': ['Social link', 'Header and footer', () => '/header-and-footer?tab=footer'],
  announcement: ['Announcement bar', 'Header and footer', () => '/header-and-footer?tab=bar'],
  theme: ['Theme', 'Theme'],
  movement: ['Movement', 'Movement'],
  sharing: ['Search and sharing', 'Search and sharing', () => '/search-and-sharing?tab=site'],
  settings: ['Settings', 'Settings'],
};
export const whatOf = (kind: Kind) => kinds[kind][0];
export const placeOf = (kind: Kind): Place =>
  places.find((p) => p.name === kinds[kind][1]) ?? dashboard;
export const pathOf = (item: Item) => kinds[item.kind][2]?.(item) ?? placeOf(item.kind).path;

export const sectionNames: Record<Section['type'], string> = {
  hero: 'Hero',
  about: 'About',
  'how-i-work': 'How I work',
  'projects-heading': 'Projects heading',
  project: 'Project',
  'project-pair': 'Client work',
  skills: 'Skills',
  experience: 'Experience',
  timeline: 'Timeline',
  recognition: 'Recognition',
  gallery: 'Beyond the code',
  contact: 'Contact',
  'all-projects': 'All projects',
  albums: 'Albums',
  text: 'Text',
  'text-photo': 'Text and photo',
  'photo-row': 'Photo row',
  quote: 'Quote',
  numbers: 'Numbers',
  steps: 'Steps',
  list: 'List',
  cards: 'Cards',
  video: 'Video',
  'code-link': 'Code link',
  'button-strip': 'Button strip',
  columns: 'Your own columns',
};
/** The screen where the text of a built-in section is written. */
export const sectionPlace: Partial<Record<Section['type'], string>> = {
  hero: '/hero',
  about: '/about',
  'how-i-work': '/about?tab=how-i-work',
  skills: '/skills',
  experience: '/experience',
  timeline: '/timeline',
  recognition: '/recognition',
  gallery: '/gallery?tab=homepage',
  contact: '/contact',
  'project-pair': '/projects',
};

const own = ['hero', 'about', 'contact', 'form', 'header', 'footer', 'announcement', 'movement'];

export function titleOf(item: Item | undefined, items: Item[]): string {
  if (!item) return 'Something deleted';
  if (own.includes(item.kind) || item.kind === 'sharing' || item.kind === 'settings') {
    return whatOf(item.kind);
  }
  const named = (id: string | null) =>
    titleOf(
      items.find((i) => i.id === id),
      items,
    );
  const { data } = item as Item<'section'>;
  if (item.kind === 'section') {
    return data.type === 'project' ? named(data.project.item) : sectionNames[data.type];
  }
  if (item.kind === 'case-study') return `${named(item.parent_id)} case study`;
  if (item.kind === 'photo') return (item as Item<'photo'>).data.caption || 'Photo';
  const { title, name } = item.data as { title?: string; name?: string };
  return title || name || `${whatOf(item.kind)} without a name`;
}
/** For the trash. */
export const nameFor = (items: Item[]) => (item: Item) => ({
  name: titleOf(item, items),
  what: whatOf(item.kind),
});

export function linkText(link: Link | null, { draft, media }: Pick<State, 'draft' | 'media'>) {
  const name = (id: string) =>
    titleOf(
      draft.find((i) => i.id === id),
      draft,
    );
  switch (link?.to) {
    case 'page':
      return `Page: ${name(link.page.item)}`;
    case 'section':
      return `Section: ${name(link.section.item)}`;
    case 'project':
      return `Project: ${name(link.project.item)}`;
    case 'file': {
      if (link.file === 'main-resume') return 'File: download the resume';
      if (link.file === 'open-resume') return 'File: open the resume';
      const id = link.file.media;
      return `File: ${media.find((m) => m.id === id)?.name ?? 'missing'}`;
    }
    case 'email':
      return link.address;
    case 'web':
      return link.address.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
    default:
      return 'Goes nowhere yet';
  }
}

/** A short second line for lists. */
export function subOf(item: Item): string {
  switch (item.kind) {
    case 'role': {
      const { start, end } = (item as Item<'role'>).data;
      return rangeText(start, end) || 'Dates missing';
    }
    case 'milestone': {
      const { date } = (item as Item<'milestone'>).data;
      return date ? dateText(date) : 'No date yet';
    }
    case 'award': {
      const { by, date } = (item as Item<'award'>).data;
      return [by, date && dateText(date)].filter(Boolean).join(', ');
    }
    default:
      return whatOf(item.kind);
  }
}
export const wordsIcon = AlignLeft;

const clock = new Intl.DateTimeFormat('en-GB', {
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});
const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
const full = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
/** "31 Dec 2026, 9:40 pm" */
export const timeText = (iso: string) =>
  `${full.format(new Date(iso))}, ${clock.format(new Date(iso))}`;
export const dayText = (iso: string) => full.format(new Date(iso));
/** "2 hours ago", "Yesterday", "28 Dec" */
export function agoText(iso: string): string {
  const minutes = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 20) return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
  const midnight = new Date().setHours(0, 0, 0, 0);
  if (Date.parse(iso) >= midnight - 86_400_000) return 'Yesterday';
  return day.format(new Date(iso));
}
export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const slugFrom = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[’'?]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** Puts one type or tool in the place of another one, everywhere. */
export function merged(draft: Item[], from: string, to: string): Item[] {
  const gone = draft.find((i) => i.id === from);
  return draft
    .filter((i) => i.id !== from)
    .map((i) => {
      // A tool that stood in a skill layer leaves its place to the other one.
      if (i.id === to) return i.parent_id ? i : { ...i, parent_id: gone?.parent_id ?? null };
      if (i.kind !== 'project' && i.kind !== 'role') return i;
      const text = JSON.stringify(i.data);
      if (!text.includes(from)) return i;
      const data = JSON.parse(text.replaceAll(from, to)) as { tools: { item: string }[] };
      // Something that used both has it once now.
      data.tools = data.tools.filter((t, n, all) => all.findIndex((x) => x.item === t.item) === n);
      return { ...i, data } as unknown as Item;
    });
}
