import {
  Circle,
  CircleAlert,
  CircleCheck,
  CircleDot,
  Clock,
  EyeOff,
  Info,
  LoaderCircle,
  type LucideIcon,
  Pencil,
  TriangleAlert,
} from 'lucide-react';
import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from 'react';

/** An icon in the weight of the design. */
export function Icon({ of: Shape, size = 20 }: { of: LucideIcon; size?: number }) {
  return <Shape size={size} strokeWidth={1.75} aria-hidden="true" className="shrink-0" />;
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement>;
export type Look = 'main' | 'second' | 'quiet' | 'delete' | 'delete-sure';

export function Button({
  look = 'second',
  icon,
  busy = false,
  wide = false,
  className = '',
  children,
  ...rest
}: ButtonProps & { look?: Look; icon?: LucideIcon; busy?: boolean; wide?: boolean }) {
  return (
    <button
      type="button"
      {...rest}
      aria-busy={busy || undefined}
      className={`btn btn-${look} ${wide ? 'w-full' : ''} ${className}`}
    >
      {busy ? (
        <LoaderCircle size={18} className="spin" aria-hidden="true" />
      ) : (
        icon && <Icon of={icon} size={18} />
      )}
      {children}
    </button>
  );
}

/** A button with only an icon. The name is read out, and shown when you point at it. */
export function IconButton({
  icon,
  name,
  boxed = false,
  size = 20,
  className = '',
  ...rest
}: ButtonProps & { icon: LucideIcon; name: string; boxed?: boolean; size?: number }) {
  return (
    <button
      type="button"
      {...rest}
      aria-label={name}
      title={name}
      className={`icon-btn ${boxed ? 'icon-btn-box' : ''} ${className}`}
    >
      <Icon of={icon} size={size} />
    </button>
  );
}

export function TextButton({ className = '', ...rest }: ButtonProps) {
  return <button type="button" {...rest} className={`link ${className}`} />;
}

const statuses = {
  published: [CircleCheck, 'Published'],
  draft: [Pencil, 'Draft'],
  changed: [CircleDot, 'Unpublished changes'],
  hidden: [EyeOff, 'Hidden'],
  scheduled: [Clock, 'Scheduled'],
  problem: [CircleAlert, 'Problem'],
} as const;
export type StatusName = keyof typeof statuses;

/** Always a word and a shape, never only a colour. */
export function Status({ is, children }: { is: StatusName; children?: ReactNode }) {
  const [shape, word] = statuses[is];
  return (
    <span className={`status status-${is}`}>
      <Icon of={shape} size={15} />
      {children ?? word}
    </span>
  );
}

export function Tag({ icon, children }: { icon?: LucideIcon; children: ReactNode }) {
  return (
    <span className="tag">
      {icon && <Icon of={icon} size={14} />}
      {children}
    </span>
  );
}

export function Panel({
  title,
  intro,
  right,
  className = '',
  children,
}: {
  title?: string;
  intro?: string;
  right?: ReactNode;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <section className={`panel ${className}`}>
      {title && (
        <div className="flex items-center justify-between gap-3">
          <h2>{title}</h2>
          {right}
        </div>
      )}
      {intro && <p className="-mt-2.5">{intro}</p>}
      {children}
    </section>
  );
}

/** One line of a plain list: text on the left, anything on the right. */
export function Line({
  text,
  sub,
  before,
  light = false,
  children,
}: {
  text: ReactNode;
  sub?: ReactNode;
  before?: ReactNode;
  light?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="line">
      {before}
      <div className="min-w-0 flex-1">
        <div className={light ? '' : 'font-medium'}>{text}</div>
        {sub && <div className="small">{sub}</div>}
      </div>
      {children}
    </div>
  );
}

export function Thumb({
  src,
  colour,
  icon,
  style,
}: {
  src?: string | undefined;
  colour?: string | undefined;
  icon?: LucideIcon | undefined;
  style?: CSSProperties;
}) {
  return (
    <span
      className="thumb"
      style={{
        ...(src && { backgroundImage: `url("${src}")` }),
        ...(colour && { backgroundColor: colour }),
        ...style,
      }}
    >
      {!src && icon && <Icon of={icon} />}
    </span>
  );
}

const noticeIcons = { warning: TriangleAlert, wrong: CircleAlert, good: CircleCheck, info: Info };

export function Notice({
  is = 'info',
  action,
  onAction,
  children,
}: {
  is?: keyof typeof noticeIcons;
  action?: string;
  onAction?: () => void;
  children: ReactNode;
}) {
  return (
    <div className={`notice notice-${is}`} role={is === 'wrong' ? 'alert' : undefined}>
      <Icon of={noticeIcons[is]} />
      <div className="min-w-0 flex-1">
        <p>{children}</p>
        {action && <TextButton onClick={onAction}>{action}</TextButton>}
      </div>
    </div>
  );
}

export function Empty({
  icon,
  title,
  text,
  children,
}: {
  icon: LucideIcon;
  title: string;
  text: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty">
      <span className="empty-icon">
        <Icon of={icon} size={24} />
      </span>
      <h3>{title}</h3>
      <p>{text}</p>
      {children}
    </div>
  );
}

/** A grey place where text is still loading, or a line in a small drawing. */
export function Bone({ width, height = 14 }: { width: string; height?: number }) {
  return <span className="bone block" style={{ width, height }} />;
}

export function Progress({ done, name }: { done: number; name: string }) {
  return (
    <div
      className="progress"
      role="progressbar"
      aria-label={name}
      aria-valuenow={Math.round(done)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <i style={{ width: `${done}%` }} />
    </div>
  );
}

/** The round mark in front of a choice drawn as a card. */
export function Chosen({ on }: { on: boolean }) {
  return <Icon of={on ? CircleCheck : Circle} />;
}
