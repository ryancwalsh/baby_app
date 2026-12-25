import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { listUnreadMessagesAction } from '@/app/actions/messages';
import { UnreadMessagesBanner } from '@/components/unread-messages-banner';

const navigation = vi.hoisted(() => ({ pathname: '/' }));

vi.mock('@/app/actions/messages', () => ({
  listUnreadMessagesAction: vi.fn(),
  markMessageReadAction: vi.fn(async () => {}),
}));

vi.mock('next/navigation', () => ({ usePathname: () => navigation.pathname, useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/hooks/use-current-user', () => ({ useCurrentUser: () => ({ user: { id: 2, name: 'Katie', role: 'parent' } }) }));
vi.mock('@/hooks/use-local-storage', () => ({ useLocalStorage: () => ({ value: 'hash' }) }));

const MESSAGE = { body: 'Bottle at noon', createdAt: '2026-12-25T12:00:00.000Z', id: 7, readAt: null, senderName: 'Ryan', senderUserId: 1 };

describe('UnreadMessagesBanner', () => {
  afterEach(() => {
    cleanup();
    navigation.pathname = '/';
    vi.clearAllMocks();
  });

  it('leaves the fetching to the messages page while that is open', () => {
    navigation.pathname = '/messages';
    render(<UnreadMessagesBanner />);
    document.dispatchEvent(new Event('visibilitychange'));

    expect(listUnreadMessagesAction).not.toHaveBeenCalled();
  });

  it('shows a message again when it is edited after being marked read', async () => {
    vi.mocked(listUnreadMessagesAction).mockResolvedValue([MESSAGE]);
    render(<UnreadMessagesBanner />);
    await screen.findByText('Bottle at noon');

    vi.mocked(listUnreadMessagesAction).mockResolvedValue([]);
    const callsBeforeDismissing = vi.mocked(listUnreadMessagesAction).mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'Mark as read' }));
    await waitFor(() => expect(vi.mocked(listUnreadMessagesAction).mock.calls.length).toBeGreaterThan(callsBeforeDismissing));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    vi.mocked(listUnreadMessagesAction).mockResolvedValue([{ ...MESSAGE, body: 'Bottle at one' }]);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(await screen.findByText('Bottle at one')).toBeTruthy();
  });
});
