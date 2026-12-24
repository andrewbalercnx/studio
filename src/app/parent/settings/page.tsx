
'use client';

import { useState } from 'react';
import { useUser } from '@/firebase/auth/use-user';
import { useFirestore } from '@/firebase';
import { doc, onSnapshot } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { LoaderCircle, MapPin } from 'lucide-react';
import { useEffect } from 'react';
import type { UserProfile } from '@/lib/types';
import { EmailAuthProvider, getAuth, reauthenticateWithCredential } from 'firebase/auth';
import { authErrorMessage } from '@/lib/auth-errors';
import { AddressList } from '@/components/address';
import { EmailSwitches } from '@/components/parent/email-switches';

export default function ParentSettingsPage() {
  const { user, loading: userLoading } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);

  useEffect(() => {
    if (!user || !firestore) return;
    const unsub = onSnapshot(doc(firestore, 'users', user.uid), (doc) => {
      setUserProfile(doc.data() as UserProfile);
    });
    return () => unsub();
  }, [user, firestore]);

  // Replacing a PIN needs the current one, or the account password (checked by signing in again).
  const hasPin = Boolean(userProfile?.pinHash);
  const [currentPin, setCurrentPin] = useState('');
  const [usePassword, setUsePassword] = useState(false);
  const [password, setPassword] = useState('');

  const handleSetPin = async () => {
    if (pin.length !== 4) {
      toast({ title: 'PIN must be 4 digits', variant: 'destructive' });
      return;
    }
    if (pin !== confirmPin) {
      toast({ title: 'PINs do not match', variant: 'destructive' });
      return;
    }
    if (hasPin && !usePassword && currentPin.length !== 4) {
      toast({ title: 'Enter your current PIN first', variant: 'destructive' });
      return;
    }

    setIsSaving(true);
    try {
      const currentUser = getAuth().currentUser;
      if (!currentUser) throw new Error('You must be logged in to set a PIN.');
      if (hasPin && usePassword) {
        if (!currentUser.email) throw new Error('This account has no password to check.');
        try {
          await reauthenticateWithCredential(currentUser, EmailAuthProvider.credential(currentUser.email, password));
        } catch (error: any) {
          throw new Error(authErrorMessage(error?.code));
        }
      }
      const idToken = await currentUser.getIdToken(hasPin && usePassword);
      const response = await fetch('/api/parent/set-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ pin, currentPin: hasPin && !usePassword ? currentPin : null }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.ok) {
        throw new Error(result?.error?.message || 'Failed to set PIN');
      }
      toast({ title: hasPin ? 'Your PIN has been changed' : 'PIN has been set successfully!' });
      setPin('');
      setConfirmPin('');
      setCurrentPin('');
      setPassword('');
      setUsePassword(false);
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } finally {
      setIsSaving(false);
    }
  };

  if (userLoading) {
    return <div className="flex justify-center items-center h-screen"><LoaderCircle className="animate-spin" /></div>;
  }

  return (
      <div className="container mx-auto p-4 sm:p-6 md:p-8">
        <Card className="max-w-2xl mx-auto" data-wiz-target="settings-card">
          <CardHeader>
            <CardTitle>Parent Settings</CardTitle>
            <CardDescription>Your PIN, addresses and emails.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <EmailSwitches />

            {/* Shipping Addresses Section */}
            <div className="space-y-4 rounded-lg border p-4" data-wiz-target="settings-addresses-section">
              <div className="flex items-center gap-2">
                <MapPin className="h-5 w-5 text-muted-foreground" />
                <h3 className="font-semibold">Shipping Addresses</h3>
              </div>
              <p className="text-sm text-muted-foreground">
                Manage your saved shipping addresses for ordering printed books.
              </p>
              <AddressList />
            </div>

            {/* PIN Section */}
            <div className="space-y-4 rounded-lg border p-4" data-wiz-target="settings-pin-section">
              <h3 className="font-semibold">{userProfile?.pinHash ? 'Change your PIN' : 'Set your Parent PIN'}</h3>
              <p className="text-sm text-muted-foreground">
                This 4-digit PIN is used to access parent-only sections of the app.
              </p>
              {hasPin && !usePassword && (
                <div className="space-y-2">
                  <Label htmlFor="currentPin">Current PIN</Label>
                  <Input
                    id="currentPin"
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={currentPin}
                    onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="****"
                  />
                  <button type="button" className="text-sm text-link underline" onClick={() => setUsePassword(true)} data-testid="settings-pin-use-password">
                    Forgot it? Use your password instead
                  </button>
                </div>
              )}
              {hasPin && usePassword && (
                <div className="space-y-2">
                  <Label htmlFor="pinPassword">Your account password</Label>
                  <Input id="pinPassword" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
                  <button type="button" className="text-sm text-link underline" onClick={() => setUsePassword(false)}>
                    Use your current PIN instead
                  </button>
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="pin">New PIN</Label>
                <Input
                  id="pin"
                  type="password"
                  maxLength={4}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="****"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirmPin">Confirm New PIN</Label>
                <Input
                  id="confirmPin"
                  type="password"
                  maxLength={4}
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="****"
                />
              </div>
              <Button onClick={handleSetPin} disabled={isSaving} data-wiz-target="settings-set-pin-button">
                {isSaving ? <LoaderCircle className="animate-spin mr-2" /> : null}
                {userProfile?.pinHash ? 'Change PIN' : 'Set PIN'}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
  );
}
