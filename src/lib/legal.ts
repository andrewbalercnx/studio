/**
 * The facts the Terms and Privacy pages (src/app/terms, src/app/privacy) are
 * built from, in one place. Bracketed values are still to be filled in.
 *
 * Change the version when the wording changes, so what a family agreed to
 * can be told apart from later text.
 */
export const LEGAL = {
  /** True until the owner has approved the text: the pages show a draft notice. */
  draft: true,
  updated: '13 December 2026',
  termsVersion: 'terms-v0-draft',
  privacyVersion: 'privacy-v0-draft',
  company: '[Company legal name]',
  companyNumber: '[company number]',
  address: '[registered address]',
  contactEmail: '[contact email]',
  privacyEmail: '[privacy email]',
  icoNumber: '[ICO registration number]',
} as const;
