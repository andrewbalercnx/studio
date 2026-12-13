'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  IMAGE_LICENCES,
  IMAGE_LICENCE_LABELS,
  type ImageLicence,
  type ImageSource,
  type ProvenanceStatus,
} from '@/lib/image-provenance';

const STATUS_STYLE: Record<ProvenanceStatus, { label: string; className: string }> = {
  missing: { label: 'No source', className: 'bg-red-100 text-red-800' },
  restricted: { label: 'Restricted', className: 'bg-orange-100 text-orange-800' },
  unverified: { label: 'Unverified', className: 'bg-amber-100 text-amber-800' },
  cleared: { label: 'Cleared', className: 'bg-green-100 text-green-800' },
};

export const PROVENANCE_STATUS_HELP: Record<ProvenanceStatus, string> = {
  missing: 'Nothing recorded about where this image came from.',
  restricted: 'The licence does not allow commercial use. Replace this image.',
  unverified: 'Partly recorded: add the licence, the page it came from, or the credit line CC BY needs.',
  cleared: 'Source and licence recorded.',
};

export function ProvenanceBadge({ status }: { status: ProvenanceStatus }) {
  const style = STATUS_STYLE[status];
  return (
    <span className={`inline-block text-[10px] leading-4 px-1.5 rounded-full font-medium ${style.className}`}>
      {style.label}
    </span>
  );
}

export type ImageSourceFormValue = {
  sourceUrl: string;
  licence: ImageLicence;
  rightsHolder: string;
  attribution: string;
  notes: string;
};

function toFormValue(source: ImageSource | null | undefined): ImageSourceFormValue {
  return {
    sourceUrl: source?.sourceUrl ?? '',
    licence: source?.licence ?? 'unknown',
    rightsHolder: source?.rightsHolder ?? '',
    attribution: source?.attribution ?? '',
    notes: source?.notes ?? '',
  };
}

export function ImageSourceForm({
  imageUrl,
  source,
  status,
  isSaving,
  onSave,
  onCancel,
}: {
  imageUrl: string;
  source: ImageSource | null | undefined;
  status: ProvenanceStatus | undefined;
  isSaving: boolean;
  onSave: (value: ImageSourceFormValue) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState<ImageSourceFormValue>(() => toFormValue(source));
  useEffect(() => setValue(toFormValue(source)), [source]);
  const set = (patch: Partial<ImageSourceFormValue>) => setValue((prev) => ({ ...prev, ...patch }));

  return (
    <div className="border rounded-md p-3 space-y-3 bg-muted/30">
      <div className="flex gap-3 items-start">
        <img src={imageUrl} alt="Selected example" className="w-20 h-20 object-cover rounded border" />
        <div className="text-sm space-y-1">
          <p className="font-medium">Image source</p>
          {status && (
            <p className="text-muted-foreground">
              <ProvenanceBadge status={status} /> {PROVENANCE_STATUS_HELP[status]}
            </p>
          )}
        </div>
      </div>
      <div>
        <Label htmlFor="source-url">Found at (page URL)</Label>
        <Input
          id="source-url"
          value={value.sourceUrl}
          onChange={(e) => set({ sourceUrl: e.target.value })}
          placeholder="https://commons.wikimedia.org/wiki/File:..."
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label htmlFor="source-licence">Licence</Label>
          <select
            id="source-licence"
            value={value.licence}
            onChange={(e) => set({ licence: e.target.value as ImageLicence })}
            className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
          >
            {IMAGE_LICENCES.map((licence) => (
              <option key={licence} value={licence}>
                {IMAGE_LICENCE_LABELS[licence]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="source-rights">Rights holder</Label>
          <Input
            id="source-rights"
            value={value.rightsHolder}
            onChange={(e) => set({ rightsHolder: e.target.value })}
            placeholder="Artist, museum or library"
          />
        </div>
      </div>
      <div>
        <Label htmlFor="source-attribution">Credit line</Label>
        <Input
          id="source-attribution"
          value={value.attribution}
          onChange={(e) => set({ attribution: e.target.value })}
          placeholder="Illustration by A. Artist, CC BY 4.0"
        />
      </div>
      <div>
        <Label htmlFor="source-notes">Notes</Label>
        <Textarea
          id="source-notes"
          value={value.notes}
          onChange={(e) => set({ notes: e.target.value })}
          rows={2}
          placeholder="Permission email, date checked, anything else"
        />
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onCancel} disabled={isSaving}>
          Close
        </Button>
        <Button type="button" size="sm" onClick={() => onSave(value)} disabled={isSaving}>
          {isSaving ? 'Saving...' : 'Save source'}
        </Button>
      </div>
    </div>
  );
}
