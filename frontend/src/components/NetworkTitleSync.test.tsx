import { render, waitFor } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import NetworkTitleSync from './NetworkTitleSync';

const mockUseNetwork = vi.fn();

vi.mock('../contexts/NetworkContext', () => ({
  useNetwork: () => mockUseNetwork(),
}));

describe('NetworkTitleSync', () => {
  const originalTitle = document.title;

  beforeEach(() => {
    document.title = originalTitle;
    mockUseNetwork.mockReset();
  });

  afterEach(() => {
    document.title = originalTitle;
  });

  it('includes the selected network label in the document title', async () => {
    mockUseNetwork.mockReturnValue({
      selectedNetwork: { id: 'mainnet', label: 'Mainnet' },
    });

    render(<NetworkTitleSync />);

    await waitFor(() => {
      expect(document.title).toContain('Mainnet');
    });
  });

  it('uses the fallback title when no network is available', async () => {
    mockUseNetwork.mockReturnValue({
      selectedNetwork: null,
    });

    render(<NetworkTitleSync />);

    await waitFor(() => {
      expect(document.title).toBeTruthy();
      expect(document.title).not.toContain('null');
      expect(document.title).not.toContain('undefined');
    });
  });

  it('updates the title when the selected network changes', async () => {
    mockUseNetwork.mockReturnValue({
      selectedNetwork: { id: 'mainnet', label: 'Mainnet' },
    });

    const { rerender } = render(<NetworkTitleSync />);

    await waitFor(() => {
      expect(document.title).toContain('Mainnet');
    });

    mockUseNetwork.mockReturnValue({
      selectedNetwork: { id: 'testnet', label: 'Testnet' },
    });

    rerender(<NetworkTitleSync />);

    await waitFor(() => {
      expect(document.title).toContain('Testnet');
    });
  });
});