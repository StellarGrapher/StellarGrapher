import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import ErrorPage from './error';

describe('ErrorPage', () => {
  it('calls reset when the retry control is clicked', async () => {
    const user = userEvent.setup();
    const reset = vi.fn();

    render(<ErrorPage error={new Error('boom')} reset={reset} />);

    const retry = screen.getByRole('button', { name: /try again/i });
    await user.click(retry);

    expect(reset).toHaveBeenCalledTimes(1);
  });

  it('renders the error state when reset is unavailable', () => {
    render(<ErrorPage error={new Error('boom')} reset={undefined as never} />);

    expect(screen.getByText(/something went wrong/i)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /try again/i }),
    ).not.toBeInTheDocument();
  });

  it('renders the network error classification', () => {
    const error = new Error('Failed to fetch');
    error.name = 'TypeError';

    render(<ErrorPage error={error} reset={vi.fn()} />);

    expect(screen.getByText(/network/i)).toBeInTheDocument();
  });

  it('renders the generic error classification for unknown errors', () => {
    render(<ErrorPage error={new Error('unexpected')} reset={vi.fn()} />);

    expect(screen.getByText(/something went wrong/i)).toBeInTheDocument();
  });
});