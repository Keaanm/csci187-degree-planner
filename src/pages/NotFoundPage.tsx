import { Link } from 'react-router';
import { Button } from '@/components/ui/button';

// Any address the planner doesn't have, for example a mistyped link.
export default function NotFoundPage() {
  return (
    <div className="max-w-prose space-y-3 py-6">
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p className="text-muted-foreground">There's no page at this address. Check the link, or go back to your plan.</p>
      <Button asChild>
        <Link to="/">Go to My Plan</Link>
      </Button>
    </div>
  );
}
