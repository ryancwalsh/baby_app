import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { type TrackingLog } from '@/app/actions/tracking';
import { TrackingReportsPage } from '@/components/tracking-reports-page';

function pad(value: number) {
  return String(value).padStart(2, '0');
}

/**
 * A local time in December 2026, so the tests read the same in any time zone.
 */
function localTime(day: number, hours = 0, minutes = 0): Date {
  return new Date(`2026-12-${pad(day)}T${pad(hours)}:${pad(minutes)}`);
}

function at(day: number, hours: number, minutes = 0): string {
  return localTime(day, hours, minutes).toISOString();
}

const NOW = localTime(3, 9).getTime();

const LOG: TrackingLog = {
  bottles: [{ amountMilliliters: 150, drankMilliliters: 110, id: 1, note: '', preparedAt: at(3, 1, 55), resumedAt: null, touchedLipsAt: at(3, 2) }],
  diapers: [{ changedAt: at(2, 8), id: 1, kind: 'poop', note: '' }],
  medicines: [{ amountMilliliters: 2.5, givenAt: at(2, 20), id: 1, name: 'Acetaminophen', note: '' }],
  settings: {
    birthDate: null,
    dayEndsAt: '18:00',
    dayStartsAt: '06:30',
    dayTotalsFrom: 'midnight',
    predictionMethod: 'fixed',
    threeNapWakeWindowMinutes: [60, 60, 60, 60],
    twoNapWakeWindowMinutes: [60, 60, 60],
  },
  sleeps: [
    { endedAt: at(3, 1, 50), id: 1, note: '', startedAt: at(2, 19, 15) },
    { endedAt: at(3, 6, 40), id: 2, note: '', startedAt: at(3, 2, 25) },
  ],
};

vi.mock('@/components/login-guard', () => ({ LoginGuard: ({ children }: { readonly children: (secretHash: string) => React.ReactNode }) => children('hash') }));
vi.mock('@/hooks/use-tracking-log', () => ({ useTrackingLog: () => ({ error: null, log: LOG }) }));
vi.mock('@/hooks/use-now', () => ({ useNow: () => NOW }));

describe('the reports page', () => {
  afterEach(cleanup);

  it('sums up last night, with its fed waking', () => {
    render(<TrackingReportsPage />);

    expect(screen.getByText('Wakings').nextElementSibling?.textContent).toBe('1 (1 fed)');
    expect(screen.getAllByText('Drank at night')[0]?.nextElementSibling?.textContent).toBe('110 ml');
    expect(screen.getByText('Acetaminophen')).toBeTruthy();
  });

  it('charts a longer range when asked', () => {
    render(<TrackingReportsPage />);
    fireEvent.click(screen.getByRole('button', { name: '30d' }));

    expect(screen.getByRole('button', { name: '30d' }).getAttribute('aria-pressed')).toBe('true');
  });
});
