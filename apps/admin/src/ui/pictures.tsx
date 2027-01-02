import { Group } from '@portfolio/admin-ui';
import type { ReactNode } from 'react';

/** Small drawings that show what a choice looks like. */
const Lines = ({ of }: { of: number[] }) => (
  <span className="flex flex-1 flex-col justify-center gap-1">
    {of.map((w, i) => (
      <span
        key={i}
        className="block rounded bg-[#d9dfd0]"
        style={{ width: `${w}%`, height: i ? 5 : 7 }}
      />
    ))}
  </span>
);
const Block = ({ width }: { width?: number }) => (
  <span
    className="block flex-1 self-stretch rounded-[8px_2px] bg-sage"
    style={{ flexBasis: width }}
  />
);
const beside = [90, 60, 40];
export const drawings = {
  left: [<Lines key="a" of={beside} />, <Block key="b" />],
  right: [<Block key="b" />, <Lines key="a" of={beside} />],
  none: [<Lines key="a" of={beside} />],
  wide: (
    <span className="flex flex-1 flex-col gap-1 self-stretch">
      <span className="flex h-3">
        <Lines of={[50]} />
      </span>
      <Block />
    </span>
  ),
  two: [<Block key="a" />, <Block key="b" />],
  three: [<Block key="a" />, <Block key="b" />, <Block key="c" />],
  first: [<Block key="a" width={40} />, <Block key="b" />, <Block key="c" />],
  tall: [
    <Block key="a" />,
    <span key="b" className="flex flex-1 flex-col gap-1 self-stretch">
      <Block />
      <Block />
    </span>,
  ],
  text: [<Lines key="a" of={[100, 100, 70]} />],
  columns: [<Lines key="a" of={beside} />, <Lines key="b" of={beside} />],
  thirds: [
    <Lines key="a" of={beside} />,
    <Lines key="b" of={beside} />,
    <Lines key="c" of={beside} />,
  ],
  stem: (
    <span className="relative flex flex-1 items-center justify-between before:absolute before:inset-x-0 before:h-0.5 before:bg-moss">
      {[1, 2, 3, 4].map((n) => (
        <span key={n} className="leaf relative" />
      ))}
    </span>
  ),
  down: (
    <span className="flex flex-1 flex-col justify-between self-stretch border-l-2 border-moss pl-2">
      <Lines of={[60, 80]} />
      <Lines of={[60, 80]} />
    </span>
  ),
  middle: (
    <span className="flex flex-1 flex-col items-center justify-center gap-1">
      <span className="h-[7px] w-3/4 rounded bg-[#d9dfd0]" />
      <span className="h-[5px] w-1/2 rounded bg-[#d9dfd0]" />
    </span>
  ),
  full: (
    <span className="-mx-2 flex flex-1 self-stretch">
      <Block />
    </span>
  ),
  small: (
    <span className="flex flex-1 justify-center self-stretch px-3 py-1">
      <Block />
    </span>
  ),
  overlap: (
    <span className="relative flex flex-1 self-stretch pr-3">
      <Block />
      <span className="absolute right-0 bottom-0 h-3/4 w-4 rounded bg-moss" />
    </span>
  ),
  stacked: (
    <span className="flex flex-1 flex-col gap-1 self-stretch">
      <Block />
      <Block />
    </span>
  ),
  uneven: (
    <span className="flex flex-1 items-start gap-1 self-stretch *:h-3/4 *:flex-1 *:rounded *:bg-sage">
      <span />
      <span className="self-end" />
      <span />
    </span>
  ),
  ring: (
    <span className="mx-auto flex size-9 items-center justify-between rounded-full border-2 border-moss *:-mx-1.5 *:bg-moss">
      <span className="leaf" />
      <span className="leaf" />
    </span>
  ),
} satisfies Record<string, ReactNode>;
export type Drawing = keyof typeof drawings;

export function PicturePick<T extends string>({
  label,
  value,
  choices,
  columns,
  onChange,
}: {
  label: string;
  value: T;
  choices: readonly (readonly [value: T, text: string, picture: ReactNode, hint?: string])[];
  columns?: number;
  onChange: (value: T) => void;
}) {
  return (
    <Group label={label}>
      <div
        className="grid gap-2 max-sm:!grid-cols-2"
        style={{ gridTemplateColumns: `repeat(${columns ?? choices.length}, minmax(0, 1fr))` }}
      >
        {choices.map(([v, text, picture, hint]) => (
          <button
            key={v}
            type="button"
            className="card p-2.5"
            aria-pressed={v === value}
            onClick={() => onChange(v)}
          >
            <span className="flex h-12 gap-1.5">{picture}</span>
            <span className="text-[13px] leading-[18px] font-medium">{text}</span>
            {hint && <span className="small">{hint}</span>}
          </button>
        ))}
      </div>
    </Group>
  );
}
