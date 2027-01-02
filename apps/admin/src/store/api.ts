/** Something the server refused, with its short name. 'offline' when it could not be reached. */
export class Refusal extends Error {
  status: number;
  constructor(status: number, name: string) {
    super(name);
    this.status = status;
  }
}
export const nameOf = (error: unknown) => (error instanceof Refusal ? error.message : 'failed');

export async function ask<T = unknown>(
  path: string,
  body?: object | string | Blob,
  method = body === undefined ? 'GET' : 'POST',
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/admin${path}`, {
      method,
      ...(body !== undefined && {
        headers: {
          'Content-Type':
            body instanceof Blob
              ? body.type
              : typeof body === 'string'
                ? 'text/html'
                : 'application/json',
        },
        body: typeof body === 'string' || body instanceof Blob ? body : JSON.stringify(body),
      }),
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new Refusal(0, 'offline');
  }
  const said = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok || !said) throw new Refusal(res.status, said?.error ?? 'failed');
  return said;
}
