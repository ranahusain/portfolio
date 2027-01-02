import {
  Button,
  Notice,
  Panel,
  Segments,
  SelectField,
  Tabs,
  TextField,
  Tick,
  Toggle,
  usePhone,
  useToast,
} from '@portfolio/admin-ui';
import { Send } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useNavigate } from 'react-router';
import { linkText } from '../store/names.ts';
import { change, getState, newId, single, today, useStore } from '../store/store.ts';
import type { Item } from '../store/types.ts';
import { Editor, ItemStatus } from '../ui/Editor.tsx';
import { type Bound, bind, ChipList, LinkField, SmallList } from '../ui/fields.tsx';
import { Saved } from '../ui/Layout.tsx';
import { type Shown, SiteFrame } from '../ui/SiteFrame.tsx';
import { useTab } from '../ui/useTab.ts';

type Detail = Item<'contact'>['data']['details'][number];
type FormField = Item<'form'>['data']['fields'][number];

/** Puts a test message in the inbox, the same way a visitor's message will arrive. */
export function useTestMessage() {
  const toast = useToast();
  const go = useNavigate();
  return () => {
    const id = newId();
    change({
      messages: [
        {
          id,
          name: 'Test message',
          email: 'you@example.com',
          text: ['This is a test, sent from your own admin.'],
          when: today(),
          label: 'Other',
          unread: true,
          saved: false,
          replied: false,
          place: 'inbox',
          note: '',
        },
        ...getState().messages,
      ],
    });
    toast({
      text: 'A test message is in your inbox here. No email is sent yet.',
      action: 'Open it',
      onAction: () => go(`/messages/${id}`),
    });
  };
}

function Switch({ name, on, onChange }: { name: string; on: boolean; onChange: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      className="switch mx-1.5"
      aria-checked={on}
      aria-label={name}
      onClick={onChange}
    />
  );
}

function Details({ b, contact }: { b: Bound; contact: Item<'contact'> }) {
  const store = useStore();
  const { phone } = contact.data;
  return (
    <>
      <div className="flex flex-col gap-2">
        <h2>Contact details</h2>
        <SmallList<Detail>
          bound={b}
          path="details"
          noun="contact detail"
          most={10}
          make={() => ({
            name: '',
            link: { to: 'web', address: 'https://example.com' },
            hidden: false,
          })}
          title={(d) => d.name}
          sub={(d) => <span className="break-all">{linkText(d.link, store)}</span>}
          after={(d, path) => (
            <Switch
              name={`Show ${d.name}`}
              on={!d.hidden}
              onChange={() => b.set(`${path}.hidden`, !d.hidden)}
            />
          )}
        >
          {(d, path) => (
            <>
              <TextField {...b.text(`${path}.name`, 'Name')} />
              <LinkField
                value={d.link}
                only={['email', 'web', 'file']}
                onChange={(link) => link && b.set(`${path}.link`, link)}
              />
            </>
          )}
        </SmallList>
      </div>
      <Panel title="Phone number">
        <TextField
          {...b.text('phone.number', 'Phone number')}
          type="tel"
          right={phone.show ? 'Public' : 'Hidden from visitors'}
        />
        <Toggle {...b.flag('phone.show', 'Show it on the website')} disabled={!phone.number} />
        {phone.show && (
          <Notice is="warning" action="Keep it hidden" onAction={() => b.set('phone.show', false)}>
            Your phone number will be public, and spam callers may find it. Most recruiters write
            first.
          </Notice>
        )}
      </Panel>
    </>
  );
}

const types = [
  ['short', 'Short text'],
  ['long', 'Long text'],
  ['email', 'Email'],
  ['choice', 'A choice from a list'],
] as const;

function FormTab({ b, form }: { b: Bound; form: Item<'form'> }) {
  const emails = form.data.fields.filter((f) => f.type === 'email');
  return (
    <>
      <Toggle {...b.flag('show', 'Show the contact form')} />
      {!form.data.show && (
        <Notice>Visitors see your contact details, and write to you by email.</Notice>
      )}
      {form.data.show && !emails.length && (
        <Notice is="warning">
          The form does not ask for an email address, so you could not reply to anyone.
        </Notice>
      )}
      <SmallList<FormField>
        bound={b}
        path="fields"
        noun="field"
        most={10}
        make={() => ({ name: '', type: 'short', needed: false, choices: [] })}
        title={(f) => f.name}
        sub={(f) =>
          [types.find(([t]) => t === f.type)?.[1], f.needed && 'required']
            .filter(Boolean)
            .join(', ')
        }
      >
        {(f, path) => (
          <>
            <TextField {...b.text(`${path}.name`, 'Question')} />
            <SelectField
              label="Kind of answer"
              choices={types}
              {...b.pick<FormField['type']>(`${path}.type`)}
            />
            {f.type === 'choice' && (
              <ChipList
                label="Choices"
                items={f.choices.map((name) => ({ id: name, name }))}
                placeholder="Add a choice"
                onAdd={(name) => {
                  if (!f.choices.includes(name)) b.set(`${path}.choices`, [...f.choices, name]);
                }}
                onRemove={(name) =>
                  b.set(
                    `${path}.choices`,
                    f.choices.filter((c) => c !== name),
                  )
                }
              />
            )}
            <Toggle {...b.flag(`${path}.needed`, 'Required')} />
          </>
        )}
      </SmallList>
      <TextField {...b.text('button', 'Button text')} />
      <TextField {...b.text('thanks', 'After sending')} long height={70} />
      <TextField {...b.text('failed', 'If sending fails')} long height={70} />
    </>
  );
}

function Delivery({ b, form }: { b: Bound; form: Item<'form'> }) {
  return (
    <>
      <Panel title="Where messages go">
        <Tick label="Your inbox here" hint="Always on" on disabled onChange={() => {}} />
        <Toggle {...b.flag('emailAlert', 'Also send me an email alert')} />
      </Panel>
      <Panel title="Automatic reply">
        <Toggle
          {...b.flag(
            'autoReply.on',
            'Send a short reply to visitors',
            form.data.autoReply.on
              ? 'Everyone who writes gets this text by email.'
              : 'Off. Turn it on if you’re away for a while.',
          )}
        />
        <TextField {...b.text('autoReply.text', 'Reply text')} long height={92} />
      </Panel>
      <Panel title="Spam protection">
        <Toggle
          {...b.flag(
            'blockSpam',
            'Block spam',
            'Checks messages quietly. Visitors never see a puzzle.',
          )}
        />
      </Panel>
    </>
  );
}

const looks = [
  ['empty', 'Empty'],
  ['mistakes', 'Error'],
  ['sending', 'Sending'],
  ['sent', 'Sent'],
] as const;
/** The form in each of its states, because visitors only see one at a time. */
function FormPreview() {
  const [look, setLook] = useState<(typeof looks)[number][0]>('mistakes');
  const phone = usePhone();
  const shown: Shown = { only: ['contact'], form: look === 'empty' ? null : look };
  return (
    <div className="flex flex-col gap-3 lg:w-[min(520px,38vw)]">
      <Segments name="State of the form" value={look} options={looks} onChange={setLook} />
      <SiteFrame device={phone ? 'phone' : 'tablet'} shown={shown} name="Preview of the form" />
    </div>
  );
}

export function ContactScreen() {
  const { draft } = useStore();
  const [tab, setTab] = useTab<'text' | 'form' | 'delivery'>('text');
  const phone = usePhone();
  const test = useTestMessage();
  const contact = single(draft, 'contact');
  const form = single(draft, 'form');
  if (!contact || !form) return null;
  const c = bind(contact as Item);
  const f = bind(form as Item);
  const item = (tab === 'text' ? contact : form) as Item;
  const testButton = (
    <Button icon={Send} wide={phone} onClick={test}>
      Send a test message
    </Button>
  );
  let body: ReactNode;
  if (tab === 'form') body = <FormTab b={f} form={form} />;
  else if (tab === 'delivery') body = <Delivery b={f} form={form} />;
  else {
    body = (
      <>
        <TextField {...c.text('heading', 'Heading')} />
        <TextField {...c.text('intro', 'Intro')} long height={70} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField {...c.text('place', 'Place and time zone')} />
          <TextField
            {...c.text('overlap', 'Hours you can overlap')}
            placeholder="2 pm to 8 pm UTC"
            hint="Only the hours, or a full sentence. Recruiters abroad often look for this."
          />
        </div>
        <Details b={c} contact={contact} />
      </>
    );
  }
  return (
    <Editor
      title="Contact"
      right={testButton}
      form={
        <>
          {phone ? (
            <Segments
              name="Contact"
              wide
              value={tab}
              options={[
                ['text', 'Text'],
                ['form', 'Form'],
                ['delivery', 'Delivery'],
              ]}
              onChange={setTab}
            />
          ) : (
            <Tabs
              name="Contact"
              value={tab}
              tabs={[
                ['text', 'Text and details'],
                ['form', 'Form'],
                ['delivery', 'Delivery'],
              ]}
              onChange={setTab}
            />
          )}
          <div className="flex flex-wrap items-center gap-2">
            <ItemStatus item={item} />
            <Saved />
          </div>
          {body}
          {phone && testButton}
        </>
      }
      {...(tab === 'form'
        ? { side: <FormPreview /> }
        : { preview: { shown: { only: ['contact'] }, width: 520 } })}
    />
  );
}
