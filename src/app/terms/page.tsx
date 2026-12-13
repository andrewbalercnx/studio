import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalPage } from '@/components/legal/legal-page';
import { LEGAL } from '@/lib/legal';

export const metadata: Metadata = { title: 'Terms – StoryPic Kids' };

/**
 * Terms of Service (proposed text). Includes the personal picture styles
 * clause (`#uploaded-pictures`) that the upload statement links to; it was
 * drafted as `ps-terms-v0-draft` in docs/legal/personal-styles/DRAFT-TEXTS.md.
 */
export default function TermsPage() {
  return (
    <LegalPage title="Terms of Service" version={LEGAL.termsVersion} updated={LEGAL.updated} draft={LEGAL.draft}>
      <p>
        These terms are the agreement between you and {LEGAL.company} (&quot;StoryPic&quot;, &quot;we&quot;, &quot;us&quot;), a company
        registered in England and Wales (number {LEGAL.companyNumber}), at {LEGAL.address}. They cover the StoryPic Kids website and apps
        (the &quot;service&quot;). Please read them with our <Link href="/privacy">Privacy Notice</Link>, which explains how we use your
        family&apos;s information.
      </p>

      <h2>1. Who can use StoryPic</h2>
      <ol>
        <li>You must be 18 or over and live in the United Kingdom to open an account.</li>
        <li>
          Your account is for your household. Children use StoryPic only through your account, in the children&apos;s area you set up and
          protect with your parent PIN. You are responsible for how your children use it.
        </li>
        <li>Keep your password and PIN private. Tell us straight away if you think someone else has used your account.</li>
      </ol>

      <h2>2. What StoryPic does</h2>
      <p>
        StoryPic helps your child make stories and turns them into illustrated books, using artificial intelligence (AI) to write, draw
        and read aloud. You can read the books on screen, share a book by link if you choose to, and order printed copies.
      </p>
      <p>
        AI can get things wrong. A picture may not look exactly like your child, and a story may contain something odd or unsuitable. We
        use checks to keep stories child-friendly, but please read books before sharing or printing them, and tell us if something is
        wrong.
      </p>

      <h2>3. What you put into StoryPic</h2>
      <ol>
        <li>
          You may add your children&apos;s names, ages, likes and dislikes, photos of your family, recordings of your voice, and the words
          your child types or chooses. You confirm you are the parent or guardian of each child you add, and that you have the right to
          share every photo and recording you add. Only add photos of people who have agreed, or whose parent or guardian has agreed.
        </li>
        <li>
          You keep ownership of what you put in. You give us a licence to store, copy and process it, and to send it to the service
          providers named in our Privacy Notice, only to run the service for your family and to keep it safe. We do not use your photos,
          recordings, stories or uploads to train AI models.
        </li>
        <li>
          Do not use StoryPic to make anything unlawful, hateful, sexual, violent, or that bullies or identifies another child, or that
          copies someone else&apos;s characters, brands or artwork without permission.
        </li>
      </ol>

      <h2 id="uploaded-pictures">4. Pictures you upload to make your own style</h2>
      <p>You can upload up to five pictures to make a private picture style for your family&apos;s books.</p>
      <ol>
        <li>
          <strong>What you can upload.</strong> You may upload a picture only if (a) you made it yourself, (b) the person who owns it has
          given you permission to use it this way, (c) you have bought a licence that allows it, or (d) it is out of copyright. Do not
          upload pictures of characters, logos or brands that belong to someone else, or photographs of people other than your own family.
        </li>
        <li>
          <strong>What you let us do.</strong> You give StoryPic a non-exclusive, worldwide, royalty-free licence to store, copy, change the
          size and format of, and send your pictures to our service providers, only to make books for your family and keep our service
          safe. We do not show your pictures or your style to anyone outside your family, add them to our own styles, or use them to train
          any AI model. This licence ends when you delete the pictures, except for copies in books you have already made and in our backups
          for up to 30 days.
        </li>
        <li>
          <strong>Your promise to us.</strong> You confirm that each picture you upload meets point 1, and that using it as described in
          point 2 will not break anyone else&apos;s rights. If someone makes a claim against StoryPic because a picture you uploaded did not
          meet point 1, you agree to cover StoryPic&apos;s reasonable costs and losses from that claim.
        </li>
        <li>
          <strong>What we may do.</strong> We check uploaded pictures automatically, and a person may look at a picture our checks are
          unsure about. We may refuse a picture, pause a style or remove it if our checks flag it, if someone tells us it breaks their
          rights, or if we reasonably think it does. If we pause a style, books already made with it stay in your library, but you cannot
          make new books, redraw pages or order prints in that style while we look into it. We will tell you why.
        </li>
        <li>
          <strong>Books you make.</strong> Books made in your own style are for your family&apos;s personal use. You may not sell them or
          share them publicly.
        </li>
      </ol>
      <p>
        If you think something on StoryPic uses your work, please <Link href="/report-content">report it</Link>.
      </p>

      <h2>5. The books you make</h2>
      <ol>
        <li>
          The stories and pictures in your books are made for you to keep, read, share with family and friends, and print for personal
          use. You may not sell them or use them to advertise a business.
        </li>
        <li>
          Our own art styles, designs, software and branding belong to us or the people we licence them from. Using StoryPic does not give
          you any rights in them beyond these terms.
        </li>
        <li>If you share a book by link, anyone with the link can read it until you turn sharing off.</li>
      </ol>

      <h2>6. Plans, payments and printed books</h2>
      <ol>
        <li>
          Your plan sets how many stories and books you can make. We show what is left on your plan in the parent area. We will tell you
          the price of anything before you pay.
        </li>
        <li>
          Printed books are made to order by our printing partner and posted to the address you give. Payments are taken by Stripe; we do
          not see or store your card details.
        </li>
        <li>
          Because each printed book is personalised, you cannot cancel it once it has gone to the printer. You can cancel before then from
          your order page and we will refund you. If a printed book arrives damaged or with a printing fault, tell us within 30 days with a
          photo and we will reprint or refund it. This does not affect your legal rights.
        </li>
      </ol>

      <h2>7. Changes, suspension and closing your account</h2>
      <ol>
        <li>
          We may change the service or these terms. If a change matters to you, we will tell you before it takes effect, and you can close
          your account if you do not agree.
        </li>
        <li>We may suspend or close an account that breaks these terms or puts children or others at risk.</li>
        <li>
          You can close your account at any time by emailing {LEGAL.contactEmail}. We will delete your family&apos;s information as our
          Privacy Notice explains.
        </li>
      </ol>

      <h2>8. Our responsibility to you</h2>
      <ol>
        <li>
          We will provide the service with reasonable care and skill. If we do not, tell us and we will try to put it right; if we cannot,
          we may refund what you paid for the affected part.
        </li>
        <li>
          We are not responsible for losses we could not reasonably foresee, or for losses to a business. Nothing in these terms limits our
          responsibility for death or personal injury caused by our negligence, for fraud, or for anything else the law does not let us
          limit.
        </li>
      </ol>

      <h2>9. Contact and disputes</h2>
      <p>
        Questions or complaints: {LEGAL.contactEmail}. These terms are governed by the law of England and Wales. If you live in Scotland
        or Northern Ireland you can also bring a claim in your local courts.
      </p>
    </LegalPage>
  );
}
