import { ToastPlace } from '@portfolio/admin-ui';
import { CircleCheck } from 'lucide-react';
import { useEffect } from 'react';
import { createBrowserRouter, Outlet, RouterProvider } from 'react-router';
import { AboutScreen } from './screens/About.tsx';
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
import { Pages } from './screens/Pages.tsx';
import { NewProject, ProjectScreen } from './screens/Project.tsx';
import { Projects } from './screens/Projects.tsx';
import { Ready } from './screens/Ready.tsx';
import { Recognition } from './screens/Recognition.tsx';
import { ResumeScreen } from './screens/Resume.tsx';
import { Sections } from './screens/Sections.tsx';
import { Skills } from './screens/Skills.tsx';
import { ThemeScreen } from './screens/Theme.tsx';
import { Timeline } from './screens/Timeline.tsx';
import { start } from './store/store.ts';
import { Shell } from './ui/Layout.tsx';

function Root() {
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
      children: [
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
