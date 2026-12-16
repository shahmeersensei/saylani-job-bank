'use client';

import { useState, useTransition, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Input, Textarea } from '@/components/atoms';
import { DateTimePicker, FormField, toast } from '@/components/molecules';
import { apiFetch, friendlyApiError } from '@/lib/api/client';

interface Props {
  applicationId: string;
  status: string;
}

const DECIDABLE = [
  'FORWARDED',
  'EMPLOYER_INTERVIEW_SCHEDULED',
  'EMPLOYER_INTERVIEW_POSTPONED',
  'EMPLOYER_INTERVIEW_CANCELLED',
  'ON_HOLD',
];
const SCHEDULABLE = ['FORWARDED', 'EMPLOYER_INTERVIEW_POSTPONED', 'EMPLOYER_INTERVIEW_CANCELLED'];

/**
 * Employer actions on a candidate staff referred to them: schedule /
 * reschedule / postpone / cancel their interview, and record the
 * decision — hold, extend offer (hire path), or not selected.
 */
export function CandidateActions({ applicationId, status }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [interviewAt, setInterviewAt] = useState('');
  const [location, setLocation] = useState('');
  const [interviewNote, setInterviewNote] = useState('');
  const [decisionNote, setDecisionNote] = useState('');

  function run(action: () => Promise<unknown>, success: string) {
    startTransition(async () => {
      setError(null);
      try {
        await action();
        toast.success(success);
        router.refresh();
      } catch (e) {
        const message = friendlyApiError(e);
        setError(message);
        toast.error(message);
      }
    });
  }

  function schedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!interviewAt) {
      setError('Choose the interview date and time.');
      return;
    }
    const body = {
      interviewAt: new Date(interviewAt).toISOString(),
      interviewLocation: location.trim() ? location.trim() : undefined,
      interviewNote: interviewNote.trim() ? interviewNote.trim() : undefined,
    };
    if (status === 'EMPLOYER_INTERVIEW_SCHEDULED') {
      run(
        () =>
          apiFetch(`/api/v1/applications/${applicationId}/employer-interview`, {
            method: 'PATCH',
            body: { status: 'EMPLOYER_INTERVIEW_SCHEDULED', ...body },
          }),
        'Interview rescheduled. The candidate has been notified.',
      );
    } else {
      run(
        () =>
          apiFetch(`/api/v1/applications/${applicationId}/employer-interview`, {
            method: 'POST',
            body,
          }),
        'Interview scheduled. The candidate has been notified.',
      );
    }
  }

  function updateInterview(next: 'EMPLOYER_INTERVIEW_POSTPONED' | 'EMPLOYER_INTERVIEW_CANCELLED') {
    run(
      () =>
        apiFetch(`/api/v1/applications/${applicationId}/employer-interview`, {
          method: 'PATCH',
          body: { status: next },
        }),
      next === 'EMPLOYER_INTERVIEW_POSTPONED'
        ? 'Interview postponed. The candidate has been notified.'
        : 'Interview cancelled. The candidate has been notified.',
    );
  }

  function decide(decision: 'HOLD' | 'ACCEPT' | 'REJECT') {
    if (decision === 'REJECT' && decisionNote.trim().length < 5) {
      setError('Give a reason when not selecting a candidate (at least 5 characters).');
      return;
    }
    run(
      () =>
        apiFetch(`/api/v1/applications/${applicationId}/employer-decision`, {
          method: 'POST',
          body: {
            decision,
            note: decisionNote.trim() ? decisionNote.trim() : undefined,
          },
        }),
      decision === 'ACCEPT'
        ? 'Offer extended. The candidate can accept it from My Progress.'
        : decision === 'HOLD'
          ? 'Candidate put on hold.'
          : 'Candidate marked not selected.',
    );
  }

  if (!DECIDABLE.includes(status)) {
    return (
      <div className="border-border bg-surface rounded-xl border p-5">
        <h2 className="text-fg mb-2 font-medium">Decision</h2>
        <p className="text-fg-muted text-sm">
          {status === 'OFFER_EXTENDED'
            ? 'Offer extended — waiting for the candidate to accept or refuse it.'
            : status === 'HIRED'
              ? 'This candidate accepted the offer and is hired.'
              : status === 'APPLICANT_REFUSED'
                ? 'The candidate refused the offer.'
                : 'This candidate has been decided on.'}
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-6">
      {(SCHEDULABLE.includes(status) || status === 'EMPLOYER_INTERVIEW_SCHEDULED') && (
        <form
          className="border-border bg-surface grid gap-4 rounded-xl border p-5"
          onSubmit={schedule}
          noValidate
        >
          <h2 className="text-fg font-medium">
            {status === 'EMPLOYER_INTERVIEW_SCHEDULED'
              ? 'Reschedule interview'
              : 'Schedule interview'}
          </h2>
          <FormField label="Date & time" required>
            <DateTimePicker value={interviewAt} onChange={setInterviewAt} />
          </FormField>
          <FormField label="Location" hint="Optional — where the candidate should come">
            <Input
              value={location}
              onChange={(event) => setLocation(event.target.value)}
              placeholder="e.g. Head office, Shahrah-e-Faisal, Karachi"
              maxLength={300}
            />
          </FormField>
          <FormField label="Note for the candidate" hint="Optional">
            <Textarea
              value={interviewNote}
              onChange={(event) => setInterviewNote(event.target.value)}
              placeholder="e.g. Please bring your original CNIC and certificates."
              rows={2}
              maxLength={500}
            />
          </FormField>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" loading={pending} disabled={!interviewAt}>
              {status === 'EMPLOYER_INTERVIEW_SCHEDULED'
                ? 'Reschedule interview'
                : 'Schedule interview'}
            </Button>
            {status === 'EMPLOYER_INTERVIEW_SCHEDULED' && (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={pending}
                  onClick={() => updateInterview('EMPLOYER_INTERVIEW_POSTPONED')}
                >
                  Postpone
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={pending}
                  onClick={() => updateInterview('EMPLOYER_INTERVIEW_CANCELLED')}
                >
                  Cancel interview
                </Button>
              </>
            )}
          </div>
        </form>
      )}

      <div className="border-border bg-surface grid gap-4 rounded-xl border p-5">
        <h2 className="text-fg font-medium">Decision</h2>
        <FormField
          label="Note"
          hint="Required when not selecting — the candidate is told the reason"
        >
          <Textarea
            value={decisionNote}
            onChange={(event) => setDecisionNote(event.target.value)}
            placeholder="e.g. We need someone who can start immediately."
            rows={2}
            maxLength={500}
          />
        </FormField>
        <div className="flex flex-wrap gap-2">
          <Button type="button" loading={pending} onClick={() => decide('ACCEPT')}>
            Extend offer (hire)
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={pending}
            onClick={() => decide('HOLD')}
          >
            Put on hold
          </Button>
          <Button
            type="button"
            variant="danger"
            disabled={pending}
            onClick={() => decide('REJECT')}
          >
            Not selected
          </Button>
        </div>
        {error && (
          <p role="alert" className="text-danger text-sm">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
