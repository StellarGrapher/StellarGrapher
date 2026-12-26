import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import SearchPage from './page';

const mockUseSearchParams = vi.fn();
const mockUseNetwork = vi.fn();

vi.mock('next/navigation', () => ({
  useSearchParams: () => mockUseSearchParams(),
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    refresh: vi.fn(),
    prefetch: vi.fn(),
  }),
  usePathname: () => '/search',
}));

vi.mock('@/contexts/NetworkContext', () => ({
  useNetwork: () => mockUseNetwork(),
}));

vi.mock('@/components/search/SearchResults', () => ({
  SearchResults: ({ query }: { query: string }) => (
    <div data-testid="search-results">Results for {query}</div>
  ),
}));

vi.mock('@/components/search/SearchEmptyState', () => ({
  SearchEmptyState: ({ query, networkName }: { query: string; networkName?: string }) => (
    <div data-testid="search-empty-state">
      {networkName
        ? `No results for "${query}" on ${networkName}. Try searching within ${networkName} or switch networks.`
        : `No results for "${query}". Try a different search term.`}
    </div>
  ),
}));

describe('SearchPage empty-state guidance', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseSearchParams.mockReturnValue(new URLSearchParams(''));
    mockUseNetwork.mockReturnValue({ network: null, networkName: null });
  });

  it('renders network-specific guidance when a network is selected', () => {
    mockUseSearchParams.mockReturnValue(new URLSearchParams('q=nonexistentterm'));
    mockUseNetwork.mockReturnValue({
      network: { id: 'testnet', name: 'Testnet' },
      networkName: 'Testnet',
    });

    render(<SearchPage />);

    const emptyState = screen.getByTestId('search-empty-state');
    expect(emptyState).toBeInTheDocument();
    expect(emptyState).toHaveTextContent('No results for "nonexistentterm" on Testnet.');
    expect(emptyState).toHaveTextContent('Try searching within Testnet or switch networks.');
  });

  it('renders generic fallback guidance when network context is absent', () => {
    mockUseSearchParams.mockReturnValue(new URLSearchParams('q=nonexistentterm'));
    mockUseNetwork.mockReturnValue({ network: null, networkName: null });

    render(<SearchPage />);

    const emptyState = screen.getByTestId('search-empty-state');
    expect(emptyState).toBeInTheDocument();
    expect(emptyState).toHaveTextContent('No results for "nonexistentterm".');
    expect(emptyState).toHaveTextContent('Try a different search term.');
    expect(emptyState).not.toHaveTextContent('switch networks');
  });

  it('does not render empty-state guidance when a query is present with results', () => {
    mockUseSearchParams.mockReturnValue(new URLSearchParams('q=stellar'));
    mockUseNetwork.mockReturnValue({
      network: { id: 'mainnet', name: 'Mainnet' },
      networkName: 'Mainnet',
    });

    render(<SearchPage />);

    expect(screen.queryByTestId('search-empty-state')).not.toBeInTheDocument();
  });

  it('renders generic guidance when query is empty and no network is selected', () => {
    mockUseSearchParams.mockReturnValue(new URLSearchParams(''));
    mockUseNetwork.mockReturnValue({ network: null, networkName: null });

    render(<SearchPage />);

    const emptyState = screen.getByTestId('search-empty-state');
    expect(emptyState).toBeInTheDocument();
    expect(emptyState).toHaveTextContent('Try a different search term.');
  });
});