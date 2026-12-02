import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import { usePlan } from '@/state/PlanContext';
import { NODE_HEIGHT, NODE_WIDTH, OR_RADIUS, prerequisiteGraph } from '@/components/courses/prerequisiteLayout';
import type { GraphGroup, GraphNode } from '@/components/courses/prerequisiteLayout';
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
const STATUSES = Object.keys(LABEL) as Status[];
// On a narrow screen the graph shrinks to fit, but not below this share of its full size, so
// its course codes stay readable. Past that it scrolls sideways and says so.
const MIN_SCALE = 0.8;
// How far the ring around the page's own course sits outside its box.
const RING_GAP = 3;
// A legend swatch: a course box, drawn small.
const SWATCH_WIDTH = 18;
const SWATCH_HEIGHT = 12;

// A course's whole chain of prerequisites as a graph, colored by the open plan. Each course
// links to its own page.
export default function PrerequisiteGraph({ code }: { code: string }) {
  const catalog = useCatalog();
  const { plan } = usePlan();
  const arrow = useId();
  const [scroller, scrolls] = useScrolls();
  const graph = prerequisiteGraph(catalog, code);
  const at = new Map(graph.nodes.map((n) => [n.code, n]));
  const statusOf = (c: string): Status => {
    if (plan.isCompleted(c)) return 'completed';
    if (plan.hasCourse(c)) return 'planned';
    return plan.attempts(c).length > 0 ? 'failed' : 'none';
  };

  return (
    <div className="space-y-2">
      {/* Focusable only while it scrolls, so a keyboard can scroll it too. */}
      <div
        ref={scroller}
        className="overflow-x-auto"
        tabIndex={scrolls ? 0 : undefined}
        role={scrolls ? 'region' : undefined}
        aria-label={scrolls ? 'Prerequisite chain, scrolls sideways' : undefined}
      >
        <svg
          viewBox={`0 0 ${graph.width} ${graph.height}`}
          style={{ maxWidth: graph.width, minWidth: graph.width * MIN_SCALE }}
          // A group, not an image, so screen readers can still reach each course's link.
          role="group"
          aria-label={`Prerequisite chain for ${code}`}
          className="mx-auto block h-auto w-full text-xs"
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
              <OrPoint key={`${g.target}-${g.options.join()}`} group={g} targetY={at.get(g.target)!.y} arrow={arrow} />
            ))}
          {graph.nodes.map((n) => (
            <CourseNode key={n.code} node={n} status={statusOf(n.code)} current={n.code === code} />
          ))}
        </svg>
      </div>
      {scrolls && <p className="text-xs text-muted-foreground">Scroll sideways to see the whole chain.</p>}
      <ul aria-label="Legend" className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {STATUSES.map((s) => (
          <li key={s} className="flex items-center gap-1.5">
            <Swatch className={BOX[s]} />
            {LABEL[s]}
          </li>
        ))}
        <li className="flex items-center gap-1.5">
          <Swatch className={BOX.none} current />
          {code}, this course
        </li>
      </ul>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span>Take the courses at the top first.</span>
        <span>Dashed lines meet at “or”: any one of them is enough.</span>
      </p>
    </div>
  );
}

// Whether the element at the returned ref is wider than it shows, checked again whenever it
// resizes.
function useScrolls() {
  const ref = useRef<HTMLDivElement>(null);
  const [scrolls, setScrolls] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => setScrolls(el.scrollWidth > el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, scrolls] as const;
}

// A course box in miniature for the legend, with the ring the page's own course has when
// `current`.
function Swatch({ className, current = false }: { className: string; current?: boolean }) {
  const gap = current ? RING_GAP : 0;
  const width = SWATCH_WIDTH + 2 * gap;
  const height = SWATCH_HEIGHT + 2 * gap;
  return (
    <svg width={width} height={height} aria-hidden="true" className="shrink-0">
      {current && <Ring x={0} y={0} width={width} height={height} />}
      <rect x={gap + 0.5} y={gap + 0.5} width={SWATCH_WIDTH - 1} height={SWATCH_HEIGHT - 1} rx={3} className={className} />
    </svg>
  );
}

// The ring that marks the course the page is about, drawn inside the box at (x, y).
function Ring({ x, y, width, height }: { x: number; y: number; width: number; height: number }) {
  return <rect x={x + 1} y={y + 1} width={width - 2} height={height - 2} rx={5} className="fill-none stroke-foreground stroke-2" />;
}

// Where an "or" group's dashed lines meet, with an arrow on to its course's box at `targetY`.
function OrPoint({ group: g, targetY, arrow }: { group: GraphGroup; targetY: number; arrow: string }) {
  return (
    <g>
      <path d={`M ${g.x} ${g.orY + OR_RADIUS} L ${g.x} ${targetY}`} className="stroke-muted-foreground" markerEnd={`url(#${arrow})`} />
      <circle cx={g.x} cy={g.orY} r={OR_RADIUS} className="fill-background stroke-muted-foreground" />
      <text x={g.x} y={g.orY} textAnchor="middle" dominantBaseline="central" className="fill-muted-foreground">
        or
      </text>
    </g>
  );
}

// A course's box, colored by its status. The `current` one (the page's) has a ring around it;
// every other course links to its own page, and thickens and underlines when pointed at.
function CourseNode({ node: n, status, current }: { node: GraphNode; status: Status; current: boolean }) {
  const box = (
    <>
      {current && (
        <Ring
          x={n.x - RING_GAP - 1}
          y={n.y - RING_GAP - 1}
          width={NODE_WIDTH + 2 * (RING_GAP + 1)}
          height={NODE_HEIGHT + 2 * (RING_GAP + 1)}
        />
      )}
      <rect
        x={n.x}
        y={n.y}
        width={NODE_WIDTH}
        height={NODE_HEIGHT}
        rx={6}
        className={`${BOX[status]} group-hover:stroke-2 group-focus-visible:stroke-2`}
      />
      <text
        x={n.x + NODE_WIDTH / 2}
        y={n.y + NODE_HEIGHT / 2}
        textAnchor="middle"
        dominantBaseline="central"
        className={`fill-foreground group-hover:underline group-focus-visible:underline ${current ? 'font-semibold' : ''} ${status === 'failed' ? 'line-through' : ''}`}
      >
        {n.code}
      </text>
    </>
  );
  return current ? (
    <g aria-label={`${n.code}, ${LABEL[status]}, this course`} role="img">
      {box}
    </g>
  ) : (
    <Link to={`/courses/${encodeURIComponent(n.code)}`} aria-label={`${n.code}, ${LABEL[status]}`} className="group">
      {box}
    </Link>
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
