import type { SiteSection } from '@portfolio/content';
import type { ReactNode } from 'react';

type Tone = SiteSection['background'];
const dark: readonly Tone[] = ['forest', 'moss'];

/** The settings every section has: colour, space, where it shows, and its name in the address. */
export function Section({
  look,
  name,
  children,
}: {
  look: Partial<Pick<SiteSection, 'id' | 'space' | 'showOn'>> & Pick<SiteSection, 'background'>;
  name: string;
  children: ReactNode;
}) {
  const { id, background, space = 'normal', showOn = 'everywhere' } = look;
  return (
    <section
      id={id || undefined}
      className={`section ${name}`}
      data-tone={background}
      data-dark={dark.includes(background) || undefined}
      data-space={space}
      data-on={showOn}
    >
      {children}
    </section>
  );
}
