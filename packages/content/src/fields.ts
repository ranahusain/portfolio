import { z } from 'zod';
import type { Kind } from './kinds.ts';

/** What the admin and the review need to know about a field. */
export type FieldNote = {
  /** The letter limit from the design. Longer text can be saved, with a warning. */
  limit?: number;
  /** Must be filled in before publishing. */
  needed?: boolean;
  /** Good to have. The site works without it, for example by showing no date. */
  wanted?: boolean;
  /** The kinds of item this can point to. */
  points?: readonly Kind[];
};
export const notes = z.registry<FieldNote>();

/** Text that may stay empty. Saving stops only at a size no real text reaches. */
export const text = (limit: number) =>
  z.string().max(20_000).default('').register(notes, { limit });
/** Text that must be there before publishing. */
export const mustText = (limit: number) =>
  z.string().max(20_000).default('').register(notes, { limit, needed: true });

/** The same field, but it must be filled in before publishing. Copied first, so others stay optional. */
export const must = <T extends z.ZodType>(field: T): T => {
  const copy = field.clone() as T;
  notes.add(copy, { needed: true });
  return copy;
};

/** The same field, with a reminder while it is empty. Copied first, like must. */
export const wanted = <T extends z.ZodType>(field: T): T => {
  const copy = field.clone() as T;
  notes.add(copy, { wanted: true });
  return copy;
};

export const on = z.boolean().default(true);
export const off = z.boolean().default(false);
export const list = <T extends z.ZodType>(of: T, most = 200) => z.array(of).max(most).default([]);
export const oneOf = <const T extends readonly [string, ...string[]]>(...values: T) =>
  z.enum(values).default(values[0] as never);

/** Points to another item. Always written the same way, so uses can be found. */
export const ref = (...points: Kind[]) =>
  z.strictObject({ item: z.uuid() }).register(notes, { points });
/** Points to a file. The database counts these to know where a file is used. */
export const file = z.strictObject({ media: z.uuid() });

/** The background colours of the theme, by name, so a new theme changes them everywhere. */
export const tones = [
  'paper',
  'mist',
  'sage-light',
  'stone',
  'sage',
  'moss',
  'forest',
  'pollen',
] as const;
export const tone = z.enum(tones);
export const hex = z.string().regex(/^#[0-9A-F]{6}$/, 'Use a colour code like #1F4431');

/** The one rule for where a link goes. Web addresses must be http or https. */
export const link = z.discriminatedUnion('to', [
  z.strictObject({ to: z.literal('page'), page: ref('page') }),
  z.strictObject({ to: z.literal('section'), section: ref('section') }),
  z.strictObject({ to: z.literal('project'), project: ref('project') }),
  z.strictObject({
    to: z.literal('file'),
    // The main resume can be downloaded, or opened to read it in the browser.
    file: z.union([z.literal('main-resume'), z.literal('open-resume'), file]),
  }),
  z.strictObject({ to: z.literal('email'), address: z.email() }),
  z.strictObject({
    to: z.literal('web'),
    address: z.url({ protocol: /^https?$/, hostname: z.regexes.domain }),
  }),
]);
export type Link = z.infer<typeof link>;

export const maybeLink = link.nullable().default(null);
export const maybeFile = file.nullable().default(null);
export const button = z.strictObject({
  text: mustText(24),
  link: must(maybeLink),
  look: oneOf('main', 'second'),
  hidden: off,
});
export type Tone = z.infer<typeof tone>;
