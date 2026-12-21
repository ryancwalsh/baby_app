import { query } from '@/storage/database';

export type UserRole = 'parent' | 'sitter';

export type User = {
  id: number;
  name: string;
  /**
   * The label on this person's settings tab.
   */
  nickname: string;
  role: UserRole;
};

function toUser(row: Record<string, unknown>): User {
  return { id: Number(row.id), name: String(row.name), nickname: String(row.nickname), role: row.role === 'parent' ? 'parent' : 'sitter' };
}

export async function listUsers(): Promise<User[]> {
  const result = await query('SELECT id, name, nickname, role FROM users ORDER BY id');

  return result.rows.map((row) => toUser(row));
}

export async function getUser(userId: number): Promise<null | User> {
  const [row] = (await query('SELECT id, name, nickname, role FROM users WHERE id = ?', [userId])).rows;

  return row === undefined ? null : toUser(row);
}
