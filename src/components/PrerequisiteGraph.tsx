import { useId } from 'react';
import { Link } from 'react-router';
import { usePlan } from '@/PlanContext';
import { NODE_HEIGHT, NODE_WIDTH, prerequisiteGraph } from '@/prerequisiteGraph';
import type { GraphNode } from '@/prerequisiteGraph';
import { useCatalog } from '@/queries';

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
  const bottom = (n: GraphNode) => [n.x + NODE_WIDTH / 2, n.y + NODE_HEIGHT] as const;
  const curve = ([x1, y1]: readonly [number, number], [x2, y2]: readonly [number, number]) => {
    const mid = (y1 + y2) / 2;
    return `M ${x1} ${y1} C ${x1} ${mid}, ${x2} ${mid}, ${x2} ${y2}`;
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
          {graph.groups.map((g) => {
            const target = at.get(g.target) as GraphNode;
            const top = [target.x + NODE_WIDTH / 2, target.y] as const;
            if (g.options.length === 1) {
              const from = at.get(g.options[0]) as GraphNode;
              return (
                <path
                  key={`${g.target}-${g.options[0]}`}
                  d={curve(bottom(from), top)}
                  className="fill-none stroke-muted-foreground"
                  markerEnd={`url(#${arrow})`}
                />
              );
            }
            const or = [g.orX, g.orY] as const;
            return (
              <g key={`${g.target}-${g.options.join()}`}>
                {g.options.map((o) => (
                  <path
                    key={o}
                    d={curve(bottom(at.get(o) as GraphNode), [or[0], or[1] - 9])}
                    className="fill-none stroke-muted-foreground"
                    strokeDasharray="4 3"
                  />
                ))}
                <path
                  d={`M ${or[0]} ${or[1] + 9} L ${or[0]} ${target.y}`}
                  className="stroke-muted-foreground"
                  markerEnd={`url(#${arrow})`}
                />
                <circle cx={or[0]} cy={or[1]} r={9} className="fill-background stroke-muted-foreground" />
                <text x={or[0]} y={or[1]} textAnchor="middle" dominantBaseline="central" className="fill-muted-foreground">
                  or
                </text>
              </g>
            );
          })}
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
