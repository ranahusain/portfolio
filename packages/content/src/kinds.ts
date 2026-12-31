/** Every kind of content the admin can edit. Each one has its rules in schemas.ts. */
export const kinds = [
  'page',
  'section',
  'hero',
  'about',
  'step',
  'project',
  'project-type',
  'tool',
  'case-study',
  'skill-layer',
  'language',
  'role',
  'milestone',
  'award',
  'award-group',
  'album',
  'photo',
  'contact',
  'form',
  'header',
  'footer',
  'social-link',
  'announcement',
  'theme',
  'movement',
  'sharing',
  'settings',
] as const;

export type Kind = (typeof kinds)[number];

/** Kinds that exist once. */
export const singles: readonly Kind[] = [
  'hero',
  'about',
  'contact',
  'form',
  'header',
  'footer',
  'announcement',
  'movement',
  'sharing',
  'settings',
];

/** Kinds that sit inside another one. A tool without a layer is not shown in the 3D stack. */
export const parents: Partial<Record<Kind, { kind: Kind; needed: boolean }>> = {
  section: { kind: 'page', needed: true },
  'case-study': { kind: 'project', needed: true },
  tool: { kind: 'skill-layer', needed: false },
  award: { kind: 'award-group', needed: true },
  photo: { kind: 'album', needed: true },
};
