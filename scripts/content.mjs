// Puts a content file in the database. Used by "npm run db -- load <test or live> <file>".
// The file exports a function that returns the items. Real content is kept outside this repository.
import { createHash } from 'node:crypto';
import { kinds, parents, pointers, review, schemas, singles } from '@portfolio/content';

/** The same key always gives the same id, so loading again changes items instead of doubling them. */
export function idFor(key) {
  const h = createHash('sha256').update(key).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** Checks everything first. Nothing is saved while one item is wrong. */
export function prepare(list) {
  const wrong = [];
  const byId = new Map();
  const items = list.map((item) => ({ missing: [], hidden: false, slug: null, data: {}, ...item }));
  for (const item of items) {
    item.id = idFor(item.key);
    if (byId.has(item.id)) wrong.push(`${item.key}: used twice`);
    if (!kinds.includes(item.kind)) wrong.push(`${item.key}: unknown kind ${item.kind}`);
    byId.set(item.id, item);
  }
  if (wrong.length) throw new Error(wrong.join('\n'));

  const places = new Map();
  for (const item of items) {
    const result = schemas[item.kind].safeParse(item.data);
    if (!result.success) {
      for (const i of result.error.issues)
        wrong.push(`${item.key}: ${i.path.join('.')} ${i.message}`);
      continue;
    }
    item.data = result.data;

    const rule = parents[item.kind];
    const parent = item.parent && byId.get(idFor(item.parent));
    if (item.parent && parent?.kind !== rule?.kind) wrong.push(`${item.key}: wrong parent`);
    if (rule?.needed && !item.parent) wrong.push(`${item.key}: needs a ${rule.kind}`);
    item.parentId = parent ? parent.id : null;

    for (const p of pointers(item.kind, item.data)) {
      if (!p.kinds.includes(byId.get(p.id)?.kind)) {
        wrong.push(`${item.key}: ${p.path} is not a ${p.kinds.join(' or ')}`);
      }
    }
    const place = `${item.kind} ${item.parentId}`;
    item.position = (places.get(place) ?? 0) + 1;
    places.set(place, item.position);
  }
  for (const kind of singles) {
    if (items.filter((i) => i.kind === kind).length > 1)
      wrong.push(`${kind}: only one is possible`);
  }
  if (wrong.length) throw new Error(`Nothing was saved.\n${wrong.join('\n')}`);
  // Parents first, so every item can point to its own.
  return items.sort((a, b) => (a.parentId ? 1 : 0) - (b.parentId ? 1 : 0));
}

export async function load(db, make) {
  const items = prepare(
    make({
      ref: (key) => ({ item: idFor(key) }),
      file: (name) => ({ media: idFor(`media/${name}`) }),
    }),
  );
  const count = { new: 0, changed: 0, same: 0, kept: 0, removed: 0 };

  await db.query('begin');
  try {
    // What was loaded last time. An item that is different now was edited by hand, and is left alone.
    await db.query(`create table if not exists history.loaded (
      id uuid primary key, state text not null)`);
    const state =
      'md5(jsonb_build_array(draft, slug, hidden, parent_id, position, private_notes, missing)::text)';
    const before = await db.query(
      `select id, ${state} as now, l.state as loaded from items left join history.loaded l using (id)
       where id = any ($1)`,
      [items.map((i) => i.id)],
    );
    const old = new Map(before.rows.map((row) => [row.id, row]));
    const ready = items.filter((i) => {
      const row = old.get(i.id);
      if (!row || row.now === row.loaded) return true;
      count.kept++;
      console.log(`kept as you changed it: ${i.key}`);
      return false;
    });
    // All at once, because each trip to the database takes a moment.
    const saved = await db.query(
      `insert into items (id, kind, parent_id, slug, position, hidden, draft, missing)
       select id, kind, parent_id, slug, position, hidden, draft, missing
       from jsonb_to_recordset($1::jsonb) as r (id uuid, kind text, parent_id uuid, slug text,
         position int, hidden boolean, draft jsonb, missing jsonb)
       on conflict (id) do update set parent_id = excluded.parent_id, slug = excluded.slug,
         position = excluded.position, hidden = excluded.hidden, draft = excluded.draft,
         missing = excluded.missing
       returning id, ${state} as now`,
      [
        JSON.stringify(
          ready.map(({ id, kind, parentId, slug, position, hidden, data, missing }) => ({
            id,
            kind,
            parent_id: parentId,
            slug,
            position,
            hidden,
            draft: data,
            missing,
          })),
        ),
      ],
    );
    for (const row of saved.rows) {
      const was = old.get(row.id);
      count[was ? (was.now === row.now ? 'same' : 'changed') : 'new']++;
    }
    await db.query(
      `insert into history.loaded select id, now from jsonb_to_recordset($1::jsonb) as r (id uuid, now text)
       on conflict (id) do update set state = excluded.state`,
      [JSON.stringify(saved.rows)],
    );
    // Taken out of the file: moved to the trash, unless it was changed by hand.
    const gone = await db.query(
      `update items set deleted_at = now() from history.loaded l
       where l.id = items.id and l.state = ${state} and deleted_at is null and not (items.id = any ($1))`,
      [items.map((i) => i.id)],
    );
    count.removed = gone.rowCount ?? 0;
    await db.query('commit');
  } catch (error) {
    await db.query('rollback');
    throw error;
  }
  console.log(
    Object.entries(count)
      .map(([k, n]) => `${n} ${k}`)
      .join(', '),
  );
  report(items);
}

/** What still needs the owner's attention. */
export function report(items) {
  const facts = items.flatMap((i) => i.missing.map((m) => `  ${i.key}: ${m.need}`));
  const problems = items.flatMap((i) =>
    i.hidden
      ? []
      : review(i.kind, i.data).map(
          (p) => `  ${i.key}: ${p.path} ${p.problem}${p.stops ? ', stops publishing' : ''}`,
        ),
  );
  console.log(`\nFacts still missing, ${facts.length}\n${facts.join('\n')}`);
  console.log(`\nProblems found, ${problems.length}\n${problems.join('\n')}`);
}
