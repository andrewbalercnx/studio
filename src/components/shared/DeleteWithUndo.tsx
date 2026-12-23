'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Trash2, Undo2, AlertTriangle } from 'lucide-react';

export type DeletedItem = {
  id: string;
  name: string;
  type: 'child' | 'character' | 'storybook';
};

/** How long the Undo banner stays after a delete; the delete dialog says the same. */
export const UNDO_SECONDS = 10;

type DeleteWithUndoProps = {
  item: { id: string; name: string };
  itemType: 'child' | 'character' | 'storybook';
  onDelete: (id: string) => Promise<void>;
  onUndo: (id: string) => Promise<void>;
  buttonVariant?: 'default' | 'destructive' | 'outline' | 'secondary' | 'ghost' | 'link';
  buttonSize?: 'default' | 'sm' | 'lg' | 'icon';
  showIcon?: boolean;
  className?: string;
};

export function DeleteButton({
  item,
  itemType,
  onDelete,
  buttonVariant = 'outline',
  buttonSize = 'sm',
  showIcon = true,
  className,
}: Omit<DeleteWithUndoProps, 'onUndo'>) {
  const [isDeleting, setIsDeleting] = useState(false);

  const itemTypeLabel = {
    child: 'child profile',
    character: 'character',
    storybook: 'storybook',
  }[itemType];

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      await onDelete(item.id);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          variant={buttonVariant}
          size={buttonSize}
          className={className}
          disabled={isDeleting}
        >
          {showIcon && <Trash2 className="mr-1 h-3 w-3" />}
          Delete
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-destructive" />
            Delete {item.name}?
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-2 text-sm text-muted-foreground">
              <p className="text-destructive font-medium" data-testid="delete-undo-sentence">
                You can undo this for {UNDO_SECONDS} seconds after you delete. After that, only our support team can bring this {itemTypeLabel} back.
              </p>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={handleDelete}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {isDeleting ? 'Deleting...' : 'Delete'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

type UndoBannerProps = {
  deletedItem: DeletedItem | null;
  onUndo: (id: string) => Promise<void>;
  onDismiss: () => void;
  autoDismissMs?: number;
};

export function UndoBanner({
  deletedItem,
  onUndo,
  onDismiss,
  autoDismissMs = UNDO_SECONDS * 1000,
}: UndoBannerProps) {
  const [isUndoing, setIsUndoing] = useState(false);
  const [countdown, setCountdown] = useState(Math.ceil(autoDismissMs / 1000));

  // Auto-dismiss after timeout
  useEffect(() => {
    if (!deletedItem) return;

    setCountdown(Math.ceil(autoDismissMs / 1000));

    const countdownInterval = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(countdownInterval);
  }, [deletedItem, autoDismissMs]);

  // Handle dismiss when countdown reaches 0
  useEffect(() => {
    if (countdown === 0 && deletedItem) {
      onDismiss();
    }
  }, [countdown, deletedItem, onDismiss]);

  const handleUndo = async () => {
    if (!deletedItem) return;

    setIsUndoing(true);
    try {
      await onUndo(deletedItem.id);
      onDismiss();
    } finally {
      setIsUndoing(false);
    }
  };

  if (!deletedItem) return null;

  const itemTypeLabel = {
    child: 'Child profile',
    character: 'Character',
    storybook: 'Storybook',
  }[deletedItem.type];

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 animate-in slide-in-from-bottom-4 duration-300">
      <div className="bg-foreground text-background px-4 py-3 rounded-lg shadow-lg flex items-center gap-4 max-w-md">
        <div className="flex-grow">
          <p className="font-medium">
            {itemTypeLabel} "{deletedItem.name}" deleted
          </p>
          <p className="text-sm opacity-80">
            Undo available for {countdown}s
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={handleUndo}
          disabled={isUndoing}
          className="shrink-0"
        >
          <Undo2 className="mr-1 h-4 w-4" />
          {isUndoing ? 'Undoing...' : 'Undo'}
        </Button>
      </div>
    </div>
  );
}
