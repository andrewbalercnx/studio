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

/**
 * Image style for storybook illustrations.
 * Stored at: imageStyles/{styleId}
 */
export type ImageStyle = {
  id: string;
  title: string;
  description: string;
  ageRange: string;
  ageFrom?: number | null;
  ageTo?: number | null;
  stylePrompt: string;
  sampleDescription: string;
  sampleImageUrl?: string | null;
  preferred?: boolean;
};

/** A Form as the chooser shows it (`GET /api/storyOutputTypes`). */
export type FormOption = Pick<StoryOutputType, 'id'> & Partial<Pick<StoryOutputType, 'name' | 'childFacingLabel' | 'shortDescription'>>;

/** An art Style as the chooser shows it (`GET /api/imageStyles`). */
export type StyleOption = Pick<ImageStyle, 'id'> & Partial<Pick<ImageStyle, 'title' | 'sampleImageUrl' | 'ageFrom' | 'ageTo'>>;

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

/** What the parent says about one picture, sent with the upload. */
export type PersonalImageRights = {
  origin: PersonalImageOrigin;
  attestationVersion: string;
  attested: true;
  source?: { sourceUrl?: string | null; rightsHolder?: string | null; notes?: string | null };
};
