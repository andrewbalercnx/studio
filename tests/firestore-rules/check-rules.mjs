#!/usr/bin/env node
/**
 * Firestore security-rules checks against the emulator.
 *
 *   npm run test:rules
 *
 * Each check performs one client-SDK operation as a mock parent (or admin) and
 * asserts that the rules allow or deny it. The cases cover every browser write
 * the app makes today (they must stay allowed) and the server-trusted fields
 * the browser must not touch (they must stay denied). Add a case whenever a
 * rule or a client write changes.
 */
import { initializeApp } from 'firebase/app';
import {
  getFirestore, connectFirestoreEmulator, doc, setDoc, updateDoc, deleteDoc, getDoc, getDocs, addDoc, collection, query, where, serverTimestamp,
} from 'firebase/firestore';

const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080').split(':');

function client(name, token) {
  const app = initializeApp({ projectId: process.env.GCLOUD_PROJECT ?? 'demo-rules', apiKey: 'demo' }, name);
  const db = getFirestore(app);
  connectFirestoreEmulator(db, host, Number(port), { mockUserToken: token });
  return db;
}

const parent = client('parent', { sub: 'p1', user_id: 'p1' });
const admin = client('admin', { sub: 'a1', user_id: 'a1', isAdmin: true });
const writer = client('writer', { sub: 'w1', user_id: 'w1', isWriter: true });

/** Write a document of string fields as the emulator's owner, which the rules do not apply to. */
async function seedBypassingRules(collectionId, documentId, fields) {
  const projectId = process.env.GCLOUD_PROJECT ?? 'demo-rules';
  const url = `http://${host}:${port}/v1/projects/${projectId}/databases/(default)/documents/${collectionId}?documentId=${documentId}`;
  const body = { fields: Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, { stringValue: String(value) }])) };
  const response = await fetch(url, { method: 'POST', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!response.ok) throw new Error(`seed ${collectionId}/${documentId} failed: ${response.status} ${await response.text()}`);
}

let failures = 0;
async function check(label, expected, operation) {
  let actual;
  try {
    await operation();
    actual = 'allow';
  } catch (error) {
    actual = error.code === 'permission-denied' ? 'deny' : `error:${error.code}`;
  }
  const ok = actual === expected;
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}: expected ${expected}, got ${actual}`);
}

// Seed as admin.
await setDoc(doc(admin, 'children', 'c1'), { ownerUid: 'p1', displayName: 'Emma' });
await setDoc(doc(admin, 'children', 'c3'), { ownerUid: 'p1', displayName: 'Ana' });
await setDoc(doc(admin, 'children', 'c9'), { ownerUid: 'p2', displayName: 'Other' });
// A document still carrying only the old owner field (pre-migration): slice 6.3 makes it unreadable.
await setDoc(doc(admin, 'children', 'cLegacy'), { ownerParentUid: 'p1', displayName: 'Old' });
await setDoc(doc(admin, 'characters', 'ch1'), { ownerUid: 'p1', displayName: 'Rex' });
// A story written by the retired flows (parentUid, no schemaVersion): removed by the reset, unreadable before it.
await setDoc(doc(admin, 'stories', 's1'), { parentUid: 'p1', childId: 'c1', metadata: { title: 'Old', characterIds: [] }, isLocked: false });
await setDoc(doc(admin, 'systemConfig', 'diagnostics'), { enableAnalytics: false });
await setDoc(doc(admin, 'systemConfig', 'email'), { from: 'orders@example.com' });

// users: roles are custom claims (no doc field); PIN state is server-owned.
await check('signup creates the profile', 'allow', () => setDoc(doc(parent, 'users', 'p1'), {
  email: 'p@example.com', createdAt: serverTimestamp(),
}));
await check('signup with roles', 'deny', () => setDoc(doc(parent, 'users', 'p1'), { roles: { isAdmin: true } }));
await check('signup with flat isAdmin', 'deny', () => setDoc(doc(parent, 'users', 'p1'), {
  email: 'p@example.com', isAdmin: true, createdAt: serverTimestamp(),
}));
await check('write own roles field', 'deny', () => updateDoc(doc(parent, 'users', 'p1'), { roles: { isWriter: true } }));
await check('grant own flat isAdmin', 'deny', () => updateDoc(doc(parent, 'users', 'p1'), { isAdmin: true }));
await check('grant own flat isWriter', 'deny', () => updateDoc(doc(parent, 'users', 'p1'), { isWriter: true }));
await check('turn on own wizard targets', 'deny', () => updateDoc(doc(parent, 'users', 'p1'), { canShowWizardTargets: true }));
await check('replace own PIN hash', 'deny', () => updateDoc(doc(parent, 'users', 'p1'), { pinHash: 'x' }));
await check('clear own PIN lockout', 'deny', () => updateDoc(doc(parent, 'users', 'p1'), { pinFailedAttempts: 0 }));
await check('turn own email switches on directly', 'deny', () => updateDoc(doc(parent, 'users', 'p1'), { emailPrefs: { weeklySummary: true } }));
await check('cancel own account closure directly', 'deny', () => updateDoc(doc(parent, 'users', 'p1'), { closure: null }));
await check('rewrite own digest state', 'deny', () => updateDoc(doc(parent, 'users', 'p1'), { emailDigest: { dailyTold: [] } }));
await check('mark startup wizard complete', 'allow', () => updateDoc(doc(parent, 'users', 'p1'), { hasCompletedStartupWizard: true }));
await check('admin toggles wizard targets', 'allow', () => updateDoc(doc(admin, 'users', 'p1'), { canShowWizardTargets: true }));

// children and characters: server-written; the owner reads by ownerUid only (slice 6.3).
await check('read own child', 'allow', () => getDoc(doc(parent, 'children', 'c1')));
await check('read own child (c3)', 'allow', () => getDoc(doc(parent, 'children', 'c3')));
await check('old owner field no longer grants read', 'deny', () => getDoc(doc(parent, 'children', 'cLegacy')));
await check('list own children by ownerUid', 'allow', () => getDocs(query(collection(parent, 'children'), where('ownerUid', '==', 'p1'))));
await check('list own children by ownerParentUid no longer allowed', 'deny', () => getDocs(query(collection(parent, 'children'), where('ownerParentUid', '==', 'p1'))));
await check("read another family's child", 'deny', () => getDoc(doc(parent, 'children', 'c9')));
await check('create own child directly', 'deny', () => setDoc(doc(parent, 'children', 'c2'), { ownerUid: 'p1', displayName: 'Sam' }));
await check('create help-* child', 'deny', () => setDoc(doc(parent, 'children', 'help-x'), { ownerUid: 'p1' }));
await check('rename own child directly', 'deny', () => updateDoc(doc(parent, 'children', 'c1'), { displayName: 'Em' }));
await check('set own child avatar directly', 'deny', () => updateDoc(doc(parent, 'children', 'c3'), { 'likeness.avatar': 'https://example.com/a.png' }));
await check('move child to another family', 'deny', () => updateDoc(doc(parent, 'children', 'c1'), { ownerUid: 'victim' }));
await check('delete own child directly', 'deny', () => deleteDoc(doc(parent, 'children', 'c3')));
await check('read own character', 'allow', () => getDoc(doc(parent, 'characters', 'ch1')));
await check('create own character directly', 'deny', () => setDoc(doc(parent, 'characters', 'ch2'), { ownerUid: 'p1', displayName: 'Sam' }));
await check('edit own character directly', 'deny', () => updateDoc(doc(parent, 'characters', 'ch1'), { photos: [] }));
await check('admin edits a child', 'allow', () => updateDoc(doc(admin, 'children', 'c1'), { displayName: 'Emma' }));

// Authored configuration (slice 6.4a): written through /api/admin/catalog/**; browser writes admin only.
// Story types: written only by the server through the story type schema; no browser writes at all.
await seedBypassingRules('storyTypes', 'quest', { name: 'Quest' });
await check('parent reads a story type', 'allow', () => getDoc(doc(parent, 'storyTypes', 'quest')));
for (const c of ['storyTypes', 'storyPhases', 'promptConfigs', 'storyOutputTypes', 'printLayouts']) {
  await check(`writer writes ${c} directly`, 'deny', () => setDoc(doc(writer, c, 'w-test'), { name: 'x' }));
}
await check('parent writes a print product', 'deny', () => setDoc(doc(parent, 'printProducts', 'pp'), { name: 'x' }));
await check('admin writes a story type directly', 'deny', () => updateDoc(doc(admin, 'storyTypes', 'quest'), { name: 'Quest 2' }));
await check('admin writes story type history directly', 'deny', () => setDoc(doc(admin, 'storyTypes', 'quest', 'history', 'h1'), { name: 'x' }));

// Story sessions and the old storybook subcollections are gone (slice 5.4): no client access.
await check('create a story session', 'deny', () => setDoc(doc(parent, 'storySessions', 's2'), { parentUid: 'p1', childId: 'c1', status: 'in_progress' }));
await check('read a story session', 'deny', () => getDoc(doc(parent, 'storySessions', 's2')));
await check('mirror a session under the child', 'deny', () => setDoc(doc(parent, 'children', 'c1', 'sessions', 's2'), { parentUid: 'p1' }));
await check('create storybook on a story', 'deny', () => addDoc(collection(parent, 'stories', 's1', 'storybooks'), {
  parentUid: 'p1', storyId: 's1', pageGeneration: { status: 'idle' }, imageGeneration: { status: 'idle' },
}));
await check('write share token', 'deny', () => setDoc(doc(parent, 'stories', 's1', 'shareTokens', 't1'), { status: 'active' }));

// Stories written by the retired flows: no client reads or writes (owner rename, art style, soft delete are gone).
await check('create story directly', 'deny', () => setDoc(doc(parent, 'stories', 's9'), { parentUid: 'p1' }));
await check('read a legacy-shaped story', 'deny', () => getDoc(doc(parent, 'stories', 's1')));
await check('list legacy stories by parentUid', 'deny', () => getDocs(query(collection(parent, 'stories'), where('parentUid', '==', 'p1'))));
await check('rename a legacy-shaped story', 'deny', () => updateDoc(doc(parent, 'stories', 's1'), { 'metadata.title': 'New', updatedAt: serverTimestamp() }));
await check('soft-delete a legacy-shaped story', 'deny', () => updateDoc(doc(parent, 'stories', 's1'), {
  deletedAt: serverTimestamp(), deletedBy: 'p1', updatedAt: serverTimestamp(),
}));

// Stories (slice 5.3): created and changed only by the creation routes; owner reads Story and turns.
const targetStory = (ownerUid) => ({
  schemaVersion: 2, ownerUid, childId: 'c1', modeId: 'wizard', status: 'creating', cast: [], text: null, title: null, modeState: {},
});
await setDoc(doc(admin, 'stories', 'st1'), targetStory('p1'));
await setDoc(doc(admin, 'stories', 'st1', 'turns', '0000'), { ownerUid: 'p1', childId: 'c1', index: 0, role: 'ai', kind: 'prompt', prompt: 'Hi?' });
await setDoc(doc(admin, 'stories', 'st2'), targetStory('p2'));
await setDoc(doc(admin, 'stories', 'st2', 'turns', '0000'), { ownerUid: 'p2', childId: 'k2', index: 0, role: 'ai', kind: 'prompt', prompt: 'Hi?' });

await check('read own target story', 'allow', () => getDoc(doc(parent, 'stories', 'st1')));
await check('list own target stories', 'allow', () => getDocs(query(collection(parent, 'stories'), where('ownerUid', '==', 'p1'))));
await check('list own target stories for a child', 'allow', () => getDocs(query(collection(parent, 'stories'), where('ownerUid', '==', 'p1'), where('childId', '==', 'c1'))));
await check("read another family's target story", 'deny', () => getDoc(doc(parent, 'stories', 'st2')));
await check('create a target story directly', 'deny', () => setDoc(doc(parent, 'stories', 'st3'), targetStory('p1')));
await check('rename own target story', 'deny', () => updateDoc(doc(parent, 'stories', 'st1'), { 'metadata.title': 'New', updatedAt: serverTimestamp() }));
await check('complete own target story', 'deny', () => updateDoc(doc(parent, 'stories', 'st1'), { status: 'complete' }));
await check('soft-delete own target story', 'deny', () => updateDoc(doc(parent, 'stories', 'st1'), { deletedAt: serverTimestamp(), deletedBy: 'p1' }));
await check('turn a legacy story into a target story', 'deny', () => updateDoc(doc(parent, 'stories', 's1'), { schemaVersion: 2 }));
await check('read own turn', 'allow', () => getDoc(doc(parent, 'stories', 'st1', 'turns', '0000')));
await check('list own turns', 'allow', () => getDocs(query(collection(parent, 'stories', 'st1', 'turns'), where('ownerUid', '==', 'p1'))));
await check('list turns without the owner filter', 'deny', () => getDocs(collection(parent, 'stories', 'st1', 'turns')));
await check("read another family's turn", 'deny', () => getDoc(doc(parent, 'stories', 'st2', 'turns', '0000')));
await check('add a turn to own story', 'deny', () => setDoc(doc(parent, 'stories', 'st1', 'turns', '0001'), { ownerUid: 'p1', role: 'child', kind: 'input' }));
await check('edit own turn', 'deny', () => updateDoc(doc(parent, 'stories', 'st1', 'turns', '0000'), { prompt: 'x' }));
await check('create storybook on a target story', 'deny', () => addDoc(collection(parent, 'stories', 'st1', 'storybooks'), {
  parentUid: 'p1', storyId: 'st1', pageGeneration: { status: 'idle' }, imageGeneration: { status: 'idle' },
}));

// print (#9).
await check('create print order', 'deny', () => addDoc(collection(parent, 'printOrders'), { parentUid: 'p1', paymentStatus: 'paid' }));
// v2 print orders (slice 5.5b): owner reads by ownerUid; only the server writes; Stripe events are server-only.
await setDoc(doc(admin, 'printOrders', 'po1'), { ownerUid: 'p1', schemaVersion: 2, status: 'awaiting_payment' });
await setDoc(doc(admin, 'printOrders', 'po2'), { ownerUid: 'p2', schemaVersion: 2, status: 'awaiting_payment' });
await check('read own v2 print order', 'allow', () => getDoc(doc(parent, 'printOrders', 'po1')));
await check('list own v2 print orders', 'allow', () => getDocs(query(collection(parent, 'printOrders'), where('ownerUid', '==', 'p1'))));
await check("read another family's v2 print order", 'deny', () => getDoc(doc(parent, 'printOrders', 'po2')));
await check('mark own v2 print order paid', 'deny', () => updateDoc(doc(parent, 'printOrders', 'po1'), { status: 'paid' }));
await check('read a Stripe event', 'deny', () => getDoc(doc(parent, 'stripeEvents', 'evt1')));
// printStoryBooks (legacy, deleted in 5.6b): no client access.
await check('create a print storybook', 'deny', () => setDoc(doc(parent, 'printStoryBooks', 'pb1'), { ownerUserId: 'p1', storyId: 's1', pdfStatus: 'draft', pages: [] }));

// manuscripts, books, jobs (Phase 5): owner reads; only the server (Admin SDK) and admins write.
await setDoc(doc(admin, 'manuscripts', 'm1'), { ownerUid: 'p1', storyId: 's1', status: 'ready' });
await setDoc(doc(admin, 'manuscripts', 'm1', 'pages', '1'), { ownerUid: 'p1', pageNumber: 1, text: 'Once' });
await setDoc(doc(admin, 'manuscripts', 'm2'), { ownerUid: 'p2', storyId: 's2', status: 'ready' });
await setDoc(doc(admin, 'books', 'k1'), { ownerUid: 'p1', manuscriptId: 'm1', status: 'illustrating' });
await setDoc(doc(admin, 'books', 'k1', 'pages', '1'), { ownerUid: 'p1', pageNumber: 1, kind: 'cover', artUrl: null });
await setDoc(doc(admin, 'books', 'k1', 'castSheets', 'c1'), { ownerUid: 'p1', castId: 'c1', imageUrl: null });
await setDoc(doc(admin, 'books', 'k2'), { ownerUid: 'p2', manuscriptId: 'm2', status: 'ready' });
await setDoc(doc(admin, 'books', 'k2', 'pages', '1'), { ownerUid: 'p2', pageNumber: 1, kind: 'cover' });
await setDoc(doc(admin, 'jobs', 'j1'), { ownerUid: 'p1', kind: 'book.pageArt', status: 'running' });
await setDoc(doc(admin, 'jobs', 'j2'), { ownerUid: 'p2', kind: 'book.pageArt', status: 'running' });

await check('read own manuscript', 'allow', () => getDoc(doc(parent, 'manuscripts', 'm1')));
await check('read own manuscript page', 'allow', () => getDoc(doc(parent, 'manuscripts', 'm1', 'pages', '1')));
await check("read another family's manuscript", 'deny', () => getDoc(doc(parent, 'manuscripts', 'm2')));
await check('create manuscript', 'deny', () => setDoc(doc(parent, 'manuscripts', 'm3'), { ownerUid: 'p1', status: 'ready' }));
await check('update own manuscript', 'deny', () => updateDoc(doc(parent, 'manuscripts', 'm1'), { status: 'failed' }));
await check('write own manuscript page', 'deny', () => updateDoc(doc(parent, 'manuscripts', 'm1', 'pages', '1'), { text: 'x' }));
await check('read own book', 'allow', () => getDoc(doc(parent, 'books', 'k1')));
await check('list own books', 'allow', () => getDocs(query(collection(parent, 'books'), where('ownerUid', '==', 'p1'))));
await check('list all books', 'deny', () => getDocs(collection(parent, 'books')));
await check('read own book page', 'allow', () => getDoc(doc(parent, 'books', 'k1', 'pages', '1')));
await check('read own cast sheet', 'allow', () => getDoc(doc(parent, 'books', 'k1', 'castSheets', 'c1')));
await check("read another family's book", 'deny', () => getDoc(doc(parent, 'books', 'k2')));
await check("read another family's book page", 'deny', () => getDoc(doc(parent, 'books', 'k2', 'pages', '1')));
// The client queries of slice 5.2 (src/hooks/use-books.ts): owner-filtered lists.
await check("list own books for a child and story", 'allow', () => getDocs(query(collection(parent, 'books'), where('ownerUid', '==', 'p1'), where('childId', '==', 'c1'), where('storyId', '==', 's1'))));
await check('list own book pages', 'allow', () => getDocs(query(collection(parent, 'books', 'k1', 'pages'), where('ownerUid', '==', 'p1'))));
await check('list own manuscript pages', 'allow', () => getDocs(query(collection(parent, 'manuscripts', 'm1', 'pages'), where('ownerUid', '==', 'p1'))));
await check('list book pages without the owner filter', 'deny', () => getDocs(collection(parent, 'books', 'k1', 'pages')));
await check('create book', 'deny', () => setDoc(doc(parent, 'books', 'k3'), { ownerUid: 'p1', status: 'ready' }));
await check('lock own book directly', 'deny', () => updateDoc(doc(parent, 'books', 'k1'), { status: 'locked' }));
await check('set own page art', 'deny', () => updateDoc(doc(parent, 'books', 'k1', 'pages', '1'), { artUrl: 'https://example.com/x.png' }));
await check('read own job', 'allow', () => getDoc(doc(parent, 'jobs', 'j1')));
await check('list own jobs', 'allow', () => getDocs(query(collection(parent, 'jobs'), where('ownerUid', '==', 'p1'))));
await check("read another family's job", 'deny', () => getDoc(doc(parent, 'jobs', 'j2')));
await check('mark own job succeeded', 'deny', () => updateDoc(doc(parent, 'jobs', 'j1'), { status: 'succeeded' }));
await check('admin updates a book', 'allow', () => updateDoc(doc(admin, 'books', 'k1'), { status: 'ready' }));

// personalStyles: the owner reads their own; nobody writes from a client; never in imageStyles.
// Seeded past the rules (the emulator's owner token), since no client may write them.
await seedBypassingRules('personalStyles', 'ps_a', { ownerUid: 'p1', name: 'Our crayons', status: 'ready' });
await seedBypassingRules('personalStyles', 'ps_b', { ownerUid: 'p2', name: 'Their paints', status: 'ready' });
await check('read own personal style', 'allow', () => getDoc(doc(parent, 'personalStyles', 'ps_a')));
await check('list own personal styles', 'allow', () => getDocs(query(collection(parent, 'personalStyles'), where('ownerUid', '==', 'p1'))));
await check("read another family's personal style", 'deny', () => getDoc(doc(parent, 'personalStyles', 'ps_b')));
await check('list all personal styles', 'deny', () => getDocs(collection(parent, 'personalStyles')));
await check('create a personal style directly', 'deny', () => setDoc(doc(parent, 'personalStyles', 'ps_c'), { ownerUid: 'p1', name: 'x', status: 'ready' }));
await check('mark own personal style ready directly', 'deny', () => updateDoc(doc(parent, 'personalStyles', 'ps_a'), { status: 'ready' }));
await check('admin reads a personal style', 'allow', () => getDoc(doc(admin, 'personalStyles', 'ps_b')));
await check('admin writes a personal style directly', 'deny', () => updateDoc(doc(admin, 'personalStyles', 'ps_b'), { status: 'suspended' }));

// contentReports: a stranger's contact details; server only, admins included.
await seedBypassingRules('contentReports', 'r1', { status: 'open', name: 'Rights Co', email: 'claims@rights.test' });
await check('parent reads a content report', 'deny', () => getDoc(doc(parent, 'contentReports', 'r1')));
await check('parent files a content report directly', 'deny', () => setDoc(doc(parent, 'contentReports', 'r2'), { status: 'open' }));
await check('admin reads a content report directly', 'deny', () => getDoc(doc(admin, 'contentReports', 'r1')));

// MCP connections and the audit log: server only, admins included.
await seedBypassingRules('mcpTokens', 't1', { kind: 'access', uid: 'admin-uid', grantId: 'g1' });
await seedBypassingRules('mcpGrants', 'g1', { uid: 'admin-uid', active: true });
await check('admin reads an MCP token record directly', 'deny', () => getDoc(doc(admin, 'mcpTokens', 't1')));
await check('admin reads an MCP connection directly', 'deny', () => getDoc(doc(admin, 'mcpGrants', 'g1')));
await check('parent writes an MCP token record', 'deny', () => setDoc(doc(parent, 'mcpTokens', 't2'), { kind: 'access' }));
await check('admin writes the audit log directly', 'deny', () => setDoc(doc(admin, 'adminActions', 'a1'), { tool: 'x' }));
await check('admin reads a story test directly', 'deny', () => getDoc(doc(admin, 'storyTests', 't1')));
await check('writer writes a story test step directly', 'deny', () => setDoc(doc(writer, 'storyTests', 't1', 'steps', '0'), { n: 0 }));

// systemConfig: only diagnostics is readable by non-admins.
await check('read diagnostics', 'allow', () => getDoc(doc(parent, 'systemConfig', 'diagnostics')));
await check('read email config', 'deny', () => getDoc(doc(parent, 'systemConfig', 'email')));

console.log(failures ? `${failures} rule check(s) FAILED` : 'All rule checks passed');
process.exit(failures ? 1 : 0);
