import type { Card } from '@portfolio/site-ui/publish';

const width = 1200;
const height = 630;

/** Draws the picture that a shared link shows: the heading of the page, your name and your photo. */
export async function drawCard(card: Card): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext('2d');
  if (!c) throw new Error('No canvas');
  c.fillStyle = card.colours.back;
  c.fillRect(0, 0, width, height);

  let room = width - 144;
  if (card.portrait) {
    const photo = new Image();
    photo.src = card.portrait;
    await photo.decode();
    const [x, y, w, h] = [width - 48 - 456, 48, 456, height];
    c.save();
    c.beginPath();
    c.roundRect(x, y, w, h, [120, 6, 0, 0]);
    c.clip();
    // The photo fills its place. The top matters more than the bottom.
    const scale = Math.max(w / photo.naturalWidth, h / photo.naturalHeight);
    const [pw, ph] = [photo.naturalWidth * scale, photo.naturalHeight * scale];
    c.drawImage(photo, x + (w - pw) / 2, y + (h - ph) * 0.2, pw, ph);
    c.restore();
    room = x - 144;
  }

  const heading = `72px ${card.font}`;
  await document.fonts.load(heading, card.heading).catch(() => []);
  c.fillStyle = card.colours.text;
  c.textBaseline = 'top';
  c.font = heading;
  const lines: string[] = [];
  for (const word of card.heading.split(/\s+/)) {
    const last = lines.at(-1);
    const longer = `${last} ${word}`;
    if (last !== undefined && c.measureText(longer).width <= room) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  const shown = lines.slice(0, 4);
  if (lines.length > 4) shown[3] += '…';
  shown.forEach((line, i) => {
    c.fillText(line, 72, 72 + i * 84, room);
  });
  c.font = '40px "Instrument Sans Variable", sans-serif';
  c.textBaseline = 'alphabetic';
  c.fillText(card.site, 72, height - 72, room);

  return new Promise((done, fail) =>
    canvas.toBlob((b) => (b ? done(b) : fail(new Error('No picture'))), 'image/jpeg', 0.86),
  );
}
