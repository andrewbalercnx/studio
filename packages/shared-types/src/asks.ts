/**
 * "Ask a grown-up": a child who has run out of stories or books asks the parent for more
 * (`POST /api/asks`). The child never sees a price.
 */
export type AskKind = 'stories' | 'books';

/** What the child's screen says after asking. */
export type AskView = {
  kind: AskKind;
  /**
   * `open`: a grown-up has been asked ("A grown-up will look soon").
   * `declined`: the grown-up said "Not now" in the last day ("Maybe another day").
   * `not_needed`: there are some left; nothing was asked.
   */
  status: 'open' | 'declined' | 'not_needed';
  /** How many of `kind` the child can still make. */
  left: number;
};
