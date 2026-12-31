import { useSearchParams } from 'react-router';

/** The open tab is part of the address, so Back and links work. */
export function useTab<T extends string>(first: T, key = 'tab') {
  const [params, setParams] = useSearchParams();
  const set = (value: T) =>
    setParams(
      (old) => {
        const next = new URLSearchParams(old);
        if (value === first) next.delete(key);
        else next.set(key, value);
        return next;
      },
      { replace: true },
    );
  return [(params.get(key) as T | null) ?? first, set] as const;
}
