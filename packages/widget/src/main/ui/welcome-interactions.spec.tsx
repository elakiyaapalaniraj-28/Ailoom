// SPDX-License-Identifier: MIT
import { render } from 'preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { WidgetInteractions } from '@app/shared';

import { WelcomeInteractions } from './welcome-interactions';

const INTERACTIONS: WidgetInteractions = {
  cards: [
    {
      id: 'shipping',
      title: 'Shipping help',
      description: 'Track an order or read delivery times.',
      imageUrl: null,
      imageAlt: '',
      linkUrl: 'https://shop.example/help/shipping',
      linkLabel: 'Open guide',
    },
    {
      id: 'returns',
      title: 'Returns',
      description: 'Read the returns policy.',
      imageUrl: null,
      imageAlt: '',
      linkUrl: 'https://shop.example/help/returns',
      linkLabel: 'View policy',
    },
  ],
  quickReplies: [{ id: 'order', label: 'Where is my order?', prompt: 'Help me find my order.' }],
  form: {
    title: 'Contact support',
    description: 'Tell us what happened.',
    submitLabel: 'Send to support',
    fields: [
      { id: 'email', label: 'Email', type: 'email', required: true },
      {
        id: 'reason',
        label: 'Reason',
        type: 'select',
        required: true,
        options: ['Delivery', 'Refund'],
      },
    ],
  },
};

let container: HTMLElement;

beforeEach(() => {
  container = document.createElement('div');
  document.body.replaceChildren(container);
});

afterEach(() => {
  render(null, container);
});

describe('WelcomeInteractions', () => {
  it.each([
    { width: 375, height: 812 },
    { width: 1440, height: 900 },
  ])(
    'keeps links, quick replies and form controls accessible at $width×$height',
    ({ width, height }) => {
      window.innerWidth = width;
      window.innerHeight = height;
      render(<WelcomeInteractions interactions={INTERACTIONS} onSend={vi.fn()} />, container);

      expect(container.querySelector('[aria-label="Helpful links carousel"]')).not.toBeNull();
      expect(container.querySelector('[aria-label="Next links"]')).not.toBeNull();
      expect(container.querySelector('a')?.getAttribute('rel')).toBe('noopener noreferrer');
      expect(
        container
          .querySelector('button[aria-label="Previous links"] svg')
          ?.getAttribute('aria-hidden'),
      ).toBe('true');
      expect(
        container.querySelector('input[type="email"]')?.getAttribute('required'),
      ).not.toBeNull();
      expect(container.querySelector('.ailoom-interaction-disclosure')?.textContent).toContain(
        'Don’t include passwords',
      );
    },
  );

  it('sends only the configured quick-reply prompt', () => {
    const onSend = vi.fn();
    render(<WelcomeInteractions interactions={INTERACTIONS} onSend={onSend} />, container);
    const quickReply = [...container.querySelectorAll('button')].find(
      (button) => button.textContent === 'Where is my order?',
    );

    quickReply?.click();
    expect(onSend).toHaveBeenCalledWith('Help me find my order.', 'quick_reply');
  });

  it('validates the form in the browser and sends bounded labeled answers', async () => {
    const onSend = vi.fn();
    render(<WelcomeInteractions interactions={INTERACTIONS} onSend={onSend} />, container);
    const email = container.querySelector<HTMLInputElement>('input[type="email"]');
    const reason = container.querySelector<HTMLSelectElement>('select');
    const form = container.querySelector('form');
    if (email === null || reason === null || form === null)
      throw new Error('Expected form controls');

    email.value = 'visitor@example.com';
    email.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    reason.value = 'Refund';
    reason.dispatchEvent(new Event('change', { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await new Promise((resolve) => setTimeout(resolve, 25));

    expect(onSend).toHaveBeenCalledWith(
      'Contact support\nEmail: visitor@example.com\nReason: Refund',
      'form',
    );
    expect(container.querySelector('[role="status"]')?.textContent).toContain(
      'added to the conversation',
    );
  });

  it('shows validation errors, focuses the first invalid field, clears on correction, and sends once on valid retry', async () => {
    const onSend = vi.fn();
    render(<WelcomeInteractions interactions={INTERACTIONS} onSend={onSend} />, container);
    const email = container.querySelector<HTMLInputElement>('input[type="email"]');
    const reason = container.querySelector<HTMLSelectElement>('select');
    const form = container.querySelector('form');
    if (email === null || reason === null || form === null)
      throw new Error('Expected form controls');

    // Submit with invalid email and missing required select.
    email.value = 'not-an-email';
    email.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 0));

    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(onSend).not.toHaveBeenCalled();
    expect(container.querySelector('#ailoom-interaction-error')?.textContent).toContain(
      'Please complete each required field with a valid answer.',
    );
    expect(email.getAttribute('aria-invalid')).toBe('true');
    expect(reason.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(email);

    // Fix email only: email clears invalid state, form error remains until reason is fixed.
    email.value = 'visitor@example.com';
    email.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(email.getAttribute('aria-invalid')).toBeNull();
    expect(reason.getAttribute('aria-invalid')).toBe('true');
    expect(container.querySelector('#ailoom-interaction-error')).not.toBeNull();

    // Fix reason: all errors clear.
    reason.value = 'Delivery';
    reason.dispatchEvent(new Event('change', { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(reason.getAttribute('aria-invalid')).toBeNull();
    expect(container.querySelector('#ailoom-interaction-error')).toBeNull();

    // Valid retry sends labeled answers exactly once.
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await new Promise((resolve) => setTimeout(resolve, 25));

    expect(onSend).toHaveBeenCalledTimes(1);
    expect(onSend).toHaveBeenCalledWith(
      'Contact support\nEmail: visitor@example.com\nReason: Delivery',
      'form',
    );
  });

  it('clears the length error as overlong answers are corrected', async () => {
    const onSend = vi.fn();
    const fieldIds = ['f1', 'f2', 'f3', 'f4', 'f5'];
    const longFormInteractions: WidgetInteractions = {
      cards: [],
      quickReplies: [],
      form: {
        title: 'Feedback',
        description: '',
        submitLabel: 'Send',
        fields: fieldIds.map((id, index) => ({
          id,
          label: `Field ${String(index + 1)}`,
          type: 'text',
          required: true,
        })),
      },
    };
    render(<WelcomeInteractions interactions={longFormInteractions} onSend={onSend} />, container);
    const inputs = [...container.querySelectorAll<HTMLInputElement>('input[type="text"]')];
    const form = container.querySelector('form');
    if (inputs.length !== fieldIds.length || form === null)
      throw new Error('Expected text inputs and form');

    for (const input of inputs) {
      input.value = 'a'.repeat(450);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    }

    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(onSend).not.toHaveBeenCalled();
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      'Please shorten your answers before sending.',
    );

    for (const input of inputs) {
      input.value = 'ok';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    expect(container.querySelector('[role="alert"]')).toBeNull();

    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await new Promise((resolve) => setTimeout(resolve, 25));

    expect(onSend).toHaveBeenCalledTimes(1);
    expect(onSend).toHaveBeenCalledWith(
      'Feedback\nField 1: ok\nField 2: ok\nField 3: ok\nField 4: ok\nField 5: ok',
      'form',
    );
  });
});
