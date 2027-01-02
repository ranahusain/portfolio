import {
  Ask,
  Bone,
  Button,
  Empty,
  IconButton,
  More,
  Notice,
  Overlay,
  Panel,
  Segments,
  SelectField,
  TextField,
  usePhone,
  useToast,
} from '@portfolio/admin-ui';
import { ChartLine, Copy, Link as LinkIcon, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { ask } from '../store/api.ts';
import { count } from '../store/names.ts';
import {
  type Bar,
  type Counted,
  countryName,
  type Named,
  type Period,
  type Point,
  partsOf,
  placeName,
  pointsOf,
  shortDay,
  top,
  totalOf,
  useNumbers,
} from '../store/numbers.ts';
import { useStore } from '../store/store.ts';
import type { Item } from '../store/types.ts';
import { Screen } from '../ui/Layout.tsx';
import { useTab } from '../ui/useTab.ts';
import { addressOf } from './Pages.tsx';
import { findable } from './Sharing.tsx';

const periods = [
  ['7', '7 days'],
  ['30', '30 days'],
  ['365', '12 months'],
] as const;
type Choice = (typeof periods)[number][0];
/** With fewer visitors a line says little. */
const enough = 20;

/** Visitors for each day or month. Move along it to read one point. */
function Chart({ points, wide }: { points: Point[]; wide: boolean }) {
  const [near, setNear] = useState<number | null>(null);
  const w = wide ? 1106 : 324;
  const h = wide ? 240 : 190;
  const [left, right, top, bottom] = [30, 14, 22, 28];
  const most = Math.max(...points.map((p) => p.count));
  const step = [5, 10, 20, 50, 100, 200].find((s) => most / s <= 3) ?? 500;
  const high = Math.max(most * 1.15, step);
  const x = (i: number) => left + (i * (w - left - right)) / (points.length - 1);
  const y = (n: number) => top + (1 - n / high) * (h - top - bottom);
  const line = points.map((p, i) => `${x(i).toFixed(1)} ${y(p.count).toFixed(1)}`).join('L');
  const at = near ?? points.findLastIndex((p) => p.count === most);
  const point = points[at];
  const lines = Array.from({ length: Math.floor(high / step) + 1 }, (_, i) => i * step);
  const middle = Math.floor((points.length - 1) / 2);
  const side = x(at) > w * 0.75 ? 'end' : x(at) < w * 0.25 ? 'start' : 'middle';
  return (
    <>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="block w-full touch-pan-y text-[13px]"
        role="img"
        onPointerMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          const part = ((e.clientX - box.left) / box.width) * w;
          const i = Math.round(((part - left) / (w - left - right)) * (points.length - 1));
          setNear(Math.min(points.length - 1, Math.max(0, i)));
        }}
        onPointerLeave={() => setNear(null)}
      >
        <title>{`Visitors from ${points[0]?.day} to ${points.at(-1)?.day}. The most was ${most}.`}</title>
        {lines.map((v) => (
          <g key={v}>
            <path d={`M${left} ${y(v)}H${w - right}`} stroke="#E1E6D9" />
            <text x="0" y={y(v) + 4} fill="#56645A">
              {v}
            </text>
          </g>
        ))}
        <path d={`M${line}L${x(points.length - 1)} ${y(0)}L${x(0)} ${y(0)}Z`} fill="#EEF1E8" />
        <path d={`M${line}`} fill="none" stroke="#4F6E4B" strokeWidth="2" strokeLinejoin="round" />
        {point && (
          <>
            <circle
              cx={x(at)}
              cy={y(point.count)}
              r="4.5"
              fill="#1F4431"
              stroke="#fff"
              strokeWidth="2"
            />
            <text x={x(at)} y={y(point.count) - 11} textAnchor={side} fill="#17251D">
              {point.count} {point.day.includes(' ') ? 'on' : 'in'} {point.day}
            </text>
          </>
        )}
        <text x={x(0)} y={h - 6} fill="#56645A">
          {points[0]?.day}
        </text>
        {wide && (
          <text x={x(middle)} y={h - 6} textAnchor="middle" fill="#56645A">
            {points[middle]?.day}
          </text>
        )}
        <text x={x(points.length - 1)} y={h - 6} textAnchor="end" fill="#56645A">
          {points.at(-1)?.day}
        </text>
      </svg>
      <table className="sr-only">
        <caption>Visitors</caption>
        <tbody>
          {points.map((p) => (
            <tr key={p.day}>
              <th scope="row">{p.day}</th>
              <td>{p.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function Bars({ values }: { values: Bar[] }) {
  const most = Math.max(...values.map(([, n]) => n));
  if (!values.length) return <p>Nothing yet.</p>;
  return (
    <ul className="flex flex-col gap-3">
      {values.map(([name, n]) => (
        <li key={name} className="flex flex-col gap-1.5">
          <span className="flex justify-between gap-3">
            {name}
            <span className="font-medium">{n}</span>
          </span>
          <span
            className="h-2 rounded-[2px_4px_4px_2px] bg-moss"
            style={{ width: `${(n / most) * 100}%` }}
          />
        </li>
      ))}
    </ul>
  );
}

/* Named links ------------------------------------------------------------- */

const addressOfLink = (l: Named) => `${location.origin}${l.path}?from=${l.code}`;
type Links = (links: Named[]) => void;

function LinkDialog({
  link,
  onLinks,
  onClose,
}: {
  link: Named | null;
  onLinks: Links;
  onClose: () => void;
}) {
  const { draft } = useStore();
  const toast = useToast();
  const [now, setNow] = useState(link ?? { name: '', path: '/' });
  const [busy, setBusy] = useState(false);
  const title = link ? 'Change this link' : 'Create a named link';
  const save = async () => {
    setBusy(true);
    try {
      const { name, path } = now;
      const links = await ask<Named[]>('/named-links', {
        ...(link && { id: link.id }),
        name,
        path,
      });
      onLinks(links);
      onClose();
      const made = links.at(-1);
      if (link || !made) return toast({ text: 'Link saved' });
      const copied = await navigator.clipboard.writeText(addressOfLink(made)).then(
        () => true,
        () => false,
      );
      toast({ text: copied ? 'Link created and copied' : 'Link created' });
    } catch {
      setBusy(false);
      toast({ text: 'The link wasn’t saved. Check your internet and try again.' });
    }
  };
  return (
    <Overlay name={title} width={540} onClose={onClose}>
      <h2 className="dialog-title">{title}</h2>
      <p>Give it a name only you see.</p>
      <TextField
        label="Name"
        value={now.name}
        limit={50}
        autoFocus
        placeholder="Application to a company"
        onChange={(name) => setNow({ ...now, name })}
      />
      <SelectField
        label="Opens"
        value={now.path}
        choices={findable(draft).map((p) => {
          const path = addressOf(p as Item, draft);
          const project = draft.find((i) => i.id === p.parent_id) as Item<'project'> | undefined;
          return [path, project?.data.name ?? (p as Item<'page'>).data.name] as const;
        })}
        onChange={(path) => setNow({ ...now, path })}
      />
      {link && (
        <TextField
          label="Link"
          fixed
          value={addressOfLink({ ...link, ...now })}
          hint="The name isn’t in the link."
          onChange={() => {}}
        />
      )}
      <div className="flex justify-end gap-3">
        <Button look="quiet" onClick={onClose}>
          Cancel
        </Button>
        <Button look="main" busy={busy} disabled={!now.name.trim()} onClick={save}>
          {link ? 'Save' : 'Create and copy'}
        </Button>
      </div>
    </Overlay>
  );
}

function NamedLinks({
  links,
  onLinks,
  onOpen,
}: {
  links: Named[];
  onLinks: Links;
  onOpen: (link: Named | null) => void;
}) {
  const toast = useToast();
  const [asked, setAsked] = useState<Named | null>(null);
  return (
    <Panel
      title="Named links"
      intro="Put a different link in each application and see if it was opened. It counts visits. It can’t tell you who the person is."
    >
      {links.map((l) => (
        <div key={l.id} className="line">
          <div className="min-w-0 flex-1">
            <div className="font-medium">{l.name}</div>
            <div className="small">
              {l.last
                ? `Opened ${count(l.opened, 'time', 'times')}, last on ${shortDay(l.last)}`
                : 'Not opened yet'}
            </div>
          </div>
          <IconButton
            icon={Copy}
            name={`Copy the link of ${l.name}`}
            onClick={async () => {
              await navigator.clipboard.writeText(addressOfLink(l));
              toast({ text: 'Link copied' });
            }}
          />
          <More
            name={l.name}
            actions={[
              { icon: Pencil, text: 'Change', onClick: () => onOpen(l) },
              {
                icon: Trash2,
                text: 'Delete',
                red: true,
                onClick: () => setAsked(l),
              },
            ]}
          />
        </div>
      ))}
      <Button className="self-start" icon={LinkIcon} onClick={() => onOpen(null)}>
        Create a link
      </Button>
      {asked && (
        <Ask
          title={`Delete “${asked.name}”?`}
          text="The link still opens your site, but it is no longer counted. Its number is deleted too."
          yes="Delete"
          no="Keep it"
          onNo={() => setAsked(null)}
          onYes={async () => {
            setAsked(null);
            try {
              onLinks(await ask<Named[]>('/named-links/delete', { id: asked.id }));
              toast({ text: `“${asked.name}” deleted`, icon: Trash2 });
            } catch {
              toast({ text: 'The link wasn’t deleted. Check your internet and try again.' });
            }
          }}
        />
      )}
    </Panel>
  );
}

/* The screen -------------------------------------------------------------- */

const Big = ({ n, text }: { n: number; text: string }) => (
  <div>
    <span className="serif block text-[40px] leading-[48px] lg:text-[44px] lg:leading-[52px]">
      {n}
    </span>
    <span className="small">{text}</span>
  </div>
);

function Everything({ found, period }: { found: Counted; period: Period }) {
  const phone = usePhone();
  const { draft } = useStore();
  const points = pointsOf(found, period);
  const all = totalOf(points);
  const time = period === 365 ? '12 months' : `${period} days`;
  const part = (metric: string) => partsOf(found, metric);
  const total = (metric: string) => part(metric).reduce((sum, [, n]) => sum + n, 0);
  const computers = part('device').find(([name]) => name === 'computer')?.[1] ?? 0;
  const share = Math.round((computers / Math.max(1, total('device'))) * 100);
  // Two addresses can have one name, such as an old and a new one.
  const named = (bars: Bar[], name: (from: string) => string) => {
    const sums = new Map<string, number>();
    for (const [from, n] of bars) sums.set(name(from), (sums.get(name(from)) ?? 0) + n);
    return [...sums];
  };
  const actions = [
    ['Resume downloads', total('resume-download')],
    ['Messages sent', total('message')],
    ['Demo links opened', total('demo-open')],
    ['Code links opened', total('code-open')],
  ] as const;
  // Only compare when there was counting in the whole time before.
  const compared =
    found.since &&
    Date.parse(found.today) - Date.parse(found.since) >= (2 * period - 1) * 86_400_000 &&
    all !== found.before;
  return (
    <>
      <Panel className={phone ? '!p-4' : ''}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <Big
            n={all}
            text={`${count(all, 'visitor', 'visitors').replace(/^\S+ /, '')} in the last ${time}`}
          />
          {compared && (
            <span className="small lg:pt-2.5">
              {all > found.before ? 'More' : 'Fewer'} than the {time} before, {found.before}
            </span>
          )}
        </div>
        {all >= enough ? (
          <Chart points={points} wide={!phone} />
        ) : (
          <Notice>
            A chart appears after {enough} visitors, so a quiet day doesn’t look like bad news.
          </Notice>
        )}
        <span className="small">
          Someone who comes back on another day counts again.
          {found.since && ` Counting started on ${shortDay(found.since)}.`}
        </span>
      </Panel>
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-5">
        {actions.map(([name, n]) => (
          <div key={name} className="panel !gap-1 !p-4">
            <span className="small">{name}</span>
            <span className="serif text-[30px] leading-[38px]">{n}</span>
          </div>
        ))}
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-3 lg:gap-5">
        <Panel title="Where they came from">
          <Bars values={part('source')} />
        </Panel>
        <Panel title="Most viewed">
          <Bars
            values={top(
              named(part('view'), (path) => placeName(path, draft)),
              6,
              'Other pages',
            )}
          />
        </Panel>
        <Panel title="Countries">
          <Bars values={top(named(part('country'), countryName), 6, 'Other countries')} />
        </Panel>
      </div>
      {total('device') > 0 && (
        <Panel title="Phone or computer">
          <div className="flex gap-0.5" aria-hidden="true">
            <span className="h-3.5 rounded-[3px] bg-forest" style={{ width: `${share}%` }} />
            <span className="h-3.5 flex-1 rounded-[3px] bg-sage" />
          </div>
          <div className="flex justify-between">
            <span>
              Computer <span className="font-medium">{share}%</span>
            </span>
            <span>
              Phone <span className="font-medium">{100 - share}%</span>
            </span>
          </div>
        </Panel>
      )}
    </>
  );
}

export function Numbers() {
  const phone = usePhone();
  const [chosen, setChosen] = useTab<Choice>('30', 'period');
  const [params] = useSearchParams();
  const [open, setOpen] = useState<Named | null | undefined>(undefined);
  const period = Number(chosen) as Period;
  const { found: real, load, setFound } = useNumbers(period);
  const state = params.get('state');
  const found = state === 'failed' ? 'failed' : real;
  const ready = typeof found === 'string' ? null : found;
  const none = state === 'none' || (ready && !ready.since);
  const onLinks = (links: Named[]) => ready && setFound({ ...ready, links });
  const choose = (
    <Segments name="Period" wide={phone} value={chosen} options={periods} onChange={setChosen} />
  );
  return (
    <Screen title="Visitor numbers" right={!none && choose} phone={{ back: '/more', tab: 'More' }}>
      {phone && !none && choose}
      {found === 'waiting' && (
        <Panel>
          <span className="sr-only" role="status">
            Loading
          </span>
          <Bone width="30%" height={40} />
          <Bone width="100%" height={180} />
        </Panel>
      )}
      {found === 'failed' && (
        <Notice is="wrong" action="Try again" onAction={load}>
          The numbers didn’t load. Nothing is lost, and counting goes on.
        </Notice>
      )}
      {none && (
        <Empty
          icon={ChartLine}
          title="No visitors yet"
          text="Share your site in a LinkedIn post or an application, then look here."
        >
          <Button look="main" icon={LinkIcon} onClick={() => setOpen(null)}>
            Create a link
          </Button>
        </Empty>
      )}
      {ready && !none && <Everything found={ready} period={period} />}
      {ready && (
        <div className="grid items-start gap-4 lg:grid-cols-2 lg:gap-5">
          <NamedLinks links={ready.links} onLinks={onLinks} onOpen={setOpen} />
          <Notice>
            No cookies and nothing personal about visitors. Your own visits are left out while you
            are signed in here.
          </Notice>
        </div>
      )}
      {open !== undefined && (
        <LinkDialog link={open} onLinks={onLinks} onClose={() => setOpen(undefined)} />
      )}
    </Screen>
  );
}
