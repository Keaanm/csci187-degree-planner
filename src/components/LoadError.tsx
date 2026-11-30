import { CircleAlert } from 'lucide-react';
import { getErrorMessage } from 'react-error-boundary';
import type { FallbackProps } from 'react-error-boundary';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

// Shown when a page's data can't load, usually because the server can't be reached.
export default function LoadError({ error, resetErrorBoundary }: FallbackProps) {
  return (
    <div className="mx-auto max-w-xl px-4 py-10">
      <Alert variant="destructive">
        <CircleAlert />
        <AlertTitle>Couldn't load this page</AlertTitle>
        <AlertDescription className="space-y-3">
          <p>
            {(getErrorMessage(error) ?? 'Something went wrong').replace(/\.$/, '')}. Check your internet connection, then
            try again.
          </p>
          <Button variant="outline" onClick={resetErrorBoundary}>
            Try again
          </Button>
        </AlertDescription>
      </Alert>
    </div>
  );
}
