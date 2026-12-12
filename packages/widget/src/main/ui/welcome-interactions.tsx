// SPDX-License-Identifier: MIT
import { useRef, useState } from 'preact/hooks';

import type { WidgetInteractions } from '@app/shared';
import { WIDGET_MESSAGE_MAX_LENGTH } from '@app/shared/widget-limits';

export function WelcomeInteractions({
  interactions,
  onSend,
}: {
  interactions: WidgetInteractions;
  onSend: (content: string, source: 'quick_reply' | 'form') => void;
}) {
  const rail = useRef<HTMLDivElement>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formErrorKind, setFormErrorKind] = useState<'fields' | 'length' | null>(null);
  const [invalidFieldIds, setInvalidFieldIds] = useState<Set<string>>(() => new Set());
  const form = interactions.form;

  const submitForm = (event: SubmitEvent): void => {
    event.preventDefault();
    if (form === null) return;
    const formElement = event.currentTarget as HTMLFormElement;
    const invalidControls = [
      ...formElement.querySelectorAll<HTMLInputElement | HTMLSelectElement>(
        '[data-interaction-field]',
      ),
    ].filter((control) => !control.checkValidity());
    if (invalidControls.length > 0) {
      const invalidIds = new Set<string>();
      for (const control of invalidControls) {
        const id = control.getAttribute('data-interaction-field');
        if (id !== null) invalidIds.add(id);
      }
      setInvalidFieldIds(invalidIds);
      setFormError('Please complete each required field with a valid answer.');
      setFormErrorKind('fields');
      invalidControls[0]?.focus();
      return;
    }
    setInvalidFieldIds(new Set());
    setFormError(null);
    setFormErrorKind(null);
    const answer = form.fields
      .map((field) => `${field.label}: ${(values[field.id] ?? '').trim()}`)
      .join('\n');
    const content = `${form.title}\n${answer}`.trim();
    if (content.length > WIDGET_MESSAGE_MAX_LENGTH) {
      setFormError('Please shorten your answers before sending.');
      setFormErrorKind('length');
      return;
    }
    setSubmitted(true);
    onSend(content, 'form');
  };

  if (interactions.cards.length === 0 && interactions.quickReplies.length === 0 && form === null) {
    return null;
  }

  return (
    <div class="ailoom-interactions">
      {interactions.cards.length > 0 && (
        <section aria-label="Helpful links" class="ailoom-card-section">
          {interactions.cards.length > 1 && (
            <div class="ailoom-carousel-controls">
              <span>Helpful links</span>
              <div>
                <button
                  type="button"
                  aria-label="Previous links"
                  onClick={() => {
                    scrollCards(-240);
                  }}
                >
                  <svg
                    aria-hidden="true"
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.8"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    <path d="m14 6-6 6 6 6" />
                  </svg>
                </button>
                <button
                  type="button"
                  aria-label="Next links"
                  onClick={() => {
                    scrollCards(240);
                  }}
                >
                  <svg
                    aria-hidden="true"
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.8"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    <path d="m10 6 6 6-6 6" />
                  </svg>
                </button>
              </div>
            </div>
          )}
          <div
            ref={rail}
            class="ailoom-card-rail"
            role={interactions.cards.length > 1 ? 'region' : undefined}
            aria-label={interactions.cards.length > 1 ? 'Helpful links carousel' : undefined}
          >
            {interactions.cards.map((card) => (
              <article key={card.id} class="ailoom-interaction-card">
                {card.imageUrl !== null && (
                  <img src={card.imageUrl} alt={card.imageAlt} loading="lazy" />
                )}
                <h3>{card.title}</h3>
                {card.description && <p>{card.description}</p>}
                <a href={card.linkUrl} target="_blank" rel="noopener noreferrer">
                  {card.linkLabel}
                  <span class="ailoom-sr-only"> (opens in a new tab)</span>
                </a>
              </article>
            ))}
          </div>
        </section>
      )}
      {interactions.quickReplies.length > 0 && (
        <section class="ailoom-quick-replies" aria-label="Suggested questions">
          {interactions.quickReplies.map((reply) => (
            <button
              key={reply.id}
              type="button"
              onClick={() => {
                onSend(reply.prompt, 'quick_reply');
              }}
            >
              {reply.label}
            </button>
          ))}
        </section>
      )}
      {form !== null && !submitted && (
        <form class="ailoom-interaction-form" noValidate onSubmit={submitForm}>
          <div>
            <h3>{form.title}</h3>
            {form.description && <p>{form.description}</p>}
          </div>
          {form.fields.map((field) => (
            <label key={field.id}>
              <span>
                {field.label}
                {field.required && <span aria-hidden="true"> *</span>}
              </span>
              {field.type === 'select' ? (
                <select
                  required={field.required}
                  data-interaction-field={field.id}
                  aria-invalid={invalidFieldIds.has(field.id) ? 'true' : undefined}
                  aria-describedby={
                    invalidFieldIds.has(field.id) ? 'ailoom-interaction-error' : undefined
                  }
                  value={values[field.id] ?? ''}
                  onChange={(event) => {
                    setValues({ ...values, [field.id]: event.currentTarget.value });
                    updateInvalidField(field.id, event.currentTarget);
                  }}
                >
                  <option value="">Choose an option</option>
                  {field.options.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              ) : field.type === 'email' ? (
                <input
                  type="email"
                  required={field.required}
                  maxLength={254}
                  data-interaction-field={field.id}
                  aria-invalid={invalidFieldIds.has(field.id) ? 'true' : undefined}
                  aria-describedby={
                    invalidFieldIds.has(field.id) ? 'ailoom-interaction-error' : undefined
                  }
                  value={values[field.id] ?? ''}
                  onInput={(event) => {
                    setValues({ ...values, [field.id]: event.currentTarget.value });
                    updateInvalidField(field.id, event.currentTarget);
                  }}
                />
              ) : (
                <input
                  type="text"
                  required={field.required}
                  maxLength={500}
                  data-interaction-field={field.id}
                  aria-invalid={invalidFieldIds.has(field.id) ? 'true' : undefined}
                  aria-describedby={
                    invalidFieldIds.has(field.id) ? 'ailoom-interaction-error' : undefined
                  }
                  value={values[field.id] ?? ''}
                  onInput={(event) => {
                    setValues({ ...values, [field.id]: event.currentTarget.value });
                    updateInvalidField(field.id, event.currentTarget);
                  }}
                />
              )}
            </label>
          ))}
          <p class="ailoom-interaction-disclosure">
            Your answers are added to this conversation and processed by the support team and
            configured AI. Don’t include passwords or payment details.
          </p>
          {formError !== null && (
            <p id="ailoom-interaction-error" role="alert" class="ailoom-error">
              {formError}
            </p>
          )}
          <button type="submit">{form.submitLabel}</button>
        </form>
      )}
      {submitted && (
        <p class="ailoom-interaction-confirmation" role="status">
          Your details were added to the conversation.
        </p>
      )}
    </div>
  );

  function scrollCards(left: number): void {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    rail.current?.scrollBy({ left, behavior: reduceMotion ? 'instant' : 'smooth' });
  }

  function updateInvalidField(
    fieldId: string,
    control: HTMLInputElement | HTMLSelectElement,
  ): void {
    if (formErrorKind === 'length' && form !== null) {
      const answer = form.fields
        .map(
          (field) =>
            `${field.label}: ${(field.id === fieldId ? control.value : (values[field.id] ?? '')).trim()}`,
        )
        .join('\n');
      const content = `${form.title}\n${answer}`.trim();
      if (content.length <= WIDGET_MESSAGE_MAX_LENGTH) {
        setFormError(null);
        setFormErrorKind(null);
      }
      return;
    }
    if (formErrorKind !== 'fields' || !invalidFieldIds.has(fieldId)) return;
    const next = new Set(invalidFieldIds);
    if (control.checkValidity()) next.delete(fieldId);
    else next.add(fieldId);
    setInvalidFieldIds(next);
    if (next.size === 0) {
      setFormError(null);
      setFormErrorKind(null);
    }
  }
}
