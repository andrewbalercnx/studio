'use client';

import { useEffect, useRef, useState } from 'react';
import { useUser } from '@/firebase/auth/use-user';
import { useFirestore } from '@/firebase';
import { useAppContext } from '@/hooks/use-app-context';
import { doc, getDoc } from 'firebase/firestore';
import type { HelpWizard } from '@/lib/types';
import { track, ANALYTICS_EVENTS } from '@/lib/analytics';
import { api } from '@/lib/api';

/**
 * Auto-shows an in-context help-wizard tip the FIRST time a family reaches a surface (story
 * creation, art generation).
 *
 * The tip itself is a normal `helpWizards/{wizardId}` document rendered by <HelpWizard/>. This
 * component only decides WHEN to start it:
 *
 *  - never on top of another active wizard
 *  - never if the wizard doc is missing or not live (e.g. emulator/E2E runs)
 *  - never if the tip was already shown: `POST /api/user/tips/{tipId}` marks it seen and answers
 *    `show: true` only the first time, so a tip fires exactly once per account, across devices.
 */
export function OnboardingTipTrigger({ tipId, wizardId }: { tipId: 'storyCreation' | 'artGeneration'; wizardId: string }) {
  const { user, loading: userLoading } = useUser();
  const firestore = useFirestore();
  const { activeWizard, startWizard } = useAppContext();
  const [hasChecked, setHasChecked] = useState(false);
  // Read once on mount; deliberately not reactive to wizard close/open churn.
  const activeWizardAtMount = useRef(activeWizard);

  useEffect(() => {
    if (userLoading || !user || !firestore || hasChecked) return;
    setHasChecked(true); // one-shot per mount, regardless of outcome

    const maybeShowTip = async () => {
      try {
        if (activeWizardAtMount.current) return;
        const wizardDoc = await getDoc(doc(firestore, 'helpWizards', wizardId));
        if (!wizardDoc.exists()) return;
        const wizard = wizardDoc.data() as HelpWizard;
        if (wizard.status !== 'live' || !wizard.pages?.length) return;
        if (!(await api.claimTip(tipId)).show) return;
        startWizard(wizardId);
        track(ANALYTICS_EVENTS.onboardingTipShown, { tipId });
      } catch (error) {
        // Tips are progressive enhancement — never let them break the surface.
        console.debug('[OnboardingTipTrigger] Skipping tip:', error);
      }
    };

    maybeShowTip();
  }, [user, userLoading, firestore, hasChecked, tipId, wizardId, startWizard]);

  return null;
}
