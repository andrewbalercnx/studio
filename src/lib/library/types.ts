/** GET /api/library/summary (src/server/library/summary.ts), shared with the clients. */
/** `stories` leaves out the hidden ones, which `hidden` counts (only grown-ups see those). */
export type LibraryCounts = { stories: number; books: number; hidden: number };

export type LibrarySummary = {
  totals: LibraryCounts;
  /** Per child id; a child with nothing yet is absent (read it as zeros). */
  byChild: Record<string, LibraryCounts>;
  /**
   * The family's picture Styles, counted as `/parent/styles` lists them (not
   * deleted); null while the `personal_styles` flag is off for the caller.
   */
  personalStyles: number | null;
  /**
   * The family's child slots (plan capacity) and how many children are active
   * (not paused, not deleted); null while the `purchasing` flag is off.
   */
  childSlots: { limit: number; active: number } | null;
};
