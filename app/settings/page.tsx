'use client';

import { LoginGuard } from '@/components/login-guard';
import { NavigationTabSettings } from '@/components/navigation-tab-settings';
import { ThermostatScheduleForm } from '@/components/thermostat-schedule-form';
import { TrackingSettingsForm } from '@/components/tracking-settings-form';
import { UserSwitcher } from '@/components/user-switcher';

export default function SettingsPage() {
  return (
    <div className="flex flex-col gap-8 px-6 py-6">
      <LoginGuard>
        {(secretHash) => (
          <>
            <NavigationTabSettings />
            <ThermostatScheduleForm secretHash={secretHash} />
            <TrackingSettingsForm secretHash={secretHash} />
            <UserSwitcher />
          </>
        )}
      </LoginGuard>
    </div>
  );
}
