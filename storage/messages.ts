import { query } from '@/storage/database';
import { getUser, type User } from '@/storage/users';

export type Message = {
  body: string;
  createdAt: string;
  id: number;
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

/**
 * Every message between the parents, newest first.
 */
export async function listMessages(): Promise<Message[]> {
  const result = await query(
    `SELECT messages.id, messages.body, messages.created_at, messages.sender_user_id, users.name AS sender_name
    FROM messages JOIN users ON users.id = messages.sender_user_id
    ORDER BY messages.created_at DESC, messages.id DESC`,
  );

  return result.rows.map((row) => ({
    body: String(row.body),
    createdAt: String(row.created_at),
    id: Number(row.id),
    senderName: String(row.sender_name),
    senderUserId: Number(row.sender_user_id),
  }));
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

export async function countUnreadMessages(userId: number): Promise<number> {
  const [row] = (await query('SELECT COUNT(*) AS count FROM messages WHERE recipient_user_id = ? AND read_at IS NULL', [userId])).rows;

  return Number(row?.count ?? 0);
}

export async function markMessagesRead(userId: number) {
  await query('UPDATE messages SET read_at = ? WHERE recipient_user_id = ? AND read_at IS NULL', [new Date().toISOString(), userId]);
}
