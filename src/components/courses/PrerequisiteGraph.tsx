import { useId } from 'react';
import { Link } from 'react-router';
import { usePlan } from '@/state/PlanContext';
import { NODE_HEIGHT, NODE_WIDTH, OR_RADIUS, prerequisiteGraph } from '@/domain/prerequisiteGraph';
import type { GraphNode } from '@/domain/prerequisiteGraph';
import { useCatalog } from '@/api/queries';

type Status = 'completed' | 'planned' | 'failed' | 'none';
const LABEL: Record<Status, string> = {
  completed: 'completed',
  planned: 'in your plan',
  failed: 'failed',
  none: 'not in your plan',
};
const BOX: Record<Status, string> = {
  completed: 'fill-green-50 stroke-green-600 dark:fill-green-950 dark:stroke-green-500',
  planned: 'fill-blue-50 stroke-blue-600 dark:fill-blue-950 dark:stroke-blue-400',
  failed: 'fill-destructive/10 stroke-destructive',
  none: 'fill-card stroke-border',
};

// A course's whole chain of prerequisites as a graph, colored by the open plan. Each course
// links to its own page.
export default function PrerequisiteGraph({ code }: { code: string }) {
  const catalog = useCatalog();
  const { plan } = usePlan();
  const arrow = useId();
  const graph = prerequisiteGraph(catalog, code);
  const at = new Map(graph.nodes.map((n) => [n.code, n]));
  const statusOf = (c: string): Status => {
    if (plan.isCompleted(c)) return 'completed';
    if (plan.hasCourse(c)) return 'planned';
    return plan.attempts(c).length > 0 ? 'failed' : 'none';
  };

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto">
        <svg
          width={graph.width}
          height={graph.height}
          viewBox={`0 0 ${graph.width} ${graph.height}`}
          // A group, not an image, so screen readers can still reach each course's link.
          role="group"
          aria-label={`Prerequisite chain for ${code}`}
          className="mx-auto block text-xs"
        >
          <defs>
            <marker id={arrow} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M 0 0 L 8 4 L 0 8 z" className="fill-muted-foreground" />
            </marker>
          </defs>
          {graph.edges.map((e) => (
            <path
              key={`${e.from}-${e.target}`}
              d={path(e.points)}
              className="fill-none stroke-muted-foreground"
              strokeDasharray={e.dashed ? '4 3' : undefined}
              markerEnd={e.dashed ? undefined : `url(#${arrow})`}
            />
          ))}
          {graph.groups
            .filter((g) => g.options.length > 1)
            .map((g) => (
              <g key={`${g.target}-${g.options.join()}`}>
                <path
                  d={`M ${g.x} ${g.orY + OR_RADIUS} L ${g.x} ${(at.get(g.target) as GraphNode).y}`}
                  className="stroke-muted-foreground"
                  markerEnd={`url(#${arrow})`}
                />
                <circle cx={g.x} cy={g.orY} r={OR_RADIUS} className="fill-background stroke-muted-foreground" />
                <text x={g.x} y={g.orY} textAnchor="middle" dominantBaseline="central" className="fill-muted-foreground">
                  or
                </text>
              </g>
            ))}
          {graph.nodes.map((n) => {
            const status = statusOf(n.code);
            const box = (
              <>
                <rect
                  x={n.x}
                  y={n.y}
                  width={NODE_WIDTH}
                  height={NODE_HEIGHT}
                  rx={6}
                  className={`${BOX[status]} ${n.code === code ? 'stroke-2' : ''}`}
                />
                <text
                  x={n.x + NODE_WIDTH / 2}
                  y={n.y + NODE_HEIGHT / 2}
                  textAnchor="middle"
                  dominantBaseline="central"
                  className={`fill-foreground ${n.code === code ? 'font-semibold' : ''} ${status === 'failed' ? 'line-through' : ''}`}
                >
                  {n.code}
                </text>
              </>
            );
            return n.code === code ? (
              <g key={n.code} aria-label={`${n.code}, ${LABEL[status]}`} role="img">
                {box}
              </g>
            ) : (
              <Link
                key={n.code}
                to={`/courses/${encodeURIComponent(n.code)}`}
                aria-label={`${n.code}, ${LABEL[status]}`}
              >
                {box}
              </Link>
            );
          })}
        </svg>
      </div>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span>Take the courses at the top first.</span>
        <span>Dashed lines meet at “or”: any one of them is enough.</span>
        <span>
          <span className="text-green-700 dark:text-green-500">Green</span>: completed ·{' '}
          <span className="text-blue-600 dark:text-blue-400">blue</span>: in your plan · <span className="text-destructive">red</span>:
          failed
        </span>
      </p>
    </div>
  );
}

// A smooth line through the points, leaving and entering each one straight down.
function path(points: [number, number][]): string {
  return points.reduce((d, [x, y], i) => {
    if (i === 0) return `M ${x} ${y}`;
    const [px, py] = points[i - 1];
    const mid = (py + y) / 2;
    return `${d} C ${px} ${mid}, ${x} ${mid}, ${x} ${y}`;
  }, '');
}
