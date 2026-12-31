import { Notice, Panel } from '@portfolio/admin-ui';
import { Link } from 'react-router';
import { itemsOf, useStore } from '../store/store.ts';
import { Screen } from '../ui/Layout.tsx';

type Entry = [name: string, path: string];

/** Every screen of the design in one place, with the moments you would rarely meet by yourself. */
export function AllScreens() {
  const { draft, messages } = useStore();
  const project = itemsOf(draft, 'project')[0]?.id ?? '';
  const page = itemsOf(draft, 'page')[0]?.id ?? '';
  const role = itemsOf(draft, 'role')[0]?.id ?? '';
  const milestone = itemsOf(draft, 'milestone')[0]?.id ?? '';
  const groups: [name: string, entries: Entry[]][] = [
    [
      'Sign in',
      [
        ['Sign in', '/sign-in'],
        ['Signing in', '/sign-in?state=signing-in'],
        ['Wrong username or password', '/sign-in?state=wrong'],
        ['Too many wrong tries', '/sign-in?state=too-many'],
        ['Something went wrong', '/sign-in?state=failed'],
        ['After a long break', '/sign-in?state=signed-out'],
        ['Reset link sent', '/sign-in?state=link-sent'],
        ['No username yet', '/sign-in?state=no-username'],
        ['New password', '/new-password'],
        ['Password too short', '/new-password?state=short'],
        ['The two don’t match', '/new-password?state=different'],
        ['Saving the password', '/new-password?state=saving'],
        ['Saving didn’t work', '/new-password?state=failed'],
        ['Link expired', '/link-expired'],
        ['Check your email', '/link-expired?state=sent'],
      ],
    ],
    [
      'Start',
      [
        ['Dashboard', '/'],
        ['First day', '/?state=first-day'],
        ['The site can’t be reached', '/?state=not-reached'],
        ['No visitors yet, on the dashboard', '/?state=no-visitors'],
        ['Loading', '/?state=loading'],
        ['Content menu, for phones', '/content'],
        ['More menu, for phones', '/more'],
        ['Shared parts', '/parts'],
      ],
    ],
    [
      'Pages',
      [
        ['Pages', '/pages'],
        ['Page settings', `/pages/${page}/settings`],
        ['Sections of a page', `/pages/${page}`],
        ['Header', '/header-and-footer'],
        ['Footer', '/header-and-footer?tab=footer'],
        ['Announcement bar', '/header-and-footer?tab=bar'],
      ],
    ],
    [
      'Content',
      [
        ['Hero', '/hero'],
        ['About', '/about'],
        ['How I work', '/about?tab=how-i-work'],
        ['Projects', '/projects'],
        ['New project', '/projects/new'],
        ['One project', `/projects/${project}`],
        ['Case study', `/projects/${project}/case-study`],
        ['Skills', '/skills'],
        ['Languages', '/skills?tab=languages'],
        ['Experience', '/experience'],
        ['One role', `/experience/${role}`],
        ['Timeline', '/timeline'],
        ['One milestone', `/timeline/${milestone}`],
        ['Recognition', '/recognition'],
        ['Albums', '/gallery'],
        ['All photos', '/gallery?tab=photos'],
        ['Photos on the homepage', '/gallery?tab=homepage'],
        ['An upload failed', '/gallery?state=upload-failed'],
        ['Contact text', '/contact'],
        ['Contact form', '/contact?tab=form'],
        ['Where messages go', '/contact?tab=delivery'],
      ],
    ],
    [
      'Files and look',
      [
        ['Media', '/media'],
        ['Media as a list', '/media?look=list'],
        ['Files nobody uses', '/media?show=unused'],
        ['Storage nearly full', '/media?state=full'],
        ['Resume', '/resume'],
        ['Themes', '/theme'],
        ['Colours', '/theme?tab=colours'],
        ['Colour picker', '/theme?tab=colours&colour=forest'],
        ['Type and shape', '/theme?tab=shape'],
        ['Movement', '/movement'],
      ],
    ],
    [
      'Visitors',
      [
        ['Messages', '/messages'],
        ['One message', `/messages/${messages[0]?.id ?? ''}`],
        ['Spam', '/messages?show=spam'],
        ['The alert didn’t arrive', '/messages?state=alert-failed'],
        ['Search and sharing', '/search-and-sharing'],
        ['Whole site', '/search-and-sharing?tab=site'],
        ['Check', '/search-and-sharing?tab=check'],
        ['Visitor numbers', '/visitor-numbers'],
        ['Too few visitors', '/visitor-numbers?state=few'],
        ['No visitors yet', '/visitor-numbers?state=none'],
        ['Numbers didn’t load', '/visitor-numbers?state=failed'],
      ],
    ],
    [
      'Publishing',
      [
        ['Review changes', '/publish'],
        ['Preview the site', '/publish?show=site'],
        ['Publishing', '/publish?state=publishing'],
        ['Publishing failed', '/publish?state=failed'],
        ['Preview link turned off', '/publish?state=closed'],
        ['Published versions', '/history'],
      ],
    ],
    [
      'Safety',
      [
        ['Trash', '/trash-and-backup'],
        ['Backups', '/trash-and-backup?tab=backups'],
        ['Restoring a backup', '/trash-and-backup?tab=backups&state=restoring'],
        ['A backup failed', '/trash-and-backup?tab=backups&state=failed'],
        ['A file from somewhere else', '/trash-and-backup?tab=backups&state=wrong-file'],
        ['Settings', '/settings'],
        ['“Back soon” page', '/settings?state=back-soon-page'],
        ['Private page', '/settings?state=private-page'],
        ['Private page, wrong password', '/settings?state=private-page-wrong'],
        ['Private page, too many tries', '/settings?state=private-page-locked'],
        ['Page not found', '/settings?state=not-found-page'],
        ['Taking the site offline', '/settings?state=back-soon'],
        ['Changing the password', '/settings?state=password'],
        ['A sign-in from a new device', '/settings?state=new-device'],
        ['Deleting all content', '/settings?state=delete-all'],
      ],
    ],
  ];
  return (
    <Screen
      title="All screens"
      intro="Every screen of this admin, and the moments you would rarely meet by yourself."
      phone={{ back: '/more', tab: 'More' }}
    >
      <Notice>
        Some of these only show how a moment will look, such as “Publishing failed”. They change
        nothing.
      </Notice>
      <div className="grid items-start gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {groups.map(([name, entries]) => (
          <Panel key={name} title={name}>
            <ul className="flex flex-col">
              {entries.map(([text, path]) => (
                <li key={path}>
                  <Link to={path} className="link">
                    {text}
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
        ))}
      </div>
    </Screen>
  );
}
