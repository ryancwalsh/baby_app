'use server';

import { requireUser } from '@/auth/login';
import { countUnreadMessages, listMessages, markMessagesRead, type Message, sendMessage } from '@/storage/messages';

/**
 * Server actions can be called by anyone who finds them, so each one checks the login again.
 */

/**
 * Opening the messages counts as reading them, so the list comes back with this person's unread ones marked read. They are between the parents, so a sitter gets none.
 */
export async function readMessagesAction(secretHash: string, userId: number): Promise<Message[]> {
  const user = await requireUser(secretHash, userId);
  let messages: Message[] = [];

  if (user.role === 'parent') {
    await markMessagesRead(user.id);
    messages = await listMessages();
  }

  return messages;
}

export async function sendMessageAction(secretHash: string, userId: number, body: string): Promise<{ error: null | string }> {
  const user = await requireUser(secretHash, userId);

  return sendMessage(user, body);
}

export async function countUnreadMessagesAction(secretHash: string, userId: number): Promise<number> {
  const user = await requireUser(secretHash, userId);

  return countUnreadMessages(user.id);
}
