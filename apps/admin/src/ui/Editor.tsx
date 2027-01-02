import {
  Button,
  IconButton,
  More,
  Notice,
  Overlay,
  Segments,
  SelectField,
  Status,
  type StatusName,
  TextButton,
  TextField,
  usePhone,
  useToast,
} from '@portfolio/admin-ui';
import type { Kind } from '@portfolio/content';
import {
  Clock,
  Copy,
  Eye,
  EyeOff,
  Monitor,
  PanelRightClose,
  PanelRightOpen,
  Smartphone,
  Tablet,
  Trash2,
  Undo2,
} from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useNavigate } from 'react-router';
import { changeName } from '../store/differences.ts';
import { count, timeText } from '../store/names.ts';
import {
  type Change,
  change,
  dropPlans,
  getState,
  planLater,
  setAt,
  stopping,
  throwAway,
  undo,
  useChanges,
  useStore,
  withNeeded,
} from '../store/store.ts';
import type { Item } from '../store/types.ts';
import { useActions } from './actions.ts';
import { Saved, Screen } from './Layout.tsx';
import { type Device, goToField, type Shown, SiteFrame } from './SiteFrame.tsx';

export const devices = [
  { value: 'computer', text: 'Computer', icon: Monitor, iconOnly: true },
  { value: 'tablet', text: 'Tablet', icon: Tablet, iconOnly: true },
  { value: 'phone', text: 'Phone', icon: Smartphone, iconOnly: true },
] as const;

export type PreviewProps = {
  shown: Shown;
  /** How wide the column is on a large screen. */
  width?: number;
  height?: number;
  note?: string;
  onPick?: (text: string, section: string | undefined) => void;
};

/** The preview beside a form. It can be closed, and shows any size of screen. */
export function PreviewColumn({
  shown,
  width = 440,
  height = 640,
  note,
  onPick,
  onClose,
}: PreviewProps & { onClose?: () => void }) {
  const [device, setDevice] = useState<Device>('computer');
  return (
    <div className="flex flex-col gap-3" style={{ width: `min(${width}px, 38vw)` }}>
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium">Preview</span>
        <Segments name="Screen size" value={device} options={devices} onChange={setDevice} />
        {onClose ? (
          <IconButton icon={PanelRightClose} name="Close the preview" onClick={onClose} />
        ) : (
          <span />
        )}
      </div>
      <div className={device === 'phone' ? 'mx-auto w-[300px] max-w-full' : ''}>
        <SiteFrame
          device={device}
          height={height}
          shown={shown}
          onPick={(text, section) => goToField(text) || onPick?.(text, section)}
        />
      </div>
      {note && <div className="small">{note}</div>}
    </div>
  );
}

/** The whole screen of a phone shows the website. */
export function PhonePreview({ shown, onClose }: { shown: Shown; onClose: () => void }) {
  const [device, setDevice] = useState<Device>('phone');
  const go = useNavigate();
  return (
    <Screen
      title="Preview"
      flush
      phone={{
        back: onClose,
        close: true,
        tab: false,
        right: (
          <Segments
            name="Screen size"
            value={device}
            options={devices.filter((d) => d.value !== 'tablet')}
            onChange={setDevice}
          />
        ),
        actions: (
          <>
            <Button onClick={onClose}>Keep editing</Button>
            <Button look="main" onClick={() => go('/publish')}>
              Publish
            </Button>
          </>
        ),
      }}
    >
      <SiteFrame device={device} height="calc(100dvh - 180px)" shown={shown} />
    </Screen>
  );
}

/**
 * The pattern of most screens: a list, a form and a live preview beside each other. On phones the
 * list, the form and the preview are pages of their own.
 */
export function Editor({
  title,
  intro,
  right,
  list,
  listWidth,
  form,
  preview,
  side,
  open = true,
  back,
  phoneTitle,
  phoneRight,
  phoneActions,
  phoneList,
  switched = false,
  tab,
}: {
  title: string;
  intro?: string;
  right?: ReactNode;
  list?: ReactNode;
  listWidth?: number;
  form: ReactNode;
  preview?: PreviewProps;
  /** More under the preview. */
  side?: ReactNode;
  /** On phones: the form is open, not the list. */
  open?: boolean;
  back?: string | (() => void);
  phoneTitle?: string | undefined;
  phoneRight?: ReactNode;
  phoneActions?: ReactNode;
  phoneList?: ReactNode;
  /** On phones: "Edit" and "Preview" at the top, instead of a button at the bottom. */
  switched?: boolean;
  tab?: 'Content' | 'More' | false;
}) {
  const phone = usePhone();
  const { prefs, canUndo } = useStore();
  const go = useNavigate();
  const [showing, setShowing] = useState(false);
  const closed = prefs.noPreview === true;
  const setClosed = (noPreview: boolean) => change({ prefs: { ...getState().prefs, noPreview } });

  if (phone) {
    const parts = switched && (
      <Segments
        name="Edit or preview"
        wide
        value={showing ? 'preview' : 'edit'}
        options={[
          ['edit', 'Edit'],
          ['preview', 'Preview'],
        ]}
        onChange={(v) => setShowing(v === 'preview')}
      />
    );
    if (showing && preview && !switched) {
      return <PhonePreview shown={preview.shown} onClose={() => setShowing(false)} />;
    }
    if (!open && (phoneList || list)) {
      return (
        <Screen
          title={title}
          phone={{ back: '/content', tab: tab ?? 'Content', right: phoneRight }}
        >
          {phoneList ?? list}
        </Screen>
      );
    }
    return (
      <Screen
        title={title}
        phone={{
          title: phoneTitle ?? title,
          back: back ?? '/content',
          right: phoneRight,
          tab: tab ?? false,
          actions: phoneActions ?? (
            <>
              {switched ? (
                <Button disabled={!canUndo} onClick={undo}>
                  Undo changes
                </Button>
              ) : (
                preview && <Button onClick={() => setShowing(true)}>Preview</Button>
              )}
              <Button look="main" onClick={() => go('/publish')}>
                Publish
              </Button>
            </>
          ),
        }}
      >
        {parts}
        {showing && preview && switched ? (
          <SiteFrame device="phone" shown={preview.shown} />
        ) : (
          <>
            <div data-form className="flex flex-col gap-4">
              {form}
            </div>
            {side}
          </>
        )}
      </Screen>
    );
  }
  return (
    <Screen title={title} {...(intro && { intro })} right={right} flush>
      <div className="editor">
        {list && (
          <div className="editor-list" style={listWidth ? { width: listWidth } : undefined}>
            {list}
          </div>
        )}
        <div className="editor-form" data-form>
          {preview && closed && (
            <Button className="self-end" icon={PanelRightOpen} onClick={() => setClosed(false)}>
              Show preview
            </Button>
          )}
          {form}
        </div>
        {(preview || side) && !(closed && preview) && (
          <div className="editor-side">
            <div className="stick flex flex-col gap-4">
              {preview && <PreviewColumn {...preview} onClose={() => setClosed(true)} />}
              {side}
            </div>
          </div>
        )}
      </div>
    </Screen>
  );
}

/* One item ---------------------------------------------------------------- */

export function useStatus(item: Item | undefined): StatusName {
  const { live, schedule } = useStore();
  const changes = useChanges();
  if (!item) return 'draft';
  if (item.hidden) return 'hidden';
  if (schedule[item.id]) return 'scheduled';
  if (!live.some((i) => i.id === item.id)) return 'draft';
  return changes.some((c) => c.id === item.id) ? 'changed' : 'published';
}
export function ItemStatus({ item }: { item: Item }) {
  const { schedule } = useStore();
  const is = useStatus(item);
  const when = schedule[item.id];
  return (
    <Status is={is}>
      {is === 'scheduled' && when ? `Goes live ${timeText(when)}` : undefined}
    </Status>
  );
}

/** Status and saving on the left, and what you can do with the item on the right. */
export function ItemButtons({
  item,
  back,
  boxed = false,
}: {
  item: Item;
  back: string;
  boxed?: boolean;
}) {
  const { canUndo } = useStore();
  const act = useActions();
  return (
    <div className={`flex ${boxed ? 'gap-2' : 'gap-1'}`}>
      <IconButton boxed={boxed} icon={Undo2} name="Undo" disabled={!canUndo} onClick={undo} />
      <IconButton boxed={boxed} icon={Copy} name="Make a copy" onClick={() => act.copy(item)} />
      <IconButton
        boxed={boxed}
        icon={item.hidden ? EyeOff : Eye}
        name={item.hidden ? 'Show on the website' : 'Hide from the website'}
        onClick={() => act.hide([item], !item.hidden)}
      />
      <IconButton
        boxed={boxed}
        icon={Trash2}
        name="Move to trash"
        onClick={() => act.remove([item], back)}
      />
    </div>
  );
}

/** `children` take the place of the small buttons. */
export function ItemBar({
  item,
  back,
  children,
}: {
  item: Item;
  back: string;
  children?: ReactNode;
}) {
  const phone = usePhone();
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <ItemStatus item={item} />
        <Saved />
      </div>
      {children ?? (!phone && <ItemButtons item={item} back={back} />)}
    </div>
  );
}
/** The same actions behind the three dots, for phones. */
export function ItemMore({ item, back, name }: { item: Item; back: string; name: string }) {
  const act = useActions();
  return (
    <More
      name={name}
      actions={[
        { icon: Copy, text: 'Make a copy', onClick: () => act.copy(item) },
        {
          icon: item.hidden ? Eye : EyeOff,
          text: item.hidden ? 'Show on the website' : 'Hide from the website',
          onClick: () => act.hide([item], !item.hidden),
        },
        {
          icon: Trash2,
          text: 'Move to trash',
          red: true,
          onClick: () => act.remove([item], back),
        },
      ]}
    />
  );
}

const tomorrow = () => {
  const d = new Date(Date.now() + 86_400_000);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
};
const hours = Array.from({ length: 24 }, (_, h) => {
  const name = `${h % 12 || 12}:00 ${h < 12 ? 'am' : 'pm'}`;
  return [`${String(h).padStart(2, '0')}:00`, name] as const;
});
export function WhenFields({
  date,
  time,
  onChange,
}: {
  date: string;
  time: string;
  onChange: (date: string, time: string) => void;
}) {
  return (
    <>
      <div className="grid grid-cols-2 gap-4">
        <TextField label="Date" type="date" value={date} onChange={(d) => onChange(d, time)} />
        <SelectField
          label="Time"
          value={time}
          choices={hours}
          onChange={(t) => onChange(date, t)}
        />
      </div>
      <span className="small">Faisalabad time (UTC+5)</span>
    </>
  );
}
/** A date and time in Faisalabad, whatever the clock of this computer says. */
export const momentOf = (date: string, time: string) => {
  const moment = new Date(`${date}T${time}:00+05:00`);
  return Number.isNaN(moment.getTime()) ? null : moment.toISOString();
};

/** Keeps the changes for that moment, and says how it went. */
export async function plan(
  list: Change[],
  moment: string,
  toast: ReturnType<typeof useToast>,
  swap?: Map<string, Item>,
) {
  try {
    const good = await planLater(list, moment, swap);
    toast({
      text: good
        ? `${count(list.length, 'change goes', 'changes go')} live ${timeText(moment)}`
        : 'This plan needs your attention. Look at Review changes.',
    });
  } catch {
    toast({ text: 'That didn’t work, so nothing is planned. Check your internet and try again.' });
  }
}

export function ScheduleDialog({ mine, onClose }: { mine: Change; onClose: () => void }) {
  const toast = useToast();
  const { draft } = useStore();
  const [busy, setBusy] = useState(false);
  const [date, setDate] = useState(tomorrow);
  const [time, setTime] = useState('09:00');
  const moment = momentOf(date, time);
  const late = moment !== null && moment < new Date().toISOString();
  const all = withNeeded([mine]);
  const more = all.filter((c) => c !== mine);
  const go = async () => {
    if (!moment) return;
    setBusy(true);
    await plan(all, moment, toast);
    onClose();
  };
  return (
    <Overlay name="When should this go live?" onClose={onClose} width={480}>
      <h2 className="dialog-title">When should this go live?</h2>
      <WhenFields
        date={date}
        time={time}
        onChange={(d, t) => {
          setDate(d);
          setTime(t);
        }}
      />
      {late && <div className="field-note">This time has already passed.</div>}
      {more.length > 0 && (
        <Notice>
          {more.map((c) => `“${changeName(c, draft)}”`).join(', ')} isn’t online yet and belongs to
          this, so it goes live too.
        </Notice>
      )}
      <div className="flex justify-end gap-3">
        <Button look="quiet" onClick={onClose}>
          Cancel
        </Button>
        <Button look="main" busy={busy} disabled={!moment || late || busy} onClick={go}>
          Schedule
        </Button>
      </div>
    </Overlay>
  );
}

/** Publish, schedule or take back the changes of one item. */
export function ItemFoot({ item, noun }: { item: Item; noun: string }) {
  const { schedule, planned, edited, planning } = useStore();
  const toast = useToast();
  const act = useActions();
  const mine = useChanges().find((c) => c.id === item.id);
  const [asking, setAsking] = useState(false);
  const phone = usePhone();
  const problems = mine ? stopping(mine) : [];
  return (
    <div className="mt-auto flex flex-col gap-2 pt-2">
      {problems.length > 0 && (
        <span className="small">Fill in what is marked above, then you can publish this.</span>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {!phone && (
          <Button
            disabled={!mine || problems.length > 0}
            onClick={() => mine && act.publish([mine])}
          >
            Publish this {noun}
          </Button>
        )}
        {schedule[item.id] ? (
          <>
            <TextButton
              disabled={planning}
              onClick={() => dropPlans([item.id]).catch(() => toast({ text: 'That didn’t work.' }))}
            >
              Don’t schedule it
            </TextButton>
            {mine && (edited[item.id] ?? '') > (planned[item.id] ?? '') && (
              <Button
                look="quiet"
                icon={Clock}
                busy={planning}
                disabled={planning || problems.length > 0}
                onClick={() => plan(withNeeded([mine]), schedule[item.id] ?? '', toast)}
              >
                Plan my newest edits
              </Button>
            )}
          </>
        ) : (
          <Button
            look="quiet"
            icon={Clock}
            disabled={!mine || problems.length > 0}
            onClick={() => setAsking(true)}
          >
            Schedule
          </Button>
        )}
        <Button
          look="quiet"
          icon={Undo2}
          disabled={mine?.is !== 'changed'}
          onClick={() => mine && throwAway(mine)}
        >
          Undo changes
        </Button>
      </div>
      {asking && mine && <ScheduleDialog mine={mine} onClose={() => setAsking(false)} />}
    </div>
  );
}

export const setFor = (item: Item<Kind>) => (path: string, value: unknown) =>
  setAt(item.id, path, value);
