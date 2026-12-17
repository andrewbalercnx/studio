'use client';

/**
 * Pick the narrator from the preset voices (the guided setup). Recording a family voice is on the
 * child page, with the full `VoiceSelector`.
 */
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ELEVENLABS_BRITISH_VOICES, ELEVENLABS_OTHER_VOICES } from '@/lib/tts-config';

export function NarratorPicker({ value, onChange }: { value: string; onChange: (voiceId: string) => void }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="max-w-xs" aria-label="Narrator">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          <SelectLabel>British</SelectLabel>
          {ELEVENLABS_BRITISH_VOICES.map((v) => (
            <SelectItem key={v.id} value={v.id}>{v.name} · {v.description.split(',')[0]}</SelectItem>
          ))}
        </SelectGroup>
        <SelectGroup>
          <SelectLabel>Other accents</SelectLabel>
          {ELEVENLABS_OTHER_VOICES.map((v) => (
            <SelectItem key={v.id} value={v.id}>{v.name} · {v.description.split(',')[0]}</SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}
