import { PageHeader, Panel } from '../components/ui';
import { SparkIcon } from '../components/Icons';

export function BrainPage() {
  return (
    <div className="k-page">
      <PageHeader
        eyebrow="Organization"
        title="Brain"
        description="Decisions, lessons and searchable context that every agent run inherits."
      />
      <Panel className="k-soon">
        <span className="k-soon__icon">
          <SparkIcon size={20} />
        </span>
        <div>
          <h2 className="k-soon__title">The Brain vertical is next</h2>
          <p className="k-description">
            The control plane already stores decisions, lessons and organization entries. The web
            surface for authoring, accepting and searching them is the next milestone in the
            roadmap.
          </p>
        </div>
      </Panel>
    </div>
  );
}
