interface Props {
  onRetry: () => void;
  retrying?: boolean;
}

/** Re-runs one panel's failed lookup. Hidden from print along with the rest of the controls. */
export default function RetryButton({ onRetry, retrying = false }: Props) {
  return (
    <button
      type="button"
      onClick={onRetry}
      disabled={retrying}
      className="text-sm font-medium text-prism-accent underline hover:no-underline disabled:opacity-50 print:hidden"
    >
      {retrying ? "Retrying…" : "Retry"}
    </button>
  );
}
