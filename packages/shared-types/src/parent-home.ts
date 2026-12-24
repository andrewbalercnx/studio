/**
 * The parent home (`GET /api/parent/home`): what is waiting for the parent, each child with
 * one suggested next step, the newest Books with a plain status and next action, and the
 * plan line. Decided on the server; clients render it and do not filter, sort or count.
 */

import type { AskKind } from './asks';

/** Something only the parent can do, waiting on them. */
export type ParentHomeWaiting =
  | {
      /** More children are active than the plan has places for: the parent chooses who keeps making stories. */
      kind: 'choose_active_children';
      limit: number;
      active: number;
      text: string;
    }
  | {
      /** A child ran out of stories or books and asked for more ("Ask a grown-up"). */
      kind: 'child_ask';
      askId: string;
      childId: string;
      want: AskKind;
      /** The `purchasing` flag: "Get more" goes to the Plan page. Without it the parent can only say "Not now". */
      canGetMore: boolean;
      text: string;
    };

/** The setup step that would most improve a child's stories, one at a time. */
export type ParentHomeSuggestionKind = 'add_age' | 'add_photo' | 'add_likes' | 'add_friend' | 'add_description' | 'record_voice';

export type ParentHomeSuggestion = {
  kind: ParentHomeSuggestionKind;
  /** The sentence the card shows, e.g. "Add a photo, so the pictures look like Noah." */
  text: string;
  /** The button's label, e.g. "Add photo". */
  action: string;
};

export type ParentHomeChild = {
  id: string;
  displayName: string;
  /** Whole years, from the date of birth; null when it is not set. */
  age: number | null;
  avatar: string | null;
  paused: boolean;
  stories: number;
  books: number;
  /** Null when there is nothing to suggest, the child is paused, or the parent said "Not now" to every step left. */
  suggestion: ParentHomeSuggestion | null;
};

/** A Book's state in a parent's words. */
export type ParentHomeBookStatus = 'being_drawn' | 'to_check' | 'ready' | 'failed' | 'printing' | 'on_its_way' | 'delivered';

/** What the Book card's button does. */
export type ParentHomeBookAction = 'read' | 'fix_pictures' | 'check' | 'print' | 'order_details';

export type ParentHomeBook = {
  id: string;
  title: string | null;
  childId: string;
  childName: string | null;
  /** The cover picture once drawn; null before. */
  coverUrl: string | null;
  status: ParentHomeBookStatus;
  /** The status as the card shows it, e.g. "Being drawn · 6 of 12 pictures". */
  statusText: string;
  /** Pictures that failed after their retries (0 when none). */
  failedPictures: number;
  action: ParentHomeBookAction;
  /** The order behind `printing`, `on_its_way` and `delivered`; null otherwise. */
  orderId: string | null;
  createdAt: string | null;
};

export type ParentHomePlan = {
  storiesLeft: number;
  booksLeft: number;
  /** When more stories or books come (ISO time): the plan's renewal or a gift month's start; null when none. */
  refillsOn: string | null;
  /** The live plan's name, or null on the free allowance. */
  planName: string | null;
  /** The line as the page shows it, e.g. "2 books and 1 story left, more on 14 January". */
  text: string;
  /** Whether "Get more" links to the Plan page (the `purchasing` flag). */
  canGetMore: boolean;
};

export type ParentHome = {
  waiting: ParentHomeWaiting[];
  children: ParentHomeChild[];
  /** The newest Books across the family, newest first, at most six. */
  books: ParentHomeBook[];
  plan: ParentHomePlan;
};

/** The Account page's server part (`GET /api/parent/account`): the plan line, as on the home. */
export type ParentAccount = {
  plan: ParentHomePlan;
  /** Set while the account is closing: everything is deleted on `deletesOn` unless the parent keeps it. */
  closure: AccountClosure | null;
};

/** A closing account (`POST /api/parent/account/close`): 30 days to change your mind. ISO dates. */
export type AccountClosure = { requestedAt: string; deletesOn: string };

/**
 * The Books tab (`GET /api/parent/books`): the family's Books on three shelves, newest first, each
 * counted on the server. To check: finished and not yet "Looks good", pictures to draw again, or not
 * made. Making: still being drawn. Ready: checked, printing or printed.
 */
export type ParentBooks = {
  counts: { toCheck: number; making: number; ready: number };
  toCheck: ParentHomeBook[];
  making: ParentHomeBook[];
  ready: ParentHomeBook[];
};
