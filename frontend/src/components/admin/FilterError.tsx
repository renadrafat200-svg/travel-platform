import { ButtonLink } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/Card';
import { ErrorState } from '@/components/ui/States';
import { ApiError } from '@/lib/api/types';

/** Shown when the backend rejects the filters (e.g. a badly typed id or date) */
export function FilterError({ title, err, reset }: { title: string; err: unknown; reset: string }) {
  if (!(err instanceof ApiError) || err.status !== 400) throw err;
  return (
    <>
      <PageHeader title={title} />
      <ErrorState title="These filters are not valid" message={err.message} action={<ButtonLink href={reset} variant="secondary">Clear filters</ButtonLink>} />
    </>
  );
}
