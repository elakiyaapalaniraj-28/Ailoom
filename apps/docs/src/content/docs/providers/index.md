---
title: Providers
description: AI provider configuration and setup
---

AiLoom supports multiple AI providers through the Vercel AI SDK. Provider traffic goes
through a single internal `Llm` service, so bots can switch providers without changing the
rest of the stack.

| Provider          | Chat | Embeddings | Guide                                                 |
| ----------------- | ---- | ---------- | ----------------------------------------------------- |
| OpenAI            | ✓    | ✓          | [OpenAI](/providers/openai/)                          |
| Anthropic         | ✓    |            | [Anthropic](/providers/anthropic/)                    |
| Google Gemini     | ✓    | ✓          | [Gemini](/providers/gemini/)                          |
| Groq              | ✓    |            | [Groq](/providers/groq/)                              |
| Mistral           | ✓    | ✓          | [Mistral](/providers/mistral/)                        |
| Ollama            | ✓    | ✓          | [Ollama](/providers/ollama/)                          |
| OpenAI-compatible | ✓    | ✓          | [Compatible endpoints](/providers/openai-compatible/) |
| Built-in local    |      | ✓          | [Local embeddings](/providers/local/)                 |

## Credentials

Credentials live per workspace and can be shared by bots. API keys are encrypted at rest
with `ENCRYPTION_KEYS` and never shown again after saving. The admin can test a credential
before a bot uses it; failed tests return a normalized error code without the raw provider
body.

Each bot has a separate chat credential/model and embedding credential/model. That lets you
run Claude for chat with local embeddings, or OpenAI chat with a self-hosted embedder.

## Fallback chat model

In **Bots → Models**, an admin can choose one fallback chat credential and model. AiLoom tries
it once only when the primary provider fails before sending the first answer text. Eligible
failures are rate limits, exhausted quota, timeouts, connection failures, provider errors,
unavailable local models, authentication failures, and missing models. It does not retry policy
blocks, visitor cancellations, or failures after text has started streaming.

The fallback receives the same prompt, temperature, and output limit. Traces name the model that
answered and preserve the primary model and failure code. Usage and cost are attributed to the
answering model. A credential cannot be deleted while a live bot uses it as either its primary or
fallback chat credential.

AiLoom uses reviewed catalog metadata for model capabilities such as image input. A successful
connection test does not prove that a model accepts images. For visitor attachments, the bot's
primary model and any configured fallback or economy model must all be cataloged as vision-capable.
See [Customer uploads: model compatibility](/customer-uploads/#model-compatibility) for the check
and what to change when the attachment setting is unavailable.
