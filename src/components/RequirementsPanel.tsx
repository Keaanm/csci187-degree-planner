import EmphasisPicker from '@/components/EmphasisPicker';
import RequirementItem from '@/components/RequirementItem';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { usePlan } from '@/PlanContext';
import { usePlanRequirements, usePrograms } from '@/queries';

export default function RequirementsPanel() {
  const requirements = usePlanRequirements();
  const programs = usePrograms();
  const { plan } = usePlan();
  const core = new Set(programs.filter((p) => p.kind === 'core').map((p) => p.programId));
  const progress = plan.requirementProgress(requirements);
  const major = progress.filter((p) => !core.has(p.requirement.programId ?? -1));
  const university = progress.filter((p) => core.has(p.requirement.programId ?? -1));
  const item = (p: (typeof progress)[number]) => <RequirementItem key={p.requirement.description} progress={p} />;

  return (
    <Card className="gap-4 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto">
      <CardHeader>
        <CardTitle>Requirements</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <EmphasisPicker />
        <ul className="space-y-4">{major.map(item)}</ul>
        {university.length > 0 && (
          <section aria-labelledby="university-core" className="space-y-3 border-t pt-4">
            <h3 id="university-core" className="font-medium">
              University Core{' '}
              <span className="text-sm font-normal text-muted-foreground">
                {university.filter((p) => p.state === 'completed').length} of {university.length} completed
              </span>
            </h3>
            <p className="text-sm text-muted-foreground">Met with Core classes, AP or transfer credit, or study abroad.</p>
            <ul className="space-y-4">{university.map(item)}</ul>
          </section>
        )}
      </CardContent>
    </Card>
  );
}
