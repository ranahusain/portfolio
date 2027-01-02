import type { SiteSection } from '@portfolio/content';
import {
  type ChangeEvent,
  createContext,
  type FocusEvent,
  type SubmitEvent,
  useContext,
  useId,
  useRef,
  useState,
} from 'react';
import { type Check, startCheck } from './turnstile.ts';

type Form = NonNullable<Extract<SiteSection, { type: 'contact' }>['form']>;
type Field = Form['fields'][number];

const most = { short: 200, email: 254, long: 5000 };
const hints: Record<string, string> = {
  'Your name': 'Sara Malik',
  Email: 'sara@company.com',
  'What is it about?': 'A role, a project, or a question',
  Message: 'Tell me a little about the work and when it starts',
};

/** What is wrong with an answer, and how to fix it. */
function problem(field: Field, value: string) {
  const text = value.trim();
  if (field.needed && !text) {
    if (field.type === 'email') return 'Add your email address, so I can reply';
    if (field.type === 'choice') return 'Choose one';
    return field.type === 'long' ? 'Write a short message' : 'Fill this in';
  }
  if (field.type === 'email' && text && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) {
    return 'Add your full email address, like name@example.com';
  }
  return '';
}

/** Shows the form in one state. Only the admin uses this, for its preview. */
export const FormLook = createContext<'mistakes' | 'sending' | 'sent' | 'failed' | null>(null);

export function ContactForm({ form, email }: { form: Form; email: string | null }) {
  const id = useId();
  const look = useContext(FormLook);
  const [found, setWrong] = useState<Record<string, string>>({});
  const [now, setState] = useState<'writing' | 'sending' | 'sent' | 'failed'>('writing');
  const place = useRef<HTMLDivElement>(null);
  const spam = useRef<Check | null>(null);
  const begin = () => {
    if (form.check && place.current) spam.current ??= startCheck(form.check, place.current);
  };
  const state = look && look !== 'mistakes' ? look : now;
  const wrong =
    look === 'mistakes'
      ? Object.fromEntries(form.fields.map((f) => [f.name, problem(f, '')]))
      : found;

  const check = (field: Field, value: string) =>
    setWrong((old) => ({ ...old, [field.name]: problem(field, value) }));

  async function send(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const answers = new FormData(event.currentTarget);
    const found = Object.fromEntries(
      form.fields.map((f) => [f.name, problem(f, String(answers.get(f.name) ?? ''))]),
    );
    setWrong(found);
    const first = form.fields.findIndex((f) => found[f.name]);
    if (first >= 0) {
      document.getElementById(`${id}-${first}`)?.focus();
      return;
    }
    setState('sending');
    begin();
    try {
      const check = await spam.current?.answer();
      const res = await fetch('/api/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          answers: Object.fromEntries(
            form.fields.map((f) => [f.name, String(answers.get(f.name) ?? '')]),
          ),
          check,
          extra: answers.get('leave-empty'),
        }),
      });
      if (!res.ok) throw new Error('refused');
      setState('sent');
    } catch {
      // What was written stays in the form, so sending again is one tap.
      setState('failed');
      spam.current?.again();
    }
  }

  if (state === 'sent') {
    return (
      <p className="form-sent t-lead" role="status">
        {form.thanks}
      </p>
    );
  }

  return (
    <form
      className="form"
      method="post"
      onSubmit={send}
      onFocus={look ? undefined : begin}
      noValidate
    >
      {form.fields.map((f, i) => {
        const key = `${id}-${i}`;
        const error = wrong[f.name];
        const common = {
          id: key,
          name: f.name,
          required: f.needed,
          'aria-invalid': Boolean(error),
          'aria-describedby': error ? `${key}-error` : undefined,
          // A mistake goes away as soon as it is fixed, before the page can move under the mouse.
          onChange: (
            e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>,
          ) => {
            if (error) check(f, e.target.value);
          },
          onBlur: (e: FocusEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
            // Leaving an empty field while looking around is not a mistake yet.
            if (e.target.value || error) check(f, e.target.value);
          },
        };
        return (
          <div key={f.name} className={`field ${f.needed ? '' : 'field-extra'}`}>
            <label className="t-label" htmlFor={key}>
              {f.name}
            </label>
            {f.type === 'long' ? (
              <textarea {...common} maxLength={most.long} rows={4} placeholder={hints[f.name]} />
            ) : f.type === 'choice' ? (
              <select {...common} defaultValue="">
                <option value="">Choose one</option>
                {f.choices.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            ) : (
              <input
                {...common}
                maxLength={f.type === 'email' ? most.email : most.short}
                type={f.type === 'email' ? 'email' : 'text'}
                autoComplete={f.type === 'email' ? 'email' : i === 0 ? 'name' : 'off'}
                placeholder={hints[f.name]}
              />
            )}
            {error && (
              <p id={`${key}-error`} className="field-error t-small">
                {error}
              </p>
            )}
          </div>
        );
      })}
      {/* People don't see this one. Programs that fill in everything give themselves away. */}
      <div className="form-extra" aria-hidden="true">
        <input name="leave-empty" tabIndex={-1} autoComplete="off" />
      </div>
      <div ref={place} className="form-check" />
      <button type="submit" className="button button-light" disabled={state === 'sending'}>
        {state === 'sending' ? 'Sending' : form.button}
      </button>
      <div role="alert">
        {state === 'failed' && (
          <p className="form-failed">
            {form.failed} {email && <a href={email}>{email.replace('mailto:', '')}</a>}
          </p>
        )}
      </div>
    </form>
  );
}
