'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useFirestore } from '@/firebase';
import { useUser } from '@/firebase/auth/use-user';
import { collection, query, orderBy, onSnapshot, deleteDoc, doc, updateDoc } from 'firebase/firestore';
import { ImageStyle, ImageStyleExampleImage, SceneExemplarEntry } from '@/lib/types';
import { SCENE_EXEMPLAR_TAGS } from '@/lib/scene-exemplar-config';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { User } from 'firebase/auth';
import type { ProvenanceAudit, StyleProvenance } from '@/lib/image-provenance';
import { ImageSourceForm, ProvenanceBadge, type ImageSourceFormValue } from '@/components/admin/image-source';

export default function ImageStylesAdminPage() {
    const firestore = useFirestore();
    const { user } = useUser();
    const [imageStyles, setImageStyles] = useState<ImageStyle[]>([]);
    const [selectedStyle, setSelectedStyle] = useState<ImageStyle | null>(null);
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [isSeeding, setIsSeeding] = useState(false);
    const [isGenerating, setIsGenerating] = useState(false);
    const [generatingSceneExemplarsFor, setGeneratingSceneExemplarsFor] = useState<string | null>(null);
    const [isGeneratingAllSceneExemplars, setIsGeneratingAllSceneExemplars] = useState(false);
    const [provenance, setProvenance] = useState<ProvenanceAudit | null>(null);
    const [provenanceError, setProvenanceError] = useState<string | null>(null);

    // Where each reference image came from: computed by the server, rendered here.
    const loadProvenance = useCallback(async () => {
        if (!user) return;
        try {
            const token = await user.getIdToken();
            const response = await fetch('/api/imageStyles/provenance', {
                headers: { Authorization: `Bearer ${token}` },
            });
            const result = await response.json();
            if (!result.ok) throw new Error(result.errorMessage || `HTTP ${response.status}`);
            setProvenance({ summary: result.summary, styles: result.styles });
            setProvenanceError(null);
        } catch (error: any) {
            setProvenanceError(error.message);
        }
    }, [user]);

    useEffect(() => {
        loadProvenance();
    }, [loadProvenance]);

    const provenanceFor = (styleId: string): StyleProvenance | undefined =>
        provenance?.styles.find((entry) => entry.styleId === styleId);

    // Load image styles
    useEffect(() => {
        if (!firestore) return;

        const q = query(collection(firestore, 'imageStyles'), orderBy('ageRange', 'asc'));
        const unsubscribe = onSnapshot(q, (snapshot) => {
            const styles: ImageStyle[] = [];
            snapshot.forEach((doc) => {
                styles.push({ id: doc.id, ...doc.data() } as ImageStyle);
            });
            setImageStyles(styles);
        });

        return () => unsubscribe();
    }, [firestore]);

    const handleSeedStyles = async () => {
        if (!user) {
            alert('Please sign in to perform this action');
            return;
        }

        setIsSeeding(true);
        try {
            const token = await user.getIdToken();
            const response = await fetch('/api/imageStyles/seed', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`,
                },
            });
            const result = await response.json();
            if (result.ok) {
                alert(`Successfully seeded ${result.styles.length} image styles!`);
            } else {
                alert(`Error: ${result.errorMessage}`);
            }
        } catch (error: any) {
            alert(`Error seeding styles: ${error.message}`);
        } finally {
            setIsSeeding(false);
        }
    };

    const handleEditStyle = (style: ImageStyle) => {
        setSelectedStyle(style);
        setIsEditModalOpen(true);
    };

    const handleGenerateSample = async (styleId: string) => {
        if (!user) {
            alert('Please sign in to perform this action');
            return;
        }

        setIsGenerating(true);
        try {
            const token = await user.getIdToken();
            const response = await fetch('/api/imageStyles/generateSample', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`,
                },
                body: JSON.stringify({ imageStyleId: styleId }),
            });
            const result = await response.json();
            if (result.ok) {
                alert('Sample image generated successfully!');
            } else {
                alert(`Error: ${result.errorMessage}`);
            }
        } catch (error: any) {
            alert(`Error generating sample: ${error.message}`);
        } finally {
            setIsGenerating(false);
        }
    };

    const handleDeleteStyle = async (styleId: string, title: string) => {
        if (!firestore) return;

        if (confirm(`Are you sure you want to delete "${title}"?`)) {
            try {
                await deleteDoc(doc(firestore, 'imageStyles', styleId));
                alert('Image style deleted successfully');
            } catch (error: any) {
                alert(`Error deleting style: ${error.message}`);
            }
        }
    };

    const handleTogglePreferred = async (styleId: string, currentValue: boolean) => {
        if (!firestore) return;

        try {
            await updateDoc(doc(firestore, 'imageStyles', styleId), {
                preferred: !currentValue,
                updatedAt: new Date(),
            });
        } catch (error: any) {
            alert(`Error updating preferred status: ${error.message}`);
        }
    };

    const handleGenerateSceneExemplars = async (styleId: string) => {
        if (!user) return;
        setGeneratingSceneExemplarsFor(styleId);
        try {
            const token = await user.getIdToken();
            const response = await fetch('/api/imageStyles/generateSceneExemplars', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({ styleId }),
            });
            const result = await response.json();
            if (!result.ok) alert(`Error: ${result.errorMessage}`);
        } catch (error: any) {
            alert(`Error: ${error.message}`);
        } finally {
            setGeneratingSceneExemplarsFor(null);
        }
    };

    const handleGenerateAllSceneExemplars = async () => {
        if (!user) return;
        if (!confirm(`Generate scene exemplars for ALL ${imageStyles.length} styles? This will run in the background and may take several minutes.`)) return;
        setIsGeneratingAllSceneExemplars(true);
        try {
            const token = await user.getIdToken();
            const response = await fetch('/api/imageStyles/generateSceneExemplars', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({}),
            });
            const result = await response.json();
            if (result.ok) {
                alert(`${result.message}`);
            } else {
                alert(`Error: ${result.errorMessage}`);
            }
        } catch (error: any) {
            alert(`Error: ${error.message}`);
        } finally {
            setIsGeneratingAllSceneExemplars(false);
        }
    };

    const handleCreateNew = () => {
        setSelectedStyle({
            id: '',
            title: '',
            description: '',
            ageRange: '',
            stylePrompt: '',
            sampleDescription: '',
            sampleImageUrl: null,
            createdAt: null,
            updatedAt: null,
        } as ImageStyle);
        setIsEditModalOpen(true);
    };

    return (
        <div className="container mx-auto p-6 max-w-7xl">
            <div className="flex justify-between items-center mb-6">
                <div>
                    <h1 className="text-3xl font-bold">Image Styles</h1>
                    <p className="text-muted-foreground">Manage visual styles for story illustrations</p>
                </div>
                <div className="flex gap-2 flex-wrap">
                    <Button onClick={handleCreateNew} variant="default">
                        Create New Style
                    </Button>
                    <Button onClick={handleSeedStyles} disabled={isSeeding} variant="outline">
                        {isSeeding ? 'Seeding...' : 'Seed Styles'}
                    </Button>
                    <Button
                        onClick={handleGenerateAllSceneExemplars}
                        disabled={isGeneratingAllSceneExemplars || imageStyles.length === 0}
                        variant="outline"
                    >
                        {isGeneratingAllSceneExemplars ? 'Dispatching...' : 'Generate All Scene Exemplars'}
                    </Button>
                </div>
            </div>

            <ReferenceSourcesCard
                provenance={provenance}
                error={provenanceError}
                onOpenStyle={(styleId) => {
                    const style = imageStyles.find((entry) => entry.id === styleId);
                    if (style) handleEditStyle(style);
                }}
            />

            {imageStyles.length === 0 ? (
                <Card>
                    <CardContent className="pt-6">
                        <p className="text-center text-muted-foreground">
                            No image styles found. Click &quot;Seed Styles&quot; to create the initial set.
                        </p>
                    </CardContent>
                </Card>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {imageStyles.map((style) => (
                        <Card key={style.id} className="flex flex-col">
                            <CardHeader>
                                <div className="flex items-center justify-between gap-2">
                                    <CardTitle className="text-lg">{style.title}</CardTitle>
                                    <div className="flex items-center gap-2">
                                        <Switch
                                            checked={style.preferred ?? false}
                                            onCheckedChange={() => handleTogglePreferred(style.id, style.preferred ?? false)}
                                            aria-label="Toggle preferred"
                                        />
                                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${style.preferred ? 'bg-amber-100 text-amber-800' : 'bg-gray-100 text-gray-500'}`}>
                                            {style.preferred ? 'Preferred' : 'Standard'}
                                        </span>
                                    </div>
                                </div>
                                <CardDescription>
                                    Ages: {style.ageFrom ?? 0}
                                    {style.ageTo ? `-${style.ageTo}` : '+'}
                                    {style.ageRange && ` (${style.ageRange})`}
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="flex-1 flex flex-col justify-between">
                                <div className="mb-4">
                                    <p className="text-sm text-muted-foreground mb-2">{style.description}</p>
                                    {style.sampleImageUrl && (
                                        <img
                                            src={style.sampleImageUrl}
                                            alt={`Sample for ${style.title}`}
                                            className="w-full h-40 object-cover rounded-md mt-2"
                                        />
                                    )}
                                </div>

                                <StyleSourcesLine
                                    provenance={provenanceFor(style.id)}
                                    onOpen={() => handleEditStyle(style)}
                                />

                                {/* Scene Exemplars */}
                                <SceneExemplarGrid
                                    style={style}
                                    isGenerating={generatingSceneExemplarsFor === style.id}
                                    onGenerate={() => handleGenerateSceneExemplars(style.id)}
                                />

                                <div className="flex gap-2 flex-wrap mt-3">
                                    <Button
                                        onClick={() => handleEditStyle(style)}
                                        variant="outline"
                                        size="sm"
                                    >
                                        Edit
                                    </Button>
                                    <Button
                                        onClick={() => handleGenerateSample(style.id)}
                                        disabled={isGenerating}
                                        variant="outline"
                                        size="sm"
                                    >
                                        {isGenerating ? 'Generating...' : 'Generate Sample'}
                                    </Button>
                                    <Button
                                        onClick={() => handleDeleteStyle(style.id, style.title)}
                                        variant="destructive"
                                        size="sm"
                                    >
                                        Delete
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>
                    ))}
                </div>
            )}

            {/* Edit/Create Modal */}
            {selectedStyle && (
                <Dialog open={isEditModalOpen} onOpenChange={setIsEditModalOpen}>
                    <DialogContent className="max-w-2xl">
                        <DialogHeader>
                            <DialogTitle>
                                {selectedStyle.id ? 'Edit Image Style' : 'Create New Image Style'}
                            </DialogTitle>
                            <DialogDescription>
                                Configure the visual style properties and sample description
                            </DialogDescription>
                        </DialogHeader>
                        <ImageStyleEditor
                            style={selectedStyle}
                            onClose={() => setIsEditModalOpen(false)}
                            firestore={firestore}
                            user={user}
                            provenance={provenanceFor(selectedStyle.id)}
                            onSourcesChanged={loadProvenance}
                        />
                    </DialogContent>
                </Dialog>
            )}
        </div>
    );
}

const MAX_EXAMPLE_IMAGES = 5;

function untracedSummary(counts: StyleProvenance['counts']): string {
    const parts: string[] = [];
    if (counts.missing) parts.push(`${counts.missing} with no source`);
    if (counts.restricted) parts.push(`${counts.restricted} restricted`);
    if (counts.unverified) parts.push(`${counts.unverified} unverified`);
    return parts.join(' · ');
}

function ReferenceSourcesCard({ provenance, error, onOpenStyle }: {
    provenance: ProvenanceAudit | null;
    error: string | null;
    onOpenStyle: (styleId: string) => void;
}) {
    if (error) {
        return (
            <Card className="mb-6">
                <CardContent className="pt-6 text-sm text-destructive">Could not load reference image sources: {error}</CardContent>
            </Card>
        );
    }
    if (!provenance || provenance.summary.total === 0) return null;
    const { summary } = provenance;
    const untraced = summary.total - summary.cleared;
    const stylesWithProblems = provenance.styles.filter((entry) => entry.counts.total > entry.counts.cleared);
    return (
        <Card className="mb-6">
            <CardHeader className="pb-3">
                <CardTitle className="text-lg">Reference image sources</CardTitle>
                <CardDescription>
                    {untraced === 0
                        ? `All ${summary.total} reference images have a recorded source and a licence that allows use.`
                        : `${untraced} of ${summary.total} reference images are not cleared: ${untracedSummary(summary)}. Record where each came from, or delete it.`}
                </CardDescription>
            </CardHeader>
            {stylesWithProblems.length > 0 && (
                <CardContent className="pt-0">
                    <ul className="text-sm space-y-1">
                        {stylesWithProblems.map((entry) => (
                            <li key={entry.styleId}>
                                <button
                                    type="button"
                                    className="text-left hover:underline"
                                    onClick={() => onOpenStyle(entry.styleId)}
                                >
                                    <span className="font-medium">{entry.title}</span>: {untracedSummary(entry.counts)} →
                                </button>
                            </li>
                        ))}
                    </ul>
                </CardContent>
            )}
        </Card>
    );
}

function StyleSourcesLine({ provenance, onOpen }: { provenance: StyleProvenance | undefined; onOpen: () => void }) {
    if (!provenance || provenance.counts.total === 0) return null;
    const { counts } = provenance;
    const problems = untracedSummary(counts);
    return (
        <button type="button" onClick={onOpen} className="text-xs text-left mb-2 hover:underline">
            {counts.total} reference image{counts.total === 1 ? '' : 's'}
            {problems ? <span className="text-red-700"> · {problems}</span> : <span className="text-green-700"> · all cleared</span>} →
        </button>
    );
}

function ImageStyleEditor({ style, onClose, firestore, user, provenance, onSourcesChanged }: {
    style: ImageStyle;
    onClose: () => void;
    firestore: any;
    user: User | null;
    provenance: StyleProvenance | undefined;
    onSourcesChanged: () => void;
}) {
    const [formData, setFormData] = useState(style);
    const [isSaving, setIsSaving] = useState(false);
    const [isUploading, setIsUploading] = useState(false);
    const [urlInput, setUrlInput] = useState('');
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [selectedImageId, setSelectedImageId] = useState<string | null>(null);
    const [isSavingSource, setIsSavingSource] = useState(false);

    const auditedImage = (imageId: string) => provenance?.images.find((image) => image.id === imageId);

    const handleSaveSource = async (value: ImageSourceFormValue) => {
        if (!user || !style.id || !selectedImageId) return;
        setIsSavingSource(true);
        try {
            const token = await user.getIdToken();
            const response = await fetch('/api/imageStyles/updateExampleImageSource', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify({ imageStyleId: style.id, exampleImageId: selectedImageId, source: value }),
            });
            const result = await response.json();
            if (!result.ok) {
                alert(`Error: ${result.errorMessage}`);
                return;
            }
            setFormData((prev) => ({
                ...prev,
                exampleImages: (prev.exampleImages ?? []).map((img) =>
                    img.id === selectedImageId ? { ...img, source: result.exampleImage.source } : img,
                ),
            }));
            onSourcesChanged();
        } catch (error: any) {
            alert(`Error saving source: ${error.message}`);
        } finally {
            setIsSavingSource(false);
        }
    };

    const exampleImages = formData.exampleImages ?? [];
    const canAddMore = exampleImages.length < MAX_EXAMPLE_IMAGES;

    const handleSave = async () => {
        if (!firestore) return;

        setIsSaving(true);
        try {
            const { id, createdAt, updatedAt, exampleImages: _, ...data } = formData;
            const now = new Date();

            if (id) {
                // Update existing (don't update exampleImages - managed separately)
                await import('firebase/firestore').then(({ doc, updateDoc }) =>
                    updateDoc(doc(firestore, 'imageStyles', id), {
                        ...data,
                        updatedAt: now,
                    })
                );
            } else {
                // Create new
                await import('firebase/firestore').then(({ collection, addDoc }) =>
                    addDoc(collection(firestore, 'imageStyles'), {
                        ...data,
                        createdAt: now,
                        updatedAt: now,
                    })
                );
            }

            alert('Image style saved successfully!');
            onClose();
        } catch (error: any) {
            alert(`Error saving style: ${error.message}`);
        } finally {
            setIsSaving(false);
        }
    };

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !user || !style.id) return;

        setIsUploading(true);
        try {
            // Convert file to data URL
            const dataUrl = await new Promise<string>((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result as string);
                reader.onerror = reject;
                reader.readAsDataURL(file);
            });

            const token = await user.getIdToken();
            const response = await fetch('/api/imageStyles/uploadExampleImage', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`,
                },
                body: JSON.stringify({
                    imageStyleId: style.id,
                    dataUrl,
                }),
            });

            const result = await response.json();
            if (result.ok) {
                // Update local state with new image
                setFormData({
                    ...formData,
                    exampleImages: [...exampleImages, result.exampleImage],
                });
                setSelectedImageId(result.exampleImage.id);
                onSourcesChanged();
            } else {
                alert(`Error: ${result.errorMessage}`);
            }
        } catch (error: any) {
            alert(`Error uploading: ${error.message}`);
        } finally {
            setIsUploading(false);
            if (fileInputRef.current) {
                fileInputRef.current.value = '';
            }
        }
    };

    const handleUrlUpload = async () => {
        if (!urlInput.trim() || !user || !style.id) return;

        setIsUploading(true);
        try {
            const token = await user.getIdToken();
            const response = await fetch('/api/imageStyles/uploadExampleImage', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`,
                },
                body: JSON.stringify({
                    imageStyleId: style.id,
                    sourceUrl: urlInput.trim(),
                }),
            });

            const result = await response.json();
            if (result.ok) {
                setFormData({
                    ...formData,
                    exampleImages: [...exampleImages, result.exampleImage],
                });
                setUrlInput('');
                setSelectedImageId(result.exampleImage.id);
                onSourcesChanged();
            } else {
                alert(`Error: ${result.errorMessage}`);
            }
        } catch (error: any) {
            alert(`Error uploading: ${error.message}`);
        } finally {
            setIsUploading(false);
        }
    };

    const handleDeleteImage = async (imageId: string) => {
        if (!user || !style.id) return;

        if (!confirm('Delete this example image?')) return;

        try {
            const token = await user.getIdToken();
            const response = await fetch('/api/imageStyles/deleteExampleImage', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`,
                },
                body: JSON.stringify({
                    imageStyleId: style.id,
                    exampleImageId: imageId,
                }),
            });

            const result = await response.json();
            if (result.ok) {
                setFormData({
                    ...formData,
                    exampleImages: exampleImages.filter((img) => img.id !== imageId),
                });
                if (selectedImageId === imageId) setSelectedImageId(null);
                onSourcesChanged();
            } else {
                alert(`Error: ${result.errorMessage}`);
            }
        } catch (error: any) {
            alert(`Error deleting: ${error.message}`);
        }
    };

    return (
        <div className="space-y-4 max-h-[70vh] overflow-y-auto pr-2">
            <div>
                <Label htmlFor="title">Title</Label>
                <Input
                    id="title"
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    placeholder="The Soft Vector Style"
                />
            </div>

            <div>
                <Label htmlFor="description">Description</Label>
                <Textarea
                    id="description"
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    placeholder="A clean, modern style with high clarity..."
                    rows={2}
                />
            </div>

            <div className="grid grid-cols-3 gap-4">
                <div>
                    <Label htmlFor="ageFrom">Age From</Label>
                    <Input
                        id="ageFrom"
                        type="number"
                        min="0"
                        max="18"
                        value={formData.ageFrom ?? ''}
                        onChange={(e) => setFormData({ ...formData, ageFrom: e.target.value ? parseInt(e.target.value) : null })}
                        placeholder="0"
                    />
                    <p className="text-xs text-muted-foreground mt-1">Empty = no min</p>
                </div>
                <div>
                    <Label htmlFor="ageTo">Age To</Label>
                    <Input
                        id="ageTo"
                        type="number"
                        min="0"
                        max="18"
                        value={formData.ageTo ?? ''}
                        onChange={(e) => setFormData({ ...formData, ageTo: e.target.value ? parseInt(e.target.value) : null })}
                        placeholder="No limit"
                    />
                    <p className="text-xs text-muted-foreground mt-1">Empty = no max</p>
                </div>
                <div>
                    <Label htmlFor="ageRange">Display Label</Label>
                    <Input
                        id="ageRange"
                        value={formData.ageRange}
                        onChange={(e) => setFormData({ ...formData, ageRange: e.target.value })}
                        placeholder="0-4"
                    />
                    <p className="text-xs text-muted-foreground mt-1">Legacy text</p>
                </div>
            </div>

            <div className="flex items-center gap-3">
                <Switch
                    id="preferred"
                    checked={formData.preferred ?? false}
                    onCheckedChange={(checked) => setFormData({ ...formData, preferred: checked })}
                />
                <Label htmlFor="preferred" className="cursor-pointer">
                    Preferred Style
                </Label>
                <span className="text-xs text-muted-foreground">
                    (shown first in child selection)
                </span>
            </div>

            <div>
                <Label htmlFor="stylePrompt">Style Prompt</Label>
                <Textarea
                    id="stylePrompt"
                    value={formData.stylePrompt}
                    onChange={(e) => setFormData({ ...formData, stylePrompt: e.target.value })}
                    placeholder="flat, modern vector art with soft rounded corners..."
                    rows={3}
                />
            </div>

            <div>
                <Label htmlFor="sampleDescription">Sample Description</Label>
                <Textarea
                    id="sampleDescription"
                    value={formData.sampleDescription}
                    onChange={(e) => setFormData({ ...formData, sampleDescription: e.target.value })}
                    placeholder="A friendly cartoon elephant playing with colorful building blocks"
                    rows={2}
                />
            </div>

            {/* Example Images Section - only show for existing styles */}
            {style.id && (
                <div className="border-t pt-4">
                    <Label className="text-base font-semibold">Example Images for AI Reference</Label>
                    <p className="text-sm text-muted-foreground mb-3">
                        Upload up to {MAX_EXAMPLE_IMAGES} example images. These will be used as visual references by the AI when generating story illustrations.
                        Click an image to record where it came from and its licence.
                    </p>

                    {/* Existing images */}
                    {exampleImages.length > 0 && (
                        <div className="grid grid-cols-5 gap-2 mb-4">
                            {exampleImages.map((img) => (
                                <div key={img.id} className="relative group">
                                    <button
                                        type="button"
                                        onClick={() => setSelectedImageId(img.id)}
                                        className={`block w-full rounded ${selectedImageId === img.id ? 'ring-2 ring-primary' : ''}`}
                                        title="Edit source"
                                    >
                                        <img
                                            src={img.url}
                                            alt="Example"
                                            className="w-full h-20 object-cover rounded border"
                                        />
                                    </button>
                                    <div className="mt-1 text-center">
                                        {auditedImage(img.id) ? (
                                            <ProvenanceBadge status={auditedImage(img.id)!.provenanceStatus} />
                                        ) : (
                                            <span className="text-[10px] text-muted-foreground">…</span>
                                        )}
                                    </div>
                                    <button
                                        onClick={() => handleDeleteImage(img.id)}
                                        className="absolute -top-2 -right-2 bg-destructive text-destructive-foreground rounded-full w-5 h-5 text-xs opacity-0 group-hover:opacity-100 transition-opacity"
                                        title="Delete"
                                    >
                                        X
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}

                    {selectedImageId && exampleImages.some((img) => img.id === selectedImageId) && (
                        <div className="mb-4">
                            <ImageSourceForm
                                imageUrl={exampleImages.find((img) => img.id === selectedImageId)!.url}
                                source={exampleImages.find((img) => img.id === selectedImageId)!.source}
                                status={auditedImage(selectedImageId)?.provenanceStatus}
                                isSaving={isSavingSource}
                                onSave={handleSaveSource}
                                onCancel={() => setSelectedImageId(null)}
                            />
                        </div>
                    )}

                    {/* Upload controls */}
                    {canAddMore && (
                        <div className="space-y-3">
                            <div className="flex gap-2">
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept="image/*"
                                    onChange={handleFileUpload}
                                    disabled={isUploading}
                                    className="hidden"
                                    id="example-image-upload"
                                />
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={isUploading}
                                    onClick={() => fileInputRef.current?.click()}
                                >
                                    {isUploading ? 'Uploading...' : 'Upload File'}
                                </Button>
                            </div>
                            <div className="flex gap-2">
                                <Input
                                    value={urlInput}
                                    onChange={(e) => setUrlInput(e.target.value)}
                                    placeholder="Or paste image URL (recorded as its source)..."
                                    disabled={isUploading}
                                    className="flex-1"
                                />
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={isUploading || !urlInput.trim()}
                                    onClick={handleUrlUpload}
                                >
                                    Add URL
                                </Button>
                            </div>
                            <p className="text-xs text-muted-foreground">
                                {exampleImages.length} of {MAX_EXAMPLE_IMAGES} images used
                            </p>
                        </div>
                    )}

                    {!canAddMore && (
                        <p className="text-sm text-muted-foreground">
                            Maximum of {MAX_EXAMPLE_IMAGES} example images reached. Delete one to add more.
                        </p>
                    )}
                </div>
            )}

            {!style.id && (
                <p className="text-sm text-muted-foreground italic">
                    Save this style first to add example images.
                </p>
            )}

            <div className="flex justify-end gap-2 pt-4 border-t">
                <Button variant="outline" onClick={onClose}>
                    Cancel
                </Button>
                <Button onClick={handleSave} disabled={isSaving}>
                    {isSaving ? 'Saving...' : 'Save'}
                </Button>
            </div>
        </div>
    );
}

const SCENE_TAG_LABELS: Record<string, string> = {
  'indoor-day': 'Indoor Day',
  'outdoor-day': 'Outdoor Day',
  'indoor-night': 'Indoor Night',
  'outdoor-night': 'Outdoor Night',
};

function SceneExemplarGrid({ style, isGenerating, onGenerate }: {
    style: ImageStyle;
    isGenerating: boolean;
    onGenerate: () => void;
}) {
    const exemplars = style.sceneExemplars ?? {};
    const anyReady = SCENE_EXEMPLAR_TAGS.some(tag => exemplars[tag]?.status === 'ready');
    const anyGenerating = SCENE_EXEMPLAR_TAGS.some(tag => exemplars[tag]?.status === 'generating');

    return (
        <div className="border-t pt-3 mt-2">
            <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                    Scene Exemplars
                </span>
                <Button
                    onClick={onGenerate}
                    disabled={isGenerating || anyGenerating}
                    variant="ghost"
                    size="sm"
                    className="text-xs h-6 px-2"
                >
                    {isGenerating || anyGenerating ? 'Generating...' : anyReady ? 'Regenerate' : 'Generate'}
                </Button>
            </div>
            <div className="grid grid-cols-4 gap-1">
                {SCENE_EXEMPLAR_TAGS.map(tag => {
                    const entry = exemplars[tag] as SceneExemplarEntry | undefined;
                    return (
                        <div key={tag} className="relative">
                            {entry?.status === 'ready' && entry.imageUrl ? (
                                <img
                                    src={entry.imageUrl}
                                    alt={SCENE_TAG_LABELS[tag]}
                                    className="w-full aspect-[4/3] object-cover rounded border"
                                    title={SCENE_TAG_LABELS[tag]}
                                />
                            ) : (
                                <div
                                    className={`w-full aspect-[4/3] rounded border flex items-center justify-center text-center p-1 ${
                                        entry?.status === 'generating' ? 'bg-blue-50 border-blue-200 animate-pulse' :
                                        entry?.status === 'error' ? 'bg-red-50 border-red-200' :
                                        'bg-muted border-dashed'
                                    }`}
                                    title={entry?.errorMessage ?? undefined}
                                >
                                    <span className="text-[9px] leading-tight text-muted-foreground">
                                        {entry?.status === 'generating' ? '...' :
                                         entry?.status === 'error' ? '!' :
                                         SCENE_TAG_LABELS[tag]}
                                    </span>
                                </div>
                            )}
                            <span className="absolute bottom-0.5 left-0.5 right-0.5 text-center text-[8px] text-white drop-shadow-sm leading-tight bg-black/30 rounded-sm px-0.5">
                                {SCENE_TAG_LABELS[tag]}
                            </span>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
