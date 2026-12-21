'use client';

import { GripVerticalIcon, LockIcon } from 'lucide-react';

import { ToggleSwitch } from '@/components/toggle-switch';
import { useCurrentUser } from '@/hooks/use-current-user';
import { useDragReorder } from '@/hooks/use-drag-reorder';
import { NAVIGATION_TABS, useNavigationTabs } from '@/hooks/use-navigation-tabs';

/**
 * The order of the tabs at the bottom on this phone, dragged by the handle on each row, and a switch on each to hide it. Each tab moves and hides together with the button above it. The settings tab is listed last and cannot be moved or hidden, so settings can always be reached to undo a mistake here.
 */
export function NavigationTabSettings() {
  const { hiddenTabs, setIsShown, setTabOrder, tabOrder } = useNavigationTabs();
  const { user } = useCurrentUser();
  const { draggingKey, getHandleProps, getRowStyle, listRef } = useDragReorder<HTMLOListElement>({
    keys: tabOrder,
    onReorder: (order) => {
      setTabOrder(order.flatMap((key) => tabOrder.filter((tab) => tab === key)));
    },
  });

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-muted mb-1 text-sm">Tabs at the bottom on this phone</legend>
      <ol className="flex flex-col gap-2" ref={listRef}>
        {tabOrder.map((tab) => {
          const label = NAVIGATION_TABS.find((option) => option.tab === tab)?.label ?? tab;
          const isShown = !hiddenTabs.includes(tab);

          return (
            <li
              className={`border-foreground/15 flex items-center gap-2 rounded-lg border pr-4 text-sm ${draggingKey === tab ? 'text-accent border-accent/60 bg-background' : ''}`}
              data-drag-key={tab}
              key={tab}
              style={getRowStyle(tab)}
            >
              <button aria-label={`Drag to reorder ${label}`} className="text-muted shrink-0 cursor-grab touch-none p-3" {...getHandleProps(tab)} type="button">
                <GripVerticalIcon className="size-4" />
              </button>
              <button
                aria-label={`${isShown ? 'Hide' : 'Show'} the ${label} tab`}
                aria-pressed={isShown}
                className="flex flex-1 items-center justify-between gap-3 py-1 text-left"
                onClick={() => {
                  setIsShown(tab, !isShown);
                }}
                type="button"
              >
                <span className={isShown ? '' : 'text-muted'}>{label}</span>
                <ToggleSwitch isOn={isShown} />
              </button>
            </li>
          );
        })}
      </ol>
      <p className="border-foreground/15 text-muted flex items-center gap-2 rounded-lg border py-3 pr-4 pl-3 text-sm">
        <LockIcon className="size-4 shrink-0" />
        {user?.nickname ?? 'Settings'}, always shown and always last
      </p>
    </fieldset>
  );
}
