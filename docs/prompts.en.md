# Model prompts

[中文版](prompts.md)

[directClient.ts](../extension/src/background/directClient.ts) defines the direct model system prompts. User content is sent as a separate JSON message.

- Explanations use a selection and sentence to request a JSON object with `pos`, `meaning` and `context`. The extension combines these into searchable, editable text. It also accepts plain text.
- In-depth analysis uses the same input for one selected topic at a time and returns plain text. Each topic and the summary have separate cache entries.
- Rewriting supplies the input text and specifies the requested styles in the system prompt. The extension validates the returned JSON mapping of style names to strings.
- Bilingual reading sends one paragraph in `text` and requests a plain Simplified Chinese translation preserving names, numbers and terminology.
- Sentence feedback sends a target `text` and learner-written `sentence`. The prompt allows inflections and separable phrases and asks the tutor to flag a missing target. The response must contain six nonempty strings named `grammar`, `usage`, `improved`, `reason`, `example` and `translation`. Malformed replies leave the input available for retry.
- [Comprehension](../extension/src/reader/lessons.ts) takes one excerpt of up to 5,000 characters. The client validates three English questions, each with four distinct choices, a zero-based answer and a Chinese rationale. Grading runs locally.
- Stories use 1–10 terms and an A1–C2 target level. The prompt requests 100–160 words of plain English. Difficulty and term coverage depend on the model response.

Browser translation does not use these prompts.
