import { EllipsisVertical, type LucideIcon, X } from 'lucide-react';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { Button, Icon, IconButton } from './parts.tsx';

const small = '(width < 1024px)';
/** Phones and small tablets get one column and a bar at the bottom. */
export const usePhone = () =>
  useSyncExternalStore(
    (changed) => {
      const media = window.matchMedia(small);
      media.addEventListener('change', changed);
      return () => media.removeEventListener('change', changed);
    },
    () => window.matchMedia(small).matches,
  );

/** On top of the page: a box in the middle, a panel at the side, or a sheet from the bottom. */
export function Overlay({
  as = 'dialog',
  name,
  onClose,
  width,
  children,
}: {
  as?: 'dialog' | 'side-panel' | 'sheet';
  name: string;
  onClose: () => void;
  width?: number;
  children: ReactNode;
}) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = box.current;
    const before = document.activeElement;
    if (!dialog?.open) dialog?.showModal();
    return () => {
      dialog?.close();
      // The keyboard goes back to the button that opened the box.
      if (before instanceof HTMLElement && before.isConnected) before.focus();
    };
  }, []);
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: the Escape key closes it through onCancel
    <dialog
      ref={box}
      className={as}
      aria-label={name}
      style={width ? { maxWidth: `min(${width}px, 100%)` } : undefined}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      {children}
    </dialog>
  );
}

/** The title of a box, with a button to close it. */
export function OverlayTitle({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="dialog-title">{children}</h2>
      <IconButton icon={X} name="Close" onClick={onClose} />
    </div>
  );
}

/** A question with two answers. Used only when something can't be undone, or needs a choice. */
export function Ask({
  title,
  text,
  no = 'Cancel',
  yes,
  sure = false,
  ready = true,
  width = 540,
  onNo,
  onYes,
  between,
  children,
}: {
  title: string;
  text?: string;
  no?: string;
  yes: string;
  /** The answer deletes something. */
  sure?: boolean;
  ready?: boolean;
  width?: number;
  onNo: () => void;
  onYes: () => void;
  between?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Overlay name={title} onClose={onNo} width={width}>
      <h2 className="dialog-title">{title}</h2>
      {text && <p>{text}</p>}
      {children}
      <div className="mt-1 flex flex-wrap items-center justify-end gap-3">
        <Button look="quiet" onClick={onNo}>
          {no}
        </Button>
        {between}
        <Button look={sure ? 'delete-sure' : 'main'} disabled={!ready} onClick={onYes}>
          {yes}
        </Button>
      </div>
    </Overlay>
  );
}

export type Action =
  | {
      icon: LucideIcon;
      text: string;
      onClick: () => void;
      red?: boolean;
      disabled?: boolean;
    }
  | false
  | null
  | undefined;

/** The three dots: a small menu on computers, a sheet on phones. */
export function More({
  name,
  actions,
  boxed = false,
}: {
  name: string;
  actions: Action[];
  boxed?: boolean;
}) {
  const phone = usePhone();
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const menu = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const shown = actions.filter((a) => a !== false && a !== null && a !== undefined);
  const close = useCallback(() => {
    setAt(null);
    opener.current?.focus();
  }, []);

  useEffect(() => {
    if (!at || phone) return;
    menu.current?.querySelector('button')?.focus();
    const away = (e: Event) => !menu.current?.contains(e.target as Node) && setAt(null);
    document.addEventListener('pointerdown', away);
    document.addEventListener('scroll', away, true);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('scroll', away, true);
    };
  }, [at, phone]);

  const items = shown.map((a) => (
    <button
      key={a.text}
      type="button"
      className="menu-item"
      data-red={a.red || undefined}
      disabled={a.disabled}
      onClick={() => {
        setAt(null);
        a.onClick();
      }}
    >
      <Icon of={a.icon} size={19} />
      {a.text}
    </button>
  ));
  return (
    <>
      <IconButton
        icon={EllipsisVertical}
        name={`More for ${name}`}
        boxed={boxed}
        aria-expanded={Boolean(at)}
        onClick={(e) => {
          opener.current = e.currentTarget;
          const { right, bottom, top } = e.currentTarget.getBoundingClientRect();
          const height = shown.length * 48 + 20;
          const fits = bottom + height < innerHeight;
          setAt({ x: Math.max(8, right - 280), y: fits ? bottom + 4 : Math.max(8, top - height) });
        }}
      />
      {at && phone && (
        <Overlay as="sheet" name={name} onClose={close}>
          <h2>{name}</h2>
          <div>{items}</div>
        </Overlay>
      )}
      {at && !phone && (
        // biome-ignore lint/a11y/noStaticElementInteractions: listens for Escape from the buttons inside
        <div
          ref={menu}
          className="menu"
          style={{ left: at.x, top: at.y }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') close();
            const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
            if (!step) return;
            e.preventDefault();
            const all = [...e.currentTarget.querySelectorAll('button')];
            const now = all.indexOf(document.activeElement as HTMLButtonElement);
            all.at((now + step) % all.length)?.focus();
          }}
        >
          {items}
        </div>
      )}
    </>
  );
}

type Message = { text: string; icon?: LucideIcon; action?: string; onAction?: () => void };
const Toasts = createContext<(message: Message) => void>(() => {});
/** Shows a short message at the bottom. Undo is offered here, instead of asking "Are you sure?". */
export const useToast = () => useContext(Toasts);

export function Toast({ text, icon, action, onAction }: Message & { icon: LucideIcon }) {
  return (
    <div className="toast">
      <Icon of={icon} />
      <div className="flex-1">{text}</div>
      {action && (
        <button type="button" className="btn" onClick={onAction}>
          {action}
        </button>
      )}
    </div>
  );
}

export function ToastPlace({ icon, children }: { icon: LucideIcon; children: ReactNode }) {
  const [shown, setShown] = useState<(Message & { id: number }) | null>(null);
  const count = useRef(0);
  const show = useCallback((message: Message) => {
    count.current += 1;
    setShown({ ...message, id: count.current });
  }, []);
  useEffect(() => {
    if (!shown) return;
    const timer = setTimeout(() => setShown(null), 8000);
    return () => clearTimeout(timer);
  }, [shown]);
  return (
    <Toasts value={show}>
      {children}
      <div className="toasts" role="status">
        {shown && (
          <Toast
            key={shown.id}
            {...shown}
            icon={shown.icon ?? icon}
            onAction={() => {
              setShown(null);
              shown.onAction?.();
            }}
          />
        )}
      </div>
    </Toasts>
  );
}
