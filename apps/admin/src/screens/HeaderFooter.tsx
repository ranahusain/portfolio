import {
  Button,
  Notice,
  Panel,
  Segments,
  Status,
  Tabs,
  TextField,
  Toggle,
  usePhone,
} from '@portfolio/admin-ui';
import type { Content, Link } from '@portfolio/content';
import { Plus } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useNavigate } from 'react-router';
import { linkText } from '../store/names.ts';
import { add, find, itemsOf, setItem, single, useStore } from '../store/store.ts';
import type { Item } from '../store/types.ts';
import { Editor } from '../ui/Editor.tsx';
import { bind, LinkField, PhotoField, plainButton, SmallList } from '../ui/fields.tsx';
import { ItemList } from '../ui/ItemList.tsx';
import { type Shown, SiteFrame } from '../ui/SiteFrame.tsx';
import { useTab } from '../ui/useTab.ts';

/** The hidden page or project behind a link, if there is one. */
export function useHiddenTarget() {
  const { draft } = useStore();
  return (link: Link | null): Item | undefined => {
    const id =
      link?.to === 'page'
        ? link.page.item
        : link?.to === 'project'
          ? link.project.item
          : link?.to === 'section'
            ? link.section.item
            : null;
    const item = find(draft, id);
    return item?.hidden ? item : undefined;
  };
}

function HeaderForm({ item }: { item: Item<'header'> }) {
  const store = useStore();
  const b = bind(item as Item);
  const { data } = item;
  const hidden = useHiddenTarget();
  const [logo, setLogo] = useState(Boolean(data.logo));
  const blocked = data.menu.flatMap((m) => {
    const target = !m.hidden && hidden(m.link);
    return target ? [{ name: m.text, target }] : [];
  });
  const shownItems = data.menu.filter((m) => !m.hidden).length;
  return (
    <>
      <Panel title="Site name">
        <Segments
          name="Site name"
          value={logo ? 'logo' : 'text'}
          options={[
            ['text', 'Text'],
            ['logo', 'Logo picture'],
          ]}
          onChange={(v) => {
            setLogo(v === 'logo');
            if (v === 'text') b.set('logo', null);
          }}
        />
        <TextField {...b.text('name', 'Name')} />
        {logo && (
          <PhotoField
            label="Logo"
            value={data.logo?.media ?? null}
            onChange={(id) => b.set('logo', id && { media: id })}
          />
        )}
      </Panel>
      <Panel title="Menu items">
        <SmallList
          bound={b}
          path="menu"
          noun="menu item"
          most={12}
          make={(): Content<'header'>['menu'][number] => ({
            text: '',
            link: { to: 'page', page: { item: itemsOf(store.draft, 'page')[0]?.id ?? '' } },
            hidden: false,
          })}
          title={(m) => m.text}
          sub={(m) =>
            hidden(m.link) ? <Status is="problem">Page is hidden</Status> : linkText(m.link, store)
          }
        >
          {(m, path) => (
            <>
              <TextField {...b.text(`${path}.text`, 'Menu text')} />
              <LinkField
                label="Where does it go?"
                value={m.link}
                wrong={m.link ? undefined : 'Choose where this goes.'}
                onChange={(link) => b.set(`${path}.link`, link)}
              />
              <Toggle
                label="Show in the menu"
                on={!m.hidden}
                onChange={(on) => b.set(`${path}.hidden`, !on)}
              />
            </>
          )}
        </SmallList>
        {blocked.map(({ name, target }) => (
          <Notice
            key={target.id}
            is="warning"
            action="Show the page"
            onAction={() => setItem(target.id, { hidden: false })}
          >
            {`“${name}” goes to something hidden, so this menu item is hidden too.`}
          </Notice>
        ))}
        {shownItems > 7 && (
          <Notice is="warning">
            {`${shownItems} items don’t fit beside the button on a small laptop. The last ${shownItems - 6} move into a “More” menu.`}
          </Notice>
        )}
      </Panel>
      <Panel title="Header button">
        <Toggle
          label="Show a button in the header"
          on={Boolean(data.button && !data.button.hidden)}
          onChange={(on) =>
            b.set('button', data.button ? { ...data.button, hidden: !on } : plainButton())
          }
        />
        {data.button && !data.button.hidden && (
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField {...b.text('button.text', 'Button text')} />
            <LinkField value={data.button.link} onChange={(link) => b.set('button.link', link)} />
          </div>
        )}
      </Panel>
    </>
  );
}

function FooterForm({ item }: { item: Item<'footer'> }) {
  const store = useStore();
  const b = bind(item as Item);
  const [open, setOpen] = useTab<string>('', 'link');
  const links = itemsOf(store.draft, 'social-link');
  const link = links.find((l) => l.id === open);
  const l = link && bind(link as Item);
  return (
    <>
      <Panel title="Footer text">
        <TextField {...b.text('left', 'Left')} />
        <TextField {...b.text('right', 'Right')} />
        <Toggle {...b.flag('year', 'Add the year', 'It changes by itself every January.')} />
      </Panel>
      <Panel title="Social links">
        <Toggle {...b.flag('social', 'Show them in the footer')} />
        <ItemList
          items={links}
          on={open}
          copy={false}
          pathOf={(i) => `?tab=footer&link=${i.id}`}
          back="?tab=footer"
          sub={(i) =>
            i.data.link?.to === 'email' ? 'Shown as “Email me”' : linkText(i.data.link, store)
          }
        />
        {link && l && (
          <div className="card gap-4 p-4">
            <TextField {...l.text('name', 'Name')} />
            <LinkField
              value={link.data.link}
              only={['web', 'email']}
              onChange={(v) => l.set('link', v)}
            />
          </div>
        )}
        <Button
          icon={Plus}
          className="self-start"
          onClick={() => setOpen(add('social-link', { name: 'New link' }))}
        >
          Add another link
        </Button>
      </Panel>
    </>
  );
}

function BarForm({ item }: { item: Item<'announcement'> }) {
  const b = bind(item as Item);
  const { show, link, from, until } = item.data;
  const wrong = from && until && until < from ? 'This is before the start' : undefined;
  return (
    <Panel title="Announcement bar">
      <Toggle
        {...b.flag(
          'show',
          'Show the bar above the header',
          show ? 'On. Visitors see it at the top.' : 'Off. Visitors don’t see it.',
        )}
      />
      <TextField {...b.text('text', 'Text')} placeholder="Open to remote internships" />
      <LinkField value={link} right="Optional" onChange={(v) => b.set('link', v)} />
      <div className="grid grid-cols-2 gap-4">
        <TextField
          label="From"
          type="date"
          value={from ?? ''}
          onChange={(v) => b.set('from', v || null)}
        />
        <TextField
          label="Until"
          type="date"
          value={until ?? ''}
          wrong={wrong}
          onChange={(v) => b.set('until', v || null)}
        />
      </div>
      <span className="small">
        After you publish, the bar comes and goes on these days by itself. Without days it always
        shows.
      </span>
    </Panel>
  );
}

const Shot = ({ name, children }: { name: string; children: ReactNode }) => (
  <div className="flex min-w-0 flex-1 flex-col gap-3">
    <span className="font-medium">{name}</span>
    {children}
  </div>
);

export function HeaderFooter() {
  const { draft } = useStore();
  const phone = usePhone();
  const go = useNavigate();
  const [tab, setTab] = useTab<'header' | 'footer' | 'bar'>('header');
  const header = single(draft, 'header');
  const footer = single(draft, 'footer');
  const bar = single(draft, 'announcement');
  const only: Shown = {
    only: ['hero'],
    header: true,
    bar: tab === 'bar',
  };
  return (
    <Editor
      title="Header and footer"
      back="/more"
      form={
        <>
          <Tabs
            name="Header and footer"
            value={tab}
            tabs={[
              ['header', 'Header'],
              ['footer', phone ? 'Footer' : 'Footer and social links'],
              ['bar', phone ? 'Bar' : 'Announcement bar'],
            ]}
            onChange={(t) => (t === 'header' ? setTab(t) : go(`?tab=${t}`, { replace: true }))}
          />
          {tab === 'header' && header && <HeaderForm item={header} />}
          {tab === 'footer' && footer && <FooterForm item={footer} />}
          {tab === 'bar' && bar && <BarForm item={bar} />}
        </>
      }
      side={
        <div className="flex w-[min(500px,38vw)] flex-col gap-4 max-lg:w-full">
          <Shot name="On a computer">
            <SiteFrame shown={only} height={tab === 'bar' ? 320 : 300} />
          </Shot>
          <div className="flex items-start gap-4">
            <Shot name="Phone, menu open">
              <SiteFrame device="phone" height={440} shown={{ special: 'menu' }} />
            </Shot>
            <Shot name="Footer">
              <SiteFrame device="phone" shown={{ only: [], footer: true }} />
            </Shot>
          </div>
        </div>
      }
    />
  );
}
