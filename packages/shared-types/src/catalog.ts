/** The Forms (story output types) and art Styles a Book can be made in. */

// ============================================================================
// Story Output Type and Image Style Types
// ============================================================================

/**
 * Story output type (e.g., picture book, poem).
 * Stored at: storyOutputTypes/{outputTypeId}
 */
export type StoryOutputType = {
  id: string;
  name: string;
  status: 'live' | 'draft' | 'archived';
  ageRange: string;
  shortDescription: string;
  childFacingLabel: string;
  category: 'picture_book' | 'poem' | 'coloring_pages' | 'audio_script';
  defaultPrintLayoutId?: string;
  imageUrl?: string;
  layoutHints?: {
    pageCount?: number;
    needsImages?: boolean;
    preferredAspectRatio?: 'landscape' | 'portrait' | 'square';
    textDensity?: 'very_low' | 'low' | 'medium';
  };
  tags: string[];
};


/** A Form as the chooser shows it (`GET /api/storyOutputTypes`). */
export type FormOption = Pick<StoryOutputType, 'id'> & Partial<Pick<StoryOutputType, 'name' | 'childFacingLabel' | 'shortDescription'>>;

/**
 * An art Style a child can choose for a Book (`GET /api/book-styles`): the
 * family's own ready Styles first, then curated ones, already filtered to the
 * child's age by the server.
 */
export type BookStyleChoice = {
  id: string;
  kind: 'curated' | 'personal';
  title: string;
  /** Curated: a public URL. Personal: an API path (`/api/book-styles/{id}/sample`) fetched with the caller's token. */
  sampleImageUrl: string | null;
  /** True when `sampleImageUrl` needs the caller's token. */
  samplePrivate: boolean;
  ageFrom: number | null;
  ageTo: number | null;
};

export type BookStyleList = {
  styles: BookStyleChoice[];
  /** How many of `styles` (the first ones) are the family's own. */
  familyCount: number;
};

// ============================================================================
// Personal Styles (a family's own picture Style; docs/sprints/personal-styles/PLAN.md)
// ============================================================================

export type PersonalStyleStatus = 'draft' | 'checking' | 'ready' | 'held' | 'rejected' | 'suspended' | 'deleted';

/** The parent's answer to "Where is this picture from?". "I found it online" is not accepted. */
export type PersonalImageOrigin = 'made-it' | 'permission' | 'bought-licence' | 'out-of-copyright';

export type PersonalStyleImageView = {
  imageId: string;
  origin: PersonalImageOrigin;
  originLabel: string;
  sourceUrl: string | null;
  rightsHolder: string | null;
  notes: string | null;
  /** API path that returns the file to its owner (no public URL exists). */
  previewPath: string;
  /** The check's result; null until the Style is submitted. */
  check: { verdict: 'pass' | 'hold' | 'reject'; reasons: string[] } | null;
};

export type PersonalStyleView = {
  styleId: string;
  name: string;
  status: PersonalStyleStatus;
  statusLabel: string;
  statusReason: string | null;
  ageFrom: number | null;
  ageTo: number | null;
  images: PersonalStyleImageView[];
  imageCount: number;
  maxImages: number;
  canAddImages: boolean;
  canEdit: boolean;
  /** A draft with at least one picture and none refused. */
  canSubmit: boolean;
  /** Owner-only route to the sample picture, once one is drawn. */
  samplePath: string | null;
  /** Books made in this Style, newest first; `href` is the parent Book page. */
  books: Array<{ bookId: string; title: string; href: string }>;
  createdAt: string | null;
};

/** Admin review queue: one held picture or sample (GET /api/admin/personal-styles). */
export type HeldPersonalPictureView = {
  imageId: string;
  /** Admin-only route to the file. */
  previewPath: string;
  originLabel: string;
  sourceUrl: string | null;
  rightsHolder: string | null;
  notes: string | null;
  check: { verdict: 'pass' | 'hold' | 'reject'; reasons: string[]; summary: string | null; model: string | null } | null;
  /** True for each picture the admin must decide. */
  needsDecision: boolean;
};

export type HeldPersonalStyleView = {
  styleId: string;
  ownerUid: string;
  name: string;
  holdStage: 'pictures' | 'sample';
  statusReason: string | null;
  submission: number;
  submittedAt: string | null;
  pictures: HeldPersonalPictureView[];
  sample: { previewPath: string; stylePrompt: string | null; reasons: string[]; summary: string | null } | null;
};

export type PersonalStyleReviewInput = {
  /** Sample stage. */
  decision?: 'approve' | 'reject';
  /** Pictures stage: one decision per held picture. */
  images?: Array<{ imageId: string; decision: 'approve' | 'reject' }>;
  reason?: string;
};

export type PersonalStyleListView = {
  styles: PersonalStyleView[];
  used: number;
  maxStyles: number;
  canCreate: boolean;
  /** The upload statement version the page shows and sends back with each picture. */
  statement: { version: string };
  origins: Array<{ value: PersonalImageOrigin; label: string }>;
};

/** Admin moderation: any family's Style with its rights record and audit trail. */
export type ModerationStyleView = {
  styleId: string;
  ownerUid: string;
  name: string;
  status: PersonalStyleStatus;
  statusLabel: string;
  statusReason: string | null;
  createdAt: string | null;
  /** `previewPath` is null once the file is deleted; the parent's answer stays. */
  pictures: Array<{
    imageId: string;
    previewPath: string | null;
    originLabel: string;
    sourceUrl: string | null;
    rightsHolder: string | null;
    notes: string | null;
    statementVersion: string | null;
    attestedAt: string | null;
  }>;
  samplePath: string | null;
  bookCount: number;
  audit: Array<{
    action: 'suspend' | 'unsuspend' | 'remove' | 'delete' | 'purge';
    by: string;
    role: 'admin' | 'parent';
    at: string | null;
    reason: string | null;
    reportId: string | null;
  }>;
  canSuspend: boolean;
  canUnsuspend: boolean;
  canRemove: boolean;
};

/** A takedown report (POST /api/content-reports), as admins see it. */
export type ContentReportView = {
  reportId: string;
  status: 'open' | 'closed';
  name: string;
  email: string;
  work: string;
  whereSeen: string;
  link: string | null;
  textVersion: string;
  createdAt: string | null;
  styleIds: string[];
  outcome: string | null;
  closedBy: string | null;
  closedAt: string | null;
};

export type ContentReportInput = {
  name: string;
  email: string;
  work: string;
  whereSeen: string;
  link?: string;
  statement: true;
  textVersion: string;
  /** Honeypot: leave empty. */
  website?: string;
};

/** What the parent says about one picture, sent with the upload. */
export type PersonalImageRights = {
  origin: PersonalImageOrigin;
  attestationVersion: string;
  attested: true;
  source?: { sourceUrl?: string | null; rightsHolder?: string | null; notes?: string | null };
};

/** A story type in a list (`/api/admin/story-types/**` answers it after a write). */
export type StoryTypeSummary = {
  id: string;
  name: string;
  status: 'live' | 'draft';
  ageFrom: number | null;
  ageTo: number | null;
  steps: number;
  /** A background track has been generated. */
  hasMusic: boolean;
  /** `admin:{uid}` or `writer:{uid}` (`internal-secret` on documents last written by the removed secret route). */
  lastWrittenBy: string | null;
  /** ISO time. */
  updatedAt: string | null;
  /** What the schema accepts but no longer works (dead placeholders, ages outside the band, no age bound); the type still saves. */
  warnings: string[];
};
