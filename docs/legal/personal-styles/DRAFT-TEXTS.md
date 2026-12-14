# Personal styles – legal texts

> **Approved by Andrew on 2026-12-13** (the upload statement, the takedown page and the notice to a
> parent, versions `ps-attest-v1`, `ps-takedown-v1`, `ps-suspend-v1`). The Terms clause and the
> privacy addition now live on the Terms and Privacy pages and are reviewed there. Still open: the
> takedown email address. Written by the engineering team; not legal advice. The questions at the end
> were drafted for a solicitor and remain unanswered.
>
> Plan: [`docs/sprints/personal-styles/PLAN.md`](../../sprints/personal-styles/PLAN.md).

## What the feature does (for the reviewer)

A signed-in parent uploads up to five pictures in a look they like. Storypic:

1. stores the pictures in its own cloud storage (Google Firebase, UK/EU region to be confirmed);
2. checks each picture automatically for well-known characters, logos, photographs of real people
   and unsuitable content, and refuses or holds the ones it flags;
3. sends the pictures to Google's Gemini API (paid tier) to write a text description of the
   style and to draw a sample picture;
4. sends the pictures again, with that description, each time it draws a page of a book for that
   family;
5. shows the style only to that family's children; it is never shown to another family, added to
   Storypic's own styles, or used to train any model;
6. lets the family print books made in that style (printed by Mixam and posted to the family).

The parent states where each picture came from and ticks a statement before each upload. The
answer and the version of the statement are stored with the picture.

Every text below carries a version id. The app stores the id the parent saw, so a later change to
the wording does not change what an earlier parent agreed to.

---

## 1. Terms of Service clause

Now part of the Terms page, section 4 "Pictures you upload to make your own style"
(`src/app/terms/page.tsx`, `/terms#uploaded-pictures`, version `terms-v0-draft`). The page is the
only copy; review and change the text there.

## 2. Upload statement (shown with every picture)

Version id: `ps-attest-v1`

**Where is this picture from?** (one answer required)

- I made it myself
- Someone gave me permission to use it
- I bought a licence to use it
- It's old and out of copyright
- I found it online – *selecting this shows:* "We can't use pictures found online unless you
  know who made them and they've said yes. Pick another picture, or ask the person who made it."
  The upload button stays disabled.

Optional fields: "Link to where it came from", "Who made it", "Anything else we should know"
(stored as `source.sourceUrl`, `source.rightsHolder`, `source.notes`).

**Tick box** (required, unticked by default):

> ☐ I confirm this picture is mine to use like this. It doesn't show anyone else's characters,
> logos or brands, or photos of people outside my family. I've read the
> [rules for uploaded pictures](/terms#uploaded-pictures).

## 3. Takedown page ("Report content")

Version id: `ps-takedown-v1`. Public page, no sign-in needed.

**Report a picture or style that uses your work**

Storypic lets families upload their own pictures to make a private picture style for their
children's books. Families must only upload pictures they own or have permission to use. If you
think a family has uploaded your work, or something that uses your characters, logos or brand,
tell us and we will look into it.

Please tell us:

1. your name and how to contact you;
2. the work you own, with a link or a copy if you can;
3. why you think it has been used on Storypic (for example a book or picture you have seen);
4. a statement that you own the rights or are acting for the owner, and that the information you
   have given is accurate to the best of your knowledge.

**What happens next.** We stop the style from being used for new books or prints within
[2 working days] of receiving a complete report, while we look into it. We will tell you what we
decided within [10 working days].

Email: [content-reports@ – address to be set up]

## 4. Notice to the parent when a style is stopped

Version id: `ps-suspend-v1`. Sent by email and shown on the style's page.

**We've paused your picture style "[Style name]"**

[Reason – one of:]
- *Report:* Someone has told us that a picture in this style may belong to them.
- *Check:* Our checks think a picture in this style may show someone else's character, logo or
  brand.

While we look into it, you can't make new books, redraw pages or order prints in this style.
Books you've already made stay in your library.

If you think we've got it wrong, reply to this email and tell us where the pictures came from.
You can also delete the style at any time from Your styles.

## 5. Privacy notice addition

Now part of the Privacy page, section 4 "Pictures you upload to make your own style"
(`src/app/privacy/page.tsx`, `/privacy#uploaded-pictures`, version `privacy-v0-draft`). The page is
the only copy.

---

## Questions for the solicitor

1. **Generation as our own act.** Does sending a user's upload to a third-party model and drawing
   pages from it make Storypic a primary infringer or an authoriser (CDPA s16(2)) in a way the
   terms cannot shift? Is the indemnity in clause 3 enforceable against a consumer, and is it
   worth having?
2. **Hosting defence.** Does reg 19 of the E-Commerce Regulations 2002 protect the stored upload
   at all, given that we process it rather than only storing it?
3. **Takedown timings.** Are [2 working days] to suspend and [10] to decide reasonable "expeditious"
   action?
4. **Style versus copy.** A style is not protected in UK law, but a reference picture is. Does
   drawing *new* pictures in the style of an uploaded picture copy a substantial part of it?
   Does the answer change for characters and trade marks?
5. **Printing.** Does printing a single copy for the family through Mixam change the analysis?
6. **Online Safety Act 2023.** Personal styles are seen only by the uploading family. Does that
   keep this feature outside the user-to-user service duties, and would sharing styles between
   families (out of scope today) bring them in?
7. **Children's data.** Parents may upload their children's drawings. Anything under the ICO
   Age Appropriate Design Code beyond what the privacy section says?
8. **Evidence period.** How long should we keep the attestation record after the pictures are
   deleted?
9. **Consumer law.** Is clause 4 (stopping a style without notice) fair under the Consumer Rights
   Act 2015 Part 2?
