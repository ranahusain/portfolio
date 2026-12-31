import { Button, Notice, TextButton, TextField, useToast } from '@portfolio/admin-ui';
import picture from '@portfolio/site-ui/stack.webp';
import { type FormEvent, type ReactNode, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';

export const passwordProblem = (text: string) =>
  text && text.length < 12 ? 'Use at least 12 letters or numbers.' : undefined;

/** Shared by the screens you see before you are signed in. */
function Door({ title, children }: { title: string; children: ReactNode }) {
  useEffect(() => {
    document.title = `${title}, Portfolio admin`;
  }, [title]);
  return (
    <div className="flex min-h-dvh flex-col lg:flex-row-reverse">
      <div className="mx-4 mt-4 flex h-[220px] flex-none items-center justify-center rounded-[70px_10px] bg-sage-light lg:m-7 lg:ml-0 lg:h-auto lg:flex-1 lg:rounded-[120px_12px]">
        <img src={picture} alt="" className="h-[82%] max-h-[492px] w-auto object-contain" />
      </div>
      <main className="flex items-center px-5 py-9 lg:w-[min(640px,48vw)] lg:px-[min(110px,7vw)]">
        <div className="mx-auto flex w-full max-w-[420px] flex-col gap-5">
          <span className="serif text-[22px] leading-7">Hussain Ashraf</span>
          <h1 className="!text-[36px] !leading-[43px]">{title}</h1>
          {children}
          <span className="small">
            This screen is a trial. Nothing you type is sent or saved, so don’t use a real password.
          </span>
        </div>
      </main>
    </div>
  );
}
const Below = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-wrap items-center justify-between gap-x-4">{children}</div>
);
const send = (act: () => void) => (e: FormEvent) => {
  e.preventDefault();
  act();
};

const notes: Record<string, [is: 'wrong' | 'info' | 'good', text: string]> = {
  wrong: ['wrong', 'That username or password isn’t right. Please try again.'],
  'too-many': ['wrong', 'Too many wrong tries. Wait 15 minutes, or reset your password.'],
  failed: ['wrong', 'Sign-in didn’t work. Check your internet and try again.'],
  'signed-out': [
    'info',
    'You were signed out after a long break. Sign in to continue. Your last draft is saved.',
  ],
  'link-sent': ['good', 'We sent a reset link to your email. It works for 1 hour.'],
};

export function SignIn() {
  const [params, setParams] = useSearchParams();
  const go = useNavigate();
  const state = params.get('state') ?? '';
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [missing, setMissing] = useState(state === 'no-username');
  const note = notes[state];
  const busy = state === 'signing-in';
  return (
    <Door title="Sign in to edit your site">
      {note && <Notice is={note[0]}>{note[1]}</Notice>}
      <form className="flex flex-col gap-5" onSubmit={send(() => go('/'))}>
        <TextField
          label="Username"
          value={name}
          autoComplete="off"
          wrong={
            missing && !name
              ? 'Type your username first. Then press “Forgot your password?” again.'
              : undefined
          }
          onChange={setName}
        />
        <TextField
          label="Password"
          type="password"
          autoComplete="off"
          value={password}
          onChange={setPassword}
        />
        <Button look="main" wide type="submit" busy={busy} disabled={state === 'too-many'}>
          {busy ? 'Signing in' : 'Sign in'}
        </Button>
      </form>
      <Below>
        <TextButton
          onClick={() => {
            if (!name) setMissing(true);
            else setParams({ state: 'link-sent' });
          }}
        >
          Forgot your password?
        </TextButton>
        <a href="/" className="link">
          Back to the website
        </a>
      </Below>
    </Door>
  );
}

export function NewPassword() {
  const [params] = useSearchParams();
  const go = useNavigate();
  const toast = useToast();
  const state = params.get('state') ?? '';
  const [first, setFirst] = useState('');
  const [again, setAgain] = useState('');
  const short = passwordProblem(first);
  const other = again && !first.startsWith(again) && again !== first;
  const saving = state === 'saving';
  const [tried, setTried] = useState(false);
  return (
    <Door title="Choose a new password">
      {state === 'failed' ? (
        <Notice is="wrong">Your password wasn’t saved. Your old one still works. Try again.</Notice>
      ) : (
        <Notice>Your other devices will be signed out when you save.</Notice>
      )}
      <form
        className="flex flex-col gap-5"
        onSubmit={send(() => {
          setTried(true);
          if (first.length >= 12 && first === again) {
            go('/');
            toast({ text: 'New password saved. Your other devices are signed out.' });
          }
        })}
      >
        <TextField
          label="New password"
          type="password"
          autoComplete="off"
          value={first}
          wrong={short ?? (state === 'short' && !first ? passwordProblem('short') : undefined)}
          hint={short ? undefined : 'At least 12 letters or numbers. A short sentence works well.'}
          onChange={setFirst}
        />
        <TextField
          label="Type it again"
          type="password"
          autoComplete="off"
          value={again}
          wrong={
            other || (tried && again !== first) || (state === 'different' && !again)
              ? 'This isn’t the same as the password above.'
              : undefined
          }
          onChange={setAgain}
        />
        <Button look="main" wide type="submit" busy={saving}>
          {saving ? 'Saving' : 'Save and sign in'}
        </Button>
      </form>
      <Below>
        <Link to="/sign-in" className="link">
          Back to sign in
        </Link>
      </Below>
    </Door>
  );
}

export function LinkExpired() {
  const [params, setParams] = useSearchParams();
  const sent = params.get('state') === 'sent';
  const [left, setLeft] = useState(60);
  useEffect(() => {
    if (!sent) return;
    setLeft(60);
    const timer = setInterval(() => setLeft((n) => Math.max(0, n - 1)), 1000);
    return () => clearInterval(timer);
  }, [sent]);
  return (
    <Door title={sent ? 'Check your email' : 'This link has expired'}>
      {sent ? (
        <Notice is="good">We sent a new reset link. It works for 1 hour.</Notice>
      ) : (
        <p className="text-[17px] leading-[27px]">
          Reset links work for 1 hour, and only once. Ask for a new one and use the latest email.
        </p>
      )}
      <Button
        look="main"
        wide
        disabled={sent && left > 0}
        onClick={() => (sent ? setLeft(60) : setParams({ state: 'sent' }))}
      >
        {sent ? (left ? `Send again in ${left} seconds` : 'Send again') : 'Send a new link'}
      </Button>
      <Below>
        <Link to="/sign-in" className="link">
          Back to sign in
        </Link>
      </Below>
    </Door>
  );
}
