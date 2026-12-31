import { Button, ToastPlace } from '@portfolio/admin-ui';
import { CircleCheck } from 'lucide-react';
import { useEffect } from 'react';
import { createBrowserRouter, Outlet, RouterProvider, useNavigate } from 'react-router';
import { AboutScreen } from './screens/About.tsx';
import { AllScreens } from './screens/AllScreens.tsx';
import { CaseStudy } from './screens/CaseStudy.tsx';
import { ContactScreen } from './screens/Contact.tsx';
import { ContentMenu, Dashboard, MoreMenu } from './screens/Dashboard.tsx';
import { Experience } from './screens/Experience.tsx';
import { Gallery } from './screens/Gallery.tsx';
import { HeaderFooter } from './screens/HeaderFooter.tsx';
import { HeroScreen } from './screens/Hero.tsx';
import { MediaScreen } from './screens/Media.tsx';
import { Messages } from './screens/Messages.tsx';
import { MovementScreen } from './screens/Movement.tsx';
import { Numbers } from './screens/Numbers.tsx';
import { Pages } from './screens/Pages.tsx';
import { Parts } from './screens/Parts.tsx';
import { NewProject, ProjectScreen } from './screens/Project.tsx';
import { Projects } from './screens/Projects.tsx';
import { History, Publish } from './screens/Publish.tsx';
import { Ready } from './screens/Ready.tsx';
import { Recognition } from './screens/Recognition.tsx';
import { ResumeScreen } from './screens/Resume.tsx';
import { Sections } from './screens/Sections.tsx';
import { SettingsScreen } from './screens/Settings.tsx';
import { Sharing } from './screens/Sharing.tsx';
import { LinkExpired, NewPassword, SignIn } from './screens/SignIn.tsx';
import { Skills } from './screens/Skills.tsx';
import { ThemeScreen } from './screens/Theme.tsx';
import { Timeline } from './screens/Timeline.tsx';
import { Trash } from './screens/Trash.tsx';
import { start, useStore } from './store/store.ts';
import { Screen, Shell } from './ui/Layout.tsx';

/** Light, dark, or the same as the device. */
function useLook() {
  const { prefs } = useStore();
  const { look } = prefs;
  useEffect(() => {
    const device = matchMedia('(prefers-color-scheme: dark)');
    const show = () => {
      const dark = look === 'dark' || (look === 'device' && device.matches);
      document.documentElement.toggleAttribute('data-dark-admin', dark);
    };
    show();
    device.addEventListener('change', show);
    return () => device.removeEventListener('change', show);
  }, [look]);
}

function Missing() {
  const go = useNavigate();
  return (
    <Screen title="This page isn’t here" phone={{ back: '/' }}>
      <p>The address may be old or mistyped.</p>
      <Button look="main" className="self-start" onClick={() => go('/')}>
        Go to the dashboard
      </Button>
    </Screen>
  );
}

/** Shown when a screen breaks. The draft is kept in the browser all the time. */
function Broken() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-[480px] flex-col justify-center gap-4 p-6">
      <h1>This screen didn’t open</h1>
      <p>Your draft is safe. Open the screen again, or go back to the dashboard.</p>
      <div className="flex flex-wrap gap-3">
        <Button look="main" onClick={() => location.reload()}>
          Try again
        </Button>
        <Button onClick={() => location.assign('/admin/')}>Go to the dashboard</Button>
      </div>
    </main>
  );
}

function Root() {
  useLook();
  return (
    <ToastPlace icon={CircleCheck}>
      <Outlet />
    </ToastPlace>
  );
}

const router = createBrowserRouter(
  [
    {
      element: <Root />,
      errorElement: <Broken />,
      children: [
        { path: 'sign-in', element: <SignIn /> },
        { path: 'new-password', element: <NewPassword /> },
        { path: 'link-expired', element: <LinkExpired /> },
        {
          element: (
            <Ready>
              <Shell />
            </Ready>
          ),
          children: [
            { index: true, element: <Dashboard /> },
            { path: 'content', element: <ContentMenu /> },
            { path: 'more', element: <MoreMenu /> },
            { path: 'pages', element: <Pages /> },
            { path: 'pages/:page/settings', element: <Pages /> },
            { path: 'pages/:page/:section?', element: <Sections /> },
            { path: 'header-and-footer', element: <HeaderFooter /> },
            { path: 'hero', element: <HeroScreen /> },
            { path: 'about', element: <AboutScreen /> },
            { path: 'projects', element: <Projects /> },
            { path: 'projects/new', element: <NewProject /> },
            { path: 'projects/:id', element: <ProjectScreen /> },
            { path: 'projects/:id/case-study/:block?', element: <CaseStudy /> },
            { path: 'skills/:id?', element: <Skills /> },
            { path: 'experience/:id?', element: <Experience /> },
            { path: 'timeline/:id?', element: <Timeline /> },
            { path: 'recognition/:id?', element: <Recognition /> },
            { path: 'gallery/:album?/:photo?', element: <Gallery /> },
            { path: 'contact', element: <ContactScreen /> },
            { path: 'media', element: <MediaScreen /> },
            { path: 'resume', element: <ResumeScreen /> },
            { path: 'theme', element: <ThemeScreen /> },
            { path: 'movement', element: <MovementScreen /> },
            { path: 'messages/:id?', element: <Messages /> },
            { path: 'search-and-sharing', element: <Sharing /> },
            { path: 'visitor-numbers', element: <Numbers /> },
            { path: 'publish', element: <Publish /> },
            { path: 'history/:id?', element: <History /> },
            { path: 'trash-and-backup', element: <Trash /> },
            { path: 'settings', element: <SettingsScreen /> },
            { path: 'all-screens', element: <AllScreens /> },
            { path: 'parts', element: <Parts /> },
            { path: '*', element: <Missing /> },
          ],
        },
      ],
    },
  ],
  { basename: '/admin' },
);

export function App() {
  useEffect(start, []);
  return <RouterProvider router={router} />;
}
