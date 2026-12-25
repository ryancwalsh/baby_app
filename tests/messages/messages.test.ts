// @vitest-environment node
import { type Client, createClient, type InValue } from '@libsql/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { deleteMessage, editMessage, listMessages, listUnreadMessages, markMessagesRead, type Message, sendMessage } from '@/storage/messages';
import { MIGRATIONS } from '@/storage/migrations';
import { getUser, type User } from '@/storage/users';

const database = vi.hoisted(() => ({ client: null as Client | null }));

vi.mock('@/storage/database', () => ({
  query: async (sql: string, args: InValue[] = []) => database.client?.execute({ args, sql }),
}));

const HOUR_MILLISECONDS = 60 * 60 * 1_000;

async function getParent(id: number): Promise<User> {
  const user = await getUser(id);
  if (user === null) {
    throw new Error(`There is no user ${id}.`);
  }

  return user;
}

async function getOnlyMessage(): Promise<Message> {
  const [message] = await listMessages();
  if (message === undefined) {
    throw new Error('There is no message.');
  }

  return message;
}

describe('messages', () => {
  let ryan: User;
  let katie: User;

  beforeEach(async () => {
    vi.useFakeTimers({ now: new Date('2026-12-25T12:00:00.000Z'), toFake: ['Date'] });
    database.client = createClient({ url: ':memory:' });
    for (const migration of MIGRATIONS) {
      for (const statement of migration.statements) {
        await database.client.execute(statement);
      }
    }

    ryan = await getParent(1);
    katie = await getParent(2);
    await sendMessage(ryan, 'Bottle at noon');
  });

  afterEach(() => {
    database.client?.close();
    vi.useRealTimers();
  });

  it('lets only the sender edit a message', async () => {
    const message = await getOnlyMessage();

    expect((await editMessage(katie.id, message.id, 'Changed')).error).not.toBeNull();
    expect((await getOnlyMessage()).body).toBe('Bottle at noon');

    expect(await editMessage(ryan.id, message.id, ' Bottle at one ')).toEqual({ error: null });
    expect((await getOnlyMessage()).body).toBe('Bottle at one');
  });

  it('makes an edited message unread again', async () => {
    const message = await getOnlyMessage();
    await markMessagesRead(katie.id);
    expect(await listUnreadMessages(katie.id)).toHaveLength(0);

    await editMessage(ryan.id, message.id, 'Bottle at one');
    expect((await listUnreadMessages(katie.id)).map((unread) => unread.body)).toEqual(['Bottle at one']);
  });

  it('refuses to edit a message down to nothing', async () => {
    const message = await getOnlyMessage();

    expect((await editMessage(ryan.id, message.id, '  ')).error).not.toBeNull();
    expect((await getOnlyMessage()).body).toBe('Bottle at noon');
  });

  it('lets only the sender delete a message', async () => {
    const message = await getOnlyMessage();

    await deleteMessage(katie.id, message.id);
    expect(await listMessages()).toHaveLength(1);

    await deleteMessage(ryan.id, message.id);
    expect(await listMessages()).toHaveLength(0);
  });

  it('deletes a message 48 hours after it was read, and keeps an unread one', async () => {
    await markMessagesRead(katie.id);
    await sendMessage(ryan, 'Unread');

    vi.setSystemTime(Date.now() + 47 * HOUR_MILLISECONDS);
    expect(await listMessages()).toHaveLength(2);

    vi.setSystemTime(Date.now() + HOUR_MILLISECONDS);
    expect((await listUnreadMessages(katie.id)).map((message) => message.body)).toEqual(['Unread']);
    expect((await database.client?.execute('SELECT id FROM messages'))?.rows).toHaveLength(1);
  });
});
