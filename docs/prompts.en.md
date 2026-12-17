# Model prompts

[中文版](prompts.md)

[directClient.ts](../extension/src/background/directClient.ts) defines the direct model system prompts. User content is sent as a separate JSON message.

- Explanations use a word and sentence to produce a concise Chinese explanation and an English example.
- Rewriting supplies the input text and specifies the requested styles in the system prompt. The extension validates the returned JSON mapping of style names to strings.

Browser translation does not use these prompts.
