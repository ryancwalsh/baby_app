'use client';

import { useCallback } from 'react';

import { useLocalStorage } from '@/hooks/use-local-storage';
import { type User } from '@/storage/users';

export const CURRENT_USER_KEY = 'baby-app-user';

function parseUser(value: null | string | undefined): null | User {
  let user: null | User = null;
  if (value !== null && value !== undefined) {
    try {
      const parsed = JSON.parse(value) as Partial<User>;
      if (typeof parsed.id === 'number' && typeof parsed.name === 'string' && typeof parsed.nickname === 'string' && (parsed.role === 'parent' || parsed.role === 'sitter')) {
        user = { id: parsed.id, name: parsed.name, nickname: parsed.nickname, role: parsed.role };
      }
    } catch {
      user = null;
    }
  }

  return user;
}

/**
 * Who chose themselves at login on this phone, kept beside the password's hash. It is who the person says they are, not something the shared password proves.
 */
export function useCurrentUser() {
  const { isLoaded, store, value } = useLocalStorage(CURRENT_USER_KEY);
  /**
   * Kept stable, because the login guard's check depends on it and would otherwise run again on every render.
   */
  const setUser = useCallback(
    (next: null | User) => {
      store(next === null ? null : JSON.stringify(next));
    },
    [store],
  );

  return { isLoaded, setUser, user: parseUser(value) };
}
