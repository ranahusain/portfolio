import { dayIn, type Site } from '@portfolio/content';
import { useSyncExternalStore } from 'react';

const never = () => () => {};

/** The day it is now. A ready page first shows the day it was made, so waking it up finds the same text. */
export const useToday = ({ today, timeZone }: Site) =>
  useSyncExternalStore(
    never,
    () => dayIn(timeZone),
    () => today,
  );
