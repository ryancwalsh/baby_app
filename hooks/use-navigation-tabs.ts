'use client';

import { useLocalStorage } from '@/hooks/use-local-storage';

const NAVIGATION_TAB_ORDER_KEY = 'baby-app-navigation-tab-order';
const HIDDEN_NAVIGATION_TABS_KEY = 'baby-app-hidden-navigation-tabs';

/**
 * The tabs that can be moved and hidden, each with the button above it. The settings tab is not among them: it is always shown, and always last.
 */
export const NAVIGATION_TABS = [
  { label: 'Switches', tab: 'switches' },
  { label: 'Monitor', tab: 'monitor' },
  { label: 'Track', tab: 'track' },
  { label: 'Lullabies', tab: 'lullabies' },
  { label: 'Noise', tab: 'noise' },
] as const;

export type NavigationTab = (typeof NAVIGATION_TABS)[number]['tab'];

const DEFAULT_ORDER: NavigationTab[] = NAVIGATION_TABS.map(({ tab }) => tab);

function isNavigationTab(value: unknown): value is NavigationTab {
  return DEFAULT_ORDER.includes(value as NavigationTab);
}

function parseTabs(value: null | string | undefined): NavigationTab[] {
  let stored: NavigationTab[] = [];
  if (value !== null && value !== undefined) {
    try {
      const parsed: unknown = JSON.parse(value);
      if (Array.isArray(parsed)) {
        stored = parsed.filter((tab): tab is NavigationTab => isNavigationTab(tab));
      }
    } catch {
      stored = [];
    }
  }

  return [...new Set(stored)];
}

/**
 * Keeps the stored tabs in their stored order, drops any that no longer exist, and puts any it does not mention at the end, so a tab added later still shows up.
 */
export function parseNavigationTabOrder(value: null | string | undefined): NavigationTab[] {
  const stored = parseTabs(value);

  return [...stored, ...DEFAULT_ORDER.filter((tab) => !stored.includes(tab))];
}

/**
 * The order of the tabs and which are hidden, per phone like the Track tile order. Only the hidden ones are stored, so a tab added later is shown until someone hides it.
 */
export function useNavigationTabs() {
  const order = useLocalStorage(NAVIGATION_TAB_ORDER_KEY);
  const hidden = useLocalStorage(HIDDEN_NAVIGATION_TABS_KEY);
  const hiddenTabs = parseTabs(hidden.value);

  return {
    hiddenTabs,
    isLoaded: order.isLoaded && hidden.isLoaded,
    setIsShown: (tab: NavigationTab, isShown: boolean) => {
      const others = hiddenTabs.filter((hiddenTab) => hiddenTab !== tab);
      hidden.store(JSON.stringify(isShown ? others : [...others, tab]));
    },
    setTabOrder: (next: NavigationTab[]) => {
      order.store(JSON.stringify(next));
    },
    tabOrder: parseNavigationTabOrder(order.value),
  };
}
