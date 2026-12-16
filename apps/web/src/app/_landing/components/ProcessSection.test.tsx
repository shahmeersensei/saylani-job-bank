import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProcessSection } from './ProcessSection';

// jsdom has no IntersectionObserver; framer-motion's whileInView needs one.
beforeEach(() => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ProcessSection self-registration notice', () => {
  it('shows the under-development notice instead of navigating to sign-in', async () => {
    render(<ProcessSection />);

    const signupButton = screen.getByRole('button', { name: 'Sign in or register' });
    // A button, not a link: clicking it must not navigate anywhere.
    expect(signupButton.tagName).toBe('BUTTON');
    expect(
      screen.queryByRole('alertdialog', { name: 'Self-registration is under development' }),
    ).not.toBeInTheDocument();

    await userEvent.click(signupButton);

    expect(
      screen.getByRole('alertdialog', { name: 'Self-registration is under development' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/isn.t available yet/i)).toBeInTheDocument();
    expect(screen.getByText(/nearest Saylani branch/i)).toBeInTheDocument();
    // Existing job seekers can still reach sign-in from the notice.
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      '/login?role=applicant',
    );
  });

  it('closes the notice without navigating', async () => {
    render(<ProcessSection />);
    await userEvent.click(screen.getByRole('button', { name: 'Sign in or register' }));

    await userEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(
      screen.queryByRole('alertdialog', { name: 'Self-registration is under development' }),
    ).not.toBeInTheDocument();
  });

  it('still links to public jobs', () => {
    render(<ProcessSection />);
    expect(screen.getByRole('link', { name: 'Browse public jobs' })).toHaveAttribute(
      'href',
      '/jobs',
    );
  });
});
