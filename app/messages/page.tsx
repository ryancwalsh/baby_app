'use client';

import { LoginGuard } from '@/components/login-guard';
import { MessagesPage } from '@/components/messages-page';

export default function Messages() {
  return (
    <div className="flex flex-col gap-4 px-6 py-6">
      <h1 className="text-xl font-semibold">Messages</h1>
      <LoginGuard>{(secretHash) => <MessagesPage secretHash={secretHash} />}</LoginGuard>
    </div>
  );
}
