'use client';
import { useEffect, useState } from 'react';
import { reportFault } from '@/lib/user-errors';
import { pageContext } from '@/lib/incident-types';
import { Button } from '@/components/ui/button';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [notified, setNotified] = useState(false);
  useEffect(() => {
    let active = true;
    setNotified(false);
    void reportFault('page', undefined, false, pageContext(error, 'global boundary')).then(ok => { if (active) setNotified(ok); });
    return () => { active = false; };
  }, [error]);
  return (
    <html>
      <body>
        <div className="flex flex-col items-center justify-center min-h-screen px-6 py-24 text-center bg-background">
          <h1 className="text-6xl font-serif font-bold text-navy mb-6">Something went wrong</h1>
          <p className="text-lg text-muted-foreground mb-8 max-w-md">
            <span role="status">{notified ? "We've notified the team. " : ""}Please try again in a moment.</span>
          </p>
          <Button onClick={() => reset()} className="bg-primary text-white hover:bg-primary-hover">Reload Page</Button>
        </div>
      </body>
    </html>
  );
}
