'use server';

import { attemptLogin, type LoginAttempt } from '@/auth/login';
import { getUser, listUsers, type User } from '@/storage/users';

export type LoginResult = LoginAttempt & {
  user: null | User;
};

/**
 * Takes the hash the browser computed, never the password itself, and the user chosen beside it. Returning a result rather than throwing keeps a wrong password an ordinary answer, and carries the lockout so the form can say why it is refusing. A user who does not exist fails the login just as a wrong password does.
 */
export async function logInAction(secretHash: string, userId: number): Promise<LoginResult> {
  const attempt = await attemptLogin(secretHash);
  const user = attempt.isLoggedIn ? await getUser(userId) : null;

  return attempt.isLoggedIn && user === null ? { isLoggedIn: false, lockedForSeconds: null, user: null } : { ...attempt, user };
}

/**
 * The names offered at login, before any password, so this one asks for none. It gives away only who can be chosen.
 */
export async function listUsersAction(): Promise<User[]> {
  return listUsers();
}
