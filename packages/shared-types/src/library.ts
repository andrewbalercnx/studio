/** Story and Book counts (`GET /api/library/summary`), counted on the server as the lists count them. */
/** `stories` leaves out the hidden ones, which `hidden` counts (only grown-ups see those). */
export type LibraryCounts = { stories: number; books: number; hidden: number };

export type LibrarySummary = {
  totals: LibraryCounts;
  /** Per child id; a child with nothing yet is absent (zeros). */
  byChild: Record<string, LibraryCounts>;
  /** The family's picture Styles (not deleted); null while `personal_styles` is off for the caller. */
  personalStyles: number | null;
};
