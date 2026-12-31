import type { ReactNode } from 'react';

export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-line-soft bg-white p-6">
      <h1 className="text-2xl text-ink">{title}</h1>
      <div className="mt-2">{children}</div>
    </section>
  );
}
