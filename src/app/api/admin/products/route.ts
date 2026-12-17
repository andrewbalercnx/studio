import { NextResponse } from 'next/server';
import { initFirebaseAdminApp } from '@/firebase/admin/app';
import { getFirestore, FieldValue, type Firestore } from 'firebase-admin/firestore';
import { requireAdminUser } from '@/lib/server-auth';
import { AuthError } from '@/lib/auth-error';
import { validateProduct } from '@/lib/catalog/validate';
import type { Price, Product } from '@/lib/types';
import { isPublishedPrice } from '@/server/stripe/publish';

const COLLECTION = 'products';
const PRICES = 'prices';

function err(status: number, message: string) {
  return NextResponse.json({ ok: false, errorMessage: message }, { status });
}

/** Build a clean Product payload from request body (server-authoritative; ignores client-set ids/timestamps). */
function productFromBody(body: any): Partial<Product> {
  return {
    name: typeof body.name === 'string' ? body.name.trim() : undefined,
    description: typeof body.description === 'string' ? body.description.trim() : undefined,
    kind: body.kind,
    set: body.set,
    scope: body.scope,
    interval: body.interval ?? null,
    grants: Array.isArray(body.grants)
      ? body.grants.map((g: any) => ({ component: g.component, quantity: Number(g.quantity), reset: g.reset }))
      : undefined,
    printProductId: body.printProductId ?? null,
    giftOf: typeof body.giftOf === 'string' && body.giftOf ? body.giftOf : null,
    months: body.giftOf && body.months != null && body.months !== '' ? Number(body.months) : null,
    active: body.active === true,
    sortOrder: typeof body.sortOrder === 'number' ? body.sortOrder : 0,
  };
}

/**
 * The free plan is the one active product of kind `free` (src/server/entitlements/ledger.ts gives
 * its grants to every family): refuse a second.
 */
async function secondFreePlan(firestore: Firestore, product: Partial<Product>, productId: string | null): Promise<string | null> {
  if (product.kind !== 'free' || !product.active) return null;
  const snap = await firestore.collection(COLLECTION).where('kind', '==', 'free').where('active', '==', true).get();
  const other = snap.docs.find((d) => d.id !== productId);
  return other ? `"${other.data().name ?? other.id}" is already the active free plan; deactivate it first` : null;
}

/** A plan-months gift copies a monthly subscription in the Plans set. */
async function badGiftPlan(firestore: Firestore, product: Partial<Product>): Promise<string | null> {
  if (!product.giftOf) return null;
  const plan = (await firestore.collection(COLLECTION).doc(product.giftOf).get()).data() as Product | undefined;
  return plan && plan.set === 'plans' && plan.kind === 'subscription' ? null : 'giftOf must be a subscription plan in the Plans set';
}

export async function GET(request: Request) {
  try {
    await initFirebaseAdminApp();
    await requireAdminUser(request);
    const firestore = getFirestore();
    const snap = await firestore.collection(COLLECTION).orderBy('sortOrder', 'asc').get();
    const products = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    return NextResponse.json({ ok: true, products });
  } catch (e) {
    if (e instanceof AuthError) return err(e.status, e.message);
    console.error('[admin/products] GET', e);
    return err(500, e instanceof Error ? e.message : 'Unexpected error');
  }
}

export async function POST(request: Request) {
  try {
    await initFirebaseAdminApp();
    const user = await requireAdminUser(request);
    const body = await request.json();
    const product = productFromBody(body);
    const errors = validateProduct(product);
    if (errors.length) return err(400, errors.join('; '));

    const firestore = getFirestore();
    const conflict = await secondFreePlan(firestore, product, null);
    if (conflict) return err(409, conflict);
    const giftPlan = await badGiftPlan(firestore, product);
    if (giftPlan) return err(400, giftPlan);
    const ref = await firestore.collection(COLLECTION).add({
      ...product,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      updatedBy: user.email || user.uid,
    });
    return NextResponse.json({ ok: true, productId: ref.id });
  } catch (e) {
    if (e instanceof AuthError) return err(e.status, e.message);
    console.error('[admin/products] POST', e);
    return err(500, e instanceof Error ? e.message : 'Unexpected error');
  }
}

export async function PUT(request: Request) {
  try {
    await initFirebaseAdminApp();
    const user = await requireAdminUser(request);
    const body = await request.json();
    const productId = body.productId || body.id;
    if (!productId) return err(400, 'productId is required');

    const product = productFromBody(body);
    const errors = validateProduct(product);
    if (errors.length) return err(400, errors.join('; '));

    const firestore = getFirestore();
    const ref = firestore.collection(COLLECTION).doc(productId);
    if (!(await ref.get()).exists) return err(404, 'Product not found');
    const conflict = await secondFreePlan(firestore, product, productId);
    if (conflict) return err(409, conflict);
    const giftPlan = await badGiftPlan(firestore, product);
    if (giftPlan) return err(400, giftPlan);
    await ref.update({ ...product, updatedAt: FieldValue.serverTimestamp(), updatedBy: user.email || user.uid });
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof AuthError) return err(e.status, e.message);
    console.error('[admin/products] PUT', e);
    return err(500, e instanceof Error ? e.message : 'Unexpected error');
  }
}

export async function DELETE(request: Request) {
  try {
    await initFirebaseAdminApp();
    await requireAdminUser(request);
    const { searchParams } = new URL(request.url);
    const productId = searchParams.get('productId');
    if (!productId) return err(400, 'productId query parameter is required');

    const firestore = getFirestore();
    // Remove the product and any attached prices (avoid orphans).
    const priceSnap = await firestore.collection(PRICES).where('productId', '==', productId).get();
    const product = (await firestore.collection(COLLECTION).doc(productId).get()).data() as Product | undefined;
    if (product?.stripe || priceSnap.docs.some((d) => isPublishedPrice(d.data() as Price))) {
      return err(409, "This product is on Stripe, so it can't be deleted. Switch it off instead.");
    }
    const batch = firestore.batch();
    priceSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(firestore.collection(COLLECTION).doc(productId));
    await batch.commit();
    return NextResponse.json({ ok: true, deletedPrices: priceSnap.size });
  } catch (e) {
    if (e instanceof AuthError) return err(e.status, e.message);
    console.error('[admin/products] DELETE', e);
    return err(500, e instanceof Error ? e.message : 'Unexpected error');
  }
}
