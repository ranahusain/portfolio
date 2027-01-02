import { AwsClient } from 'aws4fetch';

export type Bucket = 'media' | 'originals' | 'resumes' | 'backups';
/** The file storage, as the admin needs it. Tests bring their own. */
export type Storage = {
  /** A link that saves one file, of exactly this type and size. It works for 10 minutes. */
  link(bucket: Bucket, path: string, type: string, bytes: number): Promise<string>;
  /** How large a saved file is, or null when there is none. */
  size(bucket: Bucket, path: string): Promise<number | null>;
  /** The file itself, or null when there is none. */
  read(bucket: Bucket, path: string): Promise<Response | null>;
  /** Saves a text file that is made here. */
  put(bucket: Bucket, path: string, text: string): Promise<void>;
  remove(bucket: Bucket, path: string): Promise<void>;
};

export function neonStorage(address: string, keyId: string, key: string): Storage {
  const client = new AwsClient({
    accessKeyId: keyId,
    secretAccessKey: key,
    region: 'eu-central-1',
    service: 's3',
  });
  const at = (bucket: Bucket, path: string) => `${address}/${bucket}/${path}`;
  return {
    async link(bucket, path, type, bytes) {
      const signed = await client.sign(`${at(bucket, path)}?X-Amz-Expires=600`, {
        method: 'PUT',
        headers: { 'Content-Type': type, 'Content-Length': String(bytes) },
        aws: { signQuery: true, allHeaders: true },
      });
      return signed.url;
    },
    async size(bucket, path) {
      // Without no-store Cloudflare turns HEAD into GET for its cache, and the signature is wrong.
      const found = await client.fetch(at(bucket, path), { method: 'HEAD', cache: 'no-store' });
      if (found.status === 404) return null;
      if (!found.ok) throw new Error(`The storage said ${found.status}`);
      return Number(found.headers.get('content-length'));
    },
    async read(bucket, path) {
      const found = await client.fetch(at(bucket, path), { cache: 'no-store' });
      if (found.status === 404) return null;
      if (!found.ok) throw new Error(`The storage said ${found.status}`);
      return found;
    },
    async put(bucket, path, text) {
      const done = await client.fetch(at(bucket, path), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: text,
        signal: AbortSignal.timeout(20_000),
      });
      if (!done.ok) throw new Error(`The storage said ${done.status}`);
    },
    async remove(bucket, path) {
      const done = await client.fetch(at(bucket, path), { method: 'DELETE' });
      if (!done.ok && done.status !== 404) throw new Error(`The storage said ${done.status}`);
    },
  };
}
