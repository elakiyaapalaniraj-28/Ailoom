// SPDX-License-Identifier: MIT
import { render } from 'preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { CustomerUpload, WidgetConfig, WidgetMessage } from '@app/shared';

import { initialState, type WidgetState } from '../state';
import { STYLES } from '../styles.css';
import { EmailCapture } from './email-capture';
import { Feedback } from './feedback';
import { Header } from './header';
import { Panel } from './panel';

const CONFIG: WidgetConfig = {
  displayName: 'Acme Help',
  themeColor: '#0f766e',
  textColor: '#ffffff',
  avatarUrl: null,
  position: 'right',
  welcomeMessage: 'Hi!',
  privacyUrl: 'https://shop.com/privacy',
  handoffEnabled: true,
  allowAttachments: true,
  feedbackEnabled: true,
  csatEnabled: true,
  requireChallenge: false,
  interactions: { cards: [], quickReplies: [], form: null },
};

const MESSAGE: WidgetMessage = {
  id: 'm1',
  role: 'ai',
  content: 'Thirty days.',
  citations: null,
  status: 'complete',
  feedback: null,
  createdAt: '2026-01-01T00:00:00.000Z',
};

let container: HTMLElement;

beforeEach(() => {
  container = document.createElement('div');
  document.body.replaceChildren(container);
});

afterEach(() => {
  render(null, container);
});

function readyState(overrides: Partial<WidgetState> = {}): WidgetState {
  return {
    ...initialState(),
    phase: 'ready',
    open: true,
    config: CONFIG,
    ...overrides,
  };
}

function drawPanel(state: WidgetState, config = CONFIG, initialUploads: CustomerUpload[] = []) {
  const handlers = {
    onClose: vi.fn(),
    onSend: vi.fn(),
    onRate: vi.fn(),
    onHandoff: vi.fn(),
    onHandoffSubmit: vi.fn(),
    onConversationRate: vi.fn(),
    onRatingDismiss: vi.fn(),
    onRetry: vi.fn(),
    onUpload: vi.fn<() => Promise<CustomerUpload & { previewText: string | null }>>(() =>
      Promise.resolve({
        id: '0193a111-2222-7333-8444-555555555566',
        filename: 'receipt.txt',
        mimeType: 'text/plain',
        sizeBytes: 7,
        createdAt: '2026-01-01T00:00:00.000Z',
        downloadUrl: '/api/widget/upload',
        uploadedBy: 'visitor',
        previewText: null,
      }),
    ),
    onListUploads: vi.fn(() => Promise.resolve(initialUploads)),
    uploadsVersion: 0,
    onDeleteUpload: vi.fn(() => Promise.resolve()),
    onDownloadUpload: vi.fn(() => Promise.resolve(new Blob(['file']))),
  };
  render(<Panel state={state} config={config} {...handlers} />, container);
  return handlers;
}

async function settle(): Promise<void> {
  // Preact flushes effects on the next frame; give happy-dom's rAF a moment.
  await new Promise((resolve) => {
    setTimeout(resolve, 25);
  });
}

describe('Panel', () => {
  it('is a labelled dialog that focuses the composer and applies the theme', async () => {
    drawPanel(readyState());
    await settle();

    const panel = container.querySelector('[role="dialog"]');
    expect(panel?.getAttribute('aria-label')).toBe('Acme Help');
    expect(panel?.getAttribute('style')).toContain('--ailoom-theme: #0f766e');
    expect(panel?.getAttribute('style')).toContain('--ailoom-text: #ffffff');
    expect(document.activeElement?.tagName).toBe('TEXTAREA');
    expect(container.querySelector('a[href="https://shop.com/privacy"]')).not.toBeNull();
    expect(container.textContent).toContain('Talk to a human');
  });

  it('traps Tab inside the panel and closes on Escape', async () => {
    const handlers = drawPanel(readyState());
    await settle();

    const panel = container.querySelector('[role="dialog"]');
    const last = container.querySelector<HTMLInputElement>('input[type="file"]');
    const first = container.querySelector<HTMLElement>('.ailoom-header button');
    last?.focus();
    panel?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    expect(document.activeElement).toBe(first);

    panel?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(handlers.onClose).toHaveBeenCalledTimes(1);
  });

  it('shows the typing indicator before the first delta and announces messages politely', () => {
    drawPanel(readyState({ phase: 'streaming' }));

    expect(container.querySelector('[role="status"]')?.textContent).toContain('typing');
    expect(container.querySelector('[aria-live="polite"]')).not.toBeNull();
  });

  it('shows when a human agent is typing', () => {
    drawPanel(readyState({ agentTypingUntil: Date.now() + 30_000 }));

    expect(container.querySelector('[role="status"]')?.textContent).toContain('agent is typing');
  });

  it('gives thumbs aria-pressed state', () => {
    render(<Feedback message={{ ...MESSAGE, feedback: 1 }} onRate={vi.fn()} />, container);

    const buttons = [...container.querySelectorAll('button')];
    expect(buttons[0]?.getAttribute('aria-pressed')).toBe('true');
    expect(buttons[1]?.getAttribute('aria-pressed')).toBe('false');
  });

  it('keeps the reduced-motion and mobile full-screen rules in the stylesheet', () => {
    expect(STYLES).toContain('@media (prefers-reduced-motion: reduce)');
    expect(STYLES).toContain('transition: none');
    expect(STYLES).toContain('100dvh');
    expect(STYLES).toContain('@media (max-width: 480px)');
  });

  it('hides the composer in the unavailable phase', () => {
    drawPanel(readyState({ phase: 'unavailable' }));

    expect(container.textContent).toContain('Chat is unavailable right now.');
    expect(container.querySelector('textarea')).toBeNull();
  });

  it('hides visitor upload controls when the bot has disabled attachments', () => {
    drawPanel(readyState(), { ...CONFIG, allowAttachments: false });
    expect(container.querySelector('input[type="file"]')).toBeNull();
    expect(container.querySelector('.ailoom-upload-consent')).toBeNull();
  });

  it('shows agent attachments to visitors with download access and without visitor-delete controls', async () => {
    drawPanel(readyState({ conversationId: 'conversation-1' }), CONFIG, [
      {
        id: '0193a111-2222-7333-8444-555555555577',
        filename: 'setup-guide.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 1024,
        createdAt: '2026-01-01T00:00:00.000Z',
        downloadUrl: '/api/widget/upload',
        uploadedBy: 'agent',
      },
    ]);
    await settle();

    expect(container.textContent).toContain('setup-guide.pdf');
    expect(
      [...container.querySelectorAll('button')].some((button) => button.textContent === 'Download'),
    ).toBe(true);
    expect(
      [...container.querySelectorAll('button')].some((button) =>
        button.getAttribute('aria-label')?.includes('Remove attachment: setup-guide.pdf'),
      ),
    ).toBe(false);
  });

  it('shows a failed attachment download and clears it when a retry succeeds', async () => {
    const createObjectURL = vi.fn(() => 'blob:attachment');
    const revokeObjectURL = vi.fn();
    const originalCreate: unknown = Reflect.get(URL, 'createObjectURL');
    const originalRevoke: unknown = Reflect.get(URL, 'revokeObjectURL');
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    const anchorClick = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    try {
      const handlers = drawPanel(readyState({ conversationId: 'conversation-1' }), CONFIG, [
        {
          id: '0193a111-2222-7333-8444-555555555578',
          filename: 'setup-guide.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 1024,
          createdAt: '2026-01-01T00:00:00.000Z',
          downloadUrl: '/api/widget/upload',
          uploadedBy: 'agent',
        },
      ]);
      handlers.onDownloadUpload
        .mockRejectedValueOnce(new Error('network'))
        .mockResolvedValueOnce(new Blob(['file']));
      await settle();
      const download = () =>
        [...container.querySelectorAll('button')].find(
          (button) => button.textContent === 'Download',
        );

      download()?.click();
      await settle();
      expect(container.querySelector('[role="alert"]')?.textContent).toBe(
        'The attachment could not be downloaded. Try again.',
      );
      expect(container.textContent).toContain('setup-guide.pdf');
      expect(download()).toBeDefined();
      expect(createObjectURL).not.toHaveBeenCalled();

      download()?.click();
      await settle();
      expect(handlers.onDownloadUpload).toHaveBeenCalledTimes(2);
      expect(handlers.onDownloadUpload).toHaveBeenLastCalledWith(
        'conversation-1',
        '0193a111-2222-7333-8444-555555555578',
      );
      expect(container.querySelector('[role="alert"]')).toBeNull();
      expect(createObjectURL).toHaveBeenCalledOnce();
      expect(anchorClick).toHaveBeenCalledOnce();
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:attachment');
    } finally {
      anchorClick.mockRestore();
      Reflect.set(URL, 'createObjectURL', originalCreate);
      Reflect.set(URL, 'revokeObjectURL', originalRevoke);
    }
  });

  it('requires upload consent and lets the visitor review OCR text before sending it', async () => {
    const handlers = drawPanel(readyState({ conversationId: 'conversation-1' }));
    handlers.onUpload.mockResolvedValue({
      id: '0193a111-2222-7333-8444-555555555566',
      filename: 'receipt.png',
      mimeType: 'image/png',
      sizeBytes: 10,
      createdAt: '2026-01-01T00:00:00.000Z',
      downloadUrl: '/api/widget/upload',
      uploadedBy: 'visitor',
      previewText: 'Invoice number: 42',
    });

    const consent = container.querySelector<HTMLInputElement>('.ailoom-upload-consent input');
    const fileInput = container.querySelector<HTMLInputElement>('input[type="file"]');
    if (consent === null || fileInput === null)
      throw new Error('upload controls were not rendered');
    const attach = [...container.querySelectorAll('button')].find(
      (button) => button.textContent === 'Attach a file',
    );
    if (attach === undefined) throw new Error('upload button was not rendered');
    expect(attach.disabled).toBe(true);

    consent.checked = true;
    consent.dispatchEvent(new Event('change', { bubbles: true }));
    const file = new File(['image'], 'receipt.png', { type: 'image/png' });
    Object.defineProperty(fileInput, 'files', { configurable: true, value: [file] });
    fileInput.dispatchEvent(new Event('change', { bubbles: true }));
    await settle();
    expect(attach.disabled).toBe(false);
    attach.click();
    await settle();

    expect(handlers.onUpload).toHaveBeenCalledWith(file, true);
    const preview = container.querySelector<HTMLTextAreaElement>('.ailoom-upload-preview textarea');
    expect(preview?.value).toBe('Invoice number: 42');
    const sendPreview = [...container.querySelectorAll('button')].find(
      (button) => button.textContent === 'Send reviewed text',
    );
    sendPreview?.click();
    expect(handlers.onSend).toHaveBeenCalledWith(
      'I reviewed this text from my attachment and confirm it is accurate:\n\nInvoice number: 42',
    );
  });

  it('shows a rating prompt only for a closed conversation with CSAT enabled', () => {
    drawPanel(readyState({ status: 'closed' }));
    expect(container.textContent).toContain('How was your support experience?');
    expect(container.querySelectorAll('[data-rating]')).toHaveLength(5);

    render(
      <Panel
        state={readyState({ status: 'closed' })}
        config={{ ...CONFIG, csatEnabled: false }}
        onClose={vi.fn()}
        onSend={vi.fn()}
        onRate={vi.fn()}
        onHandoff={vi.fn()}
        onHandoffSubmit={vi.fn()}
        onConversationRate={vi.fn()}
        onRatingDismiss={vi.fn()}
        onRetry={vi.fn()}
        onUpload={vi.fn(() =>
          Promise.resolve({
            id: '0193a111-2222-7333-8444-555555555566',
            filename: 'receipt.txt',
            mimeType: 'text/plain',
            sizeBytes: 7,
            createdAt: '2026-01-01T00:00:00.000Z',
            downloadUrl: '/api/widget/upload',
            uploadedBy: 'visitor' as const,
            previewText: null,
          }),
        )}
        onListUploads={vi.fn(() => Promise.resolve([]))}
        uploadsVersion={0}
        onDeleteUpload={vi.fn(() => Promise.resolve())}
        onDownloadUpload={vi.fn(() => Promise.resolve(new Blob(['file'])))}
      />,
      container,
    );
    expect(container.querySelector('.ailoom-rating')).toBeNull();
  });
});

describe('EmailCapture', () => {
  function fill(value: string): void {
    const input = container.querySelector('input');
    if (input === null) throw new Error('no email input');
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function submit(): void {
    const form = container.querySelector('form');
    form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  }

  it('treats the email as optional and validates its format', async () => {
    const onSubmit = vi.fn();
    render(<EmailCapture onSubmit={onSubmit} />, container);

    fill('not-an-email');
    await settle();
    submit();
    await settle();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('valid email');

    fill('visitor@example.com');
    await settle();
    submit();
    expect(onSubmit).toHaveBeenCalledWith('visitor@example.com');

    const skip = [...container.querySelectorAll('button')].find(
      (button) => button.textContent === 'Skip',
    );
    skip?.click();
    expect(onSubmit).toHaveBeenLastCalledWith();
  });
});

describe('Header avatar', () => {
  function drawHeader(avatarUrl: string | null) {
    render(
      <Header config={{ ...CONFIG, avatarUrl }} onClose={vi.fn()} onHandoff={vi.fn()} />,
      container,
    );
    return container.querySelector<HTMLElement>('.ailoom-avatar');
  }

  it('shows the initial when there is no avatar URL', () => {
    const avatar = drawHeader(null);
    expect(avatar?.querySelector('img')).toBeNull();
    expect(avatar?.textContent).toBe('A');
  });

  it('falls back to the initial when the image fails, without retrying it', async () => {
    const avatar = drawHeader('https://cdn.example/missing.png');
    const img = avatar?.querySelector('img');
    expect(img?.getAttribute('src')).toBe('https://cdn.example/missing.png');
    img?.dispatchEvent(new Event('error'));
    await settle();
    expect(avatar?.querySelector('img')).toBeNull();
    expect(avatar?.textContent).toBe('A');

    // Re-rendering with the same URL keeps the fallback.
    drawHeader('https://cdn.example/missing.png');
    await settle();
    expect(container.querySelector('.ailoom-avatar img')).toBeNull();
  });

  it('tries a new URL after a failure, and shows the initial again for null', async () => {
    drawHeader('https://cdn.example/missing.png');
    container.querySelector('.ailoom-avatar img')?.dispatchEvent(new Event('error'));
    await settle();

    drawHeader('https://cdn.example/new.png');
    await settle();
    expect(container.querySelector('.ailoom-avatar img')?.getAttribute('src')).toBe(
      'https://cdn.example/new.png',
    );

    drawHeader(null);
    await settle();
    expect(container.querySelector('.ailoom-avatar img')).toBeNull();
    expect(container.querySelector('.ailoom-avatar')?.textContent).toBe('A');
  });

  it('tries a previously failed URL again after the configured URL changes', async () => {
    const failed = 'https://cdn.example/temporarily-down.png';
    for (const between of ['https://cdn.example/other.png', null]) {
      drawHeader(failed);
      await settle();
      container.querySelector('.ailoom-avatar img')?.dispatchEvent(new Event('error'));
      await settle();
      expect(container.querySelector('.ailoom-avatar img')).toBeNull();

      drawHeader(between);
      await settle();
      drawHeader(failed);
      await settle();
      expect(container.querySelector('.ailoom-avatar img')?.getAttribute('src')).toBe(failed);

      render(null, container);
    }
  });

  it('keeps the avatar decorative and the name and actions available', async () => {
    const avatar = drawHeader('https://cdn.example/missing.png');
    avatar?.querySelector('img')?.dispatchEvent(new Event('error'));
    await settle();
    expect(avatar?.getAttribute('aria-hidden')).toBe('true');
    expect(container.querySelector('h2')?.textContent).toBe('Acme Help');
    expect(container.querySelector('.ailoom-close')?.getAttribute('aria-label')).toBeTruthy();
    expect(container.querySelector('.ailoom-human')).not.toBeNull();
  });
});
