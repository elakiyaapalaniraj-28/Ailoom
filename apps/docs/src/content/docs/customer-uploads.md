---
title: Customer uploads
description: Secure visitor attachments, malware scanning, OCR, storage, and retention
---

The widget accepts PDF, DOCX, HTML, Markdown, plain text, PNG, JPEG, WEBP, and GIF attachments.
The server checks file signatures, limits the file size, scans bytes with ClamAV, and stores blobs
separately from knowledge ingestion. Uploads require explicit visitor consent and are scoped to the
current workspace, bot, visitor, and conversation. File contents are untrusted input; they cannot
establish visitor identity or resource ownership.

## Model compatibility

Visitor attachments are opt-in for each bot. Before enabling **Allow visitors to attach files** in
the bot's Behavior settings, choose a vision-capable primary chat model and, if configured, a
vision-capable fallback and economy chat model. AiLoom checks every configured route against its
reviewed model-capability catalog. If any route is missing from that catalog or is not marked as
supporting image input, the setting stays unavailable and the API rejects an attempt to enable it.

A successful credential test or a model appearing in a provider's list does not establish image
support. This matters especially for OpenAI-compatible gateways: they pass the supplied model ID to
the endpoint, but AiLoom does not assume that an unknown or custom ID accepts images, even when the
gateway itself implements image inputs. Select a model that AiLoom's catalog lists as vision-capable.
Custom IDs need a reviewed catalog entry in AiLoom before they can satisfy this check; there is no
instance setting that can mark an unknown ID as vision-capable. See [Providers](/providers/) for
model setup and [OpenAI-compatible endpoints](/providers/openai-compatible/) for gateway details.

Text documents use bounded local parsers, and the API container runs local Tesseract OCR on images.
Extracted text is limited to 4,000 characters and returned to the visitor for review. The visitor
can edit or send that text as an ordinary message. OCR output is not stored in upload metadata or
audit events and does not directly populate a protected action field. The verified identity and
resource checks for any action still apply. This processing is separate from chat-model vision
support: local parsers and OCR do not change a model's catalog capability or make a text-only model
eligible for visitor attachments.

The widget and inbox provide scoped download links. Downloads are authorized against the visitor's
conversation or the staff member's workspace. Each upload receives a 30-day expiry timestamp, but
automatic cleanup by that timestamp is not scheduled in this release. If conversation retention is
enabled, attachments are removed when their conversation qualifies for deletion. Visitors can also
delete their own attachments, and workspace deletion purges their blobs and metadata. Do not treat
the expiry timestamp alone as guaranteed erasure.

## Storage backends

Set `STORAGE_PROVIDER` to `local`, `s3`, or `cloudinary`:

- `local` stores blobs under `STORAGE_DIR`. The Compose deployment mounts `/data/files` as a
  persistent volume.
- `s3` uses AWS SDK v3 with an optional custom endpoint, path-style addressing, session token,
  region, and bucket. It supports AWS S3 and S3-compatible APIs such as Cloudflare R2, MinIO, and
  compatible object storage services. Use provider-issued credentials with bucket access limited
  to AiLoom uploads.
- `cloudinary` stores authenticated raw assets and uses short-lived signed downloads. Set
  `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`.

Example Cloudflare R2 configuration:

```dotenv
STORAGE_PROVIDER=s3
S3_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com
S3_REGION=auto
S3_BUCKET=ailoom-private-files
S3_ACCESS_KEY_ID=<bucket-scoped-access-key>
S3_SECRET_ACCESS_KEY=<bucket-scoped-secret>
S3_FORCE_PATH_STYLE=false
```

For AWS S3, leave `S3_ENDPOINT` unset and choose the bucket's region. For MinIO or another
compatible service, set its HTTPS endpoint, bucket, credentials, and `S3_FORCE_PATH_STYLE` as
required by that service. Credentials stay in server configuration and are never sent to the
widget.

## Malware scanning and limits

Set `UPLOAD_SCANNER_HOST` and `UPLOAD_SCANNER_PORT` to a reachable ClamAV daemon. Customer uploads
fail closed if the scanner is unset, unreachable, or does not return a clean result. Configure the
daemon on a private network; do not expose its TCP port publicly. `UPLOAD_SCANNER_TIMEOUT_MS`
defaults to 30 seconds. `CUSTOMER_UPLOAD_MAX_MB` defaults to 10 and cannot exceed 20 MB.

The API image includes Tesseract. OCR runs without temporary files, has a ten-second timeout, and
has a bounded output size. If OCR cannot read an image, the image remains attached for the support
team and no extracted text is presented.

Uploads receive a 30-day expiry timestamp. Apply an appropriate retention process for attachments
that may contain personal, payment, or health information. Until automatic expiry cleanup is
available, operators must account for expired objects in their storage procedures. Visitors can
remove their own attachment from the widget; staff can download attachments from the inbox, and
conversation retention or workspace deletion removes associated files when configured or requested.
