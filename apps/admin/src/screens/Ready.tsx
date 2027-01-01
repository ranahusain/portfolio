import { Bone, Button, Notice } from '@portfolio/admin-ui';
import { type ReactNode, useEffect } from 'react';
import { Navigate } from 'react-router';
import { start, tryAgain, useStore } from '../store/store.ts';

/** Shows the admin when the content is there, and what to do when it is not. */
export function Ready({ children }: { children: ReactNode }) {
  const { loading, draft } = useStore();
  useEffect(start, []);
  if (loading === 'ready') return children;
  if (loading === 'signed-out') {
    return <Navigate replace to={draft.length ? '/sign-in?state=signed-out' : '/sign-in'} />;
  }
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
      </div>
    </main>
  );
}
