'use client';

/**
 * Public takedown page ("Report content"): a rights holder tells us a family
 * may have uploaded their work as a picture style. No sign-in needed. Text is
 * `ps-takedown-v1`, approved 2026-12-13 (docs/legal/personal-styles/DRAFT-TEXTS.md
 * §3).
 */
import { useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';

/** Must match CURRENT_TAKEDOWN_VERSION on the server; a stale page is refused and asked to reload. */
const TEXT_VERSION = 'ps-takedown-v1';

export default function ReportContentPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [work, setWork] = useState('');
  const [whereSeen, setWhereSeen] = useState('');
  const [link, setLink] = useState('');
  const [website, setWebsite] = useState('');
  const [statement, setStatement] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    setSending(true);
    setError(null);
    try {
      await api.personalStyles.report({ name, email, work, whereSeen, link: link.trim() || undefined, statement: true, textVersion: TEXT_VERSION, website: website || undefined });
      setSent(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSending(false);
    }
  };

  if (sent) {
    return (
      <div className="container mx-auto max-w-2xl px-4 py-10">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CheckCircle2 className="h-6 w-6 text-green-600" /> Thank you, we have your report
            </CardTitle>
            <CardDescription>
              We stop the style from being used for new books or prints within 2 working days of a complete report, while we look into
              it. We will tell you what we decided within 10 working days.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  const ready = name.trim() && email.trim() && work.trim().length >= 10 && whereSeen.trim().length >= 5 && statement;

  return (
    <div className="container mx-auto max-w-2xl space-y-6 px-4 py-10">
      <div className="space-y-3">
        <h1 className="text-2xl font-bold">Report a picture or style that uses your work</h1>
        <p className="text-muted-foreground">
          Storypic lets families upload their own pictures to make a private picture style for their children&apos;s books. Families must
          only upload pictures they own or have permission to use. If you think a family has uploaded your work, or something that uses your
          characters, logos or brand, tell us and we will look into it.
        </p>
        <p className="text-sm text-muted-foreground">
          <span className="font-medium">What happens next.</span> We stop the style from being used for new books or prints within 2
          working days of receiving a complete report, while we look into it. We will tell you what we decided within 10 working days.
        </p>
      </div>

      <Card>
        <CardContent className="space-y-4 pt-6">
          <div className="space-y-1">
            <Label htmlFor="report-name">Your name</Label>
            <Input id="report-name" maxLength={200} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="report-email">Email we can reply to</Label>
            <Input id="report-email" type="email" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="report-work">The work you own</Label>
            <Textarea id="report-work" maxLength={4000} placeholder="What it is, and who owns it" value={work} onChange={(e) => setWork(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="report-link">A link to your work (optional)</Label>
            <Input id="report-link" type="url" maxLength={2000} value={link} onChange={(e) => setLink(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="report-where">Why you think it has been used on Storypic</Label>
            <Textarea
              id="report-where"
              maxLength={4000}
              placeholder="For example a book or picture you have seen, and its book id if you have it"
              value={whereSeen}
              onChange={(e) => setWhereSeen(e.target.value)}
            />
          </div>
          {/* Honeypot: hidden from people, filled by bots. */}
          <div className="hidden" aria-hidden="true">
            <Label htmlFor="report-website">Website</Label>
            <Input id="report-website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
          </div>
          <div className="flex items-start gap-2">
            <Checkbox id="report-statement" checked={statement} onCheckedChange={(checked) => setStatement(checked === true)} />
            <Label htmlFor="report-statement" className="font-normal leading-snug">
              I own the rights to this work or am acting for the owner, and the information I have given is accurate to the best of my
              knowledge.
            </Label>
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <p className="text-xs text-muted-foreground">
            We use your details only to look into your report and reply to you. See our{' '}
            <Link href="/privacy" className="underline">
              Privacy Notice
            </Link>
            .
          </p>
          <Button onClick={() => void send()} disabled={!ready || sending}>
            {sending && <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />}
            Send report
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
