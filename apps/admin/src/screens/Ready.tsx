import { Bone, Button, Notice } from '@portfolio/admin-ui';
import type { ReactNode } from 'react';
import { startOver, tryAgain, useStore } from '../store/store.ts';

/** Shows the admin when the content is there, and what to do when it is not. */
export function Ready({ children }: { children: ReactNode }) {
  const { loading } = useStore();
  if (loading === 'ready') return children;
  if (loading === 'loading') {
    return (
      <main className="mx-auto flex max-w-xl flex-col gap-4 px-5 py-24" aria-busy="true">
        <span className="small" role="status">
          Loading your website
        </span>
        <Bone width="55%" height={28} />
        <Bone width="85%" />
        <Bone width="70%" />
      </main>
    );
  }
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-5 px-5 py-24">
      <h1>Portfolio admin</h1>
      <Notice is="wrong">
        Your site didn’t answer, so there is nothing to edit yet. Nothing is lost.
      </Notice>
      <div className="flex flex-wrap gap-3">
        <Button look="main" onClick={tryAgain}>
          Check again
        </Button>
        <Button onClick={startOver}>Start the trial again</Button>
      </div>
    </main>
  );
}
