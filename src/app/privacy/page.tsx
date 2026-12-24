import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalPage } from '@/components/legal/legal-page';
import { LEGAL } from '@/lib/legal';

export const metadata: Metadata = { title: 'Privacy – StoryPic Kids' };

/**
 * Privacy Notice (proposed text). Includes the uploaded-pictures section
 * (`#uploaded-pictures`) drafted as `ps-privacy-v1` in
 * docs/legal/personal-styles/DRAFT-TEXTS.md. The service providers listed
 * here are the ones the code calls; keep the list in step when one is added.
 */
export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Notice" version={LEGAL.privacyVersion} updated={LEGAL.updated} draft={LEGAL.draft}>
      <p>
        StoryPic Kids is run by {LEGAL.company} ({LEGAL.address}), the controller of the personal information described here. We are
        registered with the Information Commissioner&apos;s Office ({LEGAL.icoNumber}). You can contact us about privacy at{' '}
        {LEGAL.privacyEmail}.
      </p>
      <p>
        StoryPic is used by children, so we try to collect as little as we need, keep children&apos;s information inside their
        family&apos;s account, and switch off anything optional until a parent turns it on.
      </p>

      <h2>1. What we collect</h2>
      <h3>About you (the parent)</h3>
      <ul>
        <li>Your name, email address and password (the password is held by Google Firebase; we never see it), and your parent PIN.</li>
        <li>Delivery addresses and order details for printed books. Card payments go to Stripe; we never see your card number.</li>
        <li>Recordings of your voice, if you choose to make a narration voice.</li>
        <li>Messages you send us, and reports you make through the service.</li>
      </ul>
      <h3>About your children</h3>
      <ul>
        <li>First name, date of birth (so stories and pictures suit their age), likes and dislikes, and any other details you add.</li>
        <li>Photos you upload, and the portraits, avatars and short animations we make from them.</li>
        <li>The words they type or choose while making a story, and the stories and books that come out.</li>
      </ul>
      <p>
        We remove addresses, postcodes, phone numbers, email addresses and school names from what a child types before it is stored or sent to an AI service.
      </p>
      <h3>When you use the service</h3>
      <ul>
        <li>
          Technical information needed to keep you signed in and the service secure, such as sign-in tokens and a cookie that remembers
          which child is using the children&apos;s area.
        </li>
        <li>
          Usage analytics, only if you allow them. We never send children&apos;s names, photos or story content to analytics, and analytics
          are never shown in the children&apos;s area.
        </li>
      </ul>

      <h2>2. Why we use it, and our legal basis</h2>
      <ul>
        <li>
          <strong>To provide the service you asked for</strong> (making stories, pictures, narration and books, and delivering printed
          books): necessary for our contract with you.
        </li>
        <li>
          <strong>To make a narration voice from your recordings</strong>: your consent, which you give when you record, and can withdraw
          by deleting the voice.
        </li>
        <li>
          <strong>To keep StoryPic safe</strong> (checking stories and uploads for unsuitable content or other people&apos;s characters,
          logos or brands, preventing misuse, and handling reports): our legitimate interest in running a safe service for children.
        </li>
        <li>
          <strong>Analytics</strong> to understand how families use StoryPic and improve it: your consent, which you can change at any
          time.
        </li>
        <li>
          <strong>Accounts, tax and legal claims</strong> (order records, and records of what you told us about uploaded pictures): our
          legal obligations and our legitimate interest in defending claims.
        </li>
      </ul>
      <p>
        We do not sell your information, show advertising, or use your family&apos;s photos, recordings, stories or uploads to train AI
        models.
      </p>

      <h2 id="processors">3. Who processes it for us</h2>
      <p>These companies process information on our behalf, under contract, only to provide their part of the service:</p>
      <ul>
        <li>
          <strong>Google</strong> (Firebase and Google Cloud): hosting, sign-in, database and file storage, in the EU; and the Gemini API,
          which writes stories, describes photos and draws pictures. We use Gemini&apos;s paid service, whose terms say Google does not use
          what we send to improve its products; Google keeps it for a limited time to detect misuse (
          <a href="https://ai.google.dev/gemini/terms" className="underline">
            Gemini API terms
          </a>
          ).
        </li>
        <li>
          <strong>fal.ai</strong>: turns a child&apos;s portrait into a short animated avatar.
        </li>
        <li>
          <strong>ElevenLabs</strong>: reads stories aloud, makes background music, and makes a narration voice from your recordings if you
          choose.
        </li>
        <li>
          <strong>Stripe</strong>: takes card payments.
        </li>
        <li>
          <strong>Mixam</strong>: prints and posts the books you order, using the book files and your delivery address.
        </li>
        <li>
          <strong>getAddress.io</strong>: looks up addresses from a postcode when you enter a delivery address.
        </li>
        <li>
          <strong>Microsoft</strong> (Microsoft 365): sends our emails to you.
        </li>
        <li>
          <strong>PostHog</strong> (EU hosting): analytics, only if you allow them.
        </li>
      </ul>
      <p>
        Some of these companies may process information outside the UK, including in the United States. Where they do, we rely on UK
        adequacy regulations or the UK International Data Transfer Addendum to protect it.
      </p>
      <p>
        If you share a book by link, anyone with the link can read it until you turn sharing off. We may also share information when the
        law requires it, or to protect a child from harm.
      </p>

      <h2 id="uploaded-pictures">4. Pictures you upload to make your own style</h2>
      <ul>
        <li>
          <strong>What we keep:</strong> the pictures, your answer about where each came from, the statement you ticked and when, and the
          results of our automatic checks.
        </li>
        <li>
          <strong>Why:</strong> to make your family&apos;s books in that style, to keep the service free of other people&apos;s characters and
          brands, and to show what you told us if someone says a picture is theirs.
        </li>
        <li>
          <strong>Who sees them:</strong> you, your children when they choose a style for a book, and StoryPic staff when a picture is held
          for review or reported.
        </li>
        <li>
          <strong>Who processes them:</strong> Google, as above (storage, and the Gemini API that checks the pictures, describes the style
          and draws in it). Mixam prints the books you order.
        </li>
        <li>
          <strong>How long:</strong> until you delete the style or your account. We keep the record of your answer and ticked statement,
          without the picture, for {LEGAL.uploadRecordYears} years after you delete the style, in case of a claim.
        </li>
      </ul>

      <h2>5. How long we keep it</h2>
      <ul>
        <li>
          Your account, children&apos;s profiles, photos, voices, stories, books and styles: until you delete them or close your account. When
          you close it, we keep everything for {LEGAL.closureGraceDays} days in case you change your mind, email you once to say when, and
          then delete it.
        </li>
        <li>Records of AI requests, kept to investigate problems: {LEGAL.aiLogRetentionDays} days.</li>
        <li>Order and payment records: six years, for tax, also after you close your account, with your children&apos;s details taken out.</li>
        <li>Deleted information stays in our recovery copies for up to 7 days, so that we can undo mistakes, and is then gone for good.</li>
      </ul>

      <h2>6. Your rights</h2>
      <p>
        You can ask to see, correct or delete the information we hold about you and your children, to have a copy of it, to object to how
        we use it, or to withdraw consent. You can delete children, photos, voices, styles and books yourself in the parent area, and close
        your account under Account. For
        anything else, email {LEGAL.privacyEmail}; we will reply within one month.
      </p>
      <p>
        If you are unhappy with how we handle your information, please tell us first. You can also complain to the Information
        Commissioner&apos;s Office at{' '}
        <a href="https://ico.org.uk/make-a-complaint/" className="underline">
          ico.org.uk
        </a>
        .
      </p>

      <h2>7. Security</h2>
      <p>
        Information is encrypted in transit and at rest. Children&apos;s photos and uploaded pictures are stored privately and are only
        shown to your account. The parent area is protected by your PIN, and our staff can see family information only when they need to,
        for example to answer a report or a question from you.
      </p>

      <h2>8. Changes</h2>
      <p>
        If we change this notice in a way that matters, we will tell you before it takes effect. See also our{' '}
        <Link href="/terms">Terms of Service</Link>.
      </p>
    </LegalPage>
  );
}
