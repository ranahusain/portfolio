import type { Mail } from './admin/tools';

/** Asks Cloudflare Turnstile. No answer from them counts as a person, so no message gets lost. */
export async function isHuman(answer: string, secret: string): Promise<boolean> {
  if (!answer) {
    console.warn('Spam: the form sent no Turnstile answer');
    return false;
  }
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret, response: answer }),
      signal: AbortSignal.timeout(8000),
    });
    const said = (await res.json()) as { success?: boolean; 'error-codes'?: string[] };
    const ours = said['error-codes']?.some((c) => /secret|internal/.test(c));
    if (ours) console.error('Turnstile could not check', said['error-codes']);
    else if (!said.success) console.warn('Spam: Turnstile said no', said['error-codes']);
    return Boolean(said.success || ours);
  } catch (error) {
    console.error('Turnstile did not answer', error);
    return true;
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
