'use server';

import { requireUser } from '@/auth/login';
import { deleteMessage, editMessage, listMessages, listUnreadMessages, markMessageRead, markMessagesRead, type Message, sendMessage } from '@/storage/messages';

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

export async function editMessageAction(secretHash: string, userId: number, messageId: number, body: string): Promise<{ error: null | string }> {
  const user = await requireUser(secretHash, userId);

  return editMessage(user.id, messageId, body);
}

export async function deleteMessageAction(secretHash: string, userId: number, messageId: number) {
  const user = await requireUser(secretHash, userId);

  await deleteMessage(user.id, messageId);
}

export async function listUnreadMessagesAction(secretHash: string, userId: number): Promise<Message[]> {
  const user = await requireUser(secretHash, userId);

  return listUnreadMessages(user.id);
}

export async function markMessageReadAction(secretHash: string, userId: number, messageId: number) {
  const user = await requireUser(secretHash, userId);

  await markMessageRead(user.id, messageId);
}
