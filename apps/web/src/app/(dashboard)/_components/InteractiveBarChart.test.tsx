import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { InteractiveBarChart } from './InteractiveBarChart';

describe('InteractiveBarChart', () => {
  it('renders a wider tooltip so the December label is not clipped', () => {
    const { container } = render(
      <InteractiveBarChart
        values={[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]}
        peak={1}
        currentMonth={11}
        label="Companies Registered"
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Last 3M' }));
    expect(container.querySelector('rect[width="82"]')).not.toBeNull();
  });
});
