'use client';

/**
 * Two ways to add a photo: "Take a photo" opens the camera straight away, "Choose from my photos"
 * opens the photo library. A parent setting up on a phone usually has the child in front of them,
 * so the camera comes first there.
 *
 * The camera button uses the file input's `capture` attribute, which phones honour and desktop
 * browsers ignore (there it would open the same file chooser twice over), so it shows only on a
 * touch screen (`pointer: coarse`). The rear camera is asked for: the parent points the phone at
 * the child. The inputs are hidden behind real buttons; their ids and test ids stay on them so a
 * `<label htmlFor>` and the e2e specs reach the library input.
 */
import { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function useTouchScreen(): boolean {
  const [touch, setTouch] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const query = window.matchMedia('(pointer: coarse)');
    setTouch(query.matches);
    const onChange = (event: MediaQueryListEvent) => setTouch(event.matches);
    query.addEventListener?.('change', onChange);
    return () => query.removeEventListener?.('change', onChange);
  }, []);
  return touch;
}

export function PhotoPicker({
  onFiles,
  multiple = false,
  disabled = false,
  chooseLabel = 'Choose from my photos',
  takeLabel = 'Take a photo',
  inputId,
  testId,
  className,
}: {
  onFiles: (files: File[]) => void;
  multiple?: boolean;
  disabled?: boolean;
  chooseLabel?: string;
  takeLabel?: string;
  /** Put on the library input, for a `<label htmlFor>`. */
  inputId?: string;
  /** Put on the library input; the camera input gets `${testId}-camera`. */
  testId?: string;
  className?: string;
}) {
  const touch = useTouchScreen();
  const camera = useRef<HTMLInputElement>(null);
  const library = useRef<HTMLInputElement>(null);

  const take = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (files.length > 0) onFiles(files);
  };

  return (
    <div className={cn('flex flex-col gap-2 sm:flex-row', className)} data-testid={testId ? `${testId}-picker` : undefined}>
      {touch && (
        <Button type="button" size="lg" disabled={disabled} onClick={() => camera.current?.click()} data-testid={testId ? `${testId}-take` : undefined}>
          <Camera className="mr-2 h-5 w-5" /> {takeLabel}
        </Button>
      )}
      <Button type="button" size="lg" variant={touch ? 'outline' : 'default'} disabled={disabled} onClick={() => library.current?.click()} data-testid={testId ? `${testId}-choose` : undefined}>
        <ImagePlus className="mr-2 h-5 w-5" /> {chooseLabel}
      </Button>
      <input ref={camera} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden onChange={take} disabled={disabled} data-testid={testId ? `${testId}-camera` : undefined} />
      <input ref={library} id={inputId} type="file" accept="image/*" multiple={multiple} className="sr-only" tabIndex={-1} onChange={take} disabled={disabled} data-testid={testId} />
    </div>
  );
}
