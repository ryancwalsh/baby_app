'use client';

import { useCallback } from 'react';

import { useLocalStorage } from '@/hooks/use-local-storage';

const TRACKING_VIEW_KEY = 'baby-app-tracking-view';

export const DAY_CALENDAR_HREF = '/tracking/day';
export const TRACKING_LIST_HREF = '/tracking/list';
export const TRACKING_REPORTS_HREF = '/tracking/reports';

/**
 * The ways of looking back at what was tracked, in the order they are offered. The day calendar is the default.
 */
export const TRACKING_VIEWS = [
  { href: DAY_CALENDAR_HREF, label: 'Day calendar', view: 'day' },
  { href: TRACKING_LIST_HREF, label: 'Tracking list', view: 'list' },
  { href: TRACKING_REPORTS_HREF, label: 'Reports', view: 'reports' },
] as const;

export type TrackingView = (typeof TRACKING_VIEWS)[number]['view'];

/**
 * Which of them the notepad button above the Track tab opens: whichever was last open on this phone.
 */
export function useTrackingView() {
  const { store, value } = useLocalStorage(TRACKING_VIEW_KEY);
  const trackingView = TRACKING_VIEWS.find(({ view }) => view === value) ?? TRACKING_VIEWS[0];

  const setTrackingView = useCallback(
    (next: TrackingView) => {
      store(next);
    },
    [store],
  );

  return {
    setTrackingView,
    trackingView: trackingView.view,
    trackingViewHref: trackingView.href,
  };
}
