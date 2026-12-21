'use client';

import { useEffect, useState } from 'react';

import { listUsersAction } from '@/app/actions/login';
import { SECRET_HASH_KEY } from '@/components/login-guard';
import { useCurrentUser } from '@/hooks/use-current-user';
import { useLocalStorage } from '@/hooks/use-local-storage';
import { type User } from '@/storage/users';

/**
 * Anyone logged in can switch who they are on this phone, since the user is self-declared and the shared password is the only thing checked. Logging out forgets both the hash and the user.
 */
export function UserSwitcher() {
  const [users, setUsers] = useState<null | User[]>(null);
  const [error, setError] = useState<null | string>(null);
  const { store } = useLocalStorage(SECRET_HASH_KEY);
  const { setUser, user: currentUser } = useCurrentUser();

  useEffect(() => {
    async function load() {
      try {
        setUsers(await listUsersAction());
      } catch {
        setError('Could not load the users.');
      }
    }

    load();
  }, []);

  return (
    <div className="flex flex-col gap-4">
      <fieldset className="flex flex-col gap-2">
        <legend className="text-muted mb-1 text-sm">Who is using this phone</legend>
        {users === null && error === null && <p className="text-faint text-sm">Loading…</p>}
        {error !== null && <p className="text-sm text-accent">{error}</p>}
        {users?.map((user) => (
          <label className="border-foreground/15 flex items-center gap-3 rounded-2xl border px-5 py-3" key={user.id}>
            <input checked={currentUser?.id === user.id} className="size-5" name="current-user" onChange={() => setUser(user)} type="radio" value={user.id} />
            {user.name}
          </label>
        ))}
      </fieldset>
      <button
        className="border-foreground/15 text-muted rounded-2xl border px-5 py-3"
        onClick={() => {
          store(null);
          setUser(null);
        }}
        type="button"
      >
        Log out
      </button>
    </div>
  );
}
