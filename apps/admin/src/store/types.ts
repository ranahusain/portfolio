import type { Content, Kind, MediaRow, Row } from '@portfolio/content';

export type Item<K extends Kind = Kind> = Omit<Row, 'kind' | 'data'> & {
  kind: K;
  data: Content<K>;
};
export type Media = MediaRow & {
  name: string;
  type: 'photo' | 'screenshot' | 'file';
  bytes: number;
  /** All its sizes together. */
  stored?: number;
  added: string;
};
export type Message = {
  id: string;
  name: string;
  email: string;
  text: string[];
  /** The other questions of the form, with their answers. */
  about: [string, string][];
  when: string;
  label: string;
  unread: boolean;
  saved: boolean;
  replied: boolean;
  /** When you marked it as replied. */
  repliedOn?: string;
  place: 'inbox' | 'archive' | 'spam';
  note: string;
  /** Why the email alert didn't arrive, if it didn't. */
  alert: string | null;
};
export type Trashed = {
  id: string;
  when: string;
  name: string;
  what: string;
  /** The deleted item, and everything that was inside it. */
  items?: Item[];
  message?: Message;
  media?: Media;
  resume?: Resume;
};
export type Version = {
  id: string;
  number: number;
  when: string;
  note: string;
  /** How many things changed. */
  count: number;
  /** The number of the version that came back with this one. */
  restored: number | null;
  /** Read when you open it. */
  items?: Item[];
};
export type Resume = {
  id: string;
  name: string;
  /** The name that visitors get. */
  fileName: string;
  bytes: number;
  pages: number | null;
  /** Every download button gives this one. */
  main: boolean;
  added: string;
  deleted: string | null;
  link: { code: string; on: boolean; opened: number } | null;
};
export type Backup = {
  id: string;
  when: string;
  reason: 'daily' | 'by-hand' | 'before-restore';
  state: 'running' | 'done' | 'failed';
  bytes: number | null;
};

/** Everything the screens work with. */
export type State = {
  /** What you are editing. */
  draft: Item[];
  /** What visitors see. */
  live: Item[];
  media: Media[];
  messages: Message[];
  trash: Trashed[];
  versions: Version[];
  backups: Backup[];
  resumes: Resume[];
  /** Items that go live later: id and time. */
  schedule: Record<string, string>;
  /** Old addresses that lead to a new one. */
  moved: { id: string; from: string; to: string }[];
  /** Private notes about items. They never go to the website. */
  notes: Record<string, string>;
  /** When an item was last changed here. */
  edited: Record<string, string>;
  /** Small choices of the admin itself. */
  prefs: Record<string, string | boolean>;
};
