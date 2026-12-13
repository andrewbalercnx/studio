'use client';

/**
 * A picture served only to signed-in callers (a family's own uploads, or an
 * admin's review): fetched with the caller's token and shown from a blob URL,
 * since these files have no public URL.
 */
import { useEffect, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { authFetch } from '@/lib/auth-fetch';

export function PrivatePicture({ path, alt }: { path: string; alt: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    (async () => {
      try {
        const response = await authFetch(path);
        if (!response.ok) return;
        objectUrl = URL.createObjectURL(await response.blob());
        if (!cancelled) setSrc(objectUrl);
      } catch {
        // Leave the placeholder.
      }
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [path]);
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} className="h-full w-full object-cover" />
  ) : (
    <div className="flex h-full w-full items-center justify-center bg-muted">
      <LoaderCircle className="h-5 w-5 animate-spin text-muted-foreground" />
    </div>
  );
}
