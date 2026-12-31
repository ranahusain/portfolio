import { buildSite, type Row, type Site } from '@portfolio/content';
import {
  AnySection,
  BackSoon,
  Footer,
  FormLook,
  Frame,
  find,
  Header,
  PrivatePage,
} from '@portfolio/site-ui';
import {
  type ComponentProps,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { isDark, mix, onForest, onPollen } from '../store/contrast.ts';
import { useStore } from '../store/store.ts';
import type { Item, Media } from '../store/types.ts';
import css from './site.css?inline';

export type Device = 'computer' | 'tablet' | 'phone';
const widths: Record<Device, number> = { computer: 1440, tablet: 834, phone: 390 };

const tones = {
  paper: 'paper',
  mist: 'mist',
  'sage-light': 'sage-light',
  stone: 'stone',
  sage: 'sage',
  moss: 'moss',
  forest: 'forest',
  deep: 'deep',
  pollen: 'pollen',
  ink: 'ink',
  body: 'body',
} as const;
const corners = {
  leaf: null,
  soft: { button: '14px', field: '10px', card: '20px' },
  square: { button: '2px', field: '2px', card: '2px' },
};
const strength = { small: 0.6, medium: 1, large: 1.5 };
const shadows = {
  none: 'none',
  soft: null,
  stronger: '0 4px 8px rgb(31 68 49 / 0.1), 0 28px 70px rgb(31 68 49 / 0.32)',
};
const sizes = { smaller: '94%', normal: '100%', larger: '108%' };

const fonts = {
  'hedvig-instrument': null,
  'fraunces-figtree': ['Fraunces Variable', 'Figtree Variable'],
  'newsreader-public': ['Newsreader Variable', 'Public Sans Variable'],
};

/** The chosen theme, as the website would read it. */
export function themeCss(theme: Item<'theme'>['data'] | undefined): string {
  if (!theme) return '';
  const lines = Object.entries(theme.colours).map(
    ([name, code]) => `--color-${tones[name as keyof typeof tones]}:${code}`,
  );
  const { colours } = theme;
  const pair = fonts[theme.fonts];
  if (pair)
    lines.push(`--font-heading:"${pair[0]}",Georgia,serif`, `--font-text:"${pair[1]}",sans-serif`);
  // A dark theme turns the light and dark sections around, so their text and lines turn too.
  if (isDark(colours)) {
    const text = onForest(colours);
    lines.push(
      `--color-on-dark:${text}`,
      `--color-on-dark-soft:${mix(text, colours.forest, 0.18)}`,
      `--color-line-dark:${mix(text, colours.forest, 0.65)}`,
      `--color-line-soft:${mix(colours.paper, colours.ink, 0.25)}`,
      `--color-white:${mix(colours.paper, colours.ink, 0.1)}`,
    );
  }
  const highlight = onPollen(colours);
  const shape = corners[theme.corners];
  const s = strength[theme.cornerStrength];
  const leaf = { button: [24, 6], field: [16, 6], card: [40, 8] };
  for (const name of ['button', 'field', 'card'] as const) {
    const [big = 0, small = 0] = leaf[name];
    if (shape) lines.push(`--leaf-${name}:${shape[name]}`);
    else if (s !== 1) lines.push(`--leaf-${name}:${big * s}px ${small}px`);
  }
  const shadow = shadows[theme.shadow];
  if (shadow) lines.push(`--shadow:${shadow}`);
  const space = { tighter: 0.7, normal: 1, wider: 1.3 }[theme.space];
  const spacing =
    space === 1 ? '' : `.section{padding-block:calc(${space} * clamp(56px, 7.5vw, 110px))}`;
  const pollen =
    highlight === colours.ink
      ? ''
      : `[data-tone="pollen"]{--color-ink:${highlight};--soft:${highlight};--accent:${highlight};color:${highlight}}`;
  return `:root{${lines.join(';')}}html{font-size:${sizes[theme.size]}}${spacing}${pollen}`;
}

const built = new WeakMap<Item[], { media: Media[]; resume: boolean; site: Site }>();
/** The website made from saved items. Built once for each change. */
export function siteOf(items: Item[], media: Media[], resume: boolean): Site {
  const known = built.get(items);
  if (known?.media === media && known.resume === resume) return known.site;
  const site = buildSite(items as Row[], media, {
    photos: '',
    resume: resume ? '#resume' : null,
    preview: true,
  });
  built.set(items, { media, resume, site });
  return site;
}

export type Shown = {
  /** Which page. The homepage when nothing is given. */
  path?: string;
  /** Only these sections, by type or key. */
  only?: string[];
  header?: boolean;
  footer?: boolean;
  /** Something else than a page. */
  special?: 'back-soon' | 'not-found' | 'menu' | 'private';
  /** What went wrong on the private page. */
  trouble?: ComponentProps<typeof PrivatePage>['trouble'];
  /** Leaves out the resume button of the private page. */
  noResume?: boolean;
  /** What is online now, instead of your changes. */
  live?: boolean;
  /** Text of the announcement bar. */
  bar?: string;
  items?: Item[];
  /** The contact form in one of its states. */
  form?: ComponentProps<typeof FormLook>['value'];
  /** The text or section to point at. */
  look?: string | undefined;
};

function Content({ site, shown }: { site: Site; shown: Shown }) {
  const { path = '/', only, header, footer, special, look, bar } = shown;
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (special === 'menu') menu.current?.querySelector('dialog')?.setAttribute('open', '');
  }, [special]);
  if (special === 'back-soon') return <BackSoon site={site} />;
  if (special === 'private') {
    const seen = shown.noResume ? { ...site, resume: null } : site;
    return <PrivatePage site={seen} trouble={shown.trouble ?? null} />;
  }
  if (special === 'menu') {
    return (
      <div ref={menu} className="site">
        <Header site={site} />
      </div>
    );
  }
  const page = site.pages.find((p) => p.path === path);
  if (special === 'not-found') return <Frame site={site}>{find(site, '/?').content}</Frame>;
  if (!page) return <Frame site={site}>{find(site, path).content}</Frame>;
  const sections = only
    ? page.sections.filter((s) => only.includes(s.type) || only.includes(s.key))
    : page.sections;
  return (
    <div className="site" data-move="hover">
      {bar && <span className="trial-bar">{bar}</span>}
      {header !== false && !only && <Header site={site} />}
      {header && only && <Header site={site} />}
      <main>
        {sections.map((s) => (
          <div key={s.key} data-key={s.key} className={look === s.key ? 'look-section' : undefined}>
            <AnySection s={s} site={site} />
          </div>
        ))}
        {!only && !sections.length && (
          <div className="empty-part">
            <p>This page has no sections yet.</p>
          </div>
        )}
      </main>
      {(footer || (footer === undefined && !only)) && <Footer site={site} />}
    </div>
  );
}

/** Marks the text you are editing, and brings it into view inside the preview. */
function pointAt(doc: Document, look: string) {
  for (const old of doc.querySelectorAll('[data-look-here]')) old.removeAttribute('data-look-here');
  if (!look) return;
  const bySection = doc.querySelector(`[data-key="${CSS.escape(look)}"]`);
  const text = look.replace(/\s+/g, ' ').trim();
  const element =
    bySection ??
    [...doc.querySelectorAll('h1, h2, h3, h4, dt, p, li, span, a')].find(
      (e) => e.textContent?.replace(/\s+/g, ' ').trim() === text,
    );
  if (!element) return;
  if (!bySection) {
    (element.closest('li, article') ?? element).setAttribute('data-look-here', '');
  }
  const { top, height } = element.getBoundingClientRect();
  const view = doc.defaultView;
  if (view && (top < 80 || top + Math.min(height, 200) > view.innerHeight)) {
    view.scrollTo({ top: view.scrollY + top - 100 });
  }
}

/**
 * The real website parts, in a frame of their own, so phone and computer rules work. The frame is
 * as wide as the device and then made smaller to fit.
 */
export function SiteFrame({
  device = 'computer',
  height,
  shown = {},
  name,
  onPick,
  style = '',
  children,
}: {
  device?: Device;
  /** Fixed height. Without it the frame is as high as its content. */
  height?: number | string;
  shown?: Shown;
  name?: string;
  /** Someone pressed a text or a section. */
  onPick?: (text: string, section: string | undefined) => void;
  style?: string;
  children?: ReactNode;
}) {
  const store = useStore();
  const outer = useRef<HTMLDivElement>(null);
  const [body, setBody] = useState<HTMLElement | null>(null);
  const [scale, setScale] = useState(0);
  const [tall, setTall] = useState(0);
  const items = shown.items ?? (shown.live ? store.live : store.draft);
  const site = useMemo(
    () => siteOf(items, store.media, store.resumes.length > 0),
    [items, store.media, store.resumes.length],
  );
  const theme = useMemo(() => {
    const all = items.filter((i) => i.kind === 'theme') as Item<'theme'>[];
    return themeCss((all.find((t) => t.data.inUse) ?? all[0])?.data);
  }, [items]);
  const width = widths[device];

  useEffect(() => {
    if (!outer.current) return;
    const watch = new ResizeObserver(([e]) => e && setScale(e.contentRect.width / width));
    watch.observe(outer.current);
    return () => watch.disconnect();
  }, [width]);

  const frame = useCallback((el: HTMLIFrameElement | null) => {
    if (!el) return;
    const ready = () => {
      const doc = el.contentDocument;
      if (!doc) return;
      doc.documentElement.lang = 'en';
      const add = doc.createElement('style');
      add.textContent = css;
      doc.head.replaceChildren(add);
      setBody(doc.body);
    };
    ready();
    el.addEventListener('load', ready);
    return () => el.removeEventListener('load', ready);
  }, []);

  useEffect(() => {
    if (!body || height !== undefined) return;
    const watch = new ResizeObserver(() => setTall(body.scrollHeight));
    watch.observe(body);
    return () => watch.disconnect();
  }, [body, height]);

  const pick = useRef(onPick);
  pick.current = onPick;
  useEffect(() => {
    if (!body) return;
    // Nothing in a preview may leave the preview.
    const press = (e: Event) => {
      e.preventDefault();
      if (!(e.target instanceof (body.ownerDocument.defaultView as typeof window).Element)) return;
      const text = e.target.textContent?.replace(/\s+/g, ' ').trim() ?? '';
      pick.current?.(text, e.target.closest<HTMLElement>('[data-key]')?.dataset.key);
    };
    const stop = (e: Event) => e.preventDefault();
    body.addEventListener('click', press);
    body.addEventListener('submit', stop, true);
    return () => {
      body.removeEventListener('click', press);
      body.removeEventListener('submit', stop, true);
    };
  }, [body]);

  const { look } = shown;
  useEffect(() => {
    if (!body || !site || !scale) return;
    const timer = setTimeout(() => pointAt(body.ownerDocument, look ?? ''), 60);
    return () => clearTimeout(timer);
  }, [body, look, site, scale]);

  const inner = height === undefined ? tall : undefined;
  return (
    <div
      ref={outer}
      className="preview"
      style={{ height: inner === undefined ? height : inner * scale || 120 }}
    >
      <iframe
        ref={frame}
        title={name ?? 'Preview of the website'}
        tabIndex={-1}
        style={{
          width,
          height: inner ?? `${100 / (scale || 1)}%`,
          transform: `scale(${scale})`,
        }}
      />
      {body &&
        createPortal(
          <>
            <style>{theme + style}</style>
            <FormLook value={shown.form ?? null}>
              {children ?? <Content site={site} shown={shown} />}
            </FormLook>
          </>,
          body,
        )}
    </div>
  );
}

/** Jumps to the field that holds a text. True when there is one. */
export function goToField(text: string): boolean {
  if (!text) return false;
  const fields = document.querySelectorAll<HTMLElement>(
    '[data-form] :is(input, textarea, [contenteditable="true"])',
  );
  const clean = (t: string) => t.replace(/\s+/g, ' ').trim();
  const words = (f: HTMLElement) =>
    clean('value' in f ? String((f as HTMLInputElement).value) : (f.textContent ?? ''));
  const all = [...fields].filter((f) => words(f).length > 1);
  const field =
    all.find((f) => words(f) === text) ??
    all.find((f) => words(f).length > 8 && text.includes(words(f))) ??
    all.find((f) => text.length > 8 && words(f).includes(text));
  if (!field) return false;
  field.scrollIntoView({ block: 'center' });
  field.focus({ preventScroll: true });
  return true;
}
