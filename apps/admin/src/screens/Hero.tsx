import {
  Button,
  Group,
  Icon,
  More,
  Overlay,
  OverlayTitle,
  Panel,
  Radios,
  TextField,
  usePhone,
  useToast,
} from '@portfolio/admin-ui';
import type { Content } from '@portfolio/content';
import { Circle, CircleCheck, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { linkText } from '../store/names.ts';
import { edit, single, undo, useStore } from '../store/store.ts';
import type { Item } from '../store/types.ts';
import { Editor, ItemStatus } from '../ui/Editor.tsx';
import { ButtonFields, bind, PhotoField, plainButton, SmallList } from '../ui/fields.tsx';
import { Saved } from '../ui/Layout.tsx';
import { drawings, PicturePick } from '../ui/pictures.tsx';

type Hero = Content<'hero'>;

function Versions({ item }: { item: Item<'hero'> }) {
  const { versions, headline, intro } = item.data;
  const [name, setName] = useState<string | null>(null);
  const toast = useToast();
  const set = (next: (h: Hero) => Partial<Hero>) =>
    edit<'hero'>(item.id, (h) => ({ ...h, ...next(h) }));
  const isNow = (v: Hero['versions'][number]) => v.headline === headline && v.intro === intro;
  return (
    <Panel title="Versions">
      <div className="flex flex-col gap-2">
        {!versions.some(isNow) && (
          <div className="card card-on flex-row items-center">
            <Icon of={CircleCheck} />
            <span className="flex-1">
              <span className="block font-medium">What you’re editing</span>
              <span className="small block">Not saved as a version</span>
            </span>
          </div>
        )}
        {versions.map((v, i) => (
          <div key={i} className={`card flex-row items-center ${isNow(v) ? 'card-on' : ''}`}>
            <Icon of={isNow(v) ? CircleCheck : Circle} />
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{v.name}</span>
              <span className="small block truncate">{v.headline}</span>
            </span>
            {!isNow(v) && (
              <Button
                look="quiet"
                onClick={() => {
                  set(() => ({ headline: v.headline, intro: v.intro }));
                  toast({
                    text: `“${v.name}” is ready. Publish to show it.`,
                    action: 'Undo',
                    onAction: undo,
                  });
                }}
              >
                Use this
              </Button>
            )}
            <More
              name={v.name}
              actions={[
                {
                  icon: Trash2,
                  text: 'Remove this version',
                  red: true,
                  onClick: () => set((h) => ({ versions: h.versions.filter((_, n) => n !== i) })),
                },
              ]}
            />
          </div>
        ))}
      </div>
      <Button
        icon={Plus}
        className="self-start"
        disabled={versions.length >= 5}
        onClick={() => setName('')}
      >
        Save as a new version
      </Button>
      <span className="small">
        {versions.length} of 5 saved. Switching changes the headline and intro together.
      </span>
      {name !== null && (
        <Overlay name="Save as a new version" width={480} onClose={() => setName(null)}>
          <OverlayTitle onClose={() => setName(null)}>Save as a new version</OverlayTitle>
          <TextField
            label="Name of this version"
            placeholder="For internships"
            value={name}
            limit={40}
            autoFocus
            onChange={setName}
          />
          <div className="flex justify-end">
            <Button
              look="main"
              disabled={!name.trim()}
              onClick={() => {
                set((h) => ({ versions: [...h.versions, { name: name.trim(), headline, intro }] }));
                setName(null);
              }}
            >
              Save
            </Button>
          </div>
        </Overlay>
      )}
    </Panel>
  );
}

const states = [
  ['open', 'Open to work'],
  ['from-date', 'Open from a date'],
  ['not-looking', 'Not looking'],
  ['none', 'Don’t show this line'],
] as const;
const said = {
  open: 'Open to work',
  'from-date': 'Open to work from',
  'not-looking': 'Not looking for work right now',
};

export function HeroScreen() {
  const store = useStore();
  const phone = usePhone();
  const item = single(store.draft, 'hero');
  if (!item) return null;
  const b = bind(item as Item);
  const { data } = item;
  const { availability: open } = data;
  const long = data.headline.length > 80;
  return (
    <Editor
      title="Hero"
      switched
      phoneRight={<Saved />}
      form={
        <>
          {!phone && (
            <div className="flex items-center justify-between">
              <ItemStatus item={item as Item} />
              <Saved />
            </div>
          )}
          <TextField
            {...b.text('headline', 'Headline', 'Write a headline. Visitors read it first.')}
            long
            height={92}
            hint={long ? undefined : 'About 4 lines on a computer and on a phone'}
            warning={
              long
                ? 'Long headlines push your buttons off the first screen. Aim for 80 letters or fewer.'
                : undefined
            }
          />
          <TextField {...b.text('intro', 'Intro')} long height={92} />
          <Panel title="Buttons">
            <SmallList
              bound={b}
              path="buttons"
              noun="button"
              most={3}
              make={plainButton}
              title={(x: Hero['buttons'][number]) => x.text}
              sub={(x) =>
                `${x.look === 'main' ? 'Main button' : 'Second button'}, ${linkText(x.link, store)}`
              }
            >
              {(_, path) => <ButtonFields bound={b} path={path} />}
            </SmallList>
          </Panel>
          <PhotoField
            value={data.photo?.media ?? null}
            least={1200}
            corners={data.corners}
            onCorners={(corners) => b.set('corners', corners)}
            onChange={(id) => b.set('photo', id && { media: id })}
          />
          <PicturePick
            label="Layout"
            {...b.pick<Hero['layout']>('layout')}
            choices={[
              ['photo-right', 'Photo right', drawings.left],
              ['photo-left', 'Photo left', drawings.right],
              ['no-photo', 'No photo', drawings.none],
            ]}
          />
          <Radios
            label="Availability"
            value={open.show ? open.state : 'none'}
            choices={states}
            onChange={(v) =>
              edit<'hero'>(item.id, (h) => ({
                ...h,
                availability:
                  v === 'none'
                    ? { ...h.availability, show: false }
                    : {
                        ...h.availability,
                        show: true,
                        state: v,
                        text:
                          !h.availability.text || Object.values(said).includes(h.availability.text)
                            ? said[v]
                            : h.availability.text,
                      },
              }))
            }
          />
          {open.show && open.state === 'from-date' && (
            <TextField
              label="Date"
              type="date"
              value={open.from ?? ''}
              hint={
                open.from
                  ? `Visitors see “${open.text}”. On that day, choose “Open to work” here. The site can’t change it by itself yet.`
                  : 'Then write it in the text below, such as “Open to work from June 2027”.'
              }
              onChange={(from) => b.set('availability.from', from || null)}
            />
          )}
          {open.show && <TextField {...b.text('availability.text', 'Text visitors see')} />}
          {!open.show && (
            <Group label="Text visitors see">
              <span className="small">Off. Visitors don’t see this line.</span>
            </Group>
          )}
        </>
      }
      preview={{ shown: { only: ['hero'], header: true }, width: 560, height: 420 }}
      side={<Versions item={item} />}
    />
  );
}
