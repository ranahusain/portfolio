/** Reads and changes one place inside saved data, such as "buttons.0.text". */

export function at(data: unknown, path: string): unknown {
  let now = data;
  for (const key of path.split('.')) now = (now as Record<string, unknown> | null)?.[key];
  return now;
}

export function put<T>(data: T, path: string, value: unknown): T {
  const [key = '', ...rest] = path.split('.');
  const inside = (data as Record<string, unknown> | null)?.[key];
  const next = rest.length ? put(inside, rest.join('.'), value) : value;
  if (Array.isArray(data)) return data.map((one, i) => (i === Number(key) ? next : one)) as T;
  return { ...data, [key]: next };
}

export const same = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((k) => same((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
  );
};
