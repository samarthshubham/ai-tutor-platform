import { EmptyState } from '../ui/EmptyState';
import { PageHeader } from '../ui/PageHeader';
import { usePageTitle } from './page-title';

export function PlannedPage() {
  const title = usePageTitle();
  return (
    <>
      <PageHeader title={title} />
      <EmptyState
        icon="construction"
        title="Coming soon"
        message="This page is not in the React app yet. The Angular app has it."
      />
    </>
  );
}
