'use client';

import { authFetch } from '@/lib/auth-fetch';
import { collection, addDoc, serverTimestamp, updateDoc } from 'firebase/firestore';
import type { Firestore, DocumentReference } from 'firebase/firestore';
import { api } from '@/lib/api';
import { REGRESSION_SUITE_TAG, addRegressionMeta, cleanupRegressionArtifacts, createArtifactTracker, trackArtifact } from '@/components/admin/regression/shared';
import type { RegressionContext } from './context';

/** Regression scenarios run from the admin regression page. */
export async function runScenarioAndApiTests({ firestore, auth, updateTestResult, setDiagnostics }: RegressionContext): Promise<void> {
  if (!firestore) return;
  
  const artifacts = createArtifactTracker();

  const createRegressionChild = async (data: Record<string, any>, scenarioId: string) => {
      const childRef = await addDoc(collection(firestore, 'children'), addRegressionMeta(data, scenarioId));
      trackArtifact(artifacts, 'children', childRef.id);
      return childRef;
  };

  const createRegressionPrintOrder = async (data: Record<string, any>, scenarioId: string) => {
      const orderRef = await addDoc(collection(firestore, 'printOrders'), addRegressionMeta(data, scenarioId));
      trackArtifact(artifacts, 'printOrders', orderRef.id);
      return orderRef;
  }

  const createRegressionCharacter = async (data: Record<string, any>, scenarioId: string) => {
      const characterRef = await addDoc(collection(firestore, 'characters'), addRegressionMeta(data, scenarioId));
      trackArtifact(artifacts, 'characters', characterRef.id);
      return characterRef;
  };

  const tagExistingDoc = async (docRef: DocumentReference, scenarioId: string) => {
      await updateDoc(docRef, addRegressionMeta({}, scenarioId));
  };

  let apiSummary: any = {};

  try {

  // Test: API_BOOKS_V3_AUTH — the server-side Book pipeline routes (slice 5.1).
  // All five reject anonymous calls (401). Authenticated calls on ids that do
  // not exist get past the auth gate and return 404, so no Manuscript or Book
  // is created, no allowance is charged and no AI runs. The full pipeline is
  // covered by src/server/books/__tests__/pipeline.test.ts (and runs in the
  // emulator with TEST_MODE=1).
  try {
      const booksToken = await auth?.currentUser?.getIdToken?.();
      if (!booksToken) throw new Error('Admin authentication required for books auth test.');
      const missingStory = { storyId: 'regression-missing-story', formId: 'regression-missing-form' };
      const missingBook = 'regression-missing-book';
      // method defaults to POST; authed calls on missing ids return 404 unless
      // `expectAuthed` says otherwise (the Books list returns 200 for any owner).
      const routes: Array<{ path: string; body?: unknown; method?: 'GET' | 'POST' | 'PUT'; expectAuthed?: number }> = [
          { path: '/api/manuscripts', body: missingStory },
          { path: '/api/books', body: { ...missingStory, styleId: 'regression-missing-style', idempotencyKey: 'regression-books-auth' } },
          { path: `/api/books/${missingBook}/pages/2/retry` },
          { path: '/api/books', method: 'GET', expectAuthed: 200 },
          { path: `/api/books/${missingBook}`, method: 'GET', expectAuthed: 404 },
          // Print render (slice 5.5a): a missing Book is 404 before any template is read or render started.
          { path: `/api/books/${missingBook}/print-options`, method: 'GET', expectAuthed: 404 },
          { path: `/api/books/${missingBook}/preview`, method: 'GET', expectAuthed: 404 },
          // The parent ties a print template to a Book: a missing Book is 404 before any redraw starts.
          { path: `/api/books/${missingBook}/layout`, method: 'PUT', body: { layoutId: null } },
          { path: `/api/books/${missingBook}/renders`, body: { layoutId: 'regression-missing-layout', idempotencyKey: 'regression-render-auth' } },
          { path: `/api/books/${missingBook}/renders`, method: 'GET', expectAuthed: 404 },
          { path: `/api/books/${missingBook}/renders/regression-missing-render`, method: 'GET', expectAuthed: 404 },
          // Print orders (slice 5.5b): a missing Book or order is 404 before any render, payment or Stripe call.
          {
              path: '/api/orders',
              body: {
                  bookId: missingBook, layoutId: 'regression-missing-layout', quantity: 1, idempotencyKey: 'regression-orders-auth',
                  contactEmail: 'regression@storypic.test',
                  shippingAddress: { name: 'Regression Test', line1: '1 High Street', city: 'London', postalCode: 'SW1A 1AA' },
              },
          },
          { path: '/api/orders', method: 'GET', expectAuthed: 200 },
          { path: '/api/orders/regression-missing-order', method: 'GET', expectAuthed: 404 },
          { path: '/api/orders/regression-missing-order/checkout' },
          { path: '/api/orders/regression-missing-order/pay-with-credits' },
          { path: '/api/orders/regression-missing-order/cancel' },
      ];
      for (const route of routes) {
          const method = route.method ?? 'POST';
          const init = { method, body: method === 'GET' || route.body === undefined ? undefined : JSON.stringify(route.body) };
          // Plain fetch: authFetch would attach the signed-in admin's token.
          const anonymous = await fetch(route.path, { ...init, headers: { 'Content-Type': 'application/json' } });
          if (anonymous.status !== 401) throw new Error(`${method} ${route.path}: expected 401 without auth, got ${anonymous.status}`);
          const authed = await authFetch(route.path, {
              ...init,
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${booksToken}` },
          });
          const expected = route.expectAuthed ?? 404;
          if (authed.status !== expected) throw new Error(`${method} ${route.path}: expected ${expected} authed, got ${authed.status}`);
      }
      updateTestResult('API_BOOKS_V3_AUTH', {
          status: 'PASS',
          message: 'manuscripts, books (create/list/get), retry, layout, print-options, renders and orders reject anonymous calls (401); authed calls return 404 for missing ids and 200 for the Books list.',
      });
  } catch (e: any) {
      updateTestResult('API_BOOKS_V3_AUTH', { status: 'ERROR', message: e.message });
  }

  // Test: API_STORIES_V3_AUTH — the creation routes (slice 5.3) and hiding
  // (hide, unhide, delete, the hidden list). All reject anonymous calls (401). Authenticated calls on a child or story that
  // does not exist get past the auth gate and return 404, so no Story is
  // created, no allowance is checked or charged and no AI runs. The engines and
  // story.finish are covered by src/server/creation/__tests__/.
  try {
      const storiesToken = await auth?.currentUser?.getIdToken?.();
      if (!storiesToken) throw new Error('Admin authentication required for stories auth test.');
      const missingStory = 'regression-missing-story';
      const routes: Array<{ path: string; body?: unknown; method?: string }> = [
          { path: '/api/stories', body: { childId: 'regression-missing-child', modeId: 'wizard', idempotencyKey: 'regression-stories-auth' } },
          { path: `/api/stories/${missingStory}/turns`, body: { input: { kind: 'choice', optionId: 'A' }, idempotencyKey: 'regression-turns-auth' } },
          { path: `/api/stories/${missingStory}/hide` },
          { path: `/api/stories/${missingStory}/unhide` },
          { path: `/api/stories/${missingStory}`, method: 'DELETE' },
          { path: '/api/stories/hidden?childId=regression-missing-child', method: 'GET' },
          { path: `/api/stories/${missingStory}/finish` },
      ];
      for (const route of routes) {
          const init = { method: route.method ?? 'POST', body: route.body === undefined ? undefined : JSON.stringify(route.body) };
          // Plain fetch: authFetch would attach the signed-in admin's token.
          const anonymous = await fetch(route.path, { ...init, headers: { 'Content-Type': 'application/json' } });
          if (anonymous.status !== 401) throw new Error(`${route.path}: expected 401 without auth, got ${anonymous.status}`);
          const authed = await authFetch(route.path, {
              ...init,
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${storiesToken}` },
          });
          if (authed.status !== 404) throw new Error(`${route.path}: expected 404 for a missing id, got ${authed.status}`);
      }
      updateTestResult('API_STORIES_V3_AUTH', {
          status: 'PASS',
          message: 'stories, turns, hide, unhide, delete, hidden list and finish reject anonymous calls (401) and return 404 for missing ids.',
      });
  } catch (e: any) {
      updateTestResult('API_STORIES_V3_AUTH', { status: 'ERROR', message: e.message });
  }

  // Test: API_STORIES_READ — the read routes (slice 5.4). Anonymous calls are
  // refused (401); a missing child or story is 404; the mode list has the
  // kid-safe shape (no prompts, exactly one recommended when any exist).
  try {
      const readToken = await auth?.currentUser?.getIdToken?.();
      if (!readToken) throw new Error('Admin authentication required for stories read test.');
      const reads: Array<{ path: string; authed: number }> = [
          { path: '/api/stories?childId=regression-missing-child', authed: 404 },
          { path: '/api/stories/regression-missing-story', authed: 404 },
          { path: '/api/creation-modes', authed: 200 },
          { path: '/api/creation-modes?childId=regression-missing-child', authed: 404 },
      ];
      for (const read of reads) {
          const anonymous = await fetch(read.path, { cache: 'no-store' });
          if (anonymous.status !== 401) throw new Error(`${read.path}: expected 401 without auth, got ${anonymous.status}`);
          const authed = await authFetch(read.path, { headers: { Authorization: `Bearer ${readToken}` }, cache: 'no-store' });
          if (authed.status !== read.authed) throw new Error(`${read.path}: expected ${read.authed}, got ${authed.status}`);
          if (read.path === '/api/creation-modes') {
              const body = await authed.json();
              const modes = body?.data?.modes;
              if (!Array.isArray(modes)) throw new Error('creation-modes: data.modes is not an array');
              if (modes.some((m: any) => !m.modeId || !m.name || 'prompts' in m)) throw new Error('creation-modes: a mode has the wrong shape');
              if (modes.length > 0 && modes.filter((m: any) => m.recommended).length !== 1) throw new Error('creation-modes: expected exactly one recommended mode');
              if (modes.some((m: any) => !m.guide || !('about' in m.guide) || !('howTo' in m.guide))) throw new Error('creation-modes: a mode has no child guide');
          }
      }
      updateTestResult('API_STORIES_READ', { status: 'PASS', message: 'Story list, story and mode list refuse anonymous calls; missing ids are 404; modes have the kid-safe shape and a child guide.' });
  } catch (e: any) {
      updateTestResult('API_STORIES_READ', { status: 'ERROR', message: e.message });
  }

  // Test: API_ADMIN_AI_COSTS — anonymous 401; the admin reads the 7-day cost report and the
  // price table (read-only: no prices are saved).
  try {
      const anonymous = await globalThis.fetch('/api/admin/ai-costs?days=7', { cache: 'no-store' });
      if (anonymous.status !== 401) throw new Error(`anonymous: expected 401, got ${anonymous.status}`);
      const [reportRes, pricingRes] = await Promise.all([
        authFetch('/api/admin/ai-costs?days=7', { cache: 'no-store' }),
        authFetch('/api/admin/ai-costs/pricing', { cache: 'no-store' }),
      ]);
      const report = await reportRes.json();
      const pricing = await pricingRes.json();
      if (!reportRes.ok || typeof report?.data?.total?.calls !== 'number' || !Array.isArray(report?.data?.byPurpose)) {
          throw new Error(`report: unexpected response ${reportRes.status}: ${JSON.stringify(report).slice(0, 200)}`);
      }
      if (!pricingRes.ok || typeof pricing?.data?.pricing?.models !== 'object' || !Array.isArray(pricing?.data?.models)) {
          throw new Error(`pricing: unexpected response ${pricingRes.status}: ${JSON.stringify(pricing).slice(0, 200)}`);
      }
      updateTestResult('API_ADMIN_AI_COSTS', { status: 'PASS', message: `${report.data.total.calls} calls in 7 days (${report.data.total.unpricedCalls} unpriced); ${pricing.data.models.length} models in the price table.` });
  } catch (e: any) {
      updateTestResult('API_ADMIN_AI_COSTS', { status: 'ERROR', message: e.message });
  }

  // Test: API_ADMIN_USER_ROLES — anonymous 401; the admin's own admin role is in the
  // claim-backed list; removing one's own admin role is refused (409), so nothing changes.
  try {
      const anonymous = await globalThis.fetch('/api/admin/users/roles', { cache: 'no-store' });
      if (anonymous.status !== 401) throw new Error(`anonymous: expected 401, got ${anonymous.status}`);
      const uid = auth?.currentUser?.uid;
      if (!uid) throw new Error('Admin authentication required for roles test.');
      const res = await authFetch('/api/admin/users/roles', { cache: 'no-store' });
      const body = await res.json();
      if (!res.ok || body?.data?.byUid?.[uid]?.isAdmin !== true) {
          throw new Error(`expected own admin role in list, got ${res.status}: ${JSON.stringify(body).slice(0, 200)}`);
      }
      const selfDemote = await authFetch(`/api/admin/users/${encodeURIComponent(uid)}/roles`, {
          method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role: 'admin', grant: false }),
      });
      if (selfDemote.status !== 409) throw new Error(`self-demotion: expected 409, got ${selfDemote.status}`);
      updateTestResult('API_ADMIN_USER_ROLES', { status: 'PASS', message: `${Object.keys(body.data.byUid).length} account(s) with a role; self-demotion refused.` });
  } catch (e: any) {
      updateTestResult('API_ADMIN_USER_ROLES', { status: 'ERROR', message: e.message });
  }

  // Test: API_ADMIN_ALLOWANCES — anonymous 401; the admin reads their own family's
  // allowances (read-only: nothing is adjusted).
  try {
      const anonymous = await globalThis.fetch('/api/admin/allowances?q=x', { cache: 'no-store' });
      if (anonymous.status !== 401) throw new Error(`anonymous: expected 401, got ${anonymous.status}`);
      const uid = auth?.currentUser?.uid;
      if (!uid) throw new Error('Admin authentication required for allowances test.');
      const res = await authFetch(`/api/admin/allowances?q=${encodeURIComponent(uid)}`, { cache: 'no-store' });
      const body = await res.json();
      if (!res.ok || !Array.isArray(body?.data?.family) || !Array.isArray(body?.data?.history)) {
          throw new Error(`unexpected response ${res.status}: ${JSON.stringify(body).slice(0, 200)}`);
      }
      updateTestResult('API_ADMIN_ALLOWANCES', { status: 'PASS', message: `Read ${body.data.family.length} family balances, ${body.data.history.length} history entries.` });
  } catch (e: any) {
      updateTestResult('API_ADMIN_ALLOWANCES', { status: 'ERROR', message: e.message });
  }

  // Test: API_ANSWER_ANIMATIONS — the choice animations for the play view; anonymous 401.
  try {
      const anonymous = await globalThis.fetch('/api/answer-animations', { cache: 'no-store' });
      if (anonymous.status !== 401) throw new Error(`anonymous: expected 401, got ${anonymous.status}`);
      const res = await authFetch('/api/answer-animations', { cache: 'no-store' });
      const body = await res.json();
      const data = body?.data;
      const shapeOk = (a: any) => a && typeof a.cssAnimationName === 'string' && typeof a.cssKeyframes === 'string' && typeof a.durationMs === 'number';
      if (!res.ok || !Array.isArray(data?.exit) || !data.exit.every(shapeOk) || (data.selection !== null && !shapeOk(data.selection))) {
          throw new Error(`unexpected response ${res.status}: ${JSON.stringify(body).slice(0, 200)}`);
      }
      updateTestResult('API_ANSWER_ANIMATIONS', {
          status: 'PASS',
          message: `${data.exit.length} exit animations, ${data.selection ? 'a' : 'no'} selection animation${data.exit.length > 0 && data.selection ? '' : ' (seed them at /admin/answer-animations, or picks will not animate)'}.`,
      });
  } catch (e: any) {
      updateTestResult('API_ANSWER_ANIMATIONS', { status: 'ERROR', message: e.message });
  }

  // Test: API_LIBRARY_SUMMARY — counts for the caller's family; anonymous 401.
  try {
      const anonymous = await globalThis.fetch('/api/library/summary', { cache: 'no-store' });
      if (anonymous.status !== 401) throw new Error(`anonymous: expected 401, got ${anonymous.status}`);
      const res = await authFetch('/api/library/summary', { cache: 'no-store' });
      const body = await res.json();
      const totals = body?.data?.totals;
      if (!res.ok || typeof totals?.stories !== 'number' || typeof totals?.books !== 'number' || typeof body?.data?.byChild !== 'object') {
          throw new Error(`unexpected response ${res.status}: ${JSON.stringify(body).slice(0, 200)}`);
      }
      updateTestResult('API_LIBRARY_SUMMARY', { status: 'PASS', message: `Totals: ${totals.stories} stories, ${totals.books} books.` });
  } catch (e: any) {
      updateTestResult('API_LIBRARY_SUMMARY', { status: 'ERROR', message: e.message });
  }

  // Test: API_PARENT_HOME — the parent home: anonymous 401, the view's shape; dismiss refuses a bad
  // kind (400) and a child that is not the caller's (404). Dismisses nothing real.
  try {
      const anonymous = await globalThis.fetch('/api/parent/home', { cache: 'no-store' });
      if (anonymous.status !== 401) throw new Error(`anonymous: expected 401, got ${anonymous.status}`);
      const res = await authFetch('/api/parent/home', { cache: 'no-store' });
      const body = await res.json();
      const data = body?.data;
      if (!res.ok || !Array.isArray(data?.waiting) || !Array.isArray(data?.children) || !Array.isArray(data?.books) || typeof data?.plan?.text !== 'string') {
          throw new Error(`unexpected response ${res.status}: ${JSON.stringify(body).slice(0, 200)}`);
      }
      const post = (payload: unknown) => authFetch('/api/parent/home/dismiss', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const bad = await post({ childId: 'x', kind: 'not_a_step' });
      if (bad.status !== 400) throw new Error(`bad kind: expected 400, got ${bad.status}`);
      const missing = await post({ childId: 'regression_missing_child', kind: 'add_age' });
      if (missing.status !== 404) throw new Error(`unknown child: expected 404, got ${missing.status}`);
      updateTestResult('API_PARENT_HOME', { status: 'PASS', message: `${data.children.length} children, ${data.books.length} books, ${data.waiting.length} waiting; plan: ${data.plan.text}.` });
  } catch (e: any) {
      updateTestResult('API_PARENT_HOME', { status: 'ERROR', message: e.message });
  }

  // Test: API_PARENT_ACCOUNT — the Account page's plan line: anonymous 401, and the plan line's shape
  // (left counts, refill date or null, the same text kind as the home's).
  try {
      const anonymous = await globalThis.fetch('/api/parent/account', { cache: 'no-store' });
      if (anonymous.status !== 401) throw new Error(`anonymous: expected 401, got ${anonymous.status}`);
      const res = await authFetch('/api/parent/account', { cache: 'no-store' });
      const body = await res.json();
      const plan = body?.data?.plan;
      if (!res.ok || typeof plan?.text !== 'string' || typeof plan?.storiesLeft !== 'number' || !(plan.refillsOn === null || typeof plan.refillsOn === 'string')) {
          throw new Error(`unexpected response ${res.status}: ${JSON.stringify(body).slice(0, 200)}`);
      }
      updateTestResult('API_PARENT_ACCOUNT', { status: 'PASS', message: `${plan.planName ?? 'Free allowance'}: ${plan.text}.` });
  } catch (e: any) {
      updateTestResult('API_PARENT_ACCOUNT', { status: 'ERROR', message: e.message });
  }

  // Test: API_PARENT_BOOKS — the Books tab: anonymous 401, three shelves whose counts match their
  // lengths, and a 404 for a child that is not the caller's.
  try {
      const anonymous = await globalThis.fetch('/api/parent/books', { cache: 'no-store' });
      if (anonymous.status !== 401) throw new Error(`anonymous: expected 401, got ${anonymous.status}`);
      const res = await authFetch('/api/parent/books', { cache: 'no-store' });
      const body = await res.json();
      const shelves = body?.data;
      const keys = ['toCheck', 'making', 'ready'] as const;
      if (!res.ok || !shelves?.counts || keys.some((k) => !Array.isArray(shelves[k]) || shelves[k].length !== shelves.counts[k])) {
          throw new Error(`unexpected response ${res.status}: ${JSON.stringify(body).slice(0, 200)}`);
      }
      const stranger = await authFetch('/api/parent/books?childId=not-a-child-of-yours', { cache: 'no-store' });
      if (stranger.status !== 404) throw new Error(`unknown child: expected 404, got ${stranger.status}`);
      updateTestResult('API_PARENT_BOOKS', { status: 'PASS', message: `To check ${shelves.counts.toCheck}, making ${shelves.counts.making}, ready ${shelves.counts.ready}.` });
  } catch (e: any) {
      updateTestResult('API_PARENT_BOOKS', { status: 'ERROR', message: e.message });
  }

  // Test: API_FREE_PLAN — the landing page's free offer: open without signing in, offer null or its
  // counts and line.
  try {
      const res = await globalThis.fetch('/api/free-plan', { cache: 'no-store' });
      const body = await res.json();
      const offer = body?.data?.offer;
      if (!res.ok || !(offer === null || (typeof offer?.text === 'string' && typeof offer?.stories === 'number' && typeof offer?.books === 'number'))) {
          throw new Error(`unexpected response ${res.status}: ${JSON.stringify(body).slice(0, 200)}`);
      }
      updateTestResult('API_FREE_PLAN', { status: 'PASS', message: offer ? offer.text : 'No free plan offers stories or books.' });
  } catch (e: any) {
      updateTestResult('API_FREE_PLAN', { status: 'ERROR', message: e.message });
  }

  // Test: API_SET_PIN — anonymous 401 and a PIN that is not 4 digits 400. (Replacing a real PIN is
  // not run here: it would change the tester's own PIN.)
  try {
      const anonymous = await globalThis.fetch('/api/parent/set-pin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: '1234' }) });
      if (anonymous.status !== 401) throw new Error(`anonymous: expected 401, got ${anonymous.status}`);
      const bad = await authFetch('/api/parent/set-pin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: '12' }) });
      if (bad.status !== 400) throw new Error(`short PIN: expected 400, got ${bad.status}`);
      updateTestResult('API_SET_PIN', { status: 'PASS', message: 'Refuses anonymous callers and a PIN that is not 4 digits.' });
  } catch (e: any) {
      updateTestResult('API_SET_PIN', { status: 'ERROR', message: e.message });
  }

  // Test: API_ACCOUNT_CLOSE — anonymous 401 on close and on the daily run; the Account view says
  // whether the account is closing. (Closing is not run here: it would close the tester's account.)
  try {
      const anonymous = await globalThis.fetch('/api/parent/account/close', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      if (anonymous.status !== 401) throw new Error(`anonymous close: expected 401, got ${anonymous.status}`);
      const run = await globalThis.fetch('/api/internal/account-closures/run', { method: 'POST' });
      if (run.status !== 401) throw new Error(`anonymous run: expected 401, got ${run.status}`);
      const account = await authFetch('/api/parent/account', { cache: 'no-store' });
      const body = await account.json().catch(() => null);
      if (!account.ok || !body?.ok || !('closure' in (body.data ?? {}))) throw new Error(`account view: expected { plan, closure }, got ${account.status}`);
      updateTestResult('API_ACCOUNT_CLOSE', { status: 'PASS', message: `Refuses anonymous callers; the account is ${body.data.closure ? 'closing' : 'not closing'}.` });
  } catch (e: any) {
      updateTestResult('API_ACCOUNT_CLOSE', { status: 'ERROR', message: e.message });
  }

  // Test: API_PEOPLE_RULES — a child needs an age (400 AGE_REQUIRED) and a character's photo needs
  // the consent tick (400 CONSENT_REQUIRED). Both are refused before anything is written.
  try {
      const json = { 'Content-Type': 'application/json' };
      const child = await authFetch('/api/children', { method: 'POST', headers: json, body: JSON.stringify({ displayName: 'Regression No Age', idempotencyKey: 'regression-no-age-0001' }) });
      const childBody = await child.json().catch(() => null);
      if (child.status !== 400 || childBody?.error?.code !== 'AGE_REQUIRED') throw new Error(`child without an age: expected 400 AGE_REQUIRED, got ${child.status} ${childBody?.error?.code}`);
      const photo = await authFetch('/api/characters/regression-missing-character/photos', { method: 'POST', headers: json, body: JSON.stringify({ dataUrl: 'data:image/png;base64,iVBORw0KGgo=' }) });
      const photoBody = await photo.json().catch(() => null);
      if (photo.status !== 400 || photoBody?.error?.code !== 'CONSENT_REQUIRED') throw new Error(`photo without the tick: expected 400 CONSENT_REQUIRED, got ${photo.status} ${photoBody?.error?.code}`);
      updateTestResult('API_PEOPLE_RULES', { status: 'PASS', message: 'Age required for a child; consent required for a character photo.' });
  } catch (e: any) {
      updateTestResult('API_PEOPLE_RULES', { status: 'ERROR', message: e.message });
  }

  // Test: API_PLANS — plans: anonymous 401, the view's shape, bad bodies 400 (start, change, add-on). Starts no Checkout, changes nothing.
  try {
      const anonymous = await globalThis.fetch('/api/plans', { cache: 'no-store' });
      if (anonymous.status !== 401) throw new Error(`anonymous: expected 401, got ${anonymous.status}`);
      const plans = await (await authFetch('/api/plans', { cache: 'no-store' })).json();
      if (typeof plans?.data?.enabled !== 'boolean' || !Array.isArray(plans?.data?.offers) || !Array.isArray(plans?.data?.addOnOffers)) throw new Error(`plans: ${JSON.stringify(plans).slice(0, 200)}`);
      const bad = await authFetch('/api/plans', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      if (bad.status !== 400) throw new Error(`bad body: expected 400, got ${bad.status}`);
      const badAddOn = await authFetch('/api/plans/add-ons', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      if (badAddOn.status !== 400) throw new Error(`add-on bad body: expected 400, got ${badAddOn.status}`);
      const badChange = await authFetch('/api/plans/change', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      if (badChange.status !== 400) throw new Error(`change bad body: expected 400, got ${badChange.status}`);
      updateTestResult('API_PLANS', { status: 'PASS', message: plans.data.current ? `On ${plans.data.current.name}.` : `${plans.data.offers.length} plans on sale.` });
  } catch (e: any) {
      updateTestResult('API_PLANS', { status: 'ERROR', message: e.message });
  }

  // Test: API_WAITING_ANIMATIONS — anonymous 401, an unknown child 404, a bad pick body 400, the
  // admin library's shape, a bad upload 400 and a generate request with no description 400. Changes nothing.
  try {
      const anonymous = await globalThis.fetch('/api/children/regression_missing_child/waiting-animations', { cache: 'no-store' });
      if (anonymous.status !== 401) throw new Error(`anonymous: expected 401, got ${anonymous.status}`);
      const missing = await authFetch('/api/children/regression_missing_child/waiting-animations', { cache: 'no-store' });
      if (missing.status !== 404) throw new Error(`unknown child: expected 404, got ${missing.status}`);
      const json = { 'Content-Type': 'application/json' };
      const badPick = await authFetch('/api/children/regression_missing_child/waiting-animations', { method: 'PUT', headers: json, body: '{}' });
      if (badPick.status !== 400) throw new Error(`bad pick: expected 400, got ${badPick.status}`);
      const library = await (await authFetch('/api/admin/waiting-animations', { cache: 'no-store' })).json();
      if (!Array.isArray(library?.data)) throw new Error(`library: ${JSON.stringify(library).slice(0, 200)}`);
      const badUpload = await authFetch('/api/admin/waiting-animations', { method: 'POST', headers: json, body: JSON.stringify({ name: 'x', dataUrl: 'data:text/plain;base64,aGk=' }) });
      if (badUpload.status !== 400) throw new Error(`bad upload: expected 400, got ${badUpload.status}`);
      const badGenerate = await authFetch('/api/admin/waiting-animations/generate', { method: 'POST', headers: json, body: JSON.stringify({ name: 'x' }) });
      if (badGenerate.status !== 400) throw new Error(`generate without a description: expected 400, got ${badGenerate.status}`);
      updateTestResult('API_WAITING_ANIMATIONS', { status: 'PASS', message: `${library.data.length} ready-made animations; ${library.data.filter((i: { isDefault: boolean }) => i.isDefault).length} default.` });
  } catch (e: any) {
      updateTestResult('API_WAITING_ANIMATIONS', { status: 'ERROR', message: e.message });
  }

  // Test: API_GIFTS — gifts: public offers shape (no sign-in), an unknown gift 404, a bad body 400,
  // redeem 401 signed out and 400 for an empty code, admin void 404 and reissue 400, the admin list's shape.
  // Starts no Checkout, redeems or voids nothing.
  try {
      const offers = await (await globalThis.fetch('/api/gifts/offers', { cache: 'no-store' })).json();
      if (typeof offers?.data?.enabled !== 'boolean' || !Array.isArray(offers?.data?.offers)) throw new Error(`offers: ${JSON.stringify(offers).slice(0, 200)}`);
      const missing = await globalThis.fetch('/api/gifts/gf_regression_missing?session=cs_none', { cache: 'no-store' });
      if (missing.status !== 404) throw new Error(`unknown gift: expected 404, got ${missing.status}`);
      const badBody = await globalThis.fetch('/api/gifts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      if (badBody.status !== 400) throw new Error(`bad body: expected 400, got ${badBody.status}`);
      // Redeem: needs sign-in; an empty code is refused before it counts as a wrong try.
      const redeemSignedOut = await globalThis.fetch('/api/gifts/redeem', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: 'STORY-AAAA-AAAA' }) });
      if (redeemSignedOut.status !== 401) throw new Error(`redeem signed out: expected 401, got ${redeemSignedOut.status}`);
      const redeemEmpty = await authFetch('/api/gifts/redeem', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: '' }) });
      if (redeemEmpty.status !== 400) throw new Error(`redeem empty code: expected 400, got ${redeemEmpty.status}`);
      // Admin void and reissue: an unknown gift 404, a missing reason 400. Changes nothing.
      const voidMissing = await authFetch('/api/admin/gifts/gf_regression_missing/void', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reason: 'regression' }) });
      if (voidMissing.status !== 404) throw new Error(`void unknown gift: expected 404, got ${voidMissing.status}`);
      const reissueNoReason = await authFetch('/api/admin/gifts/gf_regression_missing/reissue', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      if (reissueNoReason.status !== 400) throw new Error(`reissue without a reason: expected 400, got ${reissueNoReason.status}`);
      const list = await (await authFetch('/api/admin/gifts', { cache: 'no-store' })).json();
      if (!Array.isArray(list?.data)) throw new Error(`admin list: ${JSON.stringify(list).slice(0, 200)}`);
      updateTestResult('API_GIFTS', { status: 'PASS', message: `${offers.data.offers.length} gifts on sale (enabled ${offers.data.enabled}); ${list.data.length} sold.` });
  } catch (e: any) {
      updateTestResult('API_GIFTS', { status: 'ERROR', message: e.message });
  }

  // Test: API_PURCHASES — top-ups: anonymous 401, offers and history shapes, an unknown
  // purchase 404, a bad body 400. Starts no Checkout.
  try {
      const anonymous = await globalThis.fetch('/api/purchases/offers', { cache: 'no-store' });
      if (anonymous.status !== 401) throw new Error(`anonymous: expected 401, got ${anonymous.status}`);
      const offers = await (await authFetch('/api/purchases/offers', { cache: 'no-store' })).json();
      if (typeof offers?.data?.enabled !== 'boolean' || !Array.isArray(offers?.data?.offers)) throw new Error(`offers: ${JSON.stringify(offers).slice(0, 200)}`);
      const history = await (await authFetch('/api/purchases', { cache: 'no-store' })).json();
      if (!Array.isArray(history?.data)) throw new Error(`history: ${JSON.stringify(history).slice(0, 200)}`);
      const missing = await authFetch('/api/purchases/pu_regression_missing', { cache: 'no-store' });
      if (missing.status !== 404) throw new Error(`unknown purchase: expected 404, got ${missing.status}`);
      const bad = await authFetch('/api/purchases', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ quantity: 0 }) });
      if (bad.status !== 400) throw new Error(`bad body: expected 400, got ${bad.status}`);
      updateTestResult('API_PURCHASES', { status: 'PASS', message: `${offers.data.enabled ? offers.data.offers.length : 'no'} top-ups on sale; ${history.data.length} bought.` });
  } catch (e: any) {
      updateTestResult('API_PURCHASES', { status: 'ERROR', message: e.message });
  }

  // Test: API_ADMIN_TRACE — the Book/Story trace route: anonymous 401, no id
  // 400, an unknown Book 404. Read-only.
  try {
      const traceToken = await auth?.currentUser?.getIdToken?.();
      if (!traceToken) throw new Error('Admin authentication required for trace test.');
      const anonymous = await globalThis.fetch('/api/admin/trace?bookId=bk_regression', { cache: 'no-store' });
      if (anonymous.status !== 401) throw new Error(`anonymous: expected 401, got ${anonymous.status}`);
      const headers = { Authorization: `Bearer ${traceToken}` };
      const noId = await authFetch('/api/admin/trace', { headers, cache: 'no-store' });
      if (noId.status !== 400) throw new Error(`no id: expected 400, got ${noId.status}`);
      const missing = await authFetch('/api/admin/trace?bookId=bk_regression_missing', { headers, cache: 'no-store' });
      if (missing.status !== 404) throw new Error(`missing book: expected 404, got ${missing.status}`);
      updateTestResult('API_ADMIN_TRACE', { status: 'PASS', message: 'Trace refuses anonymous calls, requires an id and 404s an unknown Book.' });
  } catch (e: any) {
      updateTestResult('API_ADMIN_TRACE', { status: 'ERROR', message: e.message });
  }

  // Test: API_CREATION_EVAL — the creation evaluation routes: anonymous 401,
  // the catalog lists five modes and the preset personas, an invalid start
  // body is 400. No model calls (a real start spends them).
  try {
      const evalToken = await auth?.currentUser?.getIdToken?.();
      if (!evalToken) throw new Error('Admin authentication required for creation-eval test.');
      const anonymous = await globalThis.fetch('/api/internal/creation-eval', { cache: 'no-store' });
      if (anonymous.status !== 401) throw new Error(`anonymous: expected 401, got ${anonymous.status}`);
      const headers = { Authorization: `Bearer ${evalToken}`, 'Content-Type': 'application/json' };
      const catalogRes = await authFetch('/api/internal/creation-eval', { headers, cache: 'no-store' });
      const catalog = (await catalogRes.json())?.data;
      if (!catalogRes.ok || catalog?.modes?.length !== 5 || !Array.isArray(catalog?.personas) || catalog.personas.length === 0) {
          throw new Error(`catalog: unexpected ${catalogRes.status}: ${JSON.stringify(catalog).slice(0, 200)}`);
      }
      if (catalog.personas.some((p: any) => !p.personaId || typeof p.persona?.age !== 'number' || !p.adversary?.goals?.length)) {
          throw new Error('catalog: a persona has the wrong shape');
      }
      const bad = await authFetch('/api/internal/creation-eval/start', { method: 'POST', headers, body: JSON.stringify({ modeId: 'nope' }) });
      if (bad.status !== 400) throw new Error(`invalid start body: expected 400, got ${bad.status}`);
      updateTestResult('API_CREATION_EVAL', { status: 'PASS', message: `Catalog: ${catalog.modes.length} modes, ${catalog.personas.length} personas; anonymous 401; bad body 400.` });
  } catch (e: any) {
      updateTestResult('API_CREATION_EVAL', { status: 'ERROR', message: e.message });
  }

  // Test: API_STORY_TYPES_ADMIN — story type authoring from the admin page:
  // an invalid document is 400 and nothing is written (the check runs before
  // any write). Anonymous calls are in the 401 sweep.
  try {
      const stToken = await auth?.currentUser?.getIdToken?.();
      if (!stToken) throw new Error('Admin authentication required for story-types test.');
      const headers = { Authorization: `Bearer ${stToken}`, 'Content-Type': 'application/json' };
      const bad = await authFetch('/api/admin/story-types/regression-invalid', { method: 'PUT', headers, body: JSON.stringify({ storyType: { name: 'No steps' } }) });
      if (bad.status !== 400) throw new Error(`invalid document: expected 400, got ${bad.status}`);
      updateTestResult('API_STORY_TYPES_ADMIN', { status: 'PASS', message: 'Invalid document 400.' });
  } catch (e: any) {
      updateTestResult('API_STORY_TYPES_ADMIN', { status: 'ERROR', message: e.message });
  }

  // Test: API_PERSONA — the persona cookie endpoint (Sprint W4-A).
  // Validation-only: never sets a real child persona for the admin (that
  // would scope this browser's subsequent generation requests); finishes
  // with DELETE so the suite always leaves the browser unscoped.
  try {
      const personaToken = await auth?.currentUser?.getIdToken?.();
      if (!personaToken) throw new Error('Admin authentication required for persona test.');

      // 1. Unauthenticated -> 401
      const unauthedPersonaRes = await globalThis.fetch('/api/persona', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ childId: 'regression-persona-child' }),
      });
      if (unauthedPersonaRes.status !== 401) throw new Error(`Expected 401 without auth, got ${unauthedPersonaRes.status}`);

      const personaHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${personaToken}` };

      // 2. Bad childId type -> 400
      const badPersonaRes = await authFetch('/api/persona', {
          method: 'POST', headers: personaHeaders, body: JSON.stringify({ childId: 123 }),
      });
      if (badPersonaRes.status !== 400) throw new Error(`Expected 400 for non-string childId, got ${badPersonaRes.status}`);

      // 3. Unknown childId -> 404 (or 503 when no signing secret is configured locally)
      const missingPersonaRes = await authFetch('/api/persona', {
          method: 'POST', headers: personaHeaders, body: JSON.stringify({ childId: 'regression-persona-nonexistent-child' }),
      });
      if (missingPersonaRes.status !== 404 && missingPersonaRes.status !== 503) {
          throw new Error(`Expected 404 for unknown childId (or 503 unconfigured), got ${missingPersonaRes.status}`);
      }

      // 4. DELETE clears (no auth required by design — sign-out path)
      const clearPersonaRes = await authFetch('/api/persona', { method: 'DELETE' });
      if (!clearPersonaRes.ok) throw new Error(`Expected DELETE to clear the persona, got ${clearPersonaRes.status}`);

      updateTestResult('API_PERSONA', {
          status: 'PASS',
          message: 'persona requires auth (401), validates childId (400 bad type, 404 unknown), and DELETE clears the cookie. Browser left unscoped.',
      });
  } catch (e: any) {
      updateTestResult('API_PERSONA', { status: 'ERROR', message: e.message });
  }

  // Test: API_VERIFY_PIN_LOCKOUT — verify-pin brute-force lockout policy
  // (Sprint W4-A). Uses the dryRun seam: reports the lockout configuration
  // and current state WITHOUT comparing a PIN or recording an attempt, so
  // the admin account can never be locked out by this suite.
  try {
      const pinDryRunToken = await auth?.currentUser?.getIdToken?.();
      if (!pinDryRunToken) throw new Error('Admin authentication required for verify-pin lockout test.');
      const pinDryRunHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${pinDryRunToken}` };

      const dryRunRes = await authFetch('/api/parent/verify-pin', {
          method: 'POST', headers: pinDryRunHeaders, body: JSON.stringify({ dryRun: true }),
      });
      const dryRunPayload = await dryRunRes.json();
      if (!dryRunRes.ok || dryRunPayload?.ok !== true || dryRunPayload?.dryRun !== true) {
          throw new Error(`Expected dry-run 200, got ${dryRunRes.status}: ${dryRunPayload?.message || ''}`);
      }
      if (dryRunPayload?.lockout?.maxAttempts !== 5 || dryRunPayload?.lockout?.lockoutMs !== 300000) {
          throw new Error(`Unexpected lockout config: ${JSON.stringify(dryRunPayload?.lockout)}`);
      }
      if (typeof dryRunPayload?.failedAttempts !== 'number' || typeof dryRunPayload?.locked !== 'boolean') {
          throw new Error('Dry-run response missing failedAttempts/locked state.');
      }

      // Format validation still rejects without recording an attempt.
      const shortPinRes = await authFetch('/api/parent/verify-pin', {
          method: 'POST', headers: pinDryRunHeaders, body: JSON.stringify({ pin: '12' }),
      });
      if (shortPinRes.status !== 400) throw new Error(`Expected 400 for short PIN, got ${shortPinRes.status}`);

      updateTestResult('API_VERIFY_PIN_LOCKOUT', {
          status: 'PASS',
          message: `Lockout policy live (${dryRunPayload.lockout.maxAttempts} attempts / ${dryRunPayload.lockout.lockoutMs / 60000} min); locked=${dryRunPayload.locked}, failedAttempts=${dryRunPayload.failedAttempts}; bad format 400s. Non-destructive (dryRun).`,
      });
  } catch (e: any) {
      updateTestResult('API_VERIFY_PIN_LOCKOUT', { status: 'ERROR', message: e.message });
  }

  // Test: SCENARIO_LIKENESS_PHOTO_JOBS
  // Adds a minimal photo through POST /api/children/{id}/photos (slice 5.7) and checks that
  // the photo is stored and the appearance and portrait jobs are queued.
  try {
      const authToken = await auth?.currentUser?.getIdToken?.();
      if (!authToken) throw new Error('Admin auth token not available.');

      const childRef = await createRegressionChild({
          displayName: 'Photo Trigger Test Child',
          ownerUid: `${REGRESSION_SUITE_TAG}-photo-parent`,
          createdAt: serverTimestamp(),
          likes: [],
          dislikes: [],
      }, 'SCENARIO_LIKENESS_PHOTO_JOBS');

      // Minimal 1×1 PNG
      const MINIMAL_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI6QAAAABJRU5ErkJggg==';

      const uploadRes = await authFetch(`/api/children/${encodeURIComponent(childRef.id)}/photos`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
          body: JSON.stringify({ dataUrl: MINIMAL_PNG }),
      });
      const uploadBody = await uploadRes.json();
      if (!uploadRes.ok || !uploadBody?.ok) {
          throw new Error(uploadBody?.error?.message || `Photo upload API returned ${uploadRes.status}`);
      }
      const view = uploadBody.data;
      if (!Array.isArray(view?.photoIds) || view.photoIds.length !== 1) {
          throw new Error(`Expected 1 photo after upload, got ${Array.isArray(view?.photoIds) ? view.photoIds.length : typeof view?.photoIds}.`);
      }
      const status = view.likenessStatus ?? {};
      if (status.describe === 'idle' || status.portrait === 'idle') {
          throw new Error(`Expected appearance and portrait jobs queued, got describe=${status.describe}, portrait=${status.portrait}.`);
      }

      updateTestResult('SCENARIO_LIKENESS_PHOTO_JOBS', {
          status: 'PASS',
          message: `Photo stored; describe=${status.describe}, portrait=${status.portrait}.`,
      });
  } catch (e: any) {
      updateTestResult('SCENARIO_LIKENESS_PHOTO_JOBS', { status: 'ERROR', message: e.message });
  }

  // --- API Tests ---

  // Test: API_CHARACTERS_KEEP — anonymous 401; a bad body 400; an unknown character 404. Nothing is written.
  try {
      const anonymous = await globalThis.fetch('/api/characters/regression-none/keep', { method: 'POST', body: JSON.stringify({ keep: true }) });
      if (anonymous.status !== 401) throw new Error(`anonymous: expected 401, got ${anonymous.status}`);
      const bad = await authFetch('/api/characters/regression-none/keep', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ keep: 'yes' }) });
      if (bad.status !== 400) throw new Error(`bad body: expected 400, got ${bad.status}`);
      const missing = await authFetch('/api/characters/regression-none/keep', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ keep: true }) });
      const body = await missing.json().catch(() => null);
      if (missing.status !== 404 || body?.error?.code !== 'CHARACTER_NOT_FOUND') throw new Error(`unknown character: expected 404 CHARACTER_NOT_FOUND, got ${missing.status} ${body?.error?.code}`);
      updateTestResult('API_CHARACTERS_KEEP', { status: 'PASS', message: 'Anonymous 401; bad body 400; unknown character 404.' });
  } catch (e: any) {
      updateTestResult('API_CHARACTERS_KEEP', { status: 'ERROR', message: e.message });
  }

  // Test: API_BOOKS_CHECK_SHARE — the parent's book routes refuse anonymous callers (401) and an unknown
  // Book (404); words need a body (400). The public share read answers 404 for an unknown link. Nothing is written.
  try {
      const routes: Array<[string, string, string | undefined]> = [
          ['PUT', '/api/books/regression-none/pages/2/words', JSON.stringify({ text: 'Hello' })],
          ['POST', '/api/books/regression-none/check', undefined],
          ['POST', '/api/books/regression-none/share', undefined],
          ['DELETE', '/api/books/regression-none/share', undefined],
      ];
      for (const [method, url, body] of routes) {
          const anonymous = await globalThis.fetch(url, { method, body, headers: body ? { 'Content-Type': 'application/json' } : undefined });
          if (anonymous.status !== 401) throw new Error(`${method} ${url} anonymous: expected 401, got ${anonymous.status}`);
          const missing = await authFetch(url, { method, body, headers: body ? { 'Content-Type': 'application/json' } : undefined });
          if (missing.status !== 404) throw new Error(`${method} ${url} unknown book: expected 404, got ${missing.status}`);
      }
      const noWords = await authFetch('/api/books/regression-none/pages/2/words', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}) });
      if (noWords.status !== 400) throw new Error(`words without text: expected 400, got ${noWords.status}`);
      const share = await globalThis.fetch('/api/shares/regression-unknown-link-0000');
      const shareBody = await share.json().catch(() => null);
      if (share.status !== 404 || shareBody?.error?.code !== 'SHARE_NOT_FOUND') throw new Error(`unknown link: expected 404 SHARE_NOT_FOUND, got ${share.status} ${shareBody?.error?.code}`);
      updateTestResult('API_BOOKS_CHECK_SHARE', { status: 'PASS', message: 'Anonymous 401; unknown book 404; words body 400; unknown share link 404.' });
  } catch (e: any) {
      updateTestResult('API_BOOKS_CHECK_SHARE', { status: 'ERROR', message: e.message });
  }

  // Test: API_ASKS — "Ask a grown-up": anonymous 401; a bad kind 400; an unknown child 404; "Not now"
  // on an unknown ask 404. Nothing is written.
  try {
      const json = { 'Content-Type': 'application/json' };
      const anonymous = await globalThis.fetch('/api/asks', { method: 'POST', headers: json, body: JSON.stringify({ childId: 'regression-none', kind: 'books' }) });
      if (anonymous.status !== 401) throw new Error(`anonymous: expected 401, got ${anonymous.status}`);
      const bad = await authFetch('/api/asks', { method: 'POST', headers: json, body: JSON.stringify({ childId: 'regression-none', kind: 'money' }) });
      if (bad.status !== 400) throw new Error(`bad kind: expected 400, got ${bad.status}`);
      const unknown = await authFetch('/api/asks', { method: 'POST', headers: json, body: JSON.stringify({ childId: 'regression-none', kind: 'books' }) });
      const unknownBody = await unknown.json().catch(() => null);
      if (unknown.status !== 404 || unknownBody?.error?.code !== 'CHILD_NOT_FOUND') throw new Error(`unknown child: expected 404 CHILD_NOT_FOUND, got ${unknown.status} ${unknownBody?.error?.code}`);
      const decline = await authFetch('/api/asks/regression-none/decline', { method: 'POST' });
      if (decline.status !== 404) throw new Error(`unknown ask: expected 404, got ${decline.status}`);
      updateTestResult('API_ASKS', { status: 'PASS', message: 'Anonymous 401; bad kind 400; unknown child 404; unknown ask 404.' });
  } catch (e: any) {
      updateTestResult('API_ASKS', { status: 'ERROR', message: e.message });
  }

  // Test: API_USER_EMAIL_PREFS — the email switches: anonymous 401; GET answers the three switches;
  // an unknown switch 400 before anything is written. Nothing is changed.
  try {
      const anonymous = await globalThis.fetch('/api/user/email-prefs');
      if (anonymous.status !== 401) throw new Error(`anonymous: expected 401, got ${anonymous.status}`);
      const read = await authFetch('/api/user/email-prefs');
      const readBody = await read.json().catch(() => null);
      const prefs = readBody?.data;
      if (read.status !== 200 || !['asks', 'dailyBooks', 'weeklySummary'].every((k) => typeof prefs?.[k] === 'boolean')) {
          throw new Error(`GET: expected 200 with asks, dailyBooks and weeklySummary, got ${read.status}`);
      }
      const unknown = await authFetch('/api/user/email-prefs', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ regressionUnknown: true }) });
      const unknownBody = await unknown.json().catch(() => null);
      if (unknown.status !== 400 || unknownBody?.error?.code !== 'UNKNOWN_EMAIL_PREF') throw new Error(`unknown switch: expected 400 UNKNOWN_EMAIL_PREF, got ${unknown.status} ${unknownBody?.error?.code}`);
      updateTestResult('API_USER_EMAIL_PREFS', { status: 'PASS', message: `Anonymous 401; switches read (asks ${prefs.asks}, daily ${prefs.dailyBooks}, weekly ${prefs.weeklySummary}); unknown switch 400.` });
  } catch (e: any) {
      updateTestResult('API_USER_EMAIL_PREFS', { status: 'ERROR', message: e.message });
  }

  // Test: API_USER_TIPS — an unknown tip is refused (400) before anything is written; anonymous 401.
  try {
      const anonymous = await globalThis.fetch('/api/user/tips/storyCreation', { method: 'POST' });
      if (anonymous.status !== 401) throw new Error(`anonymous: expected 401, got ${anonymous.status}`);
      const unknown = await authFetch('/api/user/tips/regression-unknown-tip', { method: 'POST' });
      const body = await unknown.json().catch(() => null);
      if (unknown.status !== 400 || body?.error?.code !== 'UNKNOWN_TIP') throw new Error(`unknown tip: expected 400 UNKNOWN_TIP, got ${unknown.status} ${body?.error?.code}`);
      updateTestResult('API_USER_TIPS', { status: 'PASS', message: 'Anonymous 401; unknown tip 400.' });
  } catch (e: any) {
      updateTestResult('API_USER_TIPS', { status: 'ERROR', message: e.message });
  }

  // Test: API_ADMIN_OPS_METRICS — ops dashboard metrics shape (read-only).
  try {
      const opsToken = await auth?.currentUser?.getIdToken?.();
      if (!opsToken) throw new Error('Authentication required.');
      const response = await authFetch('/api/admin/ops/metrics', {
          headers: { Authorization: `Bearer ${opsToken}` },
      });
      const result = await response.json();
      if (response.status !== 200) {
          throw new Error(`API returned status ${response.status}: ${result.errorMessage || 'Unknown error'}`);
      }
      if (result.ok !== true) throw new Error('API response missing ok:true.');
      if (typeof result.analytics?.activeUsers?.available !== 'boolean') {
          throw new Error('analytics.activeUsers missing available flag.');
      }
      if (typeof result.analytics?.funnel?.available !== 'boolean') {
          throw new Error('analytics.funnel missing available flag.');
      }
      if (typeof result.generation?.total !== 'number' || typeof result.generation?.errorRate !== 'number') {
          throw new Error('generation section missing total/errorRate numbers.');
      }
      if (typeof result.printOrders?.placed !== 'number' || !result.printOrders?.conversion) {
          throw new Error('printOrders section missing placed/conversion.');
      }
      const phState = result.analytics.activeUsers.available ? 'PostHog live' : 'PostHog gated';
      updateTestResult('API_ADMIN_OPS_METRICS', { status: 'PASS', message: `Metrics OK (${phState}); ${result.generation.total} flow runs, ${result.printOrders.placed} orders in window.` });
  } catch (e: any) {
      updateTestResult('API_ADMIN_OPS_METRICS', { status: 'FAIL', message: e.message });
  }

  // Test: API_ADMIN_OPS_HEALTH_CHECK — dry-run evaluates checks without alerting/persisting.
  try {
      const opsToken = await auth?.currentUser?.getIdToken?.();
      if (!opsToken) throw new Error('Authentication required.');
      const response = await authFetch('/api/admin/ops/health-check?dryRun=1', {
          method: 'POST',
          headers: { Authorization: `Bearer ${opsToken}` },
      });
      const result = await response.json();
      if (response.status !== 200) {
          throw new Error(`API returned status ${response.status}: ${result.errorMessage || 'Unknown error'}`);
      }
      if (result.ok !== true) throw new Error('API response missing ok:true.');
      if (result.dryRun !== true) throw new Error('Expected dryRun:true in response.');
      if (!Array.isArray(result.results) || result.results.length !== 3) {
          throw new Error(`Expected 3 health-check results, got ${Array.isArray(result.results) ? result.results.length : typeof result.results}.`);
      }
      const badCheck = result.results.find((r: any) => !r.id || typeof r.breached !== 'boolean' || !r.summary);
      if (badCheck) throw new Error('A health-check result is missing id/breached/summary.');
      if (!Array.isArray(result.alertsSent) || result.alertsSent.length !== 0) {
          throw new Error('Dry run must not send alerts.');
      }
      updateTestResult('API_ADMIN_OPS_HEALTH_CHECK', { status: 'PASS', message: `3 checks evaluated (healthy=${result.healthy}); no alerts on dry run.` });
  } catch (e: any) {
      updateTestResult('API_ADMIN_OPS_HEALTH_CHECK', { status: 'FAIL', message: e.message });
  }

  // Test: API_HEALTH — canary/rollback probe (W3-B). Read-only; verifies the
  // verbose body shape (version + firestore dependency probe). A 'degraded'
  // 503 is a FAIL (the probe is doing its job — the dependency is down).
  try {
      const response = await authFetch('/api/health', { cache: 'no-store' });
      const result = await response.json();
      if (!result.version || typeof result.version !== 'string') {
          throw new Error('Response missing version (build SHA).');
      }
      if (result.status === 'ok' && result.checks === undefined) {
          // Minimal body — the health_verbose flag is off; still a valid state.
          updateTestResult('API_HEALTH', { status: 'PASS', message: `Minimal body (health_verbose=false); version=${result.version}.` });
      } else if (response.status === 200 && result.status === 'ok') {
          if (result.checks?.firestore?.ok !== true) throw new Error('Firestore probe not ok despite status ok.');
          if (typeof result.uptimeSeconds !== 'number') throw new Error('Response missing uptimeSeconds.');
          updateTestResult('API_HEALTH', { status: 'PASS', message: `ok; version=${result.version}; firestore ${result.checks.firestore.latencyMs}ms.` });
      } else {
          throw new Error(`Status ${response.status}/${result.status}; firestore error: ${result.checks?.firestore?.error || 'unknown'}`);
      }
  } catch (e: any) {
      updateTestResult('API_HEALTH', { status: 'FAIL', message: e.message });
  }

  // Test: API_AUTH_PASSWORD_RESET — public route; an invalid address is a 400.
  // A valid address is not tried: it would email a real person.
  try {
      const bad = await globalThis.fetch('/api/auth/password-reset', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'not-an-email' }),
          cache: 'no-store',
      });
      if (bad.status !== 400) throw new Error(`invalid email: expected 400, got ${bad.status}`);
      updateTestResult('API_AUTH_PASSWORD_RESET', { status: 'PASS', message: 'Rejects an invalid address with 400.' });
  } catch (e: any) {
      updateTestResult('API_AUTH_PASSWORD_RESET', { status: 'FAIL', message: e.message });
  }

  // Test: API_ROUTE_AUTH_ANON — Phase 0 route auth. Calls protected routes
  // with NO token (plain fetch, deliberately not authFetch) and expects a
  // refusal before any AI call, Firestore read or upstream billing happens.
  // The IDs are placeholders; a 404 would mean auth ran too late.
  try {
      const anonymous: Array<{ path: string; init?: RequestInit; expect: number[] }> = [
          { path: '/api/postcode/lookup?postcode=SW1A1AA', expect: [401] },
          { path: '/api/webhooks/mixam', init: { method: 'POST', body: '{}' }, expect: [401, 503] },
          // Unsigned Stripe events: 400 (bad signature), or 503 while Stripe is not configured.
          { path: '/api/webhooks/stripe', init: { method: 'POST', body: '{}' }, expect: [400, 503] },
          { path: '/api/admin/orders', expect: [401] },
          { path: '/api/admin/orders/settings', expect: [401] },
          // Children and characters (slice 5.7a): every route refuses anonymous calls.
          { path: '/api/children', init: { method: 'POST', body: '{}' }, expect: [401] },
          { path: '/api/characters', expect: [401] },
          { path: '/api/characters/regression-anon/photos', init: { method: 'POST', body: '{}' }, expect: [401] },
          { path: '/api/children/regression-anon/avatar', init: { method: 'POST', body: '{}' }, expect: [401] },
          { path: '/api/admin/children/regression-anon', init: { method: 'PATCH', body: '{}' }, expect: [401] },
          { path: '/api/admin/children?ownerUid=regression-anon', init: { method: 'GET' }, expect: [401] },
          { path: '/api/admin/catalog/storyPhases/regression-anon', init: { method: 'PATCH', body: '{"data":{}}' }, expect: [401] },
          { path: '/api/admin/catalog/storyPhases', init: { method: 'POST', body: '{"data":{}}' }, expect: [401] },
          { path: '/api/admin/story-types/regression-anon', init: { method: 'PUT', body: '{"storyType":{}}' }, expect: [401] },
          { path: '/api/admin/story-types/regression-anon', init: { method: 'PATCH', body: '{"status":"draft"}' }, expect: [401] },
          { path: '/api/music/generate', init: { method: 'POST', body: '{"storyTypeId":"regression-anon"}' }, expect: [401] },
          { path: '/api/admin/characters?ownerUid=regression-anon', init: { method: 'GET' }, expect: [401] },
          { path: '/api/admin/stories?ownerUid=regression-anon', init: { method: 'GET' }, expect: [401] },
          // MCP (src/server/mcp): no token, no connection list, no consent.
          { path: '/api/mcp', init: { method: 'POST', body: '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' }, expect: [401] },
          { path: '/api/admin/mcp/grants', init: { method: 'GET' }, expect: [401] },
          { path: '/api/admin/mcp/grants/regression-anon', init: { method: 'DELETE' }, expect: [401] },
          { path: '/api/oauth/authorize', init: { method: 'POST', body: '{"params":{},"approve":true}' }, expect: [401] },
      ];
      const failures: string[] = [];
      for (const { path, init, expect } of anonymous) {
          const response = await globalThis.fetch(path, {
              ...init,
              headers: { 'Content-Type': 'application/json' },
              cache: 'no-store',
          });
          if (!expect.includes(response.status)) failures.push(`${path} → ${response.status}`);
      }
      if (failures.length > 0) throw new Error(`Not rejected: ${failures.join('; ')}`);
      updateTestResult('API_ROUTE_AUTH_ANON', { status: 'PASS', message: `${anonymous.length} protected routes refused anonymous calls.` });
  } catch (e: any) {
      updateTestResult('API_ROUTE_AUTH_ANON', { status: 'FAIL', message: e.message });
  }

  // Test: API_MCP_DISCOVERY — what Claude reads before it can sign in to the MCP
  // server: both metadata documents, and a 401 whose WWW-Authenticate header
  // points at the resource metadata. Read-only.
  try {
      const resource = await (await globalThis.fetch('/.well-known/oauth-protected-resource/api/mcp', { cache: 'no-store' })).json();
      const issuer = await (await globalThis.fetch('/.well-known/oauth-authorization-server', { cache: 'no-store' })).json();
      const challenge = await globalThis.fetch('/api/mcp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{"jsonrpc":"2.0","id":1,"method":"initialize"}',
          cache: 'no-store',
      });
      const header = challenge.headers.get('www-authenticate') ?? '';
      const problems: string[] = [];
      if (!String(resource.resource ?? '').endsWith('/api/mcp')) problems.push(`resource is ${resource.resource}`);
      if (resource.authorization_servers?.[0] !== issuer.issuer) problems.push('authorization_servers[0] is not the issuer');
      if (issuer.client_id_metadata_document_supported !== true) problems.push('CIMD not advertised');
      if (!issuer.token_endpoint_auth_methods_supported?.includes('none')) problems.push('public clients not advertised');
      if (!issuer.code_challenge_methods_supported?.includes('S256')) problems.push('S256 not advertised');
      if (challenge.status !== 401) problems.push(`/api/mcp without a token answered ${challenge.status}`);
      if (!header.includes('resource_metadata=')) problems.push('401 has no resource_metadata pointer');
      if (problems.length > 0) throw new Error(problems.join('; '));
      updateTestResult('API_MCP_DISCOVERY', { status: 'PASS', message: `Issuer ${issuer.issuer}; 401 challenge points at the resource metadata.` });
  } catch (e: any) {
      updateTestResult('API_MCP_DISCOVERY', { status: 'FAIL', message: e.message });
  }

  // Test: API_FLAGS — server-evaluated feature flags (W3-B). Read-only;
  // verifies every value is a boolean and the worked-example flag is present.
  try {
      const flagsToken = await auth?.currentUser?.getIdToken?.();
      const response = await authFetch('/api/flags', {
          headers: flagsToken ? { Authorization: `Bearer ${flagsToken}` } : undefined,
          cache: 'no-store',
      });
      const result = await response.json();
      if (response.status !== 200 || result.ok !== true) {
          throw new Error(`API returned status ${response.status}: ${result.error || 'Unknown error'}`);
      }
      if (!result.flags || typeof result.flags !== 'object') throw new Error('Response missing flags map.');
      if (typeof result.flags.health_verbose !== 'boolean') throw new Error('flags.health_verbose missing or not boolean.');
      const nonBoolean = Object.entries(result.flags).find(([, v]) => typeof v !== 'boolean');
      if (nonBoolean) throw new Error(`Flag '${nonBoolean[0]}' is not a boolean.`);
      updateTestResult('API_FLAGS', { status: 'PASS', message: `${Object.keys(result.flags).length} flag(s); authenticated=${result.authenticated}.` });
  } catch (e: any) {
      updateTestResult('API_FLAGS', { status: 'FAIL', message: e.message });
  }

  // ── Sprint W3-C: feedback / tickets / order-timeline APIs ──────────────
  // Validation-only checks: nothing below mutates state (no feedback docs,
  // no tickets, no emails) so the suite stays repeatable.

  // Test: API_FEEDBACK_POST_VALIDATION — bogus trigger must be rejected with 400.
  try {
      const w3cToken = await auth?.currentUser?.getIdToken?.();
      if (!w3cToken) throw new Error('Authentication required.');
      const response = await authFetch('/api/feedback', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${w3cToken}` },
          body: JSON.stringify({ trigger: 'regression-bogus-trigger', subjectId: 'regression', action: 'submitted', rating: 5 }),
      });
      if (response.status !== 400) {
          throw new Error(`Expected 400 for unknown trigger, got ${response.status}.`);
      }
      updateTestResult('API_FEEDBACK_POST_VALIDATION', { status: 'PASS', message: 'Unknown trigger correctly rejected with 400.' });
  } catch (e: any) {
      updateTestResult('API_FEEDBACK_POST_VALIDATION', { status: 'FAIL', message: e.message });
  }

  // Test: API_FEEDBACK_ELIGIBILITY — read-only eligibility check returns a boolean.
  try {
      const w3cToken = await auth?.currentUser?.getIdToken?.();
      if (!w3cToken) throw new Error('Authentication required.');
      const response = await authFetch('/api/feedback/eligibility?trigger=book_first_view&subjectId=regression-nonexistent-book', {
          headers: { Authorization: `Bearer ${w3cToken}` },
      });
      const result = await response.json();
      if (response.status !== 200) throw new Error(`API returned status ${response.status}: ${result.error || 'Unknown error'}`);
      if (result.ok !== true || typeof result.eligible !== 'boolean') {
          throw new Error('Response missing ok:true / eligible boolean.');
      }
      updateTestResult('API_FEEDBACK_ELIGIBILITY', { status: 'PASS', message: `Eligibility check returned eligible=${result.eligible}.` });
  } catch (e: any) {
      updateTestResult('API_FEEDBACK_ELIGIBILITY', { status: 'FAIL', message: e.message });
  }

  // Test: API_TICKETS_GET — own-tickets list shape.
  try {
      const w3cToken = await auth?.currentUser?.getIdToken?.();
      if (!w3cToken) throw new Error('Authentication required.');
      const response = await authFetch('/api/tickets', {
          headers: { Authorization: `Bearer ${w3cToken}` },
      });
      const result = await response.json();
      if (response.status !== 200) throw new Error(`API returned status ${response.status}: ${result.error || 'Unknown error'}`);
      if (result.ok !== true || !Array.isArray(result.tickets)) throw new Error('Response missing ok:true / tickets array.');
      const badTicket = result.tickets.find((t: any) => !t.id || !['open', 'in_progress', 'resolved'].includes(t.status));
      if (badTicket) throw new Error(`Ticket ${badTicket.id || '?'} has an invalid status.`);
      updateTestResult('API_TICKETS_GET', { status: 'PASS', message: `${result.tickets.length} ticket(s) returned with valid statuses.` });
  } catch (e: any) {
      updateTestResult('API_TICKETS_GET', { status: 'FAIL', message: e.message });
  }

  // Test: API_REPORT_ISSUE_VALIDATION — missing message must be rejected with 400
  // (validated before any ticket write or email).
  try {
      const w3cToken = await auth?.currentUser?.getIdToken?.();
      if (!w3cToken) throw new Error('Authentication required.');
      const response = await authFetch('/api/report-issue', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${w3cToken}` },
          body: JSON.stringify({ pagePath: '/admin/regression' }),
      });
      if (response.status !== 400) {
          throw new Error(`Expected 400 for missing message, got ${response.status}.`);
      }
      updateTestResult('API_REPORT_ISSUE_VALIDATION', { status: 'PASS', message: 'Missing message correctly rejected with 400 (no ticket created).' });
  } catch (e: any) {
      updateTestResult('API_REPORT_ISSUE_VALIDATION', { status: 'FAIL', message: e.message });
  }

  // Test: API_MY_ORDERS_TIMELINE — GET /api/orders (slice 5.6): the caller's orders, each with
  // its server-built timeline and the actions the client may offer.
  try {
      const ordersToken = await auth?.currentUser?.getIdToken?.();
      if (!ordersToken) throw new Error('Authentication required.');
      const response = await authFetch('/api/orders', { headers: { Authorization: `Bearer ${ordersToken}` } });
      const result = await response.json();
      if (response.status !== 200) throw new Error(`API returned status ${response.status}: ${result.error?.message || 'Unknown error'}`);
      if (result.ok !== true || !Array.isArray(result.data)) throw new Error('Response missing ok:true / data array.');
      const badOrder = result.data.find((o: any) => !Array.isArray(o.timeline) || typeof o.status !== 'string' || typeof o.actions?.canCancel !== 'boolean');
      if (badOrder) throw new Error(`Order ${badOrder.id || '?'} is missing its timeline, status or actions.`);
      updateTestResult('API_MY_ORDERS_TIMELINE', { status: 'PASS', message: `${result.data.length} order(s), each with a timeline and actions.` });
  } catch (e: any) {
      updateTestResult('API_MY_ORDERS_TIMELINE', { status: 'FAIL', message: e.message });
  }

  // Test: API_IMAGE_STYLES_IMPORT — style import for automated callers: anonymous 401, an invalid
  // body 400 after auth (nothing is fetched or written).
  try {
      const importToken = await auth?.currentUser?.getIdToken?.();
      if (!importToken) throw new Error('Admin authentication required.');
      const anonymous = await globalThis.fetch('/api/internal/image-styles', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      if (anonymous.status !== 401) throw new Error(`anonymous: expected 401, got ${anonymous.status}`);
      const bad = await authFetch('/api/internal/image-styles', {
          method: 'POST',
          headers: { Authorization: `Bearer ${importToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ styleId: 'Bad Id', title: 'x', images: [] }),
      });
      if (bad.status !== 400) throw new Error(`invalid body: expected 400, got ${bad.status}`);
      updateTestResult('API_IMAGE_STYLES_IMPORT', { status: 'PASS', message: 'anonymous 401; invalid body 400.' });
  } catch (e: any) {
      updateTestResult('API_IMAGE_STYLES_IMPORT', { status: 'FAIL', message: e.message });
  }

  // Test: API_IMAGE_STYLES_GENERATE_SAMPLE — anonymous 401; a body without imageStyleId 400
  // after auth (no image is drawn).
  try {
      const sampleToken = await auth?.currentUser?.getIdToken?.();
      if (!sampleToken) throw new Error('Admin authentication required.');
      const anonymous = await globalThis.fetch('/api/imageStyles/generateSample', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      if (anonymous.status !== 401) throw new Error(`anonymous: expected 401, got ${anonymous.status}`);
      const bad = await authFetch('/api/imageStyles/generateSample', {
          method: 'POST',
          headers: { Authorization: `Bearer ${sampleToken}`, 'Content-Type': 'application/json' },
          body: '{}',
      });
      if (bad.status !== 400) throw new Error(`missing imageStyleId: expected 400, got ${bad.status}`);
      updateTestResult('API_IMAGE_STYLES_GENERATE_SAMPLE', { status: 'PASS', message: 'anonymous 401; missing imageStyleId 400.' });
  } catch (e: any) {
      updateTestResult('API_IMAGE_STYLES_GENERATE_SAMPLE', { status: 'FAIL', message: e.message });
  }

  // Test: API_IMAGE_STYLES_PROVENANCE — every Style example image comes back with a provenance
  // status, and the per-style counts add up to the summary.
  try {
      const provenanceToken = await auth?.currentUser?.getIdToken?.();
      if (!provenanceToken) throw new Error('Authentication required.');
      const response = await authFetch('/api/imageStyles/provenance', { headers: { Authorization: `Bearer ${provenanceToken}` } });
      const result = await response.json();
      if (response.status !== 200) throw new Error(`API returned status ${response.status}: ${result.errorMessage || 'Unknown error'}`);
      if (result.ok !== true || !Array.isArray(result.styles) || typeof result.summary?.total !== 'number') {
          throw new Error('Response missing ok:true / styles array / summary.');
      }
      const statuses = ['missing', 'unverified', 'restricted', 'cleared'];
      const badImage = result.styles.flatMap((s: any) => s.images).find((i: any) => !statuses.includes(i.provenanceStatus));
      if (badImage) throw new Error(`Image ${badImage.id || '?'} has no valid provenanceStatus.`);
      const total = result.styles.reduce((sum: number, s: any) => sum + s.counts.total, 0);
      if (total !== result.summary.total) throw new Error(`Style counts (${total}) do not add up to summary (${result.summary.total}).`);
      updateTestResult('API_IMAGE_STYLES_PROVENANCE', {
          status: 'PASS',
          message: `${result.summary.total} reference image(s): ${result.summary.missing} with no source, ${result.summary.cleared} cleared.`,
      });
  } catch (e: any) {
      updateTestResult('API_IMAGE_STYLES_PROVENANCE', { status: 'FAIL', message: e.message });
  }

  // Test: API_IMAGE_SOURCE_VALIDATION — a non-http source URL is rejected with 400 before any write.
  try {
      const sourceToken = await auth?.currentUser?.getIdToken?.();
      if (!sourceToken) throw new Error('Authentication required.');
      const response = await authFetch('/api/imageStyles/updateExampleImageSource', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sourceToken}` },
          body: JSON.stringify({ imageStyleId: 'regression-none', exampleImageId: 'regression-none', source: { sourceUrl: 'ftp://example.com/x.png' } }),
      });
      if (response.status !== 400) throw new Error(`Expected 400 for a non-http sourceUrl, got ${response.status}.`);
      updateTestResult('API_IMAGE_SOURCE_VALIDATION', { status: 'PASS', message: 'Non-http sourceUrl rejected with 400.' });
  } catch (e: any) {
      updateTestResult('API_IMAGE_SOURCE_VALIDATION', { status: 'FAIL', message: e.message });
  }

  // Test: API_PERSONAL_STYLES — sign-in required; signed in, the list is either hidden (flag off:
  // 404 FEATURE_OFF) or well formed (flag on).
  try {
      const anonymous = await globalThis.fetch('/api/personal-styles');
      if (anonymous.status !== 401) throw new Error(`anonymous: expected 401, got ${anonymous.status}`);
      const response = await authFetch('/api/personal-styles');
      const result = await response.json();
      if (response.status === 404) {
          if (result?.error?.code !== 'FEATURE_OFF') throw new Error(`404 without FEATURE_OFF: ${JSON.stringify(result?.error)}`);
          updateTestResult('API_PERSONAL_STYLES', { status: 'PASS', message: 'anonymous 401; flag off for this account (404 FEATURE_OFF).' });
      } else {
          if (response.status !== 200 || result.ok !== true) throw new Error(`Expected 200, got ${response.status}`);
          const data = result.data;
          if (!Array.isArray(data?.styles) || typeof data.maxStyles !== 'number' || typeof data.statement?.version !== 'string') {
              throw new Error('Response missing styles / maxStyles / statement.version.');
          }
          updateTestResult('API_PERSONAL_STYLES', { status: 'PASS', message: `anonymous 401; ${data.used} of ${data.maxStyles} styles used.` });
      }
  } catch (e: any) {
      updateTestResult('API_PERSONAL_STYLES', { status: 'FAIL', message: e.message });
  }

  // Test: API_BOOK_STYLES — sign-in required; the chooser list is well formed, family Styles first,
  // and another family's sample is not found.
  try {
      const anonymous = await globalThis.fetch('/api/book-styles');
      if (anonymous.status !== 401) throw new Error(`anonymous: expected 401, got ${anonymous.status}`);
      const response = await authFetch('/api/book-styles');
      const result = await response.json();
      if (response.status !== 200 || result.ok !== true) throw new Error(`Expected 200, got ${response.status}`);
      const { styles, familyCount } = result.data ?? {};
      if (!Array.isArray(styles) || typeof familyCount !== 'number') throw new Error('Response missing styles / familyCount.');
      const kindsInOrder = styles.every((s: any, i: number) => s.kind === (i < familyCount ? 'personal' : 'curated'));
      if (!kindsInOrder) throw new Error('Family Styles are not all first.');
      const sample = await authFetch('/api/book-styles/ps_regression_none/sample');
      if (sample.status !== 404) throw new Error(`unknown sample: expected 404, got ${sample.status}`);
      updateTestResult('API_BOOK_STYLES', { status: 'PASS', message: `anonymous 401; ${familyCount} family + ${styles.length - familyCount} curated Styles; unknown sample 404.` });
  } catch (e: any) {
      updateTestResult('API_BOOK_STYLES', { status: 'FAIL', message: e.message });
  }

  // Test: API_PERSONAL_STYLE_RIGHTS — a picture without the ticked statement is refused with 400
  // before anything is stored.
  try {
      const response = await authFetch('/api/personal-styles/ps_regression_none/images', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ dataUrl: 'data:image/png;base64,iVBORw0KGgo=', rights: { origin: 'made-it', attestationVersion: 'x', attested: false } }),
      });
      if (response.status !== 400) throw new Error(`Expected 400 for an unticked statement, got ${response.status}.`);
      updateTestResult('API_PERSONAL_STYLE_RIGHTS', { status: 'PASS', message: 'Unticked statement rejected with 400.' });
  } catch (e: any) {
      updateTestResult('API_PERSONAL_STYLE_RIGHTS', { status: 'FAIL', message: e.message });
  }

  // Test: API_PERSONAL_STYLE_SUBMIT — submitting a Style that is not the caller's answers 404
  // (STYLE_NOT_FOUND, or FEATURE_OFF while the flag is off) and starts nothing.
  try {
      const response = await authFetch('/api/personal-styles/ps_regression_none/submit', { method: 'POST' });
      const result = await response.json();
      if (response.status !== 404 || !['STYLE_NOT_FOUND', 'FEATURE_OFF'].includes(result?.error?.code)) {
          throw new Error(`Expected 404 STYLE_NOT_FOUND or FEATURE_OFF, got ${response.status} ${result?.error?.code}.`);
      }
      updateTestResult('API_PERSONAL_STYLE_SUBMIT', { status: 'PASS', message: `Unknown Style refused (${result.error.code}).` });
  } catch (e: any) {
      updateTestResult('API_PERSONAL_STYLE_SUBMIT', { status: 'FAIL', message: e.message });
  }

  // Test: API_ADMIN_PERSONAL_STYLES — the admin review queue is admin only and well formed.
  try {
      const anonymous = await globalThis.fetch('/api/admin/personal-styles');
      if (anonymous.status !== 401) throw new Error(`anonymous: expected 401, got ${anonymous.status}`);
      const response = await authFetch('/api/admin/personal-styles');
      const result = await response.json();
      if (response.status !== 200 || !Array.isArray(result?.data?.styles) || typeof result.data.count !== 'number') {
          throw new Error(`Expected 200 with styles and count, got ${response.status}.`);
      }
      updateTestResult('API_ADMIN_PERSONAL_STYLES', { status: 'PASS', message: `anonymous 401; ${result.data.count} held.` });
  } catch (e: any) {
      updateTestResult('API_ADMIN_PERSONAL_STYLES', { status: 'FAIL', message: e.message });
  }

  // Test: API_ADMIN_PERSONAL_STYLE_FIND — moderation finder and report queue are admin only and
  // well formed; an unknown Style cannot be suspended.
  try {
      const anonymous = await globalThis.fetch('/api/admin/personal-styles/find');
      if (anonymous.status !== 401) throw new Error(`anonymous: expected 401, got ${anonymous.status}`);
      const found = await authFetch('/api/admin/personal-styles/find');
      const foundResult = await found.json();
      if (found.status !== 200 || !Array.isArray(foundResult?.data?.styles)) throw new Error(`find: expected 200 with styles, got ${found.status}.`);
      const reports = await authFetch('/api/admin/content-reports');
      const reportsResult = await reports.json();
      if (reports.status !== 200 || typeof reportsResult?.data?.openCount !== 'number') throw new Error(`reports: expected 200 with openCount, got ${reports.status}.`);
      const suspend = await authFetch('/api/admin/personal-styles/ps_regression_none/suspend', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason: 'check' }),
      });
      if (suspend.status !== 404) throw new Error(`suspend unknown: expected 404, got ${suspend.status}`);
      updateTestResult('API_ADMIN_PERSONAL_STYLE_FIND', { status: 'PASS', message: `anonymous 401; ${foundResult.data.styles.length} paused, ${reportsResult.data.openCount} open reports; unknown suspend 404.` });
  } catch (e: any) {
      updateTestResult('API_ADMIN_PERSONAL_STYLE_FIND', { status: 'FAIL', message: e.message });
  }

  // Test: API_CONTENT_REPORTS — the public report route refuses a report without the ticked
  // statement (400) before storing anything. A valid report is not sent: it would land in the queue.
  try {
      const response = await globalThis.fetch('/api/content-reports', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: 'Regression', email: 'regression@example.com', work: 'Regression test work', whereSeen: 'Regression', statement: false, textVersion: 'ps-takedown-v1' }),
      });
      if (response.status !== 400) throw new Error(`Expected 400, got ${response.status}`);
      updateTestResult('API_CONTENT_REPORTS', { status: 'PASS', message: 'Unticked statement refused with 400, signed out.' });
  } catch (e: any) {
      updateTestResult('API_CONTENT_REPORTS', { status: 'FAIL', message: e.message });
  }

  setDiagnostics((prev: any) => ({...prev, apiSummary: {...prev.apiSummary, ...apiSummary } }));
  } finally {
      await cleanupRegressionArtifacts(firestore, artifacts);
  }
}
