
'use client';

import { useState, useEffect, useRef } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { LoaderCircle, AlertCircle } from 'lucide-react';
import { useUser } from '@/firebase/auth/use-user';
import { useFirestore } from '@/firebase';
import { doc, onSnapshot } from 'firebase/firestore';
import type { UserProfile } from '@/lib/types';
import { Label } from '@/components/ui/label';
import { EmailAuthProvider, reauthenticateWithCredential } from 'firebase/auth';
import { authErrorMessage } from '@/lib/auth-errors';


export function PinForm({ onPinVerified, onOpenChange }: { onPinVerified: () => void, onOpenChange: (open: boolean) => void }) {
  const { user } = useUser();
  const firestore = useFirestore();
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [isFetchingProfile, setIsFetchingProfile] = useState(true);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isSettingPin, setIsSettingPin] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const { toast } = useToast();
  // "Forgot your PIN?": the account password, then a new PIN (POST /api/parent/set-pin after a fresh sign-in).
  const [forgot, setForgot] = useState(false);
  const [password, setPassword] = useState('');
  const [resetError, setResetError] = useState<string | null>(null);
  const [isResetting, setIsResetting] = useState(false);

  const hasPinSetup = !!userProfile?.pinHash;
  const pinInputRef = useRef<HTMLInputElement>(null);
  const newPinInputRef = useRef<HTMLInputElement>(null);

  // Focus the PIN input after dialog opens (autoFocus doesn't work reliably in dialogs)
  useEffect(() => {
    if (!isFetchingProfile) {
      const timer = setTimeout(() => {
        if (hasPinSetup) {
          pinInputRef.current?.focus();
        } else {
          newPinInputRef.current?.focus();
        }
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [isFetchingProfile, hasPinSetup]);

  useEffect(() => {
    if (!user || !firestore) {
      setIsFetchingProfile(false);
      return;
    }

    setIsFetchingProfile(true);
    const unsubscribe = onSnapshot(
      doc(firestore, 'users', user.uid),
      (snapshot) => {
        if (snapshot.exists()) {
          setUserProfile(snapshot.data() as UserProfile);
        } else {
          setUserProfile(null);
        }
        setIsFetchingProfile(false);
      },
      (error) => {
        console.error('Failed to read user profile for PIN guard', error);
        toast({ title: 'Error', description: 'Could not fetch user profile for PIN check.', variant: 'destructive' });
        setUserProfile(null);
        setIsFetchingProfile(false);
      }
    );

    return () => unsubscribe();
  }, [user, firestore, toast]);

  const handleCreatePin = async () => {
    if (pin.length !== 4 || confirmPin.length !== 4) {
      toast({ title: 'PIN must be 4 digits', variant: 'destructive' });
      return;
    }
    if (pin !== confirmPin) {
      toast({ title: 'PINs do not match', variant: 'destructive' });
      return;
    }
    if (!user) {
      toast({ title: 'Error', description: 'You need to sign in again.', variant: 'destructive' });
      return;
    }

    setIsSettingPin(true);
    try {
      const idToken = await user.getIdToken(true);
      const response = await fetch('/api/parent/set-pin', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        cache: 'no-store',
        body: JSON.stringify({ pin }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.ok) {
        throw new Error(result?.error?.message || 'Failed to set PIN');
      }
      toast({ title: 'PIN created!' });
      setPin('');
      setConfirmPin('');
      onPinVerified();
    } catch (error: any) {
      toast({ title: 'Error', description: error.message || 'Unable to set PIN.', variant: 'destructive' });
    } finally {
      setIsSettingPin(false);
    }
  };

  const handleSubmit = async () => {
    if (pin.length !== 4) {
      toast({ title: 'PIN must be 4 digits', variant: 'destructive' });
      return;
    }
    if (!hasPinSetup) {
        toast({ title: 'Error', description: 'No PIN is set for this account.', variant: 'destructive'});
        return;
    }
    if (!user) {
      toast({ title: 'Error', description: 'You need to sign in again.', variant: 'destructive' });
      return;
    }

    setIsVerifying(true);
    try {
      const idToken = await user.getIdToken(true);
      const response = await fetch('/api/parent/verify-pin', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        cache: 'no-store',
        body: JSON.stringify({ pin }),
      });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        toast({
          title: result?.message || 'PIN verification failed',
          variant: 'destructive',
        });
        setPin('');
        return;
      }

      setPin('');
      onPinVerified();
    } catch (error: any) {
      console.error('Failed to verify PIN', error);
      toast({ title: 'Error', description: error.message || 'Unable to verify PIN.', variant: 'destructive' });
    } finally {
      setIsVerifying(false);
    }
  };

  const handleResetPin = async () => {
    setResetError(null);
    if (!user?.email) {
      setResetError('This account has no email and password. Sign out and in again, or contact us.');
      return;
    }
    if (pin.length !== 4 || pin !== confirmPin) {
      setResetError(pin.length !== 4 ? 'The new PIN is 4 digits.' : 'The two PINs are not the same.');
      return;
    }
    setIsResetting(true);
    try {
      try {
        await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
      } catch (error: any) {
        setResetError(authErrorMessage(error?.code));
        return;
      }
      const idToken = await user.getIdToken(true);
      const response = await fetch('/api/parent/set-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        cache: 'no-store',
        body: JSON.stringify({ pin }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.ok) {
        setResetError(result?.error?.message ?? 'The new PIN could not be saved. Please try again.');
        return;
      }
      toast({ title: 'New PIN saved' });
      setPin('');
      setConfirmPin('');
      setPassword('');
      setForgot(false);
      onPinVerified();
    } finally {
      setIsResetting(false);
    }
  };

  if (isFetchingProfile) {
    return (
      <Dialog open onOpenChange={onOpenChange}>
        <DialogContent data-path-recording-ui>
          <div className="flex justify-center items-center p-8">
            <LoaderCircle className="animate-spin text-link" />
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  if (!hasPinSetup) {
    return (
      <Dialog open onOpenChange={onOpenChange}>
        <DialogContent data-path-recording-ui>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertCircle className="text-amber-500" /> Secure Your Parent Space
            </DialogTitle>
            <DialogDescription className="pt-2">
              Create a 4-digit Parent PIN to unlock parent-only tools.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="new-pin">New PIN</Label>
              <Input
                ref={newPinInputRef}
                id="new-pin"
                type="password"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={4}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                placeholder="****"
                className="text-center tracking-[1rem]"
                autoComplete="one-time-code"
                disabled={isSettingPin}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirm-pin">Confirm PIN</Label>
              <Input
                id="confirm-pin"
                type="password"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={4}
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ''))}
                placeholder="****"
                className="text-center tracking-[1rem]"
                autoComplete="one-time-code"
                disabled={isSettingPin}
              />
            </div>
          </div>
          <DialogFooter className="flex flex-col gap-2">
            <Button onClick={handleCreatePin} disabled={isSettingPin} className="w-full">
              {isSettingPin ? <LoaderCircle className="animate-spin" /> : 'Create PIN'}
            </Button>
            <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={isSettingPin}>
              Cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  if (forgot) {
    const pinBox = (id: string, label: string, value: string, onChange: (v: string) => void) => (
      <div className="space-y-2">
        <Label htmlFor={id}>{label}</Label>
        <Input
          id={id}
          type="password"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={4}
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
          placeholder="****"
          className="text-center tracking-[1rem]"
          autoComplete="off"
          disabled={isResetting}
        />
      </div>
    );
    return (
      <Dialog open onOpenChange={onOpenChange}>
        <DialogContent data-path-recording-ui data-testid="pin-forgot">
          <DialogHeader>
            <DialogTitle>Set a new PIN</DialogTitle>
            <DialogDescription>
              Enter the password you sign in with, then choose a new 4-digit PIN.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="forgot-password">Password</Label>
              <Input id="forgot-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} disabled={isResetting} />
            </div>
            {pinBox('forgot-new-pin', 'New PIN', pin, setPin)}
            {pinBox('forgot-confirm-pin', 'Confirm new PIN', confirmPin, setConfirmPin)}
            {resetError && <p className="text-sm text-destructive" role="alert">{resetError}</p>}
          </div>
          <DialogFooter className="flex flex-col gap-2">
            <Button onClick={handleResetPin} disabled={isResetting || !password} className="w-full" data-testid="pin-forgot-save">
              {isResetting ? <LoaderCircle className="animate-spin" /> : 'Save new PIN'}
            </Button>
            <Button variant="ghost" onClick={() => { setForgot(false); setResetError(null); setPin(''); setConfirmPin(''); }} disabled={isResetting}>
              Back
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent data-path-recording-ui>
        <DialogHeader>
          <DialogTitle>Enter Parent PIN</DialogTitle>
        <DialogDescription>
          Please enter your 4-digit PIN to access this page.
        </DialogDescription>
      </DialogHeader>
      <div className="py-4">
        <Input
          ref={pinInputRef}
          type="password"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={4}
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
          onKeyDown={(e) => e.key === 'Enter' && !isVerifying && handleSubmit()}
          placeholder="****"
          className="text-center text-2xl tracking-[1rem]"
          autoComplete="one-time-code"
          disabled={isVerifying}
        />
      </div>
      <DialogFooter className="flex flex-col gap-2 sm:flex-col">
        <Button onClick={handleSubmit} disabled={isVerifying} className="w-full">
          {isVerifying ? <LoaderCircle className="animate-spin" /> : 'Unlock'}
        </Button>
        <Button
          variant="link"
          className="w-full"
          onClick={() => { setPin(''); setConfirmPin(''); setForgot(true); }}
          disabled={isVerifying}
          data-testid="pin-forgot-link"
        >
          Forgot your PIN?
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
  );
}
