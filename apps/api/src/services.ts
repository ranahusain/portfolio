import type { Mail } from './admin/tools';

export type Checked = { person: boolean; said: string };
/** Asks Cloudflare Turnstile. No answer from them counts as a person, so no message gets lost. */
export async function isHuman(answer: string, secret: string): Promise<Checked> {
  if (!answer) return { person: false, said: 'no answer from the form' };
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret, response: answer }),
      signal: AbortSignal.timeout(8000),
    });
    const { success, 'error-codes': codes = [] } = (await res.json()) as {
      success?: boolean;
      'error-codes'?: string[];
    };
    if (success) return { person: true, said: 'person' };
    const said = codes.join(', ') || `status ${res.status}`;
    // Then our own key or Cloudflare is the problem, and not the visitor.
    const ours = codes.some((c) => /secret|internal/.test(c));
    if (ours) console.error('Turnstile could not check', said);
    return { person: ours, said };
  } catch (error) {
    console.error('Turnstile did not answer', error);
    return { person: true, said: 'Turnstile did not answer' };
  }
}

/** Sends one email with Resend. Without an own domain it only reaches the owner of the account. */
export async function sendMail(mail: Mail, key: string, to = mail.to) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      // Asking twice sends it once.
      'Idempotency-Key': `message-${mail.id}`,
    },
    body: JSON.stringify({
      from: 'Portfolio <onboarding@resend.dev>',
      to: [to],
      subject: mail.subject,
      text: mail.text,
      ...(mail.replyTo && { reply_to: mail.replyTo }),
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Resend said ${res.status}: ${(await res.text()).slice(0, 300)}`);
}
