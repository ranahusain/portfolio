import { leafBlock } from '@portfolio/content';

/** The logo in the colour of the text around it. Its name is on the button or line that holds it. */
export const Logo = ({ size }: { size: number }) => (
  <svg viewBox="0 0 52 52" width={size} height={size} fill="currentColor" aria-hidden="true">
    <path d={leafBlock} />
  </svg>
);
