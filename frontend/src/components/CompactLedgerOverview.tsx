import React from 'react';
import type { LedgerRecord } from '../types/ledger';

export interface CompactLedgerOverviewProps {
  ledger: LedgerRecord;
  className?: string;
}

function formatClosedAt(closedAt: string | number | Date | null | undefined): string {
  if (closedAt === null || closedAt === undefined || closedAt === '') {
    return '—';
  }
  const date = closedAt instanceof Date ? closedAt : new Date(closedAt);
  if (Number.isNaN(date.getTime())) {
    return String(closedAt);
  }
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatCount(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return '—';
  }
  return value.toLocaleString();
}

function formatBaseFee(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') {
    return '—';
  }
  const numeric = typeof value === 'number' ? value : Number(value);
  if (Number.isNaN(numeric)) {
    return String(value);
  }
  return `${numeric.toLocaleString()} stroops`;
}

interface OverviewItemProps {
  label: string;
  value: string;
  testId?: string;
}

const OverviewItem: React.FC<OverviewItemProps> = ({ label, value, testId }) => (
  <div className="compact-ledger-overview__item" data-testid={testId}>
    <dt className="compact-ledger-overview__label">{label}</dt>
    <dd className="compact-ledger-overview__value" title={value}>
      {value}
    </dd>
  </div>
);

const CompactLedgerOverview: React.FC<CompactLedgerOverviewProps> = ({
  ledger,
  className,
}) => {
  const sequence = formatCount(ledger.sequence);
  const closedAt = formatClosedAt(ledger.closed_at ?? ledger.closedAt);
  const transactionCount = formatCount(
    ledger.transaction_count ?? ledger.transactionCount,
  );
  const operationCount = formatCount(ledger.operation_count ?? ledger.operationCount);
  const baseFee = formatBaseFee(ledger.base_fee ?? ledger.baseFee);

  const classes = ['compact-ledger-overview', className].filter(Boolean).join(' ');

  return (
    <section
      className={classes}
      aria-label={`Ledger ${sequence} overview`}
      data-testid="compact-ledger-overview"
    >
      <dl className="compact-ledger-overview__grid">
        <OverviewItem
          label="Sequence"
          value={sequence}
          testId="compact-ledger-overview-sequence"
        />
        <OverviewItem
          label="Closed at"
          value={closedAt}
          testId="compact-ledger-overview-closed-at"
        />
        <OverviewItem
          label="Transactions"
          value={transactionCount}
          testId="compact-ledger-overview-transactions"
        />
        <OverviewItem
          label="Operations"
          value={operationCount}
          testId="compact-ledger-overview-operations"
        />
        <OverviewItem
          label="Base fee"
          value={baseFee}
          testId="compact-ledger-overview-base-fee"
        />
      </dl>
    </section>
  );
};

export default CompactLedgerOverview;