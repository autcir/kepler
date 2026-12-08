import { navigate } from '../router';
import { ChevronLeftIcon } from '../components/Icons';
import { PageHeader } from '../components/ui';

export function NotFoundPage() {
  return (
    <div className="k-page">
      <PageHeader eyebrow="404" title="This page does not exist" description="The address in the bar does not match a Kepler view." />
      <button type="button" className="k-button k-button--primary" onClick={() => navigate('/projects')}>
        <ChevronLeftIcon size={16} />
        Back to projects
      </button>
    </div>
  );
}
