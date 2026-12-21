'use client';

import { useEffect } from 'react';

import { SECRET_HASH_KEY } from '@/components/login-guard';
import { useCurrentUser } from '@/hooks/use-current-user';
import { useLocalStorage } from '@/hooks/use-local-storage';

/**
 * Choosing who you are became part of logging in, so a phone that logged in before then, with a stored hash but no user, is signed out on whichever page it opens, rather than only on the pages behind a login guard.
 */
export function SignOutWithoutUser() {
  const { isLoaded, store, value: secretHash } = useLocalStorage(SECRET_HASH_KEY);
  const { isLoaded: isUserLoaded, user } = useCurrentUser();
  const isSignedInWithoutUser = isLoaded && isUserLoaded && secretHash !== null && secretHash !== undefined && user === null;

  useEffect(() => {
    if (isSignedInWithoutUser) {
      store(null);
    }
  }, [isSignedInWithoutUser, store]);

  return null;
}
