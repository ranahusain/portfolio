import {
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
import { ChartLine, Copy, Link as LinkIcon, Pencil, Trash2, TrendingUp } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { count } from '../store/names.ts';
import { actions, countries, sources, views, visitors, visitorsByMonth } from '../store/numbers.ts';
import { change, getState, newId, useStore } from '../store/store.ts';
import type { Item } from '../store/types.ts';
import { Screen } from '../ui/Layout.tsx';
import { useTab } from '../ui/useTab.ts';
import { addressOf } from './Pages.tsx';
import { findable } from './Sharing.tsx';

type Period = 'week' | 'month' | 'year';
type Point = { day: string; count: number };
const periods = [
  ['week', '7 days'],
  ['month', '30 days'],
  ['year', '12 months'],
] as const;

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

function Bars({ values }: { values: readonly (readonly [string, number])[] }) {
  const most = Math.max(...values.map(([, n]) => n));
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

type Named = { id: string; name: string; path: string; code: string };
/** Named links are small choices of the admin until the server counts visits. */
const read = (): Named[] => {
  try {
    return JSON.parse(String(getState().prefs.namedLinks ?? '[]')) as Named[];
  } catch {
    return [];
  }
};
const write = (links: Named[]) =>
  change({ prefs: { ...getState().prefs, namedLinks: JSON.stringify(links) } });
const addressOfLink = (l: Named) => `yoursite.com${l.path}?from=${l.code}`;
const freshCode = () =>
  [...crypto.getRandomValues(new Uint8Array(4))].map((n) => (n % 36).toString(36)).join('');

function LinkDialog({ link, onClose }: { link: Named | null; onClose: () => void }) {
  const { draft } = useStore();
  const toast = useToast();
  const [now, setNow] = useState<Named>(
    link ?? { id: newId(), name: '', path: '/', code: freshCode() },
  );
  const title = link ? 'Change this link' : 'Create a named link';
  const save = async () => {
    const all = read();
    write(link ? all.map((l) => (l.id === now.id ? now : l)) : [...all, now]);
    onClose();
    if (link) return toast({ text: 'Link saved' });
    await navigator.clipboard.writeText(`https://${addressOfLink(now)}`);
    toast({ text: 'Link created and copied' });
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
      <TextField
        label="Link"
        fixed
        value={addressOfLink(now)}
        hint="The name isn’t in the link."
        onChange={() => {}}
      />
      <div className="flex justify-end gap-3">
        <Button look="quiet" onClick={onClose}>
          Cancel
        </Button>
        <Button look="main" disabled={!now.name.trim()} onClick={save}>
          {link ? 'Save' : 'Create and copy'}
        </Button>
      </div>
    </Overlay>
  );
}

function NamedLinks({ onOpen }: { onOpen: (link: Named | null) => void }) {
  useStore();
  const toast = useToast();
  const links = read();
  return (
    <Panel
      title="Named links"
      intro="Put a different link in each application and see if it was opened. It counts visits. It can’t tell you who the person is."
    >
      {links.map((l) => (
        <div key={l.id} className="line">
          <div className="min-w-0 flex-1">
            <div className="font-medium">{l.name}</div>
            <div className="small">Not opened yet</div>
          </div>
          <IconButton
            icon={Copy}
            name={`Copy the link of ${l.name}`}
            onClick={async () => {
              await navigator.clipboard.writeText(`https://${addressOfLink(l)}`);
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
                onClick: () => {
                  write(links.filter((x) => x.id !== l.id));
                  toast({
                    text: `“${l.name}” deleted`,
                    icon: Trash2,
                    action: 'Undo',
                    onAction: () => write(links),
                  });
                },
              },
            ]}
          />
        </div>
      ))}
      <Button className="self-start" icon={LinkIcon} onClick={() => onOpen(null)}>
        Create a link
      </Button>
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

export function Numbers() {
  const phone = usePhone();
  const [period, setPeriod] = useTab<Period>('month', 'period');
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState<Named | null | undefined>(undefined);
  const points =
    period === 'week' ? visitors.slice(-7) : period === 'month' ? visitors : visitorsByMonth;
  const all = points.reduce((sum, p) => sum + p.count, 0);
  const month = visitors.reduce((sum, p) => sum + p.count, 0);
  const part = (n: number) => Math.max(1, Math.round((n * all) / month));
  const parts = (list: readonly (readonly [string, number])[]) =>
    list.map(([name, n]) => [name, part(n)] as const);
  const state = params.get('state');
  const choose = (
    <Segments name="Period" wide={phone} value={period} options={periods} onChange={setPeriod} />
  );
  const dialog = open !== undefined && (
    <LinkDialog link={open} onClose={() => setOpen(undefined)} />
  );
  const numbers = (
    <>
      <Panel className={phone ? '!p-4' : ''}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <Big
            n={all}
            text={`visitors in the last ${period === 'week' ? '7 days' : period === 'month' ? '30 days' : '12 months'}`}
          />
          <span className="small flex items-center gap-1.5 lg:pt-2.5">
            <TrendingUp size={18} aria-hidden="true" />
            More than the {period === 'week' ? '7 days' : period === 'month' ? '30 days' : 'year'}{' '}
            before
          </span>
        </div>
        <Chart points={points} wide={!phone} />
      </Panel>
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-5">
        {actions.map(([name, n]) => (
          <div key={name} className="panel !gap-1 !p-4">
            <span className="small">{name}</span>
            <span className="serif text-[30px] leading-[38px]">{part(n)}</span>
          </div>
        ))}
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-3 lg:gap-5">
        <Panel title="Where they came from">
          <Bars values={parts(sources)} />
        </Panel>
        <Panel title="Most viewed">
          <Bars values={parts(views)} />
        </Panel>
        <Panel title="Countries">
          <Bars values={parts(countries)} />
        </Panel>
      </div>
    </>
  );
  const devices = (
    <Panel title="Phone or computer">
      <div className="flex gap-0.5" aria-hidden="true">
        <span className="h-3.5 w-[58%] rounded-[3px] bg-forest" />
        <span className="h-3.5 flex-1 rounded-[3px] bg-sage" />
      </div>
      <div className="flex justify-between">
        <span>
          Computer <span className="font-medium">58%</span>
        </span>
        <span>
          Phone <span className="font-medium">42%</span>
        </span>
      </div>
    </Panel>
  );
  const privacy = (
    <Notice>No cookies and nothing personal about visitors. Your own visits are left out.</Notice>
  );
  return (
    <Screen
      title="Visitor numbers"
      intro="Example numbers, to show the design."
      right={!state && choose}
      phone={{ back: '/more', tab: 'More' }}
    >
      {phone && !state && choose}
      {phone && <span className="small">Example numbers, to show the design.</span>}
      {state === 'none' && (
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
      {state === 'few' && (
        <Panel>
          <Big n={7} text={`${count(7, 'visitor').slice(2)} since ${visitors.at(-4)?.day}`} />
          <Notice>
            A chart appears after 20 visitors, so a quiet day doesn’t look like bad news.
          </Notice>
        </Panel>
      )}
      {state === 'failed' && (
        <Notice is="wrong" action="Try again" onAction={() => setParams({}, { replace: true })}>
          The numbers didn’t load. Nothing is lost, and counting goes on.
        </Notice>
      )}
      {!state && numbers}
      {!state && (
        <div className="grid items-start gap-4 lg:grid-cols-2 lg:gap-5">
          {phone && devices}
          <NamedLinks onOpen={setOpen} />
          <div className="flex flex-col gap-4 lg:gap-5">
            {!phone && devices}
            {privacy}
          </div>
        </div>
      )}
      {dialog}
    </Screen>
  );
}
