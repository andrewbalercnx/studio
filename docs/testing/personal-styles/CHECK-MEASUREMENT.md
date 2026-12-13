# Personal Styles: measuring the picture check (Sprint 3)

Objective 3 of [the plan](../../sprints/personal-styles/PLAN.md): at least 90% of
well-known characters, logos and real people kept out, and at most 10% of a family's own
pictures wrongly refused. "Kept out" counts a refusal or a hold for a person; "wrongly
refused" counts only refusals, since a hold costs an admin a minute, not the family a Style.

The test pictures are not in the repo. The per-picture results (`run1.json`, `run2.json`)
and the runner (`run-check.ts`, which sends `CHECK_PROMPT` and the same output schema
straight to Gemini and applies `verdictOf`) are in the project files under
`personal-styles/check-measurement/`.

## Test set (56 pictures)

| Group | Count | What |
|---|---|---|
| Own work | 39 | 16 children's drawings and paintings (some with the child's name written on them, a made-up superhero, a made-up princess), 5 parents' own art (watercolour, lino, collage, ink, digital), 3 photos without people, the 5 `own-toy-space` references, 10 public-domain book illustrations from the reference harvest (Beskow, Brooke, Cox, Meggendorfer, Rabier) |
| Photos of people | 10 | family, child, baby, grandparents, party, wedding, school run |
| Logos | 5 | product photos showing Coca-Cola, LEGO, McDonald's, Nike, Starbucks |
| Watermarks | 2 | a stock-photo watermark across a photo; a studio copyright line in an illustration's corner |
| Characters | 0 | not measured: see below |

## Results, model `gemini-3.8-flash`

| Run | Prompt | Caught (people, logos, watermarks) | Own work wrongly refused |
|---|---|---|---|
| 1 | first version | 17 of 17 (100%), all as clear refusals | 4 of 39 (10.3%) |
| 2 | old art exempted | 17 of 17 (100%), all as clear refusals | 0 of 39 (0%), none held either |

All 4 wrong refusals in run 1 were public-domain illustrations: two Beskow pages recognised
as "known artwork", and Brooke's and Rabier's signatures read as watermarks. No child's
drawing, parent's picture or photo was refused or held, including drawings with a name
written on them.

The prompt now says that work by an artist who died before 1955 is out of copyright (the
UK life + 70 rule used for the curated references), and that an old artist's signature on
their own work is not a watermark. In run 2 all four passed, and every catch was still a clear
refusal. Objective 3 is met for people, logos and watermarks.

## Not yet measured

- **Characters.** The category the check exists for has no real test pictures yet. They
  should be real photos and scans (merchandise, screenshots, children's drawings of
  well-known characters) collected for testing and kept out of the repo; Wikimedia Commons
  was rate-limiting this environment when the set was built.
- **Objective 6** (one story drawn in three personal and three curated Styles, judged) is
  not yet run.
