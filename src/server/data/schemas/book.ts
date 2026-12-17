import { z } from 'zod';
import { jobSummarySchema, lotTakeSchema, ownerFields, stampFields, timestampSchema } from './common';
import { castMemberSchema } from './story';

/** Book lifecycle (pipeline.md). `partial` is an outcome, not an error (ADR-0003). */
export const BOOK_STATUSES = ['draft', 'illustrating', 'ready', 'partial', 'failed', 'locked'] as const;
export const bookStatusSchema = z.enum(BOOK_STATUSES);
export type BookStatus = z.infer<typeof bookStatusSchema>;

/** `books/{bookId}`: how a Manuscript looks (style + layout). */
export const bookSchema = z.object({
  ...ownerFields,
  manuscriptId: z.string().min(1),
  storyId: z.string().min(1),
  /** Denormalised from the Story so the persona guard can check it without a second read. */
  childId: z.string().min(1),
  styleId: z.string().min(1),
  /**
   * The print Layout, chosen by the parent in the print slice (ADR-0011). Null for a screen
   * Book: screen reading needs no print layout.
   */
  layoutId: z.string().min(1).nullable().default(null),
  printProductId: z.string().min(1).nullable().default(null),
  status: bookStatusSchema,
  /** Progress rollup over the Book's pages, derived from their art jobs. */
  art: z
    .object({
      total: z.number().int().nonnegative(),
      done: z.number().int().nonnegative(),
      failed: z.number().int().nonnegative(),
    })
    .default({ total: 0, done: 0, failed: 0 }),
  /**
   * Print copies of the pictures for the chosen template (`layoutId`), made from the finished
   * screen pictures, which never change for it. `run` identifies the current preparation: a
   * template change starts a new run and a stale run's work is ignored. Null without a template
   * or before its copies were asked for.
   */
  /**
   * The `storybook_allowance` unit this Book used: the lots it came from, and whether it was given
   * back (a Book whose words could not be written). Null for Books made before this was recorded;
   * `lots` is empty for Books made before the ledger had lots (phase 1b), which give nothing back.
   */
  allowance: z
    .object({ lots: z.array(lotTakeSchema).default([]), refunded: z.boolean().default(false) })
    .nullable()
    .default(null),
  print: z
    .object({
      layoutId: z.string().min(1),
      run: z.string().min(1),
      status: z.enum(['preparing', 'ready', 'partial', 'failed']),
      total: z.number().int().nonnegative(),
      done: z.number().int().nonnegative(),
      failed: z.number().int().nonnegative(),
    })
    .nullable()
    .default(null),
  /** When the parent read the finished Book and said "Looks good" (`POST /api/books/{id}/check`). Opens Share. */
  checkedAt: timestampSchema.nullable().default(null),
  checkedBy: z.string().nullable().default(null),
  /**
   * The Book's private share link (`/share/{id}`), made by the parent once the Book is checked and
   * turned off by deleting it. `id` is 128 random bits; anyone with the link can read the Book.
   */
  share: z
    .object({ id: z.string().min(16), createdAt: timestampSchema })
    .nullable()
    .default(null),
  ...stampFields,
});
export type Book = z.infer<typeof bookSchema>;
export type BookPrint = NonNullable<Book['print']>;

export const BOOK_PAGE_KINDS = ['cover', 'title', 'story', 'dedication', 'end', 'blank', 'back'] as const;
export const bookPageKindSchema = z.enum(BOOK_PAGE_KINDS);
export type BookPageKind = z.infer<typeof bookPageKindSchema>;

/** `books/{id}/pages/{n}`: one physical page. */
export const bookPageSchema = z.object({
  ...ownerFields,
  /** 1-based physical page number; also the document id. */
  pageNumber: z.number().int().positive(),
  kind: bookPageKindSchema,
  /** The Manuscript page shown here (story pages only). */
  manuscriptPage: z.number().int().positive().nullable().default(null),
  artUrl: z.string().nullable().default(null),
  artJob: jobSummarySchema.nullable().default(null),
  /**
   * The picture's print copy for the Book's template (`book.printArt`): `artUrl` cropped to the
   * template's picture shape, or extended by the image model when the shapes are far apart.
   * `aspect` is width / height of the copy. Belongs to `run` of `book.print`.
   */
  printArt: z
    .object({
      layoutId: z.string().min(1),
      run: z.string().min(1),
      url: z.string().nullable().default(null),
      method: z.enum(['crop', 'extend']).nullable().default(null),
      aspect: z.number().positive().nullable().default(null),
      job: jobSummarySchema.nullable().default(null),
    })
    .nullable()
    .default(null),
  ...stampFields,
});
export type BookPage = z.infer<typeof bookPageSchema>;

/** `books/{id}/castSheets/{castId}`: one cast member's reference sheet in this Book's style. */
export const castSheetSchema = z.object({
  ...ownerFields,
  castId: z.string().min(1),
  ref: castMemberSchema.shape.ref,
  /**
   * What the sheet was drawn from: `portrait` (the canonical portrait), `photos` (original
   * photos, while a member has photos but no portrait yet) or `appearance` (text only: no photos).
   */
  source: z.enum(['portrait', 'photos', 'appearance']),
  imageUrl: z.string().nullable().default(null),
  job: jobSummarySchema.nullable().default(null),
  ...stampFields,
});
export type CastSheet = z.infer<typeof castSheetSchema>;

export const RENDER_MEDIA = ['screen', 'print'] as const;
export const renderMediumSchema = z.enum(RENDER_MEDIA);

/** `books/{id}/renders/{renderId}`: immutable (ADR-0010); orders pin one. */
export const renderSchema = z.object({
  ...ownerFields,
  medium: renderMediumSchema,
  layoutId: z.string().min(1),
  files: z
    .array(
      z.object({
        /** e.g. `interior`, `cover`, `screen` */
        role: z.string().min(1),
        storagePath: z.string().min(1),
        url: z.string().nullable().default(null),
        /** sha256 of the file, so an order can prove what it printed. */
        sha256: z.string().nullable().default(null),
        bytes: z.number().int().nonnegative().nullable().default(null),
        pageCount: z.number().int().nonnegative().nullable().default(null),
      })
    )
    .min(1),
  /** Print renders: the product and the page arithmetic used (slice 5.5). */
  printProductId: z.string().nullable().default(null),
  interiorPages: z.number().int().nonnegative().nullable().default(null),
  trim: z.object({ widthIn: z.number().positive(), heightIn: z.number().positive() }).nullable().default(null),
  bleedIn: z.number().nonnegative().nullable().default(null),
  spineWidthMm: z.number().nonnegative().nullable().default(null),
  ...stampFields,
});
export type Render = z.infer<typeof renderSchema>;
