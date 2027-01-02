import { type Site, type SiteSection, tones } from '@portfolio/content';
import { useEffect, useRef, useState } from 'react';
import { joined } from './parts.tsx';
import { Section } from './Section.tsx';
import { StillStack } from './StillStack.tsx';

type Skill = Extract<SiteSection, { type: 'skills' }>;
type Running = ReturnType<typeof import('./stack3d.ts')['startStack']>;

const canDraw = () => {
  try {
    return Boolean(document.createElement('canvas').getContext('webgl2'));
  } catch {
    return false;
  }
};

/** The moving stack takes the place of the picture, on computers that can draw it. */
function useStack(layers: Skill['layers'], movement: Site['movement'], themed: boolean) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const running = useRef<Running | null>(null);
  const [opened, setOpened] = useState<number | null>(null);

  useEffect(() => {
    const { stack: how, amount } = movement;
    const wants =
      how.phones === '3d' ? '(min-width: 1px)' : '(min-width: 1024px) and (hover: hover)';
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (!box.current || !how.show || amount === 'off' || calm.matches) return;
    if (!window.matchMedia(wants).matches || !canDraw()) return;
    const place = box.current;
    const off = new AbortController();
    const { signal } = off;

    const scroll = (atOnce = false) => {
      const { top, height } = place.getBoundingClientRect();
      // Closed when it comes into view, and open when its middle reaches the middle of the screen.
      const way = (innerHeight - top) / (height / 2 + innerHeight / 2);
      const amount = Math.min(1, Math.max(0, (way - 0.4) / 0.55));
      running.current?.open(amount, atOnce);
      setOpened(Math.floor(amount * layers.length + 0.2));
    };
    const begin = async () => {
      const { startStack } = await import('./stack3d.ts');
      if (signal.aborted || !canvas.current) return;
      const look = getComputedStyle(canvas.current);
      const made = startStack({
        canvas: canvas.current,
        layers,
        turn: how.turn,
        open: how.open,
        ...(themed && {
          palette: Object.fromEntries(
            tones.map((t) => [t, look.getPropertyValue(`--color-${t}`).trim()]),
          ),
        }),
      });
      running.current = made;
      made.size(place.clientWidth);
      scroll(true);
      addEventListener('scroll', () => scroll(), { signal, passive: true });
      addEventListener(
        'resize',
        () => {
          made.size(place.clientWidth);
          scroll();
        },
        { signal },
      );
      addEventListener(
        'pointermove',
        (e) => made.look((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1),
        { signal, passive: true },
      );
      canvas.current.addEventListener(
        'webglcontextlost',
        () => {
          off.abort();
          running.current = null;
          setOpened(null);
        },
        { signal },
      );
    };
    let asked = false;
    const near = new IntersectionObserver(
      ([entry]) => {
        const seen = Boolean(entry?.isIntersecting);
        running.current?.show(seen);
        if (seen && !asked) {
          asked = true;
          // The picture is still there when it does not load.
          begin().catch(() => setOpened(null));
        }
      },
      { rootMargin: '100% 0px' },
    );
    near.observe(place);
    return () => {
      off.abort();
      near.disconnect();
      running.current?.stop();
      running.current = null;
    };
  }, [layers, movement, themed]);

  return { box, canvas, opened, lift: (i: number | null) => running.current?.lift(i) };
}

export function Skills({ s, site }: { s: Skill; site: Site }) {
  const themed = Boolean(site.theme);
  const { box, canvas, opened, lift } = useStack(s.layers, site.movement, themed);
  return (
    <Section look={s} name="skills">
      <div className="skills-top">
        <h2 className="t-h1">{s.heading}</h2>
        {s.intro && <p className="soft">{s.intro}</p>}
      </div>
      <div className="skills-main" data-moving={opened !== null || undefined}>
        <div className="stack" ref={box}>
          <StillStack layers={s.layers} themed={themed} />
          {/* biome-ignore lint/a11y/noAriaHiddenOnFocusable: a canvas without tabindex takes no focus */}
          <canvas ref={canvas} aria-hidden="true" />
        </div>
        <ol className="layers">
          {s.layers.map((l, i) => (
            <li
              key={l.name}
              data-shown={opened === null || opened > i || undefined}
              onPointerEnter={() => lift(i)}
              onPointerLeave={() => lift(null)}
            >
              <h3 className="t-h3">{l.name}</h3>
              <p className="soft">{l.tools.join(', ')}</p>
            </li>
          ))}
        </ol>
      </div>
      {s.languages.length > 0 && <p className="languages">Languages: {joined(s.languages)}</p>}
    </Section>
  );
}
