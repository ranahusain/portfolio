/** Parts of a picture file that only describe it. Phones put the place and the camera there. */
const webp = new Set(['EXIF', 'XMP ']);
const png = new Set(['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME']);

/** True when a JPG, PNG or WebP still holds such a part, or when it can't be read. */
export async function hasHidden(file: Blob) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const view = new DataView(bytes.buffer);
  const text = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  if (text(0) === 'RIFF' && text(8) === 'WEBP') {
    for (let at = 12; at + 8 <= bytes.length; ) {
      if (webp.has(text(at))) return true;
      const size = view.getUint32(at + 4, true);
      at += 8 + size + (size % 2);
    }
    return false;
  }
  if (text(1).startsWith('PNG')) {
    for (let at = 8; at + 12 <= bytes.length; at += 12 + view.getUint32(at)) {
      if (png.has(text(at + 4))) return true;
    }
    return false;
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    for (let at = 2; at + 4 <= bytes.length; at += 2 + view.getUint16(at + 2)) {
      const mark = bytes[at + 1] ?? 0;
      if (bytes[at] !== 0xff) return true;
      // The picture itself starts here.
      if (mark === 0xda) return false;
      // APP1 (Exif, XMP), APP13 (Photoshop) and written notes.
      if (mark === 0xe1 || mark === 0xed || mark === 0xfe) return true;
    }
  }
  return true;
}
