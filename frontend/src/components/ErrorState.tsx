interface Props {
  children: React.ReactNode;
  /** Optional label for a retry action button. */
  retryLabel?: string;
  /** Optional callback invoked when the retry action is activated. */
  onRetry?: () => void;
}

/** What a list or a section shows when its data couldn't be loaded. */
export default function ErrorState({ children, retryLabel, onRetry }: Props) {
  const showRetry = typeof onRetry === 'function';

  return (
    <div className="text-prism-red text-sm">
      <p>{children}</p>
      {showRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-2 rounded border border-prism-red px-3 py-1 text-sm font-medium text-prism-red hover:bg-prism-red/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-prism-red focus-visible:ring-offset-2"
        >
          {retryLabel ?? 'Retry'}
        </button>
      )}
    </div>
  );
}