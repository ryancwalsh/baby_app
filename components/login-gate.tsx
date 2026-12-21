'use client';

import { useEffect, useState, useTransition } from 'react';

import { listUsersAction, logInAction } from '@/app/actions/login';
import { hashPassword } from '@/auth/hash-password';
import { type User } from '@/storage/users';

/**
 * The password is hashed here and only the hash is sent, but the check that
 * matters happens on the server: every device action verifies the hash again.
 * This form is the convenience, not the lock.
 *
 * Choosing who is logging in is required alongside the password.
 */
export function LoginGate({ onUnlock }: { readonly onUnlock: (hash: string, user: User) => void }) {
  const [password, setPassword] = useState('');
  const [users, setUsers] = useState<null | User[]>(null);
  const [userId, setUserId] = useState<null | number>(null);
  const [error, setError] = useState<null | string>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    async function load() {
      try {
        setUsers(await listUsersAction());
      } catch {
        setError('Could not load who can log in.');
      }
    }

    load();
  }, []);

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    if (userId !== null) {
      startTransition(async () => {
        const hash = await hashPassword(password);
        const result = await logInAction(hash, userId);

        if (result.isLoggedIn && result.user !== null) {
          onUnlock(hash, result.user);
        } else {
          setError(result.lockedForSeconds === null ? 'That password did not work.' : `Too many attempts. Try again in ${Math.ceil(result.lockedForSeconds / 60)} minutes.`);
          setPassword('');
        }
      });
    }
  }

  return (
    <form className="flex flex-col gap-3" onSubmit={handleSubmit}>
      <fieldset className="flex flex-col gap-2" disabled={isPending}>
        <legend className="text-muted mb-1 font-semibold">Who are you?</legend>
        {users === null && error === null && <p className="text-faint text-sm">Loading…</p>}
        {users?.map((user) => (
          <label className="border-foreground/15 flex items-center gap-3 rounded-2xl border px-5 py-3" key={user.id}>
            <input checked={userId === user.id} className="size-5" name="user" onChange={() => setUserId(user.id)} type="radio" value={user.id} />
            {user.name}
          </label>
        ))}
      </fieldset>
      <label className="text-muted font-semibold" htmlFor="password">
        Password
      </label>
      <input
        autoComplete="current-password"
        className="border-foreground/15 bg-foreground/2 dark:bg-black rounded-2xl border px-5 py-4 disabled:opacity-60"
        disabled={isPending}
        id="password"
        onChange={(event) => setPassword(event.target.value)}
        type="password"
        value={password}
      />
      {error !== null && <p className="text-sm text-accent">{error}</p>}
      <button
        className="border-foreground/15 bg-foreground/2 dark:bg-black rounded-2xl border px-5 py-4 font-semibold disabled:opacity-40"
        disabled={isPending || password === '' || userId === null}
        type="submit"
      >
        {isPending ? 'Checking…' : 'Unlock'}
      </button>
    </form>
  );
}
