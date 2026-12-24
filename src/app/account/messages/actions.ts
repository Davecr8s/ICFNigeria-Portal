'use server';
import { revalidatePath } from 'next/cache';
import type { FormState } from '@/app/action-form';
import { markAllRead } from '@/modules/notifications';
import { requireActor } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';

export async function markMessagesReadAction(): Promise<FormState> {
  const actor = await requireActor();
  await markAllRead(getDatabase(), actor);
  revalidatePath('/account/messages');
  return {};
}
