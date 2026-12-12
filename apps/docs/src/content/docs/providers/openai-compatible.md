---
title: OpenAI-compatible endpoints
description: Connect Azure OpenAI, vLLM, LiteLLM, OpenRouter, or another compatible gateway
---

Use this provider for any service that implements the OpenAI chat-completions API, such as
vLLM, LiteLLM, OpenRouter, or an internal gateway.

Add a credential with provider **OpenAI-compatible**, a base URL (for example
`https://openrouter.ai/api/v1`), and an API key if the endpoint requires one.

Base URLs must be absolute HTTP(S) URLs without a query string or fragment. Private
addresses are blocked by default; see [Provider URL policy](/security/#provider-url-policy)
before pointing at an internal service.

Model names are passed through to the endpoint, so use the exact ID that gateway expects.
AiLoom uses its reviewed model catalog for capability checks: an unknown custom ID is not assumed
to accept images, even if the gateway supports image inputs. If you want to enable visitor
attachments, choose a model ID marked as vision-capable in AiLoom's catalog for every configured
chat route. See [Customer uploads: model compatibility](/customer-uploads/#model-compatibility).

## Azure OpenAI v1

Azure OpenAI's v1 API can use this provider. In the AiLoom credential settings, select
**OpenAI-compatible**, enter your Azure resource URL ending in `/openai/v1/`, and add the
resource API key. For example:

```text
Base URL: https://<resource-name>.openai.azure.com/openai/v1/
API key:  <your Azure resource API key>
Model ID: <your Azure deployment name>
```

Use the deployment name configured in your Azure resource as the model ID. Azure deployment
names can differ from public model IDs. The compatible-provider setup sends that ID as the
`model` in a standard OpenAI chat-completions request. The endpoint and key shown here are
placeholders, not credentials.

This example covers the Azure OpenAI v1 endpoint only. It does not cover the older
deployment-specific routes such as
`/openai/deployments/<deployment-name>/chat/completions?api-version=...`. Model capabilities
also vary by deployment, so do not assume every model supports every API feature.

The provider's request-shape test uses a fake transport to check the endpoint, credential, and
deployment ID without contacting Azure or requiring an Azure key. See Microsoft's
[Azure OpenAI v1 endpoint documentation](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/endpoints?tabs=python).
