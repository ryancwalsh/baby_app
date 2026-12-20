import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TrackingAction } from '@/components/bottom-nav-actions';
import { DAY_CALENDAR_HREF, TRACKING_LIST_HREF } from '@/hooks/use-tracking-view';

const navigation = vi.hoisted(() => ({ pathname: '/' }));

vi.mock('next/navigation', () => ({
  usePathname: () => navigation.pathname,
}));

vi.mock('@/app/actions/lullaby', () => ({ getLullabiesAction: vi.fn(async () => []) }));

function getHref() {
  return screen.getByRole('link', { name: 'Tracking log' }).getAttribute('href');
}

describe('the notepad button above the Track tab', () => {
  beforeEach(() => {
    window.localStorage.clear();
    navigation.pathname = '/';
  });

  afterEach(cleanup);

  it('opens the day calendar on a phone that has opened neither view', () => {
    render(<TrackingAction />);

    expect(getHref()).toBe(DAY_CALENDAR_HREF);
  });

  it('opens the tracking list once the tracking list has been open, even after a reload', () => {
    navigation.pathname = TRACKING_LIST_HREF;
    render(<TrackingAction />);
    cleanup();

    navigation.pathname = '/';
    render(<TrackingAction />);

    expect(getHref()).toBe(TRACKING_LIST_HREF);
  });

  it('goes back to the day calendar once that has been open again', () => {
    navigation.pathname = TRACKING_LIST_HREF;
    const { rerender } = render(<TrackingAction />);

    navigation.pathname = DAY_CALENDAR_HREF;
    rerender(<TrackingAction />);
    navigation.pathname = '/';
    rerender(<TrackingAction />);

    expect(getHref()).toBe(DAY_CALENDAR_HREF);
  });

  it('opens the tracking list from the day calendar, and the day calendar from the tracking list', () => {
    navigation.pathname = DAY_CALENDAR_HREF;
    const { rerender } = render(<TrackingAction />);

    expect(getHref()).toBe(TRACKING_LIST_HREF);

    navigation.pathname = TRACKING_LIST_HREF;
    rerender(<TrackingAction />);

    expect(getHref()).toBe(DAY_CALENDAR_HREF);
  });
});
