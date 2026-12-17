import type { EmailMessage, ParentMailer } from './mailer';

/** A mailer for tests: records what it sends; `addresses` maps uid to the account's email. */
export function recordingMailer(addresses: Record<string, string>): ParentMailer & { sent: EmailMessage[] } {
  const sent: EmailMessage[] = [];
  return {
    sent,
    send: async (message) => void sent.push(message),
    emailOf: async (uid) => addresses[uid] ?? null,
    baseUrl: 'https://app.test',
  };
}
