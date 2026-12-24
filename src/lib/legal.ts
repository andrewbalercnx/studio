/**
 * The facts the Terms and Privacy pages (src/app/terms, src/app/privacy) are
 * built from, in one place.
 *
 * Change the version when the wording changes, so what a family agreed to
 * can be told apart from later text.
 */
export const LEGAL = {
  /** True while the text is proposed: the pages show a draft notice. */
  draft: false,
  updated: '14 December 2026',
  termsVersion: 'terms-v1',
  privacyVersion: 'privacy-v1',
  company: 'Rich Connexions Ltd',
  companyNumber: '16198074',
  address: '1st and 2nd Floor, 2 West Street, Ware, Hertfordshire, England, SG12 9EE',
  contactEmail: 'andrewgbale+contact@gmail.com',
  privacyEmail: 'andrewgbale+privacy@gmail.com',
  icoNumber: 'ZB957187',
  /** Days an AI request log (aiFlowLogs) is kept; the logger sets `expireAt` from it. */
  aiLogRetentionDays: 90,
  /** Years we keep the record of an upload statement after its Style is deleted. */
  uploadRecordYears: 6,
  /** Days a closed account is kept before it is deleted (`src/server/account-closure`). */
  closureGraceDays: 30,
} as const;
