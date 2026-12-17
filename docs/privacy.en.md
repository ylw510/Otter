# Privacy

English | [中文版](privacy.md)

## Local-first default

Local backend (`http://localhost:8000`) is the recommended default. Vocabulary, sentence context, and LLM requests stay under your control.

## Data flow

1. Extension -> backend: rewrite, explain, save and edit requests. Editing a missing record also sends its word, context and source to the current backend. Choose a trusted destination before switching servers.
2. Backend -> LLM provider: only when provider keys are configured on backend

## Local vs Hosted

- Local: data on your machine
- Hosted: data on operator infrastructure
- Optional `Extension-Key` is for local gated deployments only in OSS defaults

## OSS defaults

- No built-in analytics SDK
- No advertising trackers
- No LLM provider secrets in extension source
