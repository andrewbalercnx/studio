/**
 * The emails a parent can switch (`GET`/`PUT /api/user/email-prefs`). Order and style emails are
 * always sent: they are about something the parent paid for or made. Nothing regular is sent unless
 * the parent turns it on.
 */
export type EmailPrefs = {
  /** A child asked for more stories or books ("Ask a grown-up"). On by default. */
  asks: boolean;
  /** Once a day, the books that became ready to check. Off by default. */
  dailyBooks: boolean;
  /** Once a week, what the children made and what is waiting. Off by default. */
  weeklySummary: boolean;
};
