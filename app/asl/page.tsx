'use client';

import { AslSigns } from '@/components/asl-signs';
import { LoginGuard } from '@/components/login-guard';

export default function Asl() {
  return (
    <div className="flex flex-col gap-4 px-6 py-6">
      <h1 className="text-xl font-semibold">ASL</h1>
      <LoginGuard>{() => <AslSigns />}</LoginGuard>
    </div>
  );
}
