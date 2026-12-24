import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getTrackingLogAction, getTrackingSummaryAction } from '@/app/actions/tracking';
import { TrackTiles } from '@/components/track-tiles';
import { TrackingList } from '@/components/tracking-list';
import { type TrackingSettings } from '@/storage/tracking-types';

vi.mock('@/app/actions/tracking', () => ({
  getTrackingLogAction: vi.fn(),
  getTrackingSummaryAction: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ back: vi.fn(), push: vi.fn(), replace: vi.fn() }),
}));

function at(time: string): string {
  return new Date(`2026-12-20T${time}:00`).toISOString();
}

const SLEEPS = [
  { endedAt: at('13:23'), id: 2, note: '', startedAt: at('13:10') },
  { endedAt: at('08:30'), id: 1, note: '', startedAt: at('00:30') },
];

const SETTINGS: TrackingSettings = {
  birthDate: null,
  dayEndsAt: '18:00',
  dayStartsAt: '06:30',
  dayTotalsFrom: 'midnight',
  predictionMethod: 'fixed',
  threeNapWakeWindowMinutes: [60, 60, 60, 60],
  twoNapWakeWindowMinutes: [100, 120, 140],
};

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(at('14:00')), shouldAdvanceTime: true });
  window.localStorage.clear();
  window.localStorage.setItem('baby-app-clock-format', '24');
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('the sleep tile', () => {
  it('shows the next sleep of a 2-nap day, and the bottle tile shows no prediction', async () => {
    vi.mocked(getTrackingSummaryAction).mockResolvedValue({
      latestBottle: { amountMilliliters: 90, drankMilliliters: null, id: 7, note: '', preparedAt: at('13:30'), resumedAt: null, touchedLipsAt: null },
      latestDiaper: null,
      latestMedicine: null,
      recentSleeps: SLEEPS,
      settings: SETTINGS,
    });
    render(<TrackTiles secretHash="hash" />);
    await screen.findByText('Bottle');

    expect(screen.getAllByText(/^Next:/u).map((element) => element.textContent)).toEqual([expect.stringMatching(/\(in 1h 23m\)$/u)]);
    expect(screen.queryByRole('table')).toBeNull();
  });
});

describe('the tracking list', () => {
  it('shows above each sleep how long he was awake after it', async () => {
    vi.mocked(getTrackingLogAction).mockResolvedValue({ bottles: [], diapers: [], medicines: [], settings: SETTINGS, sleeps: SLEEPS });
    render(<TrackingList secretHash="hash" />);
    await screen.findByText(/13m, woke/u);

    expect(screen.getAllByRole('listitem').map((element) => element.textContent)).toEqual([
      expect.stringMatching(/\(awake 37m\).*Sleep 13m, woke /u),
      expect.stringMatching(/\(awake 4h 40m\).*Sleep 8h 0m, woke /u),
    ]);
  });
});
