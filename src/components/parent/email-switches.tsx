'use client';

import { useEffect, useState } from 'react';
import { Mail } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { api } from '@/lib/api';
import type { EmailPrefs } from '@storypic/shared-types';

const SWITCHES: Array<{ key: keyof EmailPrefs; label: string; hint: string }> = [
  { key: 'asks', label: 'When a child asks for more', hint: 'Sent once for each ask.' },
  { key: 'dailyBooks', label: 'New books to check', hint: 'One email a day, only when there is a new book.' },
  { key: 'weeklySummary', label: 'Weekly summary', hint: "What each child made this week, and what's left on your plan." },
];

/** The family's email switches. Order and picture-style emails are always sent. */
export function EmailSwitches() {
  const { toast } = useToast();
  const [prefs, setPrefs] = useState<EmailPrefs | null>(null);

  useEffect(() => {
    api.emailPrefs().then(setPrefs, () => setPrefs(null));
  }, []);

  const change = async (key: keyof EmailPrefs, on: boolean) => {
    const before = prefs;
    if (before) setPrefs({ ...before, [key]: on });
    try {
      setPrefs(await api.setEmailPrefs({ [key]: on }));
    } catch (error) {
      setPrefs(before);
      toast({ title: 'Could not save that', description: (error as Error).message, variant: 'destructive' });
    }
  };

  return (
    <div className="space-y-4 rounded-lg border p-4" data-testid="email-switches">
      <div className="flex items-center gap-2">
        <Mail className="h-5 w-5 text-muted-foreground" />
        <h3 className="font-semibold">Emails</h3>
      </div>
      <p className="text-sm text-muted-foreground">We always email you about your print orders and picture styles. Choose the others here.</p>
      {SWITCHES.map(({ key, label, hint }) => (
        <div key={key} className="flex items-start justify-between gap-4">
          <div>
            <Label htmlFor={`email-${key}`}>{label}</Label>
            <p className="text-xs text-muted-foreground">{hint}</p>
          </div>
          <Switch
            id={`email-${key}`}
            data-testid={`email-switch-${key}`}
            checked={prefs?.[key] ?? false}
            disabled={!prefs}
            onCheckedChange={(on) => change(key, on)}
          />
        </div>
      ))}
    </div>
  );
}
