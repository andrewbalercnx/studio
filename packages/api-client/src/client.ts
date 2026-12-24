/**
 * The StoryPic API, grouped by area. One client for the web app, the kids PWA
 * and the mobile app (Phase 6.1): every client calls the same functions and
 * gets the same types.
 */
import type {
  AdminOrderView,
  AskKind,
  AskView,
  EmailPrefs,
  ParentAccount,
  AccountClosure,
  ParentBooks,
  ParentHome,
  ParentHomeSuggestionKind,
  AvatarSource,
  BookListItem,
  BookReadView,
  BookPrintState,
  BookStatus,
  CharacterProfileInput,
  CharacterView,
  ChildInput,
  ChildProfileInput,
  ChildRecord,
  ChildView,
  CreateBookRequest,
  CreateBookResponse,
  CreateOrderRequest,
  CreateStoryRequest,
  CreationModeView,
  HiddenStoryView,
  LibrarySummary,
  OrderSettings,
  OrderStatus,
  OrderView,
  BookStyleList,
  SharedBookView,
  ContentReportInput,
  ContentReportView,
  HeldPersonalStyleView,
  ModerationStyleView,
  PersonalImageRights,
  PersonalStyleReviewInput,
  PersonalStyleListView,
  PersonalStyleView,
  PersonKind,
  PersonView,
  PrintOption,
  PlansView,
  PurchaseView,
  TopUpOffers,
  RenderView,
  StoryOutputType,
  StoryStatus,
  StoryTypeSummary,
  StoryMusicView,
  StoryTurnResult,
  StoryTurnView,
  StoryView,
  TTSRequest,
  TTSResponse,
  WaitingAnimationAdminView,
  WaitingAnimations,
  GiftAdminView,
  GiftRedeemed,
  GiftOffers,
  GiftView,
} from '@storypic/shared-types';
import { createTransport, query, seg, StoryPicApiError, type StoryPicClientConfig, type Transport } from './http';

type ViewOf<K extends PersonKind> = K extends 'child' ? ChildView : CharacterView;
type InputOf<K extends PersonKind> = K extends 'child' ? ChildProfileInput : CharacterProfileInput;

/** The authored configuration collections written through `/api/admin/catalog/**`. */
export type CatalogCollectionName = 'storyPhases' | 'promptConfigs' | 'storyOutputTypes' | 'printLayouts' | 'printProducts' | 'storyGenerators';

const PEOPLE: Record<PersonKind, string> = { child: '/children', character: '/characters' };

function storiesApi(t: Transport) {
  return {
    /** The ways a child can make a story: live, enabled for kids, in order, exactly one `recommended`. */
    /** With `childId`, the modes for that child's age, the recommended one first. */
    listModes: async (childId?: string | null): Promise<CreationModeView[]> =>
      (await t.call<{ modes: CreationModeView[] }>('GET', `/creation-modes${query({ childId: childId ?? null })}`)).modes,
    /** One `idempotencyKey` per tap; a repeat returns the same Story and first turn. 402 ENTITLEMENT_LIMIT without allowance. */
    create: (input: CreateStoryRequest) => t.call<StoryTurnResult>('POST', '/stories', input),
    /**
     * The child's answer. One key per answer. 409 TURN_IN_PROGRESS: still being worked on (repeat later);
     * 409 TURN_CONFLICT: another answer came first; 503: the AI was unavailable, nothing recorded.
     */
    sendTurn: (storyId: string, input: ChildInput, idempotencyKey: string) =>
      t.call<StoryTurnResult>('POST', `/stories/${seg(storyId)}/turns`, { input, idempotencyKey }),
    /** The child's ✕: put the Story away. It leaves the child's lists until a grown-up unhides or deletes it. */
    hide: (storyId: string) => t.call<{ storyId: string; hidden: true }>('POST', `/stories/${seg(storyId)}/hide`),
    /** Grown-up only (403 PARENT_ONLY in child mode): give a hidden Story back to the child. */
    unhide: (storyId: string) => t.call<{ storyId: string; hidden: false }>('POST', `/stories/${seg(storyId)}/unhide`),
    /** Grown-up only: delete an unfinished Story. 409 STORY_HAS_BOOK for a finishing or complete one. */
    remove: (storyId: string) => t.call<{ storyId: string; deleted: true }>('DELETE', `/stories/${seg(storyId)}`),
    /** Grown-up only: the Stories this child put away, newest first. */
    listHidden: async (childId: string): Promise<HiddenStoryView[]> =>
      (await t.call<{ stories: HiddenStoryView[] }>('GET', `/stories/hidden${query({ childId })}`)).stories,
    /** A Story that failed while finishing goes back to finishing. */
    retryFinish: (storyId: string) => t.call<{ storyId: string; status: StoryStatus }>('POST', `/stories/${seg(storyId)}/finish`),
    /** The child's Stories, newest first (hidden ones left out), names resolved on the server. */
    list: async (childId: string): Promise<StoryView[]> => (await t.call<{ stories: StoryView[] }>('GET', `/stories${query({ childId })}`)).stories,
    get: (storyId: string) => t.call<{ story: StoryView; turns: StoryTurnView[] }>('GET', `/stories/${seg(storyId)}`),
    /** The background track to loop while the Story is being made, and the child's `musicEnabled` preference. */
    music: (storyId: string) => t.call<StoryMusicView>('GET', `/stories/${seg(storyId)}/music`),
    /** Admin: one family's Stories, every child, newest first (hidden ones left out). */
    adminList: async (ownerUid: string): Promise<StoryView[]> =>
      (await t.call<{ stories: StoryView[] }>('GET', `/admin/stories${query({ ownerUid })}`)).stories,
  };
}

function booksApi(t: Transport) {
  return {
    /** The server runs the whole pipeline; one key per "make my book" tap (charged once). */
    create: (input: CreateBookRequest) => t.call<CreateBookResponse>('POST', '/books', input),
    /** The family's Books, newest first, optionally for one child or story. */
    list: (filter: { childId?: string; storyId?: string } = {}) => t.call<BookListItem[]>('GET', `/books${query(filter)}`),
    /** One Book in full: pages (words and picture) and live progress. */
    get: (bookId: string) => t.call<BookReadView>('GET', `/books/${seg(bookId)}`),
    retryPage: (bookId: string, pageNumber: number) =>
      t.call<{ bookId: string; pageNumber: number; status: BookStatus }>('POST', `/books/${seg(bookId)}/pages/${seg(pageNumber)}/retry`),
    /**
     * Parent: change a story page's words (Book page number). Its narration is read again. Refused
     * while the Book (or another made from the same story) is locked.
     */
    changeWords: (bookId: string, pageNumber: number, text: string) =>
      t.call<{ bookId: string; pageNumber: number; text: string }>('PUT', `/books/${seg(bookId)}/pages/${seg(pageNumber)}/words`, { text }),
    /** Parent: "Looks good". Marks the finished Book checked, which opens Share. */
    check: (bookId: string) => t.call<{ bookId: string; checked: true }>('POST', `/books/${seg(bookId)}/check`),
    /** Parent: the checked Book's private link (`/share/{shareId}`), the same link until turned off. */
    share: (bookId: string) => t.call<{ bookId: string; shareId: string; path: string }>('POST', `/books/${seg(bookId)}/share`),
    /** Parent: turn the link off. */
    unshare: (bookId: string) => t.call<{ bookId: string; shared: false }>('DELETE', `/books/${seg(bookId)}/share`),
    /** Anyone with the link: the shared Book, read-only. */
    shared: (shareId: string) => t.call<SharedBookView>('GET', `/shares/${seg(shareId)}`),
    printOptions: (bookId: string) => t.call<PrintOption[]>('GET', `/books/${seg(bookId)}/print-options`),
    /**
     * Tie a print template to a finished Book (null: screen only). The Book's pictures stay as they
     * are; print copies at the template's shape are made from them, free. The same template again
     * does nothing while its copies are ready or under way, and starts again after a failure.
     */
    setLayout: (bookId: string, layoutId: string | null) =>
      t.call<{ bookId: string; layoutId: string | null; print: BookPrintState | null; started: boolean }>('PUT', `/books/${seg(bookId)}/layout`, { layoutId }),
    /** Start a print render; locks the Book. */
    startRender: (bookId: string, layoutId: string, idempotencyKey: string) =>
      t.call<{ renderId: string; jobId: string; status: 'rendering' | 'ready' }>('POST', `/books/${seg(bookId)}/renders`, { layoutId, idempotencyKey }),
    getRender: (bookId: string, renderId: string) => t.call<RenderView>('GET', `/books/${seg(bookId)}/renders/${seg(renderId)}`),
    listRenders: (bookId: string) => t.call<RenderView[]>('GET', `/books/${seg(bookId)}/renders`),
  };
}

function ordersApi(t: Transport) {
  const order = (id: string, rest = '') => `/orders/${seg(id)}${rest}`;
  const admin = (id: string, rest = '') => `/admin/orders/${seg(id)}${rest}`;
  return {
    create: (input: CreateOrderRequest) => t.call<OrderView>('POST', '/orders', input),
    list: () => t.call<OrderView[]>('GET', '/orders'),
    get: (orderId: string) => t.call<OrderView>('GET', order(orderId)),
    /** Stripe Checkout: the page to send the parent to. */
    checkout: (orderId: string) => t.call<{ url: string }>('POST', order(orderId, '/checkout')),
    payWithCredits: (orderId: string) => t.call<OrderView>('POST', order(orderId, '/pay-with-credits')),
    cancel: (orderId: string) => t.call<OrderView>('POST', order(orderId, '/cancel')),
    admin: {
      list: (status?: OrderStatus | null) => t.call<AdminOrderView[]>('GET', `/admin/orders${query({ status: status ?? null })}`),
      get: (orderId: string) => t.call<AdminOrderView>('GET', admin(orderId)),
      approve: (orderId: string) => t.call<AdminOrderView>('POST', admin(orderId, '/approve')),
      cancel: (orderId: string, note: string | null) => t.call<AdminOrderView>('POST', admin(orderId, '/cancel'), { note }),
      markPaid: (orderId: string, note: string) => t.call<AdminOrderView>('POST', admin(orderId, '/mark-paid'), { note }),
      retrySubmit: (orderId: string, force: boolean) => t.call<AdminOrderView>('POST', admin(orderId, '/retry'), { force }),
      refresh: (orderId: string) => t.call<AdminOrderView>('POST', admin(orderId, '/refresh')),
      getSettings: () => t.call<OrderSettings>('GET', '/admin/orders/settings'),
      updateSettings: (patch: Partial<Pick<OrderSettings, 'requireAdminApproval' | 'notifyEmails'>>) =>
        t.call<OrderSettings>('PUT', '/admin/orders/settings', patch),
    },
  };
}

function purchasesApi(t: Transport) {
  return {
    /** The top-ups for sale now; `enabled` false while buying is not open for this family. */
    offers: () => t.call<TopUpOffers>('GET', '/purchases/offers'),
    /** Start Stripe Checkout for a top-up: send the browser to `url`. */
    start: (priceId: string, quantity = 1) => t.call<{ purchaseId: string; url: string }>('POST', '/purchases', { priceId, quantity }),
    list: () => t.call<PurchaseView[]>('GET', '/purchases'),
    get: (purchaseId: string) => t.call<PurchaseView>('GET', `/purchases/${seg(purchaseId)}`),
  };
}

function giftsApi(t: Transport) {
  return {
    /** The gifts for sale; open without signing in. `enabled` false while gifts are not on sale. */
    offers: () => t.call<GiftOffers>('GET', '/gifts/offers'),
    /** Buy a gift (no account needed): send the browser to `url`, Stripe Checkout. */
    start: (priceId: string) => t.call<{ giftId: string; url: string }>('POST', '/gifts', { priceId }),
    /** The gift for whoever Stripe Checkout returned, by its Checkout Session id: the code once paid. */
    get: (giftId: string, sessionId: string) => t.call<GiftView>('GET', `/gifts/${seg(giftId)}${query({ session: sessionId })}`),
    /** Use a gift code for the signed-in family. */
    redeem: (code: string) => t.call<GiftRedeemed>('POST', '/gifts/redeem', { code }),
    /** Admin: every gift paid for. */
    adminList: () => t.call<GiftAdminView[]>('GET', '/admin/gifts'),
    /** Admin: stop a paid or used gift (ends its lots or takes back its credit). */
    adminVoid: (giftId: string, reason: string) => t.call<GiftAdminView>('POST', `/admin/gifts/${seg(giftId)}/void`, { reason }),
    /** Admin: a new code for a paid, unused gift, emailed to the buyer. */
    adminReissue: (giftId: string, reason: string) => t.call<GiftAdminView>('POST', `/admin/gifts/${seg(giftId)}/reissue`, { reason }),
  };
}

function plansApi(t: Transport) {
  return {
    /** The family's plan and the plans for sale; `enabled` false while plans are not open for this family. */
    get: () => t.call<PlansView>('GET', '/plans'),
    /** Subscribe through Stripe Checkout: send the browser to `url`. 409 PLAN_EXISTS. */
    start: (priceId: string) => t.call<{ url: string }>('POST', '/plans', { priceId }),
    /** Add one of a monthly add-on (e.g. Extra child) to the plan, charged now; answers the plans after. */
    change: (priceId: string) => t.call<PlansView>('POST', '/plans/change', { priceId }),
    setAddOn: (priceId: string, quantity: number) => t.call<PlansView>('PUT', '/plans/add-ons', { priceId, quantity }),
    /** Stripe's billing page for the family (card, invoices, cancel). */
    portal: () => t.call<{ url: string }>('POST', '/plans/portal'),
  };
}

function asksApi(t: Transport) {
  return {
    /** "Ask a grown-up": the child is out of stories or books. `open`, `declined` ("Maybe another day") or `not_needed`. */
    create: (childId: string, kind: AskKind) => t.call<AskView>('POST', '/asks', { childId, kind }),
    /** Parent: "Not now" on a child's ask. */
    decline: (askId: string) => t.call<{ askId: string; status: 'declined' }>('POST', `/asks/${seg(askId)}/decline`),
  };
}

function parentApi(t: Transport) {
  return {
    /** The parent home: what is waiting, each child with one suggestion, the newest Books, the plan line. */
    home: () => t.call<ParentHome>('GET', '/parent/home'),
    /** The Account page: the plan line (stories and books left, when more come). */
    account: () => t.call<ParentAccount>('GET', '/parent/account'),
    /** Close the account: needs a password sign-in in the last five minutes. */
    closeAccount: () => t.call<{ closure: AccountClosure }>('POST', '/parent/account/close', {}),
    /** Keep a closing account: nothing is deleted. */
    keepAccount: () => t.call<{ closure: null }>('DELETE', '/parent/account/close'),
    /** The Books tab: To check, Making, Ready, counted on the server; one child's with `childId`. */
    books: (childId?: string | null) => t.call<ParentBooks>('GET', `/parent/books${query({ childId: childId ?? null })}`),
    /** "Not now" on a child's suggestion: the home view moves on to the next step for that child. */
    dismissSuggestion: (childId: string, kind: ParentHomeSuggestionKind) => t.call<ParentHome>('POST', '/parent/home/dismiss', { childId, kind }),
  };
}

function peopleApi(t: Transport) {
  const item = (kind: PersonKind, id: string, rest = '') => `${PEOPLE[kind]}/${seg(id)}${rest}`;
  return {
    listChildren: () => t.call<ChildView[]>('GET', '/children?view=person'),
    listCharacters: (options: { childId?: string | null; includeHelp?: boolean } = {}) =>
      t.call<CharacterView[]>('GET', `/characters${query({ childId: options.childId ?? null, includeHelp: options.includeHelp ? '1' : null })}`),
    get: <K extends PersonKind>(kind: K, id: string) =>
      t.call<ViewOf<K>>('GET', kind === 'child' ? `${item(kind, id)}?view=person` : item(kind, id)),
    /** One key per create attempt; a repeat returns the same person. */
    create: <K extends PersonKind>(kind: K, input: InputOf<K> & { idempotencyKey: string }) => t.call<ViewOf<K>>('POST', PEOPLE[kind], input),
    update: <K extends PersonKind>(kind: K, id: string, patch: Partial<InputOf<K>>) => t.call<ViewOf<K>>('PATCH', item(kind, id), patch),
    remove: (kind: PersonKind, id: string) => t.call<{ id: string; deleted: true }>('DELETE', item(kind, id)),
    restore: (kind: PersonKind, id: string) => t.call<PersonView>('POST', item(kind, id, '/restore')),
    /**
     * A data URL (image/*, ≤ 8 MB, ≤ 10 photos); the appearance and portrait are redone. A
     * character's photo needs `consent`: the parent has that person's OK.
     */
    addPhoto: (kind: PersonKind, id: string, dataUrl: string, consent?: boolean) =>
      t.call<PersonView>('POST', item(kind, id, '/photos'), consent === undefined ? { dataUrl } : { dataUrl, consent }),
    /** The child's answer to "Keep {name} as a friend?" at the end of the story that made the character. Answers once. */
    keepFriend: (characterId: string, keep: boolean) =>
      t.call<{ id: string; keep: 'kept' | 'declined' }>('POST', item('character', characterId, '/keep'), { keep }),
    removePhoto: (kind: PersonKind, id: string, photoId: string) => t.call<PersonView>('DELETE', item(kind, id, `/photos/${seg(photoId)}`)),
    refreshLikeness: (kind: PersonKind, id: string) => t.call<PersonView>('POST', item(kind, id, '/likeness/refresh')),
    /** Make the child's dance from the current avatar again (children only). */
    animateAvatar: (childId: string) => t.call<PersonView>('POST', item('child', childId, '/likeness/animate')),
    /** What plays while the next question is written: the choices, the pick, and what plays now. */
    waitingAnimations: (childId: string) => t.call<WaitingAnimations>('GET', item('child', childId, '/waiting-animations')),
    /** Pick the child's waiting animation: a library id, `own`, or null for the default. */
    setWaitingAnimation: (childId: string, id: string | null) => t.call<WaitingAnimations>('PUT', item('child', childId, '/waiting-animations'), { id }),
    /** Admin: the ready-made waiting animations. */
    waitingAnimationLibrary: {
      list: () => t.call<WaitingAnimationAdminView[]>('GET', '/admin/waiting-animations'),
      add: (name: string, dataUrl: string) => t.call<WaitingAnimationAdminView[]>('POST', '/admin/waiting-animations', { name, dataUrl }),
      /** Draw a character from a description and animate it (a few minutes; poll `list`). */
      generate: (name: string, prompt: string) => t.call<WaitingAnimationAdminView[]>('POST', '/admin/waiting-animations/generate', { name, prompt }),
      update: (id: string, patch: { name?: string; active?: boolean; order?: number; isDefault?: true }) =>
        t.call<WaitingAnimationAdminView[]>('PATCH', `/admin/waiting-animations/${seg(id)}`, patch),
      remove: (id: string) => t.call<WaitingAnimationAdminView[]>('DELETE', `/admin/waiting-animations/${seg(id)}`),
    },
    setAvatar: (kind: PersonKind, id: string, source: AvatarSource, photoId?: string) =>
      t.call<PersonView>('POST', item(kind, id, '/avatar'), photoId ? { source, photoId } : { source }),
    /** Admin: one family's children or characters. */
    listOf: <K extends PersonKind>(kind: K, ownerUid: string) =>
      t.call<ViewOf<K>[]>('GET', `/admin/${kind === 'child' ? 'children' : 'characters'}${query({ ownerUid })}`),
    /** Admin: move to another family. */
    reassignOwner: (kind: PersonKind, id: string, ownerUid: string) =>
      t.call<PersonView>('PATCH', `/admin/${kind === 'child' ? 'children' : 'characters'}/${seg(id)}`, { ownerUid }),
    /** The bare shape the mobile app reads (stored fields plus `likeness`). */
    childRecords: () => t.raw<ChildRecord[]>('GET', '/children'),
    childRecord: (childId: string) => t.raw<ChildRecord>('GET', `/children/${seg(childId)}`),
  };
}

function catalogApi(t: Transport) {
  return {
    /** The Forms a finished Story can become (live output types). */
    outputTypes: async (): Promise<StoryOutputType[]> =>
      (await t.raw<{ ok: boolean; outputTypes?: StoryOutputType[] }>('GET', '/storyOutputTypes')).outputTypes ?? [],
    /** The Styles a child can choose for a Book: the family's own first, then curated, filtered to the child's age. */
    bookStyles: (childId?: string | null) => t.call<BookStyleList>('GET', `/book-styles${query({ childId: childId ?? null })}`),
    /**
     * Writers and admins: change the authored configuration (story phases, prompt configs,
     * output types, print layouts; print products and story generators are admin only). The server
     * stamps `createdAt` / `updatedAt`.
     */
    admin: {
      create: (collection: CatalogCollectionName, data: Record<string, unknown>, id?: string) =>
        t.call<{ id: string }>('POST', `/admin/catalog/${seg(collection)}`, id ? { id, data } : { data }),
      set: (collection: CatalogCollectionName, id: string, data: Record<string, unknown>, options: { merge?: boolean } = {}) =>
        t.call<{ id: string }>('PUT', `/admin/catalog/${seg(collection)}/${seg(id)}`, { data, merge: options.merge === true }),
      /** Dotted paths (`layoutHints.pageCount`) change nested fields. */
      update: (collection: CatalogCollectionName, id: string, data: Record<string, unknown>) =>
        t.call<{ id: string }>('PATCH', `/admin/catalog/${seg(collection)}/${seg(id)}`, { data }),
      remove: (collection: CatalogCollectionName, id: string) => t.call<{ id: string; deleted: true }>('DELETE', `/admin/catalog/${seg(collection)}/${seg(id)}`),
      batch: (collection: CatalogCollectionName, items: Array<{ id: string; data: Record<string, unknown> }>, options: { merge?: boolean } = {}) =>
        t.call<{ written: number }>('POST', `/admin/catalog/${seg(collection)}/batch`, { items, merge: options.merge === true }),
    },
    /**
     * Writers and admins: story types, written whole in the authored shape (src/lib/story-type-schema.ts).
     * `replace` is needed to overwrite; `ifUpdatedAt` (the `updatedAt` read) refuses with 409
     * STORY_TYPE_CHANGED when someone else saved in between.
     */
    storyTypes: {
      put: (id: string, storyType: Record<string, unknown>, options: { replace?: boolean; ifUpdatedAt?: string | null } = {}) =>
        t.call<{ id: string; created: boolean; summary: StoryTypeSummary }>('PUT', `/admin/story-types/${seg(id)}`, {
          storyType,
          replace: options.replace === true,
          ...(options.ifUpdatedAt ? { ifUpdatedAt: options.ifUpdatedAt } : {}),
        }),
      /** Status (going live needs a complete story type) and ages. */
      patch: (id: string, patch: { status?: 'live' | 'draft'; ageFrom?: number | null; ageTo?: number | null }) =>
        t.call<{ id: string; summary: StoryTypeSummary }>('PATCH', `/admin/story-types/${seg(id)}`, patch),
      /** Compose the background track from the saved music prompt (30–60 s). */
      generateMusic: (id: string, durationMs?: number) =>
        t.call<{ audioUrl: string; durationMs: number }>('POST', '/music/generate', { storyTypeId: id, ...(durationMs ? { durationMs } : {}) }),
    },
  };
}

function personalStylesApi(t: Transport) {
  const item = (styleId: string, rest = '') => `/personal-styles/${seg(styleId)}${rest}`;
  return {
    /** The family's own picture Styles, the family limit and the upload statement version. Parent only; 404 FEATURE_OFF while dark. */
    list: () => t.call<PersonalStyleListView>('GET', '/personal-styles'),
    get: (styleId: string) => t.call<PersonalStyleView>('GET', item(styleId)),
    /** 409 STYLE_LIMIT at the family limit. */
    create: (input: { name: string; ageFrom?: number | null; ageTo?: number | null }) => t.call<PersonalStyleView>('POST', '/personal-styles', input),
    update: (styleId: string, patch: { name?: string; ageFrom?: number | null; ageTo?: number | null }) => t.call<PersonalStyleView>('PATCH', item(styleId), patch),
    /** The files go at once; the record of what was said about each picture is kept. */
    remove: (styleId: string) => t.call<{ styleId: string; status: 'deleted'; filesDeleted: number }>('DELETE', item(styleId)),
    /** A JPEG, PNG or WebP data URL (≤ 8 MB, ≤ 5 per Style) with the parent's answer and ticked statement. */
    addImage: (styleId: string, dataUrl: string, rights: PersonalImageRights) => t.call<PersonalStyleView>('POST', item(styleId, '/images'), { dataUrl, rights }),
    removeImage: (styleId: string, imageId: string) => t.call<PersonalStyleView>('DELETE', item(styleId, `/images/${seg(imageId)}`)),
    /** Send a draft to be checked; it becomes ready, held for a person, or a draft again with reasons. 409 NO_IMAGES / IMAGES_REFUSED. */
    submit: (styleId: string) => t.call<PersonalStyleView>('POST', item(styleId, '/submit')),
    admin: {
      /** Styles held for a person to look at, oldest first. Admin only. */
      held: () => t.call<{ styles: HeldPersonalStyleView[]; count: number }>('GET', '/admin/personal-styles'),
      /** 409 STYLE_NOT_HELD when it has moved on; 400 DECISIONS_MISSING / DECISION_MISSING. */
      review: (styleId: string, input: PersonalStyleReviewInput) =>
        t.call<{ style: PersonalStyleView; outcome: 'ready' | 'draft' | 'making' }>('POST', `/admin/personal-styles/${seg(styleId)}/review`, input),
      /** By Style id, Book id or family uid; with no query, the suspended Styles. */
      find: (q?: string) => t.call<{ styles: ModerationStyleView[] }>('GET', `/admin/personal-styles/find${query({ q: q ?? null })}`),
      /** Pause at once and email the family. 409 STYLE_NOT_SUSPENDABLE. */
      suspend: (styleId: string, input: { reason: 'report' | 'check'; note?: string; reportId?: string }) =>
        t.call<{ style: ModerationStyleView; notified: boolean }>('POST', `/admin/personal-styles/${seg(styleId)}/suspend`, input),
      /** Back to ready if it was ready, else draft. 409 STYLE_NOT_SUSPENDED. */
      unsuspend: (styleId: string, input: { note?: string; reportId?: string } = {}) =>
        t.call<{ style: ModerationStyleView }>('POST', `/admin/personal-styles/${seg(styleId)}/unsuspend`, input),
      /** Delete after review: files gone, rights record kept. 409 STYLE_DELETED. */
      remove: (styleId: string, input: { note?: string; reportId?: string } = {}) =>
        t.call<{ style: ModerationStyleView; filesDeleted: number }>('POST', `/admin/personal-styles/${seg(styleId)}/remove`, input),
      /** Delete every Style of one family (account closure or erasure request). */
      purgeFamily: (ownerUid: string, note?: string) =>
        t.call<{ ownerUid: string; deleted: number; filesDeleted: number }>('POST', '/admin/personal-styles/purge', { ownerUid, note }),
      /** Takedown reports: open first, then the latest closed. */
      reports: () => t.call<{ reports: ContentReportView[]; openCount: number }>('GET', '/admin/content-reports'),
      /** 409 REPORT_CLOSED. */
      closeReport: (reportId: string, outcome: string) => t.call<ContentReportView>('POST', `/admin/content-reports/${seg(reportId)}/close`, { outcome }),
    },
    /** Public takedown report; always `{ received: true }` for a valid body. */
    report: (input: ContentReportInput) => t.call<{ received: true }>('POST', '/content-reports', input),
  };
}

export function createStoryPicClient(config: StoryPicClientConfig) {
  const t = createTransport(config);
  return {
    stories: storiesApi(t),
    books: booksApi(t),
    orders: ordersApi(t),
    purchases: purchasesApi(t),
    gifts: giftsApi(t),
    plans: plansApi(t),
    parent: parentApi(t),
    asks: asksApi(t),
    people: peopleApi(t),
    catalog: catalogApi(t),
    personalStyles: personalStylesApi(t),
    /** The family's email switches (parent only). Order and style emails have none: they are always sent. */
    emailPrefs: () => t.call<EmailPrefs>('GET', '/user/email-prefs'),
    setEmailPrefs: (change: Partial<EmailPrefs>) => t.call<EmailPrefs>('PUT', '/user/email-prefs', change),
    /** An in-context tip: `show` is true only the first time this account reaches it. */
    claimTip: (tipId: 'storyCreation' | 'artGeneration') => t.call<{ show: boolean }>('POST', `/user/tips/${seg(tipId)}`),
    /** The family's Story and Book counts, in total and per child. */
    librarySummary: () => t.call<LibrarySummary>('GET', '/library/summary'),
    /** Text to speech (the parent's name check); answers a playable `data:` URL. */
    speak: async (text: string, voiceId?: string): Promise<string> => {
      const body: TTSRequest = { text, voiceId };
      const response = await t.raw<TTSResponse>('POST', '/tts', body);
      if (!response.ok || !response.audioData) throw new StoryPicApiError(response.errorMessage || 'Could not make the audio', 'TTS_FAILED', 500);
      return `data:${response.mimeType ?? 'audio/mpeg'};base64,${response.audioData}`;
    },
    /**
     * The parent PIN check: true when it matches, false for a wrong PIN. Throws for anything else
     * (429 PIN_LOCKED after too many tries, 400 PIN_NOT_SET, no connection).
     */
    verifyPin: async (pin: string): Promise<boolean> => {
      try {
        await t.raw<{ ok: true }>('POST', '/parent/verify-pin', { pin });
        return true;
      } catch (error) {
        if (error instanceof StoryPicApiError && error.code === 'INCORRECT_PIN') return false;
        throw error;
      }
    },
  };
}

export type StoryPicClient = ReturnType<typeof createStoryPicClient>;
