import type { z } from 'zod';
import { type FieldNote, notes } from './fields.ts';
import type { Kind } from './kinds.ts';
import { schemas } from './schemas.ts';

export type Problem = {
  /** Where it is, such as "buttons.0.text". */
  path: string;
  problem: 'empty' | 'too-long' | 'brackets';
  /** Publishing waits until this is fixed. */
  stops: boolean;
  length?: number;
  limit?: number;
};
export type Pointer = { path: string; id: string; kinds: readonly Kind[] };

// biome-ignore lint/suspicious/noExplicitAny: walks schemas of every shape
type AnySchema = any;

/** Goes through the saved data together with its rules, and reports every field. */
function walk(
  schema: AnySchema,
  value: unknown,
  path: string,
  see: (value: unknown, note: FieldNote, path: string) => void,
) {
  const note = notes.get(schema as z.ZodType);
  if (note) see(value, note, path);
  const def = schema._zod.def;
  if (def.innerType) {
    // A note belongs to the outer layer. The layer inside is only visited for what it holds.
    walk(def.innerType, value, path, see);
  } else if (value === null || value === undefined) {
    return;
  } else if (def.type === 'object') {
    // Visitors never see a hidden part, so it can wait.
    if (path && (value as { hidden?: boolean }).hidden) return;
    for (const [key, inner] of Object.entries(def.shape)) {
      walk(inner, (value as Record<string, unknown>)[key], path ? `${path}.${key}` : key, see);
    }
  } else if (def.type === 'array') {
    (value as unknown[]).forEach((one, i) => {
      walk(def.element, one, `${path}.${i}`, see);
    });
  } else if (def.type === 'union') {
    const fits = def.options.find((o: AnySchema) => o.safeParse(value).success);
    if (fits) walk(fits, value, path, see);
  }
}

/** What still needs work. An empty list means it is ready to publish. */
export function review<K extends Kind>(kind: K, data: z.infer<(typeof schemas)[K]>): Problem[] {
  const found: Problem[] = [];
  walk(schemas[kind], data, '', (value, note, path) => {
    const empty = value === null || value === undefined || value === '';
    if (empty) {
      if (note.needed || note.wanted) {
        found.push({ path, problem: 'empty', stops: Boolean(note.needed) });
      }
      return;
    }
    if (typeof value !== 'string') return;
    // The same count as people make: "é" and emoji are one letter.
    const length = [...value].length;
    if (note.limit && length > note.limit) {
      found.push({ path, problem: 'too-long', stops: false, length, limit: note.limit });
    }
    // Words before an address in (round brackets) are a link, not a note to fill in.
    if (/\[[^\]]+\](?!\()/.test(value) && !path.endsWith('.code')) {
      found.push({ path, problem: 'brackets', stops: true });
    }
  });
  return found;
}

/** Every other item this one points to. */
export function pointers(kind: Kind, data: unknown): Pointer[] {
  const found: Pointer[] = [];
  walk(schemas[kind], data, '', (value, note, path) => {
    if (note.points && value) {
      found.push({ path, id: (value as { item: string }).item, kinds: note.points });
    }
  });
  return found;
}

/** The rules of one field, such as its letter limit. */
export function noteAt(kind: Kind, data: unknown, at: string): FieldNote {
  let found: FieldNote = {};
  walk(schemas[kind], data, '', (_, note, path) => {
    if (path === at) found = note;
  });
  return found;
}
