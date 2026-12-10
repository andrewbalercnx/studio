Live prompt probe 2026-12-10 (priya-8, 3 steps per mode, config live), after #73 deployed.
- Story rules present in every story-writing call (wizard.askQuestion, freeplay.respond, guided.respond, friends.scenario/synopsis/story, adventure.beat). Absent only from friends.characterProposal and *.characterProfile (no story text).
- Temperatures live: wizard 0.8; freeplay 0.9 (max 8000); guided 0.85 (max 4000); friends 1.5 on all four prompts; adventure.beat 0.7 (max 10000).
- Wizard live prompt: "helps a young child"; 2–4 "short" choices; no reading-level guidance by age.
- Friends live prompts: no age guidance beyond "The child is 8 years old"; storyGeneration "simple and age-appropriate", "Keep paragraphs short for young readers" at every age; scenario inspiration list includes "Become superheroes for a day".
- Guided live (=== GEMINI 4 MODE ===): "Child's inspirations" repeats Dislikes as a plain line; 8 phases.
- Adventure live beat prompt demands $$id$$ placeholders ("Never use pronouns, always use the full $$id$$") while the shared message demands [[cast:id]]: contradictory token instructions. StoryType role e.g. "expert science teacher".
