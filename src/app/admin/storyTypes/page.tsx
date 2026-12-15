'use client';

import { useAdminStatus } from '@/hooks/use-admin-status';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { LoaderCircle, Plus } from 'lucide-react';
import { DiagnosticsPanel } from '@/components/diagnostics-panel';
import { useEffect, useState } from 'react';
import { useFirestore } from '@/firebase';
import { collection, onSnapshot, query, orderBy, Timestamp } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { authoredPartOf, storyTypeStoredSchema, type ArcStep, type StoryTypeAuthored, type StoryTypeDocument, type StoryTypePromptConfig } from '@/lib/story-type-schema';
import { api } from '@/lib/api';
import { BackgroundMusicEditor } from '@/components/admin/story-types/background-music-editor';
import { CreateStoryTypeDialog } from '@/components/admin/story-types/create-story-type-dialog';
import { StoryTypeCard } from '@/components/admin/story-types/story-type-card';

export default function AdminStoryTypesPage() {
  const { isAuthenticated, isAdmin, isWriter, email, loading: authLoading } = useAdminStatus();
  const firestore = useFirestore();
  const { toast } = useToast();

  const [types, setTypes] = useState<StoryTypeDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);

  useEffect(() => {
    if (!firestore || (!isAdmin && !isWriter)) {
      setLoading(false);
      return;
    }

    setLoading(true);
    const typesRef = collection(firestore, 'storyTypes');
    const q = query(typesRef, orderBy('name', 'asc'));

    const unsubscribe = onSnapshot(q,
      (snapshot) => {
        // Read through the one schema; a document that does not parse is shown as an error, not edited.
        const typeList: StoryTypeDocument[] = [];
        const broken: string[] = [];
        for (const d of snapshot.docs) {
          const parsed = storyTypeStoredSchema.safeParse(d.data());
          if (parsed.success) typeList.push({ ...parsed.data, id: d.id });
          else broken.push(d.id);
        }
        setTypes(typeList);
        if (broken.length > 0) setError(`Not in the story type shape: ${broken.join(', ')}`);
        setLoading(false);
        if (typeList.length === snapshot.size) setError(null);
      },
      (err) => {
        console.error("Error fetching story types:", err);
        setError("Could not fetch story types.");
        setTypes([]);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [firestore, isAdmin, isWriter]);

  const byId = (id: string) => types.find((t) => t.id === id);

  /** Save-time checks from the server: the type saved, but these are worth fixing. */
  const showWarnings = (warnings: string[]) => {
    if (warnings.length > 0) toast({ title: 'Saved with warnings', description: warnings.join(' ') });
  };

  /** Every edit sends the whole authored document back, guarded by the `updatedAt` it was read at. */
  const save = async (storyTypeId: string, change: Partial<StoryTypeAuthored>, message: string | null) => {
    const current = byId(storyTypeId);
    if (!current) return;
    const updatedAt = current.updatedAt instanceof Timestamp ? current.updatedAt.toDate().toISOString() : null;
    try {
      const { summary } = await api.catalog.storyTypes.put(storyTypeId, { ...authoredPartOf(current), ...change }, { replace: true, ifUpdatedAt: updatedAt });
      if (message) toast({ title: 'Saved', description: message });
      showWarnings(summary.warnings);
    } catch (e: any) {
      console.error('Error saving story type:', e);
      toast({ title: 'Error', description: e.message, variant: 'destructive' });
      throw e;
    }
  };

  const handleCreateStoryType = async (id: string, storyType: StoryTypeAuthored) => {
    try {
      const { summary } = await api.catalog.storyTypes.put(id, storyType);
      toast({ title: 'Success', description: `Story type "${storyType.name}" created.` });
      showWarnings(summary.warnings);
    } catch (e: any) {
      console.error("Error creating story type:", e);
      toast({ title: 'Error', description: e.message, variant: 'destructive' });
      throw e;
    }
  };

  const handleUpdateArcSteps = (storyTypeId: string, steps: ArcStep[]) =>
    save(storyTypeId, { arcTemplate: { steps } }, 'Arc steps updated.').catch(() => undefined);

  const handleUpdatePromptConfig = (storyTypeId: string, promptConfig: StoryTypePromptConfig) =>
    save(storyTypeId, { promptConfig }, 'Prompt configuration updated.').catch(() => undefined);

  const handleUpdateSettings = (storyTypeId: string, updates: Partial<StoryTypeAuthored>) =>
    save(storyTypeId, updates, 'Story type settings updated.').catch(() => undefined);

  // The music editor shows its own toast and handles the error.
  const handleUpdateMusic = (storyTypeId: string, musicConfig: { prompt: string }) =>
    save(storyTypeId, { backgroundMusic: { prompt: musicConfig.prompt } }, null);

  const diagnostics = {
    page: 'admin-storyTypes',
    auth: {
      isAuthenticated,
      email,
      isAdmin,
      loading: authLoading,
      error: null,
    },
    firestore: {
        collection: 'storyTypes',
        count: types.length,
        sampleIds: types.slice(0, 3).map(t => t.id),
    },
    ...(error ? { firestoreError: error } : {})
  };


  const renderContent = () => {
    if (authLoading || loading) {
      return <div className="flex items-center gap-2"><LoaderCircle className="h-5 w-5 animate-spin" /><span>Loading story types...</span></div>;
    }
    if (!isAuthenticated) {
      return <p>You must be signed in to access admin pages.</p>;
    }
    if (!isAdmin && !isWriter) {
      return <p>You are signed in but do not have admin or writer rights.</p>;
    }
    if (types.length === 0) {
        return error ? <p className="text-destructive">{error}</p> : (
            <div className="text-center py-8 border-2 border-dashed rounded-lg">
                <p className="text-muted-foreground">No story types yet. Use Create New to write the first one.</p>
            </div>
        )
    }

    return (
      <div className="space-y-4">
        {error && <p className="text-destructive">{error}</p>}
        {types.map((type) => (
          <StoryTypeCard
            key={type.id}
            storyType={type}
            onUpdateArcSteps={handleUpdateArcSteps}
            onUpdatePromptConfig={handleUpdatePromptConfig}
            onUpdateSettings={handleUpdateSettings}
            onUpdateMusic={handleUpdateMusic}
          />
        ))}
      </div>
    );
  };

  return (
    <div className="container mx-auto p-4 sm:p-6 md:p-8">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Story Types</CardTitle>
            <CardDescription>
              Configuration for different story templates and arcs.
            </CardDescription>
          </div>
          <div className="flex gap-2">
            <Button onClick={() => setCreateDialogOpen(true)}>
              <Plus className="h-4 w-4 mr-2" />
              Create New
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {renderContent()}
        </CardContent>
      </Card>

      <DiagnosticsPanel pageName="admin-storyTypes" data={diagnostics} className="mt-8" />

      <CreateStoryTypeDialog
        open={createDialogOpen}
        onOpenChange={setCreateDialogOpen}
        onCreate={handleCreateStoryType}
      />
    </div>
  );
}
