/**
 * Provenance audit of Style example images (the curated reference images sent
 * to the image model). Pure functions over `imageStyles` documents so the
 * audit route and tests share one counting rule.
 */
import {
  PROVENANCE_STATUS_ORDER,
  provenanceStatus,
  readImageSource,
  type AuditedExampleImage,
  type ProvenanceAudit,
  type ProvenanceCounts,
  type StyleProvenance,
} from '@/lib/image-provenance';

export type { AuditedExampleImage, ProvenanceAudit, ProvenanceCounts, StyleProvenance };

export function emptyCounts(): ProvenanceCounts {
  return { total: 0, missing: 0, unverified: 0, restricted: 0, cleared: 0 };
}

function asDateMillis(value: unknown): number {
  if (!value) return 0;
  if (value instanceof Date) return value.getTime();
  const maybe = value as { toMillis?: () => number; _seconds?: number; seconds?: number };
  if (typeof maybe.toMillis === 'function') return maybe.toMillis();
  const seconds = maybe._seconds ?? maybe.seconds;
  return typeof seconds === 'number' ? seconds * 1000 : 0;
}

export function auditStyle(styleId: string, raw: Record<string, unknown>): StyleProvenance {
  const counts = emptyCounts();
  const rawImages = Array.isArray(raw.exampleImages) ? (raw.exampleImages as Record<string, unknown>[]) : [];
  const images: AuditedExampleImage[] = rawImages
    .filter((image) => image && typeof image.id === 'string' && typeof image.url === 'string')
    .map((image) => {
      const source = readImageSource(image.source);
      const status = provenanceStatus(source);
      counts.total += 1;
      counts[status] += 1;
      return {
        id: image.id as string,
        url: image.url as string,
        uploadedAt: image.uploadedAt ?? null,
        source,
        provenanceStatus: status,
      };
    })
    // Worst first, then oldest first within a status.
    .sort(
      (a, b) =>
        PROVENANCE_STATUS_ORDER.indexOf(a.provenanceStatus) - PROVENANCE_STATUS_ORDER.indexOf(b.provenanceStatus) ||
        asDateMillis(a.uploadedAt) - asDateMillis(b.uploadedAt),
    );
  return {
    styleId,
    title: typeof raw.title === 'string' && raw.title ? raw.title : styleId,
    counts,
    images,
  };
}

/** Styles with untraced images first (missing, then restricted, then unverified), then by title. */
export function auditStyles(docs: Array<{ id: string; data: Record<string, unknown> }>): ProvenanceAudit {
  const summary = emptyCounts();
  const styles = docs.map(({ id, data }) => auditStyle(id, data));
  for (const style of styles) {
    for (const key of Object.keys(summary) as Array<keyof ProvenanceCounts>) summary[key] += style.counts[key];
  }
  styles.sort(
    (a, b) =>
      b.counts.missing - a.counts.missing ||
      b.counts.restricted - a.counts.restricted ||
      b.counts.unverified - a.counts.unverified ||
      a.title.localeCompare(b.title),
  );
  return { summary, styles };
}
