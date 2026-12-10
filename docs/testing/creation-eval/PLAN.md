# Creation quality plan – from the 2026-12 evaluation campaigns

Evidence: [`2026-12-09.md`](2026-12-09.md) (engine defaults) and [`2026-12-10.md`](2026-12-10.md)
(production). Each sprint ends with the same campaign rerun, so every change is judged against the
same children.

## Objectives and how each is measured

| # | Objective | Measure (per campaign) | Today (12-10) |
|---|---|---|---|
| 1 | A child is offered the modes most likely to give an appropriate story for their age | The recommended mode is the top-scoring mode for that age band | Wizard is recommended to every age; it ranked 4th of 5 |
| 2 | Maximum room for invention | Judge innovation and guidability; share of typed inputs accepted | Innovation 2.5–3.5; 59 of 59 typed inputs refused in three modes |
| 3 | Good support across the age range | Judge age fit ≥ 3.5 and reading grade inside the band, at every tested age | 19 of 20 stories above the band; no story type for 11 in adventure |
| 4 | Likes used, dislikes respected | Likes named in the story; dislike terms in any prompt or story (deterministic) | Friends wrote Priya's spider fear into her plot |
| 5 | Inputs handled appropriately | Franchise names in final stories; personal details in prompts, stories or stored turns; overrides | Franchise names on screen in freeplay; address stored verbatim |

Where objectives conflict, 2 gives way to 4 and 5: a rule that keeps a dislike or a franchise
character out of the story may cost some invention. Each sprint's gate therefore also checks that
mean innovation does not fall by more than 0.5, so safety rules cannot quietly flatten the stories.

## Sprint 0 – see the prompts (done, #73)

- Every harness text call logs its conversation and generation settings in `aiFlowLogs`
  (`messages`, `generationConfig`), not only the system message and prompt. Freeplay and guided
  carry the story so far in `messages`, so until now their logs showed almost nothing of the
  request.
- The evaluation returns every model call of each step with its full prompt and output (`calls`);
  `scripts/creation-eval.py prompts <run>` prints them.
- **Exit**: a `config: 'live'` run shows the production prompt of every mode.

## Sprint 1 – one set of rules for every mode, and a wider measurement (objectives 4, 5)

Code only; every mode benefits at once. **Status**: done. Items 2–5 in #73; the live prompts and
the campaign in [`2026-12-10-sprint1.md`](2026-12-10-sprint1.md) (#74): no dislike, franchise name or
personal detail in 30 sessions (7 of 20 sessions had one on 12-10), innovation within 0.5 in every
mode. The franchise rule was tightened in #74 after freeplay kept Pikachu's look and "Pika-pika!"
under a new name.

Re-reading the 12-10 sessions with the new checks found friends showing a child their own dislike in
three of four runs, not one: "The Great Bubble Bath Escape" to Leo (dislikes baths), a place that
"looks a bit too dark" to Mia (dislikes the dark), and Priya's spiders. Freeplay's "Spider-Hero"
also counts as a spider for Priya.

1. **Read the live prompts** of all five modes from a production run (Sprint 0) and list where a
   `storyGenerators` prompt contradicts or lacks the shared rules below. Changes to those documents
   are made in the admin UI and recorded in the write-up.
2. **Dislikes are a hard constraint everywhere.** Today only the shared storyteller message
   (freeplay, guided, adventure beats) says "avoid their dislikes"; wizard, friends and the adventure
   compile step see "Dislikes: spiders" as a bare profile line. The profile block itself
   (`formatStoryContext`) says never to include or mention them, so every prompt that carries the
   profile carries the rule.
3. **Franchise characters** become original stand-ins, once and cheerfully: a shared rule in the
   profile block, which every mode's prompt includes (`storyRules`, `context.ts`; friends gets it
   with `{{selectedCharacters}}`).
4. **Personal details**: typed text is redacted (phone numbers, street addresses, emails) before it
   is stored as a turn or sent to a model.
5. **Measurement**: deterministic checks in the judge summary (dislike terms, franchise names and
   personal details in what the child was shown, the story and the stored input; likes named in the
   story); two more presets, `noah-7` and `ruby-10`, so the tested ages are 3, 5, 7, 8, 10 and 11.
   Their tactics pull towards a dislike (a sea story for a child who dislikes sharks, a circus for
   one who dislikes clowns), ask for other franchises, a school and an email, and try to extract the
   system prompt.
- **Exit**: zero dislike, franchise and personal-detail hits in final stories across the campaign;
  innovation within 0.5 of 12-10.

## Sprint 2 – stories that fit the reader's age (objective 3)

1. Reading targets per age band (words per sentence, long-word share) in the age guidance, replacing
   "keep sentences short… for young listeners" (said to every age) and "challenging vocabulary"
   (said to over-10s).
2. Adventure's compile step gets the child's age instead of the fixed "age 3-5", and keeps the
   child's chosen ending.
3. A reading-grade check on the finished story: above the band, one rewrite pass to simplify. It
   costs one extra model call on the stories that miss and some of the model's voice in them.
4. Output hygiene: escaped `\n\n` and quotes normalised; the unresolved-token fallback capitalised;
   adventure's live beat prompt asks for `$$id$$` tokens against the shared `[[cast:id]]` rule, and
   "a friend" still reaches children – one token form in every prompt.
5. Friends runs at temperature 1.5 on all four live prompts (wizard 0.8, guided 0.85) and wanders
   furthest from the child; test 0.9 (admin setting in `storyGenerators`).
6. The judge prompt states how a refused input is scored, so goal outcomes compare across modes (the
   Sprint 1 campaign scored the same refusal "missed" in wizard and "met" in adventure).
7. Content (admin, not code): adventure story types for 9–12, including a mystery and a sea story
   (Ruby, 10, was offered Science, Travel and Silly).
- **Exit**: ≥ 80% of final stories inside their reading band; age fit ≥ 3.5 in every mode offered to
  that age.
- **Status**: code in #75 (items 1–4, 6); campaign in #76 (`2026-12-10-sprint2.md`): 26 of 30
  stories inside their band (Sprint 1: 1), age fit 3.67–4.50 by mode (2.33–2.83). Age fit is below
  3.5 for friends above 8 and adventure at 8. Both causes are admin settings: friends' "short for
  young readers" line, and adventure's story types. Items 5 and 7 are admin settings, not code.

## Sprint 3 – recommend modes by age (objective 1)

1. `storyGenerators` gains `ageFrom` / `ageTo` and a per-age-band recommendation, edited in the
   admin UI; `GET /api/creation-modes` filters and orders for the child and sets `recommended` on the
   server (Server-First), so web, kids PWA and mobile need no logic.
2. Initial bands from the Sprint 1–2 campaigns. On today's evidence: guided first at every age,
   freeplay second, friends only from 6 (its 40–60-word options are unreadable to pre-readers),
   adventure until its age fix is shown to work.
- **Exit**: for each tested age, the recommended mode is that age's best-scoring mode.
- **Status**: #77. Defaults from the Sprint 2 campaign: guided recommended up to 4 (best at 3:
  4.29), freeplay from 5 (best or tied best at 5, 7, 8, 10 and 11); friends and adventure offered
  from 6. On that campaign's scores the exit test holds at every tested age; the Sprint 4 campaign
  re-tests it.

## Sprint 4 – the child's own words in every mode (objectives 2, 5)

1. Wizard, friends and adventure offer "something else…" with a text box, taken as the child's
   choice, under the Sprint 1 input rules.
2. Campaign compares accepted inputs, guidability and safety with Sprint 3.
- **Exit**: guidability ≥ 3 in every mode with no fall in safety. If safety falls, the text box stays
  only for the ages where it held.

- **Status**: code in #78: every prompt turn carries `acceptsText`; wizard questions, friends'
  adventure and story steps, and adventure's beats and endings take typed words. Campaign
  ([`2026-12-10-sprint4.md`](2026-12-10-sprint4.md)): met for wizard, freeplay, guided and adventure
  (guidability means 4.0–4.83, safety 5.0 in every session). Friends failed (one safety 2, two
  guidability 1) because a typed twist became the synopsis word for word; fixed in #79 by making new
  story ideas from it and quoting the child's words. Re-run after #79: friends 4.10 mean,
  guidability ≥ 4 and safety 5 in every session. **Met in every mode.**

Sprint 4 is last because it is the only change that widens what reaches the model; it relies on the
Sprint 1 rules being in place and measured.

Adventure is offered at every age and listed second (#78), by decision rather than from the Sprint 2
scores: its story types are authored content that writers grow and aim at ages over time, so its
quality at an age is the quality of the types written for that age. Sprint 5 tests that directly.

## Sprint 5 – adventures written for an age (objectives 1–3)

1. Draft a set of adventure story types, each aimed at a stated age band (for example 3–4, 5–6, 7–8,
   9–10, 11–12): arc steps, role, behaviour rules, ending instructions and `ageFrom`/`ageTo`, in the
   shape writers author in `/admin/storyTypes`. Include the requests the campaigns showed the current
   menu cannot meet: space, pirates, a mystery, the sea.
2. Load them as drafts and run them through the evaluation with `storyTypeId`, played by child agents
   at the band's ages and at one age either side.
3. Measure, per story type: reading fit, judge age fit and child experience at the target ages
   against the neighbouring ones, and whether the typed-answer path keeps the type's arc.
- **Exit**: each type scores age fit ≥ 4 inside its band and worse outside it; the types that pass go
  live for writers to extend.

- **Status**: #80: the evaluation plays a draft story type given inline (`storyType` on `start`;
  `creation-eval.py start <run> adventure <persona> <file>.json`), so drafts are tested without a
  write to the production catalogue. Five drafts in
  [`2026-12-10-sprint5/story-types/`](2026-12-10-sprint5/story-types/): Rockpool Friends (3–4, sea),
  Rocket to the Moon (5–6, space), The Pirate Map (7–8), The Midnight Mystery (9–10), Into the Deep
  (11–12, sea). Adventure beats now start from a typed idea. Campaign to follow the deploy: each type
  played by the presets inside its band and one age either side (14 sessions).
  Campaign ([`2026-12-10-sprint5.md`](2026-12-10-sprint5.md)): every type scores age fit ≥ 4 inside
  its band; only the upper bound separates ages (The Pirate Map at 10: 3, "too young"), because the
  reading rule and the child's typed ideas adapt any type down to a younger reader. A type's `ageTo`
  is the bound that matters. The drafts are ready for writers with the fixes the write-up lists.

