import { useState, type FormEvent } from 'react';
import { createTicket } from '../lib/api';
import type { OnInteractCallback, TicketResponse } from '../types/support';

interface ContactFormProps {
  visitorId: string;
  onInteract?: OnInteractCallback;
}

export function ContactForm({ visitorId, onInteract }: ContactFormProps) {
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedTicket, setSubmittedTicket] = useState<TicketResponse | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedSubject = subject.trim();
    const trimmedMessage = message.trim();

    if (!trimmedSubject || !trimmedMessage) {
      setError('Please enter both a subject and a message.');
      return;
    }

    setSubmitting(true);
    setError(null);
    setSubmittedTicket(null);

    onInteract?.({
      component: 'contact_form',
      action: 'submit_attempt',
    });

    try {
      const ticket = await createTicket({
        visitor_id: visitorId,
        subject: trimmedSubject,
        message: trimmedMessage,
      });
      setSubmittedTicket(ticket);
      setSubject('');
      setMessage('');
      onInteract?.({
        component: 'contact_form',
        action: 'submit_success',
        metadata: { ticketId: ticket.id },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to submit your request.';
      setError(msg);
      onInteract?.({
        component: 'contact_form',
        action: 'submit_error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      aria-labelledby="contact-form-heading"
      className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
    >
      <div className="mb-4">
        <h2 id="contact-form-heading" className="text-lg font-semibold text-slate-900">
          Contact Support
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Still need help? Send us a message and our support team will reply soon.
        </p>
      </div>

      {submittedTicket && (
        <div
          role="status"
          data-testid="ticket-success"
          className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800"
        >
          <p className="font-medium">
            Ticket #{submittedTicket.id} received!
          </p>
          <p className="mt-1 text-emerald-700">
            We&apos;ve logged your request &ldquo;{submittedTicket.subject}&rdquo;.
          </p>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
        <div>
          <label htmlFor="ticket-subject" className="block text-sm font-medium text-slate-700">
            Subject
          </label>
          <input
            id="ticket-subject"
            data-testid="ticket-subject"
            name="subject"
            type="text"
            required
            maxLength={200}
            value={subject}
            onFocus={() =>
              onInteract?.({ component: 'contact_form', action: 'focus_subject' })
            }
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Brief summary of your issue"
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div>
          <label htmlFor="ticket-message" className="block text-sm font-medium text-slate-700">
            Message
          </label>
          <textarea
            id="ticket-message"
            data-testid="ticket-message"
            name="message"
            required
            rows={5}
            maxLength={5000}
            value={message}
            onFocus={() =>
              onInteract?.({ component: 'contact_form', action: 'focus_message' })
            }
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Describe what happened, including any order or invoice numbers..."
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <button
          type="submit"
          data-testid="ticket-submit"
          disabled={submitting}
          className="inline-flex w-full items-center justify-center rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
        >
          {submitting ? 'Submitting...' : 'Submit Ticket'}
        </button>
      </form>
    </section>
  );
}
