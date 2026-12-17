/**
 * The link on a gift card (`/gift/{code}`). Redeeming a code comes next (purchasing phase 4b);
 * until then the page says what the code is for, so a family who gets one early keeps it.
 */
import Link from 'next/link';
import { Gift } from 'lucide-react';

export default async function GiftCodePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return (
    <main className="mx-auto max-w-xl space-y-4 p-6 text-center">
      <Gift className="mx-auto h-10 w-10 text-amber-600" />
      <h1 className="text-2xl font-bold">You have a StoryPic gift</h1>
      <p className="font-mono text-2xl font-bold tracking-widest">{decodeURIComponent(code)}</p>
      <p className="text-muted-foreground">
        Using gift codes opens very soon. Keep this code: it works for 24 months from when it was bought.
      </p>
      <Link href="/" className="underline">
        Find out about StoryPic
      </Link>
    </main>
  );
}
