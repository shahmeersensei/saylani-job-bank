import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ReferJobToApplicantPanel } from './ReferJobToApplicantPanel';
import { ReferApplicantToEmployerPanel } from './ReferApplicantToEmployerPanel';

const targets = [{ value: 'applicant-1', label: 'Amina Applicant' }];

/**
 * Both refer panels render together on a job page, so their field ids must
 * not collide — otherwise a label (or an error anchor) in one panel would
 * target the other panel's control.
 */
describe('refer panels', () => {
  it('render distinct field ids when shown together on a job page', () => {
    render(
      <>
        <ReferJobToApplicantPanel jobId="job-1" targets={targets} initialReferrals={[]} />
        <ReferApplicantToEmployerPanel
          jobId="job-1"
          jobTitle="Driver"
          targets={targets}
          initialReferrals={[]}
        />
      </>,
    );

    for (const id of [
      'field-referJob-applicantId',
      'field-referJob-note',
      'field-referEmployer-applicantId',
      'field-referEmployer-note',
    ]) {
      expect(document.querySelectorAll(`#${id}`)).toHaveLength(1);
    }
  });
});
