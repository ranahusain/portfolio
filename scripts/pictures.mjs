// Puts pictures in the media bucket, in the sizes the website needs, and in the media table.
// Used by "npm run db -- pictures <test or live> <list file>". The list is kept outside this repository.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { idFor } from './content.mjs';

const widths = [360, 640, 960, 1440, 1920];

/**
 * @param pictures [{ name, file, description, focus: [x, y], crop: { left, top, width, height }, preview }]
 * A preview is shown beside links on other sites. Not all of them read WebP, so it stays one JPEG.
 */
export async function pictures(db, put, folder, list) {
  await Promise.all(
    list.map(async ({ name, file, description, focus = [0.5, 0.5], crop, preview }) => {
      if (!description) throw new Error(`${name} needs a description`);
      const original = readFileSync(new URL(file, folder));
      const start = () => (crop ? sharp(original).extract(crop) : sharp(original)).rotate();
      const { width, height } = crop ?? (await sharp(original).metadata());
      const mark = createHash('sha256')
        .update(original)
        .update(JSON.stringify(crop ?? ''))
        .digest('hex')
        .slice(0, 10);
      const wanted = preview
        ? [width]
        : [...widths.filter((w) => w < width), Math.min(width, 1920)];
      const mime = preview ? 'image/jpeg' : 'image/webp';
      const sizes = await Promise.all(
        wanted.map(async (w) => {
          const small = start().resize({ width: w });
          const body = await (preview
            ? small.jpeg({ quality: 88, mozjpeg: true })
            : small.webp({ quality: 84 })
          ).toBuffer();
          const path = `${name}/${mark}-${w}.${preview ? 'jpg' : 'webp'}`;
          await put(path, body, mime);
          return { width: w, path, bytes: body.length };
        }),
      );
      const largest = sizes.at(-1);
      await db.query(
        `insert into media (id, name, description, mime, bytes, width, height, focus_x, focus_y, path, sizes, state)
         values ($1, $2, $3, $11, $4, $5, $6, $7, $8, $9, $10, 'ready')
         on conflict (id) do update set name = excluded.name, description = excluded.description, mime = excluded.mime,
           bytes = excluded.bytes, width = excluded.width, height = excluded.height,
           focus_x = excluded.focus_x, focus_y = excluded.focus_y, path = excluded.path,
           sizes = excluded.sizes, state = 'ready', deleted_at = null`,
        [
          idFor(`media/${name}`),
          name,
          description,
          largest.bytes,
          largest.width,
          Math.round((height * largest.width) / width),
          ...focus,
          largest.path,
          JSON.stringify(sizes),
          mime,
        ],
      );
      console.log(`${name}: ${sizes.map((s) => `${s.width}px ${s.bytes / 1000}kB`).join(', ')}`);
    }),
  );
}
