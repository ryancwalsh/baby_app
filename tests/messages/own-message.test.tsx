import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { deleteMessageAction, editMessageAction } from '@/app/actions/messages';
import { OwnMessage } from '@/components/own-message';

vi.mock('@/app/actions/messages', () => ({
  deleteMessageAction: vi.fn(async () => {}),
  editMessageAction: vi.fn(async () => ({ error: null })),
}));

vi.mock('@/hooks/use-current-user', () => ({ useCurrentUser: () => ({ user: { id: 1, name: 'Ryan', role: 'parent' } }) }));

const MESSAGE = { body: 'Bottle at noon', createdAt: '2026-12-25T12:00:00.000Z', id: 7, readAt: null, senderName: 'Ryan', senderUserId: 1 };

describe('OwnMessage', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('saves an edited message', async () => {
    const onChanged = vi.fn(async () => {});
    render(<OwnMessage message={MESSAGE} onChanged={onChanged} secretHash="hash" />);

    fireEvent.click(screen.getByRole('button', { name: 'Edit message' }));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Bottle at one' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(editMessageAction).toHaveBeenCalledWith('hash', 1, 7, 'Bottle at one');
  });

  it('asks before deleting', async () => {
    const onChanged = vi.fn(async () => {});
    render(<OwnMessage message={MESSAGE} onChanged={onChanged} secretHash="hash" />);

    fireEvent.click(screen.getByRole('button', { name: 'Delete message' }));
    expect(deleteMessageAction).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(deleteMessageAction).toHaveBeenCalledWith('hash', 1, 7);
  });
});
