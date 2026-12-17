import { readPersonaFromRequest } from '@/lib/persona.server';
import { getDb } from '../data/db';
import { defaultParentMailer } from '../parent-email/mailer';
import type { AskDeps } from './asks';

export async function getAskDeps(): Promise<AskDeps> {
  return {
    db: await getDb(),
    now: () => new Date(),
    activeChildPersona: async (user) => {
      const persona = await readPersonaFromRequest();
      return persona && persona.uid === user.uid ? persona.childId : null;
    },
    mailer: await defaultParentMailer(),
  };
}

export { askGrownUp, declineAsk, ASK_KINDS, type AskDeps } from './asks';
