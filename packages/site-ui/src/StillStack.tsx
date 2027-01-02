import type { SiteSection } from '@portfolio/content';
import stack from './stack.webp';

type Layers = Extract<SiteSection, { type: 'skills' }>['layers'];
/** The layers in the ready picture. */
const pictured = 'paper screen,sage pipes,moss ring,forest discs,stone plain';
const numbers = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven'];

/** The stack where nothing moves: the ready picture, or a drawing when the layers or colours are others. */
export function StillStack({ layers, themed }: { layers: Layers; themed: boolean }) {
  const words = `${numbers[layers.length] ?? layers.length} layers floating above each other, one for each part of the stack`;
  if (!themed && layers.map((l) => `${l.colour} ${l.surface}`).join() === pictured) {
    return (
      <img src={stack} width={1100} height={1424} loading="lazy" decoding="async" alt={words} />
    );
  }
  // The same width and height as the picture. The first layer is on top.
  const step = Math.min(250, 860 / Math.max(layers.length - 1, 1));
  const top = (1424 - (step * (layers.length - 1) + 560)) / 2;
  return (
    <svg className="still-stack" viewBox="0 0 1100 1424" role="img" aria-label={words}>
      {layers
        .map(({ name, colour }, i) => (
          <g key={name} transform={`translate(0 ${top + i * step})`}>
            <path
              d="M104 252Q104 282 136 295L520 449Q550 461 580 449L964 295Q996 282 996 252V302Q996 332 964 345L580 499Q550 511 520 499L136 345Q104 332 104 302Z"
              style={{ fill: `color-mix(in srgb, var(--color-${colour}) 72%, var(--color-deep))` }}
            />
            <path
              d="M520 55Q550 43 580 55L964 209Q1028 252 964 295L580 449Q550 461 520 449L136 295Q72 252 136 209Z"
              style={{ fill: `var(--color-${colour})`, stroke: 'var(--color-sage)' }}
              strokeWidth="3"
            />
          </g>
        ))
        .reverse()}
    </svg>
  );
}
