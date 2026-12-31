import type { Slot } from '@portfolio/content';
import { Photo } from './parts.tsx';

/** One photo of the collage. Pressing it to open it large comes with the other pages. */
const place = (slot: Slot, i: number) => (
  <figure key={i} className={`place place-${i + 1}`}>
    <div className="place-box">
      {slot.picture && <Photo picture={slot.picture} sizes="(width < 640px) 100vw, 700px" />}
    </div>
    {slot.caption && <figcaption className="t-small soft">{slot.caption}</figcaption>}
  </figure>
);

/** With 8 photos it is the arrangement from the design. Other numbers make rows. */
export function Collage({ slots }: { slots: Slot[] }) {
  if (!slots.length) return null;
  const places = slots.map((s, i) => place(s, i));
  if (slots.length !== 8) {
    return <div className="collage collage-rows">{places}</div>;
  }
  const [stage, tech, team, competition, university, behind, committee, favourite] = places;
  return (
    <div className="collage collage-eight">
      <div className="collage-left">
        {stage}
        <div className="collage-row">
          {university}
          <div className="collage-stack">
            {behind}
            {committee}
          </div>
        </div>
      </div>
      <div className="collage-right">
        {tech}
        <div className="collage-row">
          {team}
          {competition}
        </div>
        {favourite}
      </div>
    </div>
  );
}
