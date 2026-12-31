import {
  Bold,
  ChevronDown,
  CircleAlert,
  Eye,
  EyeOff,
  Italic,
  Link as LinkIcon,
  List,
  type LucideIcon,
  TriangleAlert,
} from 'lucide-react';
import {
  type CSSProperties,
  type HTMLInputTypeAttribute,
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { Icon, IconButton } from './parts.tsx';
import { toHtml, toWords } from './words.ts';

type Notes = {
  hint?: ReactNode;
  /** Must be fixed. Says how. */
  wrong?: string | undefined;
  /** Can be saved, but looks bad. */
  warning?: string | undefined;
};

function FieldNotes({ id, hint, wrong, warning }: Notes & { id: string }) {
  if (!hint && !wrong && !warning) return null;
  return (
    <div id={id} className="flex flex-col gap-1.5">
      {wrong && (
        <div className="field-note" data-wrong role="alert">
          <Icon of={CircleAlert} size={16} />
          {wrong}
        </div>
      )}
      {warning && (
        <div className="field-note">
          <Icon of={TriangleAlert} size={16} />
          {warning}
        </div>
      )}
      {hint && <div className="small">{hint}</div>}
    </div>
  );
}

/** The name above something that is not a normal field, such as a row of cards. */
export function Group({
  label,
  right,
  children,
}: {
  label: string;
  right?: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset can't be laid out like a field
    <div className="field" role="group" aria-labelledby={id}>
      <div className="field-label" id={id}>
        {label}
        {right && <span>{right}</span>}
      </div>
      {children}
    </div>
  );
}

const letters = (text: string) => [...text].length;

export function TextField({
  label,
  hideLabel = false,
  value,
  onChange,
  long = false,
  limit,
  right,
  icon,
  placeholder,
  type = 'text',
  fixed = false,
  height,
  autoFocus,
  autoComplete = 'off',
  onEnter,
  ...notes
}: Notes & {
  label: string;
  hideLabel?: boolean;
  value: string;
  onChange?: (value: string) => void;
  long?: boolean;
  /** The letter limit from the design. Longer text gets a warning. */
  limit?: number | undefined;
  right?: string;
  icon?: LucideIcon;
  placeholder?: string;
  type?: HTMLInputTypeAttribute;
  /** Can be read and copied, not changed. */
  fixed?: boolean;
  height?: number;
  autoFocus?: boolean;
  autoComplete?: string;
  onEnter?: () => void;
}) {
  const id = useId();
  const [seen, setSeen] = useState(false);
  const count = letters(value);
  const warning =
    notes.warning ??
    (limit && count > limit
      ? `${count - limit} ${count - limit === 1 ? 'letter' : 'letters'} too long. Shorten it to about ${limit} letters.`
      : undefined);
  const shared = {
    id,
    value,
    placeholder,
    autoComplete,
    readOnly: fixed,
    'aria-invalid': Boolean(notes.wrong) || undefined,
    'aria-describedby': notes.hint || notes.wrong || warning ? `${id}-notes` : undefined,
    ...(hideLabel && { 'aria-label': label }),
  };
  return (
    <div className={`field ${notes.wrong ? 'field-wrong' : ''} ${fixed ? 'field-fixed' : ''}`}>
      {!hideLabel && (
        <label className="field-label" htmlFor={id}>
          {label}
          {(limit || right) && <span>{limit ? `${count} of ${limit}` : right}</span>}
        </label>
      )}
      <div
        className="input"
        style={height ? { minHeight: height, alignItems: 'start' } : undefined}
      >
        {icon && <Icon of={icon} size={18} />}
        {long ? (
          <textarea {...shared} rows={2} onChange={(e) => onChange?.(e.target.value)} />
        ) : (
          <input
            {...shared}
            type={seen ? 'text' : type}
            // biome-ignore lint/a11y/noAutofocus: only used in a box that was just opened
            autoFocus={autoFocus}
            onChange={(e) => onChange?.(e.target.value)}
            onKeyDown={(e: KeyboardEvent) => e.key === 'Enter' && onEnter?.()}
          />
        )}
        {type === 'password' && (
          <button
            type="button"
            className="-mr-3 flex size-11 items-center justify-center"
            aria-label={seen ? 'Hide the password' : 'Show the password'}
            onClick={() => setSeen(!seen)}
          >
            <Icon of={seen ? EyeOff : Eye} size={18} />
          </button>
        )}
      </div>
      <FieldNotes id={`${id}-notes`} {...notes} warning={warning} />
    </div>
  );
}

export type Choice<T extends string = string> = readonly [value: T, text: string];

export function SelectField<T extends string>({
  label,
  hideLabel = false,
  value,
  choices,
  onChange,
  icon,
  empty = 'Choose',
  right,
  ...notes
}: Notes & {
  label: string;
  hideLabel?: boolean;
  value: T | '';
  choices: readonly Choice<T>[];
  onChange: (value: T) => void;
  icon?: LucideIcon;
  empty?: string;
  right?: string;
}) {
  const id = useId();
  return (
    <div className={`field ${notes.wrong ? 'field-wrong' : ''}`}>
      {!hideLabel && (
        <label className="field-label" htmlFor={id}>
          {label}
          {right && <span>{right}</span>}
        </label>
      )}
      <div className="input relative">
        {icon && <Icon of={icon} size={18} />}
        <select
          id={id}
          value={value}
          data-empty={value === '' || undefined}
          aria-label={hideLabel ? label : undefined}
          aria-describedby={notes.hint || notes.wrong || notes.warning ? `${id}-notes` : undefined}
          onChange={(e) => onChange(e.target.value as T)}
        >
          {value === '' && (
            <option value="" disabled>
              {empty}
            </option>
          )}
          {choices.map(([v, text]) => (
            <option key={v} value={v}>
              {text}
            </option>
          ))}
        </select>
        <span className="pointer-events-none">
          <Icon of={ChevronDown} size={18} />
        </span>
      </div>
      <FieldNotes id={`${id}-notes`} {...notes} />
    </div>
  );
}

export function Toggle({
  label,
  hint,
  on,
  onChange,
  disabled = false,
  before,
}: {
  label: string;
  hint?: string;
  on: boolean;
  onChange: (on: boolean) => void;
  disabled?: boolean;
  before?: ReactNode;
}) {
  const id = useId();
  return (
    <div className="switch-row">
      {before}
      <label className="flex-1" htmlFor={id}>
        <span className="block font-medium">{label}</span>
        {hint && <span className="small block">{hint}</span>}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        className="switch"
        aria-checked={on}
        disabled={disabled}
        onClick={() => onChange(!on)}
      />
    </div>
  );
}

export function Tick({
  label,
  hint,
  on,
  onChange,
  name,
  disabled = false,
}: {
  label: ReactNode;
  hint?: ReactNode;
  on: boolean;
  onChange: (on: boolean) => void;
  /** With a name it is one choice of several. */
  name?: string;
  disabled?: boolean;
}) {
  return (
    <label className="tick-row">
      <input
        type={name ? 'radio' : 'checkbox'}
        name={name}
        className="tick"
        checked={on}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="flex-1">
        <span className="block">{label}</span>
        {hint && <span className="small block">{hint}</span>}
      </span>
    </label>
  );
}

export function Radios<T extends string>({
  label,
  value,
  choices,
  onChange,
}: {
  label: string;
  value: T;
  choices: readonly (readonly [value: T, text: string, hint?: string])[];
  onChange: (value: T) => void;
}) {
  const name = useId();
  return (
    <Group label={label}>
      <div>
        {choices.map(([v, text, hint]) => (
          <Tick
            key={v}
            name={name}
            label={text}
            hint={hint}
            on={v === value}
            onChange={() => onChange(v)}
          />
        ))}
      </div>
    </Group>
  );
}

/** A value you drag. The words beside the label say what it means. */
export function SliderField({
  label,
  value,
  min = 0,
  max,
  words,
  disabled = false,
  onChange,
}: {
  label: string;
  value: number;
  min?: number;
  max: number;
  words: string;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
        <span>{words}</span>
      </label>
      <input
        id={id}
        type="range"
        className="slider"
        min={min}
        max={max}
        value={value}
        disabled={disabled}
        aria-valuetext={words}
        style={{ '--part': `${((value - min) / (max - min)) * 100}%` } as CSSProperties}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

export type Option<T extends string> = {
  value: T;
  text: string;
  icon?: LucideIcon;
  /** Only the icon is drawn. The text is read out. */
  iconOnly?: boolean;
};

/** Two to five choices beside each other. */
export function Segments<T extends string>({
  name,
  value,
  options,
  onChange,
  wide = false,
}: {
  name: string;
  value: T;
  options: readonly (Option<T> | Choice<T>)[];
  onChange: (value: T) => void;
  wide?: boolean;
}) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset can't be laid out like this
    <div className={`segments ${wide ? 'segments-wide' : ''}`} role="group" aria-label={name}>
      {options.map((o) => {
        const { value: v, text, icon, iconOnly } = 'value' in o ? o : asOption(o);
        return (
          <button
            key={v}
            type="button"
            aria-pressed={v === value}
            aria-label={iconOnly ? text : undefined}
            title={iconOnly ? text : undefined}
            onClick={() => onChange(v)}
          >
            {icon && <Icon of={icon} size={18} />}
            {!iconOnly && text}
          </button>
        );
      })}
    </div>
  );
}
const asOption = <T extends string>([value, text]: Choice<T>): Option<T> => ({ value, text });

export function Tabs<T extends string>({
  name,
  value,
  tabs,
  onChange,
}: {
  name: string;
  value: T;
  tabs: readonly Choice<T>[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="tabs" role="tablist" aria-label={name}>
      {tabs.map(([v, text]) => (
        <button
          key={v}
          type="button"
          role="tab"
          aria-selected={v === value}
          onClick={() => onChange(v)}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

export function Chip({
  on,
  icon,
  onClick,
  children,
}: {
  on?: boolean;
  icon?: LucideIcon;
  onClick?: () => void;
  children: ReactNode;
}) {
  return (
    <button type="button" className="chip" aria-pressed={on} onClick={onClick}>
      {icon && <Icon of={icon} size={16} />}
      {children}
    </button>
  );
}

/** Text with bold, italic, links and lists, and nothing else, so pasted text can't break the design. */
export function RichField({
  label,
  value,
  onChange,
  limit,
  height,
  ...notes
}: Notes & {
  label: string;
  value: string;
  onChange: (value: string) => void;
  limit?: number;
  height?: number;
}) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const mine = useRef<string | null>(null);

  // Only when the text changed somewhere else, or the place you are typing would jump.
  useEffect(() => {
    if (!box.current || mine.current === value) return;
    mine.current = value;
    box.current.innerHTML = toHtml(value);
  }, [value]);

  const read = () => {
    if (!box.current) return;
    mine.current = toWords(box.current);
    onChange(mine.current);
  };
  const press = (command: string, extra?: string) => {
    box.current?.focus();
    // Old, but the only way that every browser can undo.
    document.execCommand(command, false, extra);
    read();
  };
  const addLink = () => {
    const address = window.prompt('Where should it go? Start with https://');
    if (address && /^(https?:\/\/|mailto:|\/)/.test(address)) press('createLink', address);
  };
  const count = letters(box.current?.textContent ?? value);
  const warning =
    notes.warning ?? (limit && count > limit ? `Shorten it to about ${limit} letters.` : undefined);
  return (
    <div className={`field ${notes.wrong ? 'field-wrong' : ''}`}>
      <div className="field-label" id={id}>
        {label}
        {limit && <span>{`${count} of ${limit}`}</span>}
      </div>
      <div className="rich">
        <div className="rich-bar">
          <IconButton icon={Bold} name="Bold" size={18} onClick={() => press('bold')} />
          <IconButton icon={Italic} name="Italic" size={18} onClick={() => press('italic')} />
          <IconButton icon={LinkIcon} name="Link" size={18} onClick={addLink} />
          <IconButton
            icon={List}
            name="List"
            size={18}
            onClick={() => press('insertUnorderedList')}
          />
        </div>
        {/* biome-ignore lint/a11y/useSemanticElements: a textarea can't show bold text */}
        <div
          ref={box}
          className="rich-text"
          style={height ? { minHeight: height } : undefined}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          tabIndex={0}
          aria-multiline="true"
          aria-labelledby={id}
          aria-describedby={`${id}-notes`}
          onInput={read}
          onPaste={(e) => {
            e.preventDefault();
            press('insertText', e.clipboardData.getData('text/plain'));
          }}
        />
      </div>
      <FieldNotes id={`${id}-notes`} {...notes} warning={warning} />
    </div>
  );
}
