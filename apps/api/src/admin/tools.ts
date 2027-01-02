import type { NextFunction, Request, Response } from 'express';
import type { Storage } from '../storage';

// biome-ignore lint/suspicious/noExplicitAny: rows of any shape
export type DbRow = any;
/** What the admin needs from outside. Tests bring their own. */
export type Tools = {
  /** Runs one SQL statement. */
  db: (sql: string, values?: unknown[]) => Promise<DbRow[]>;
  /** Asks Neon Auth something. */
  auth: (path: string, body: object, cookie?: string) => Promise<AuthAnswer>;
  pages: {
    get(key: string): Promise<string | null>;
    put(key: string, value: string | ArrayBuffer): Promise<void>;
    list(options: { prefix: string; cursor?: string }): Promise<{
      keys: { name: string }[];
      list_complete: boolean;
      cursor?: string;
    }>;
    delete(key: string): Promise<void>;
  };
  /** Without it nothing can be uploaded. */
  storage?: Storage;
  /** Opens a public web address and gives the number it answers with, such as 404. */
  visit: (address: string) => Promise<number>;
  /** Asks Cloudflare Turnstile if a person sent the form. Without it nothing is checked. */
  human?: (answer: string) => Promise<{ person: boolean; said: string }>;
  /** Sends one email to you. Without it there are no alerts. */
  mail?: (mail: Mail) => Promise<void>;
  /** The public key of Turnstile. Without it the contact form is not shown. */
  check: string;
  /** Where the website is, such as "https://example.com". */
  address: string;
  /** The mark of the code that is running. */
  code: string;
  /** Mixed into the hash of a visitor's address, so the address can't be guessed from it. */
  secret: string;
  /** Work that may go on after the answer. */
  later: (work: Promise<unknown>) => void;
};
export type Mail = { id: string; to: string; replyTo: string; subject: string; text: string };
export type AuthAnswer = { status: number; code: string; userId?: string; cookie?: string };

/** An answer with a short name, that the admin turns into words. */
export class Refused extends Error {
  status: number;
  constructor(status: number, name: string) {
    super(name);
    this.status = status;
  }
}

const known: Record<string, number> = {
  nothing_to_publish: 409,
  needs_parent: 409,
  address_taken: 409,
  build_not_found: 409,
  plan_too_old: 409,
  busy_publishing: 409,
  version_not_found: 404,
  resume_not_found: 404,
};
export function failed(error: unknown, _req: Request, res: Response, _next: NextFunction) {
  const e = error as { status?: number; message?: string; code?: string };
  if (error instanceof Refused) return void res.status(error.status).json({ error: error.message });
  const name = e.code === '23P01' ? 'address_taken' : e.code === '23503' ? 'needs_parent' : '';
  const said = name || (e.message ?? '');
  const status = known[said];
  if (status) return void res.status(status).json({ error: said });
  // Something wrong with the request itself, such as broken JSON.
  if (e.status && e.status < 500) return void res.status(e.status).json({ error: 'bad_request' });
  console.error('The admin could not do this', error);
  res.status(500).json({ error: 'failed' });
}
