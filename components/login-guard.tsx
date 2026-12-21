'use client';

import { useCallback, useEffect, useState } from 'react';

import { logInAction } from '@/app/actions/login';
import { LoginGate } from '@/components/login-gate';
import { useCurrentUser } from '@/hooks/use-current-user';
import { useLocalStorage } from '@/hooks/use-local-storage';

export const SECRET_HASH_KEY = 'baby-app-secret-hash';

/**
 * The hash the server last accepted. Every tab has its own guard, and each
 * mounts afresh on arrival, so without this every tab change showed
 * "Unlocking…" for a round trip through the tunnel before anything else could
 * start. It is still checked again on every arrival; this only lets the page
 * get on with it meanwhile. A module variable, so a reload forgets it.
 */
let acceptedSecretHash: null | string = null;

/**
 * Nothing about the room is fetched until the password has been accepted, so an
 * unlocked page never reveals device state — and the actions themselves check
 * the hash again, because a client-side gate alone would be decoration.
 *
 * The password is checked on its own, before any device is read, so that a
 * camera or plug that is merely having a bad day cannot be mistaken for a bad
 * password and log someone out of the app.
 *
 * The user chosen at login is checked with it, and a hash stored without one is signed out by `SignOutWithoutUser`, so a login form always follows.
 */
export function LoginGuard({ children }: { readonly children: (secretHash: string) => React.ReactNode }) {
  const { isLoaded, store, value: secretHash } = useLocalStorage(SECRET_HASH_KEY);
  const { isLoaded: isUserLoaded, setUser, user } = useCurrentUser();
  const userId = user?.id ?? null;
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [error, setError] = useState<null | string>(null);

  const check = useCallback(
    async (hash: string, checkedUserId: number) => {
      const attempt = await logInAction(hash, checkedUserId);

      if (attempt.isLoggedIn) {
        acceptedSecretHash = hash;
        setIsLoggedIn(true);
      } else if (attempt.lockedForSeconds === null) {
        acceptedSecretHash = null;
        store(null);
        setUser(null);
        setError('That login is no longer valid.');
      } else {
        /**
         * Locked out, not wrong: keep the stored hash so a wait is enough.
         */
        setError(`Too many attempts. Try again in ${Math.ceil(attempt.lockedForSeconds / 60)} minutes.`);
      }
    },
    [setUser, store],
  );

  useEffect(() => {
    if (isLoaded && secretHash !== null && secretHash !== undefined && userId !== null) {
      /**
       * The rule fires on `check` because it sets state, but that write happens
       * after an await, once the server has answered — this is fetching on
       * mount, not a synchronous cascade.
       */
      check(secretHash, userId);
    }
  }, [check, isLoaded, secretHash, userId]);

  if (!isLoaded || !isUserLoaded) {
    return null;
  }

  if (secretHash === null || secretHash === undefined || user === null) {
    return (
      <div className="flex flex-col gap-3">
        {error !== null && <p className="text-sm text-accent">{error}</p>}
        <LoginGate
          onUnlock={(hash, chosenUser) => {
            setUser(chosenUser);
            store(hash);
          }}
        />
      </div>
    );
  }

  if (isLoggedIn || acceptedSecretHash === secretHash) {
    return children(secretHash);
  }

  return <p className="text-muted text-sm">{error ?? 'Unlocking…'}</p>;
}
