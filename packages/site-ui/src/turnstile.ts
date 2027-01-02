// Cloudflare Turnstile, the spam check of the contact form. It loads when a visitor starts to
// write, so people who only read never meet it. Most visitors see nothing at all.
type Settings = {
  sitekey: string;
  appearance: 'interaction-only';
  size: 'flexible';
  callback: (answer: string) => void;
  'expired-callback': () => void;
  'error-callback': () => void;
  'before-interactive-callback': () => void;
};
type Turnstile = {
  render(place: HTMLElement, settings: Settings): string;
  reset(id: string): void;
};

const address = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let loading: Promise<Turnstile> | null = null;
function load() {
  loading ??= new Promise<Turnstile>((done, fail) => {
    const script = document.createElement('script');
    script.src = address;
    script.onload = () => {
      const { turnstile } = window as { turnstile?: Turnstile };
      if (turnstile) done(turnstile);
      else fail(new Error('no_check'));
    };
    script.onerror = () => {
      // The next try may work.
      loading = null;
      script.remove();
      fail(new Error('no_check'));
    };
    document.head.append(script);
  });
  return loading;
}

export type Check = { answer: () => Promise<string>; again: () => void };
/** Starts checking quietly. The answer is usually ready before the visitor presses the button. */
export function startCheck(sitekey: string, place: HTMLElement): Check {
  let ready = '';
  let patience = 15_000;
  let waiting: ((answer: string) => void) | null = null;
  const draw = (turnstile: Turnstile) => {
    const id = turnstile.render(place, {
      sitekey,
      appearance: 'interaction-only',
      size: 'flexible',
      callback: (answer) => {
        ready = answer;
        waiting?.(answer);
      },
      'expired-callback': () => {
        ready = '';
      },
      // It tries again by itself.
      'error-callback': () => {},
      // Now the visitor has to tick a box, and that takes longer.
      'before-interactive-callback': () => {
        patience = 120_000;
      },
    });
    return () => turnstile.reset(id);
  };
  let broken = false;
  const open = () => {
    broken = false;
    const made = load().then(draw);
    made.catch(() => {
      broken = true;
    });
    return made;
  };
  let box = open();
  return {
    answer: async () => {
      // It didn't load before, such as without internet. Maybe it does now.
      if (broken) box = open();
      await box;
      if (ready) return ready;
      const from = Date.now();
      return new Promise((done, fail) => {
        const timer = setInterval(() => {
          if (Date.now() - from < patience) return;
          clearInterval(timer);
          waiting = null;
          fail(new Error('no_check'));
        }, 250);
        waiting = (answer) => {
          clearInterval(timer);
          waiting = null;
          done(answer);
        };
      });
    },
    /** Every answer works once. */
    again: () => {
      ready = '';
      box.then(
        (reset) => reset(),
        () => {},
      );
    },
  };
}
