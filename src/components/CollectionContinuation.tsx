import Button from './ui/Button';

export default function CollectionContinuation({
  loading,
  hasMore,
  onMore,
  label = 'Load more',
  empty = false,
}: {
  loading: boolean;
  hasMore: boolean;
  onMore: () => void;
  label?: string;
  empty?: boolean;
}) {
  if (!hasMore) return null;
  return (
    <div className="ak-collection-continuation">
      {empty && <p>More records remain to be searched.</p>}
      <Button
        variant="secondary"
        onClick={onMore}
        disabled={loading}
        isLoading={loading}
      >
        {loading ? 'Loading…' : empty ? 'Continue searching' : label}
      </Button>
    </div>
  );
}
