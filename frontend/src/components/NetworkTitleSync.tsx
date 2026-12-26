'use client';

import { useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { useNetwork } from '@/contexts/NetworkContext';
import { buildNetworkPageTitle, DEFAULT_PAGE_TITLE } from '@/lib/page-metadata';

/**
 * Keeps `document.title` in sync with the currently selected network.
 *
 * - Derives the network from the existing network context, falling back to the
 *   `network` query parameter when the context has no selection (e.g. standalone
 *   or indexed mode where the context may not be populated).
 * - Composes the title with the shared helper from `page-metadata.ts`.
 * - Restores the default title when no network is selected.
 * - No-op during SSR; safe in standalone/indexed mode.
 */
export default function NetworkTitleSync() {
  const { network } = useNetwork();
  const searchParams = useSearchParams();

  const queryNetwork = searchParams?.get('network') ?? null;
  const selectedNetwork = network ?? queryNetwork;

  useEffect(() => {
    if (typeof document === 'undefined') {
      return;
    }

    document.title = selectedNetwork
      ? buildNetworkPageTitle(selectedNetwork)
      : DEFAULT_PAGE_TITLE;
  }, [selectedNetwork]);

  return null;
}