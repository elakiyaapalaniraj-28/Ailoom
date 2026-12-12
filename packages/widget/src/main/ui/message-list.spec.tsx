// SPDX-License-Identifier: MIT
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { WidgetInteractions, WidgetMessage } from '@app/shared';

import type { UiMessage } from '../state';
import { MessageList } from './message-list';

const INTERACTIONS: WidgetInteractions = { cards: [], quickReplies: [], form: null };
const MESSAGE: WidgetMessage = {
  id: 'm1',
  role: 'ai',
  content: 'First answer',
  citations: null,
  status: 'complete',
  feedback: null,
  createdAt: '2026-01-01T00:00:00.000Z',
};

const clientHeightDescriptor = Object.getOwnPropertyDescriptor(
  HTMLElement.prototype,
  'clientHeight',
);
const scrollHeightDescriptor = Object.getOwnPropertyDescriptor(
  HTMLElement.prototype,
  'scrollHeight',
);
const scrollTopDescriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollTop');
const nativeScrollTopDescriptor =
  scrollTopDescriptor ?? Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop');

let container: HTMLDivElement;
let dimensions = { clientHeight: 100, scrollHeight: 400 };
let scrollTops = new WeakMap<HTMLElement, number>();

function restoreDescriptor(
  property: 'clientHeight' | 'scrollHeight' | 'scrollTop',
  descriptor?: PropertyDescriptor,
) {
  if (descriptor === undefined) {
    Reflect.deleteProperty(HTMLElement.prototype, property);
  } else {
    Object.defineProperty(HTMLElement.prototype, property, descriptor);
  }
}

async function draw(messages: UiMessage[]): Promise<HTMLDivElement> {
  await act(() => {
    render(
      <MessageList
        messages={messages}
        emptyMessage="Welcome"
        interactions={INTERACTIONS}
        feedbackEnabled={false}
        onRate={() => undefined}
        onRetry={() => undefined}
        onInteractionSend={() => undefined}
      />,
      container,
    );
  });
  const list = container.querySelector<HTMLDivElement>('.ailoom-list');
  if (list === null) throw new Error('message list is missing');
  return list;
}

async function fireScroll(list: HTMLDivElement): Promise<void> {
  await act(() => {
    list.dispatchEvent(new Event('scroll'));
  });
}

beforeEach(() => {
  dimensions = { clientHeight: 100, scrollHeight: 400 };
  container = document.createElement('div');
  document.body.replaceChildren(container);
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
    configurable: true,
    get(this: HTMLElement) {
      return this.classList.contains('ailoom-list') ? dimensions.clientHeight : 0;
    },
  });
  Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
    configurable: true,
    get(this: HTMLElement) {
      return this.classList.contains('ailoom-list') ? dimensions.scrollHeight : 0;
    },
  });
  scrollTops = new WeakMap();
  Object.defineProperty(HTMLElement.prototype, 'scrollTop', {
    configurable: true,
    get(this: HTMLElement) {
      if (!this.classList.contains('ailoom-list')) {
        return Number(nativeScrollTopDescriptor?.get?.call(this) ?? 0);
      }
      return scrollTops.get(this) ?? 0;
    },
    set(this: HTMLElement, value: number) {
      if (!this.classList.contains('ailoom-list')) {
        nativeScrollTopDescriptor?.set?.call(this, value);
        return;
      }
      const maxScrollTop = Math.max(0, this.scrollHeight - this.clientHeight);
      scrollTops.set(this, Math.max(0, Math.min(value, maxScrollTop)));
    },
  });
});

afterEach(async () => {
  await act(() => {
    render(null, container);
  });
  restoreDescriptor('clientHeight', clientHeightDescriptor);
  restoreDescriptor('scrollHeight', scrollHeightDescriptor);
  restoreDescriptor('scrollTop', scrollTopDescriptor);
  document.body.replaceChildren();
});

function expectAtBottom(list: HTMLDivElement): void {
  expect(list.scrollTop + list.clientHeight).toBe(list.scrollHeight);
}

describe('MessageList scrolling', () => {
  it('follows new messages and streaming updates until the visitor scrolls away', async () => {
    const first = { ...MESSAGE };
    const list = await draw([first]);
    expectAtBottom(list);

    dimensions.scrollHeight = 520;
    await draw([{ ...first, content: 'First answer with another token' }]);
    expectAtBottom(list);

    dimensions.scrollHeight = 600;
    await draw([
      { ...first, content: 'First answer complete' },
      { ...MESSAGE, id: 'm2', role: 'agent', content: 'A follow-up' },
    ]);
    expectAtBottom(list);

    list.scrollTop = 300;
    await fireScroll(list);
    const readingPosition = list.scrollTop;
    dimensions.scrollHeight = 720;
    await draw([
      { ...first, content: 'First answer complete' },
      { ...MESSAGE, id: 'm2', role: 'agent', content: 'A follow-up' },
      { ...MESSAGE, id: 'm3', content: 'A new answer' },
    ]);
    expect(list.scrollTop).toBe(readingPosition);
  });

  it('follows at exactly 64px from the bottom and stops beyond the threshold', async () => {
    const list = await draw([{ ...MESSAGE }]);
    dimensions.scrollHeight = 500;
    list.scrollTop = 500 - dimensions.clientHeight - 64;
    await fireScroll(list);

    dimensions.scrollHeight = 640;
    await draw([{ ...MESSAGE, content: 'Updated answer' }]);
    expectAtBottom(list);

    list.scrollTop = 640 - dimensions.clientHeight - 65;
    await fireScroll(list);
    const readingPosition = list.scrollTop;
    dimensions.scrollHeight = 760;
    await draw([
      { ...MESSAGE, content: 'Updated answer' },
      { ...MESSAGE, id: 'm2', content: 'Another answer' },
    ]);
    expect(list.scrollTop).toBe(readingPosition);

    list.scrollTop = 760 - dimensions.clientHeight - 64;
    await fireScroll(list);
    dimensions.scrollHeight = 850;
    await draw([
      { ...MESSAGE, content: 'Updated answer' },
      { ...MESSAGE, id: 'm2', content: 'Another answer' },
      { ...MESSAGE, id: 'm3', content: 'Visitor returned to the bottom' },
    ]);
    expectAtBottom(list);
  });

  it('resets the scroll position when the message list becomes empty', async () => {
    const list = await draw([{ ...MESSAGE }]);
    expectAtBottom(list);

    await draw([]);

    expect(list.scrollTop).toBe(0);
    expect(container.textContent).toContain('Welcome');
  });
});
