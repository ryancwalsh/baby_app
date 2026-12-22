import { query } from '@/storage/database';
import { getUser, type User } from '@/storage/users';

export type Message = {
  body: string;
  createdAt: string;
  id: number;
  /**
   * When the recipient read it, or null while they have not.
   */
  readAt: null | string;
  senderName: string;
  senderUserId: number;
};

export const MAXIMUM_MESSAGE_LENGTH = 4_000;

/**
 * Messages go between the parents only, so the recipient is always the other parent.
 */
async function getOtherParent(user: User): Promise<null | User> {
  const [row] = (await query("SELECT id FROM users WHERE role = 'parent' AND id != ? ORDER BY id LIMIT 1", [user.id])).rows;

  return row === undefined ? null : getUser(Number(row.id));
}

const MESSAGE_COLUMNS = 'messages.id, messages.body, messages.created_at, messages.read_at, messages.sender_user_id, users.name AS sender_name';

function toMessage(row: Record<string, unknown>): Message {
  return {
    body: String(row.body),
    createdAt: String(row.created_at),
    id: Number(row.id),
    readAt: row.read_at === null ? null : String(row.read_at),
    senderName: String(row.sender_name),
    senderUserId: Number(row.sender_user_id),
  };
}

/**
 * Every message between the parents, oldest first, like a conversation.
 */
export async function listMessages(): Promise<Message[]> {
  const result = await query(
    `SELECT ${MESSAGE_COLUMNS}
    FROM messages JOIN users ON users.id = messages.sender_user_id
    ORDER BY messages.created_at ASC, messages.id ASC`,
  );

  return result.rows.map(toMessage);
}

/**
 * The messages sent to this person that they have not read yet, oldest first.
 */
export async function listUnreadMessages(userId: number): Promise<Message[]> {
  const result = await query(
    `SELECT ${MESSAGE_COLUMNS}
    FROM messages JOIN users ON users.id = messages.sender_user_id
    WHERE messages.recipient_user_id = ? AND messages.read_at IS NULL
    ORDER BY messages.created_at ASC, messages.id ASC`,
    [userId],
  );

  return result.rows.map(toMessage);
}

export async function sendMessage(sender: User, body: string): Promise<{ error: null | string }> {
  const trimmed = body.trim();
  const recipient = sender.role === 'parent' ? await getOtherParent(sender) : null;
  let error: null | string = null;

  if (recipient === null) {
    error = 'Messages are only between Ryan and Katie.';
  } else if (trimmed === '') {
    error = 'Write a message first.';
  } else if (trimmed.length > MAXIMUM_MESSAGE_LENGTH) {
    error = `Keep it under ${MAXIMUM_MESSAGE_LENGTH} characters.`;
  } else {
    await query('INSERT INTO messages (sender_user_id, recipient_user_id, body, created_at) VALUES (?, ?, ?, ?)', [sender.id, recipient.id, trimmed, new Date().toISOString()]);
  }

  return { error };
}

/**
 * Only a message sent to this person, so one parent cannot mark the other's messages read.
 */
export async function markMessageRead(userId: number, messageId: number) {
  await query('UPDATE messages SET read_at = ? WHERE id = ? AND recipient_user_id = ? AND read_at IS NULL', [new Date().toISOString(), messageId, userId]);
}

export async function markMessagesRead(userId: number) {
  await query('UPDATE messages SET read_at = ? WHERE recipient_user_id = ? AND read_at IS NULL', [new Date().toISOString(), userId]);
}
