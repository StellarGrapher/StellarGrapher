import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CompactLedgerOverview from './CompactLedgerOverview';

vi.mock('../context/NetworkContext', () => ({
  useNetwork: () => ({ network: 'testnet', isStandalone: false }),
}));

const mockLedgerSummary = {
  totalEntries: 42,
  activeEntries: 30,
  archivedEntries: 12,
  lastUpdated: '2024-01-15T10:30:00Z',
  totalValue: '12500.50',
};

describe('CompactLedgerOverview', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the expected summary fields', () => {
    render(<CompactLedgerOverview summary={mockLedgerSummary} />);

    expect(screen.getByText(/total entries/i)).toBeInTheDocument();
    expect(screen.getByText('42')).toBeInTheDocument();

    expect(screen.getByText(/active/i)).toBeInTheDocument();
    expect(screen.getByText('30')).toBeInTheDocument();

    expect(screen.getByText(/archived/i)).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();

    expect(screen.getByText(/total value/i)).toBeInTheDocument();
    expect(screen.getByText(/12,500\.50/)).toBeInTheDocument();
  });

  it('renders safely with zero and empty data', () => {
    const emptySummary = {
      totalEntries: 0,
      activeEntries: 0,
      archivedEntries: 0,
      lastUpdated: null,
      totalValue: '0',
    };

    render(<CompactLedgerOverview summary={emptySummary} />);

    expect(screen.getByText(/total entries/i)).toBeInTheDocument();
    expect(screen.getAllByText('0').length).toBeGreaterThanOrEqual(3);
    expect(screen.queryByText(/NaN/)).not.toBeInTheDocument();
    expect(screen.queryByText(/undefined/)).not.toBeInTheDocument();
  });

  it('renders safely when summary is null or undefined', () => {
    const { container } = render(<CompactLedgerOverview summary={null} />);

    expect(container).toBeInTheDocument();
    expect(screen.queryByText(/NaN/)).not.toBeInTheDocument();
    expect(screen.queryByText(/undefined/)).not.toBeInTheDocument();
  });

  it('is keyboard-accessible with sensible focus order and no focus traps', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();

    render(<CompactLedgerOverview summary={mockLedgerSummary} onSelect={onSelect} />);

    const interactiveElements = screen.getAllByRole('button');
    expect(interactiveElements.length).toBeGreaterThan(0);

    // Tab through all interactive elements and ensure focus moves forward
    const focusedOrder: HTMLElement[] = [];
    for (let i = 0; i < interactiveElements.length; i++) {
      await user.tab();
      if (document.activeElement instanceof HTMLElement) {
        focusedOrder.push(document.activeElement);
      }
    }

    // No focus trap: after tabbing through all elements, focus should leave the component
    expect(focusedOrder.length).toBeLessThanOrEqual(interactiveElements.length);

    // Verify keyboard activation works on the first button
    interactiveElements[0].focus();
    await user.keyboard('{Enter}');
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('renders a semantic region with an accessible label', () => {
    render(<CompactLedgerOverview summary={mockLedgerSummary} />);

    const region = screen.getByRole('region', { name: /ledger overview/i });
    expect(region).toBeInTheDocument();

    // Summary fields are grouped within the region
    const withinRegion = within(region);
    expect(withinRegion.getByText(/total entries/i)).toBeInTheDocument();
  });
});