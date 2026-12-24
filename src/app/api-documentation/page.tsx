'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useDiagnostics } from '@/hooks/use-diagnostics';
import { useAdminStatus } from '@/hooks/use-admin-status';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { LoaderCircle, FileText, Database, Server, ShieldAlert } from 'lucide-react';

// API route definitions organized by category
const API_ROUTES = {
  parent: [
    { method: 'POST', path: '/api/parent/set-pin', description: 'Set the parent PIN; replacing one needs the current PIN or a fresh password sign-in' },
    { method: 'POST', path: '/api/parent/verify-pin', description: 'Verify parent PIN' },
    { method: 'POST', path: '/api/parent/account/close', description: 'Close the account (fresh password sign-in): deleted after 30 days, orders and payments kept without child data' },
    { method: 'DELETE', path: '/api/parent/account/close', description: 'Keep a closing account' },
  ],
  children: [
    { method: 'GET', path: '/api/children', description: "The family's children (bare array; ?view=person for PersonView)" },
    { method: 'POST', path: '/api/children', description: 'Add a child (idempotencyKey required); avatar imagined until photos' },
    { method: 'GET', path: '/api/children/[childId]', description: 'One child (?view=person for PersonView)' },
    { method: 'PATCH', path: '/api/children/[childId]', description: 'Edit profile fields' },
    { method: 'DELETE', path: '/api/children/[childId]', description: 'Delete (undo with …/restore)' },
    { method: 'POST', path: '/api/children/[childId]/photos', description: 'Add a photo; redoes appearance and portrait' },
    { method: 'DELETE', path: '/api/children/[childId]/photos/[photoId]', description: 'Remove a photo and its file' },
    { method: 'POST', path: '/api/children/[childId]/avatar', description: 'New avatar from portrait, description or a photo' },
    { method: 'POST', path: '/api/children/[childId]/likeness/refresh', description: 'Redo appearance and portrait from the photos' },
  ],
  characters: [
    { method: 'GET', path: '/api/characters', description: "The family's characters (?childId=, ?includeHelp=1)" },
    { method: 'POST', path: '/api/characters', description: 'Add a character (idempotencyKey required)' },
    { method: 'PATCH', path: '/api/characters/[characterId]', description: 'Edit profile fields' },
    { method: 'POST', path: '/api/characters/[characterId]/photos', description: 'Add a photo; redoes appearance and portrait' },
    { method: 'POST', path: '/api/characters/[characterId]/avatar', description: 'New avatar from portrait, description or a photo' },
  ],
  story: [
    { method: 'GET', path: '/api/creation-modes', description: 'Ways to make a story (live, enabled for kids)' },
    { method: 'POST', path: '/api/stories', description: 'Start a Story (childId, modeId, idempotencyKey)' },
    { method: 'GET', path: '/api/stories?childId=', description: "A child's Stories (names resolved, server status)" },
    { method: 'GET', path: '/api/stories/[storyId]', description: 'A Story and its turns' },
    { method: 'POST', path: '/api/stories/[storyId]/turns', description: "The child's answer (idempotencyKey per tap)" },
    { method: 'POST', path: '/api/stories/[storyId]/hide', description: "The child's ✕: put a Story away" },
    { method: 'POST', path: '/api/stories/[storyId]/unhide', description: 'Grown-up: give a hidden Story back' },
    { method: 'DELETE', path: '/api/stories/[storyId]', description: 'Grown-up: delete an unfinished Story' },
    { method: 'GET', path: '/api/stories/hidden', description: "Grown-up: a child's hidden Stories" },
    { method: 'GET', path: '/api/stories/[storyId]/music', description: 'Background music while making a Story, and the child\'s music preference' },
    { method: 'POST', path: '/api/stories/[storyId]/finish', description: 'Retry finishing a failed Story' },
  ],
  storybook: [
    { method: 'POST', path: '/api/manuscripts', description: 'Create or reuse a Manuscript (story in a Form, paginated by a job)' },
    { method: 'POST', path: '/api/books', description: 'Create a Book (Form + Style, idempotencyKey required); the server makes it' },
    { method: 'POST', path: '/api/books/[bookId]/pages/[pageNumber]/retry', description: 'Draw a failed page again' },
    { method: 'PUT', path: '/api/books/[bookId]/pages/[pageNumber]/words', description: "Parent: change a page's words (narration made again)" },
    { method: 'POST', path: '/api/books/[bookId]/check', description: 'Parent: "Looks good" (opens Share and Print)' },
    { method: 'POST', path: '/api/books/[bookId]/share', description: "Parent: the checked Book's private link" },
    { method: 'DELETE', path: '/api/books/[bookId]/share', description: 'Parent: turn the link off' },
    { method: 'GET', path: '/api/shares/[shareId]', description: 'A shared Book, read-only (public)' },
    { method: 'POST', path: '/api/asks', description: '"Ask a grown-up": a child out of stories or books asks for more' },
    { method: 'POST', path: '/api/asks/[askId]/decline', description: 'Parent: "Not now" on a child\'s ask' },
  ],
  print: [
    { method: 'GET', path: '/api/books/[bookId]/print-options', description: 'Print formats this Book fits, with pages and price' },
    { method: 'POST', path: '/api/books/[bookId]/renders', description: 'Start a print render (locks the Book)' },
    { method: 'GET', path: '/api/books/[bookId]/renders/[renderId]', description: 'One render, or its progress' },
    { method: 'POST', path: '/api/orders', description: 'Order printed copies (idempotencyKey required)' },
    { method: 'GET', path: '/api/orders', description: "The family's print orders" },
    { method: 'GET', path: '/api/orders/[orderId]', description: 'One order: timeline, proof, actions' },
    { method: 'POST', path: '/api/orders/[orderId]/checkout', description: 'Stripe Checkout for an order' },
    { method: 'POST', path: '/api/orders/[orderId]/pay-with-credits', description: 'Pay with print credits' },
    { method: 'POST', path: '/api/orders/[orderId]/cancel', description: 'Cancel before printing (refund)' },
  ],
  voice: [
    { method: 'POST', path: '/api/voices/preview', description: 'Preview voice sample' },
    { method: 'POST', path: '/api/tts', description: 'Generate text-to-speech' },
  ],
  user: [
    { method: 'GET', path: '/api/user/email-prefs', description: 'Parent: the email switches (asks, daily books, weekly summary)' },
    { method: 'PUT', path: '/api/user/email-prefs', description: 'Parent: turn an email on or off' },
  ],
  admin: [
    { method: 'POST', path: '/api/admin/catalog/[collection]', description: 'Create authored config (writer/admin)', admin: true },
    { method: 'PUT', path: '/api/admin/catalog/[collection]/[id]', description: 'Replace or merge authored config', admin: true },
    { method: 'PATCH', path: '/api/admin/catalog/[collection]/[id]', description: 'Change config fields (dotted paths)', admin: true },
    { method: 'DELETE', path: '/api/admin/catalog/[collection]/[id]', description: 'Delete authored config', admin: true },
    { method: 'POST', path: '/api/admin/catalog/[collection]/batch', description: 'Seed up to 400 config documents', admin: true },
    { method: 'GET', path: '/api/admin/children?ownerUid=', description: "One family's children", admin: true },
    { method: 'GET', path: '/api/admin/characters?ownerUid=', description: "One family's characters", admin: true },
    { method: 'GET', path: '/api/admin/orders', description: 'List print orders', admin: true },
    { method: 'GET', path: '/api/admin/orders/[orderId]', description: 'One print order', admin: true },
    { method: 'POST', path: '/api/admin/orders/[orderId]/approve', description: 'Approve and send to Mixam', admin: true },
    { method: 'POST', path: '/api/admin/orders/[orderId]/cancel', description: 'Cancel (at Mixam first) and refund', admin: true },
    { method: 'POST', path: '/api/admin/orders/[orderId]/mark-paid', description: 'Audited mark-paid', admin: true },
    { method: 'POST', path: '/api/admin/orders/[orderId]/retry', description: 'Retry submission to Mixam', admin: true },
    { method: 'POST', path: '/api/admin/orders/[orderId]/refresh', description: 'Refresh status from Mixam', admin: true },
    { method: 'GET', path: '/api/admin/orders/settings', description: 'Approval switch and Stripe mode', admin: true },
    { method: 'GET', path: '/api/admin/system-config/prompts', description: 'Get global prompts', admin: true },
    { method: 'PUT', path: '/api/admin/system-config/prompts', description: 'Update global prompts', admin: true },
    { method: 'GET', path: '/api/admin/system-config/compile-prompt', description: 'Get compile prompt', admin: true },
    { method: 'PUT', path: '/api/admin/system-config/compile-prompt', description: 'Update compile prompt', admin: true },
    { method: 'POST', path: '/api/admin/system-config/seed', description: 'Seed system config', admin: true },
    { method: 'POST', path: '/api/admin/print-products/seed', description: 'Seed print products', admin: true },
    { method: 'POST', path: '/api/admin/print-products/validate-mixam', description: 'Validate Mixam mapping', admin: true },
    { method: 'GET', path: '/api/admin/mixam-catalogue', description: 'Fetch Mixam catalogue', admin: true },
    { method: 'GET', path: '/api/admin/token-usage', description: 'Get token usage stats', admin: true },
    { method: 'POST', path: '/api/admin/database/listDocuments', description: 'List Firestore documents', admin: true },
    { method: 'POST', path: '/api/admin/audit-collections', description: 'Audit collections', admin: true },
    { method: 'POST', path: '/api/imageStyles/seed', description: 'Seed image styles', admin: true },
    { method: 'POST', path: '/api/imageStyles/generateSample', description: 'Generate style sample', admin: true },
  ],
  webhook: [
    { method: 'POST', path: '/api/webhooks/mixam', description: 'Mixam order status webhook', webhook: true },
    { method: 'POST', path: '/api/internal/account-closures/run', description: 'Cloud Scheduler: delete accounts whose 30 days of closing are over', webhook: true },
    { method: 'POST', path: '/api/internal/parent-emails/digest', description: 'Cloud Scheduler: the daily books email or the weekly summary', webhook: true },
  ],
};

const METHOD_COLORS: Record<string, string> = {
  GET: 'bg-blue-100 text-blue-800',
  POST: 'bg-green-100 text-green-800',
  PUT: 'bg-yellow-100 text-yellow-800',
  PATCH: 'bg-orange-100 text-orange-800',
  DELETE: 'bg-red-100 text-red-800',
};

function RouteTable({ routes }: { routes: typeof API_ROUTES.parent }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b">
            <th className="text-left py-2 px-3 font-medium">Method</th>
            <th className="text-left py-2 px-3 font-medium">Path</th>
            <th className="text-left py-2 px-3 font-medium">Description</th>
            <th className="text-left py-2 px-3 font-medium">Auth</th>
          </tr>
        </thead>
        <tbody>
          {routes.map((route, idx) => (
            <tr key={idx} className="border-b hover:bg-muted/50">
              <td className="py-2 px-3">
                <Badge variant="outline" className={METHOD_COLORS[route.method]}>
                  {route.method}
                </Badge>
              </td>
              <td className="py-2 px-3 font-mono text-xs">{route.path}</td>
              <td className="py-2 px-3">{route.description}</td>
              <td className="py-2 px-3">
                {'admin' in route && route.admin ? (
                  <Badge variant="destructive" className="text-xs">Admin</Badge>
                ) : 'webhook' in route && route.webhook ? (
                  <Badge variant="secondary" className="text-xs">Webhook</Badge>
                ) : (
                  <Badge variant="outline" className="text-xs">User</Badge>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function ApiDocumentationPage() {
  const router = useRouter();
  const { isAuthenticated, isAdmin, loading: authLoading } = useAdminStatus();
  const { showApiDocumentation, loading: diagnosticsLoading } = useDiagnostics();
  const [redirecting, setRedirecting] = useState(false);

  // Redirect if API documentation is disabled or user is not authenticated
  useEffect(() => {
    if (!authLoading && !diagnosticsLoading) {
      if (!isAuthenticated || !showApiDocumentation) {
        setRedirecting(true);
        router.push('/');
      }
    }
  }, [authLoading, diagnosticsLoading, isAuthenticated, showApiDocumentation, router]);

  if (authLoading || diagnosticsLoading || redirecting) {
    return (
      <div className="container mx-auto p-8 flex items-center justify-center min-h-[50vh]">
        <LoaderCircle className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  if (!showApiDocumentation) {
    return (
      <div className="container mx-auto p-8">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-destructive" />
              API Documentation Disabled
            </CardTitle>
            <CardDescription>
              API documentation is currently disabled. Enable it in Admin &gt; Diagnostics &amp; Logging.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-4 sm:p-6 md:p-8 max-w-6xl">
      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-6 w-6" />
            API Documentation
          </CardTitle>
          <CardDescription>
            StoryPic Kids API reference. All endpoints require Firebase authentication unless noted.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          <div className="flex gap-4 flex-wrap">
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="text-xs">User</Badge>
              <span>Requires authenticated user</span>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="destructive" className="text-xs">Admin</Badge>
              <span>Requires admin role</span>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="secondary" className="text-xs">Webhook</Badge>
              <span>External webhook signature</span>
            </div>
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue="story" className="space-y-4">
        <TabsList className="flex flex-wrap h-auto gap-1">
          <TabsTrigger value="story">Story</TabsTrigger>
          <TabsTrigger value="storybook">Storybook</TabsTrigger>
          <TabsTrigger value="print">Print</TabsTrigger>
          <TabsTrigger value="characters">Characters</TabsTrigger>
          <TabsTrigger value="parent">Parent</TabsTrigger>
          <TabsTrigger value="user">User</TabsTrigger>
          <TabsTrigger value="voice">Voice</TabsTrigger>
          <TabsTrigger value="admin">Admin</TabsTrigger>
          <TabsTrigger value="webhook">Webhook</TabsTrigger>
        </TabsList>

        <TabsContent value="story">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Story Session Routes</CardTitle>
              <CardDescription>Endpoints for interactive story creation</CardDescription>
            </CardHeader>
            <CardContent>
              <RouteTable routes={API_ROUTES.story} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="storybook">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Storybook Routes</CardTitle>
              <CardDescription>Endpoints for storybook generation and management</CardDescription>
            </CardHeader>
            <CardContent>
              <RouteTable routes={API_ROUTES.storybook} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="print">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Print Routes</CardTitle>
              <CardDescription>Endpoints for print ordering and PDF generation</CardDescription>
            </CardHeader>
            <CardContent>
              <RouteTable routes={API_ROUTES.print} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="characters">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Characters Routes</CardTitle>
              <CardDescription>Endpoints for character creation and management</CardDescription>
            </CardHeader>
            <CardContent>
              <RouteTable routes={API_ROUTES.characters} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="parent">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Parent Routes</CardTitle>
              <CardDescription>Endpoints for parent-specific features</CardDescription>
            </CardHeader>
            <CardContent>
              <RouteTable routes={API_ROUTES.parent} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="user">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">User Routes</CardTitle>
              <CardDescription>Endpoints for user profile management</CardDescription>
            </CardHeader>
            <CardContent>
              <RouteTable routes={[...API_ROUTES.user, ...API_ROUTES.children]} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="voice">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Voice Routes</CardTitle>
              <CardDescription>Endpoints for voice and TTS features</CardDescription>
            </CardHeader>
            <CardContent>
              <RouteTable routes={API_ROUTES.voice} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="admin">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <ShieldAlert className="h-4 w-4" />
                Admin Routes
              </CardTitle>
              <CardDescription>Endpoints requiring admin or writer role</CardDescription>
            </CardHeader>
            <CardContent>
              <RouteTable routes={API_ROUTES.admin} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="webhook">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Webhook Routes</CardTitle>
              <CardDescription>Endpoints for external service webhooks</CardDescription>
            </CardHeader>
            <CardContent>
              <RouteTable routes={API_ROUTES.webhook} />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Database className="h-5 w-5" />
            Full Documentation
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm">
          <p className="text-muted-foreground mb-4">
            For complete API documentation including request/response schemas, see the docs folder:
          </p>
          <ul className="list-disc list-inside space-y-1 text-muted-foreground">
            <li><code className="text-xs bg-muted px-1 py-0.5 rounded">docs/API.md</code> - Full API reference</li>
            <li><code className="text-xs bg-muted px-1 py-0.5 rounded">docs/SCHEMA.md</code> - Database schema documentation</li>
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
