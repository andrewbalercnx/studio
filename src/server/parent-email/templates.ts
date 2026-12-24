/** The parent emails' words. Plain, short, one link to where the parent acts. */
import type { AskKind } from '@storypic/shared-types';
import { emailLayout, escapeHtml } from './mailer';

export function askEmail(childName: string, kind: AskKind) {
  return (baseUrl: string) => ({
    subject: `${childName} would like more ${kind}`,
    html: emailLayout(
      `${childName} asked for more ${kind}`,
      `<p>${escapeHtml(childName)} has used all the ${kind} on your plan and tapped "Ask a grown-up".</p>
<p>You'll find the ask under "Waiting for you" on your home page.</p>
<p><a href="${baseUrl}/parent">Open your home page</a></p>`,
      baseUrl,
      true
    ),
  });
}

export function styleReadyEmail(name: string) {
  return (baseUrl: string) => ({
    subject: `Your picture style "${name}" is ready`,
    html: emailLayout(
      'Your picture style is ready',
      `<p>"${escapeHtml(name)}" has been checked and can now be chosen when your children make a book.</p>
<p><a href="${baseUrl}/parent/styles">See your styles</a></p>`,
      baseUrl
    ),
  });
}

export function styleNeedsChangeEmail(name: string, reason: string | null) {
  return (baseUrl: string) => ({
    subject: `Your picture style "${name}" needs a change`,
    html: emailLayout(
      'Your picture style needs a change',
      `<p>We couldn't make "${escapeHtml(name)}" from its pictures.</p>${reason ? `<p>${escapeHtml(reason)}</p>` : ''}
<p><a href="${baseUrl}/parent/styles">Open your styles</a></p>`,
      baseUrl
    ),
  });
}

export type DailyBook = { title: string; childName: string | null };

export function dailyBooksEmail(books: DailyBook[]) {
  return (baseUrl: string) => ({
    subject: books.length === 1 ? `"${books[0].title}" is ready to check` : `${books.length} books are ready to check`,
    html: emailLayout(
      books.length === 1 ? 'A new book is ready to check' : 'New books are ready to check',
      `<ul>${books.map((b) => `<li>${escapeHtml(b.title)}${b.childName ? ` (${escapeHtml(b.childName)})` : ''}</li>`).join('')}</ul>
<p>Read each one, change any words you want, and press "Looks good" to share or print it.</p>
<p><a href="${baseUrl}/parent">Open your home page</a></p>`,
      baseUrl,
      true
    ),
  });
}

export type WeeklyChild = { name: string; stories: number; books: number };

export function weeklySummaryEmail(children: WeeklyChild[], toCheck: number, plan: { stories: number; books: number }) {
  const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
  return (baseUrl: string) => ({
    subject: 'Your week on StoryPic',
    html: emailLayout(
      'Your week on StoryPic',
      `<ul>${children.map((c) => `<li>${escapeHtml(c.name)}: ${n(c.stories, 'story', 'stories')}, ${n(c.books, 'book', 'books')}</li>`).join('')}</ul>
${toCheck > 0 ? `<p>${n(toCheck, 'book is', 'books are')} waiting for you to check.</p>` : ''}
<p>Your plan has ${n(plan.books, 'book', 'books')} and ${n(plan.stories, 'story', 'stories')} left.</p>
<p><a href="${baseUrl}/parent">Open your home page</a></p>`,
      baseUrl,
      true
    ),
  });
}

/** The one email a closing account gets (decision 6): when it goes, and how to keep it. */
export function accountClosingEmail(deletesOn: Date) {
  const day = deletesOn.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/London' });
  return (baseUrl: string) => ({
    subject: `Your StoryPic account will be deleted on ${day}`,
    html: emailLayout(
      'Your account is closing',
      `<p>You asked us to close your StoryPic account. On ${escapeHtml(day)} we will delete your children's profiles, photos, voices, stories, books and styles, and your sign-in.</p>
<p>We keep the records of your orders and payments, with your children's details taken out, for six years for tax.</p>
<p>Changed your mind? Sign in before then and press "Keep my account".</p>
<p><a href="${baseUrl}/parent/account">Keep my account</a></p>`,
      baseUrl
    ),
  });
}
