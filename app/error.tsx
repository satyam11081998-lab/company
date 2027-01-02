'use client';
import { useEffect, useState } from 'react';
import { reportFault } from '@/lib/user-errors';
import { pageContext } from '@/lib/incident-types';
import { Button } from '@/components/ui/button';
import Link from 'next/link';

export default function ErrorBoundary({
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
    void reportFault('page', undefined, false, pageContext(error, 'boundary')).then(ok => { if (active) setNotified(ok); });
    return () => { active = false; };
  }, [error]);
  return (
    <div className="flex flex-col items-center justify-center min-h-[calc(100vh-64px)] px-6 py-24 text-center">
      <h1 className="text-6xl font-serif font-bold text-navy mb-6">Something went wrong</h1>
      <p className="text-lg text-muted-foreground mb-8 max-w-md">
        <span role="status">{notified ? "We've notified the team. " : ""}Please try again in a moment.</span>
      </p>
      <div className="flex gap-4">
        <Button onClick={() => reset()} variant="outline">Try again</Button>
        <Link href="/">
          <Button className="bg-primary text-white hover:bg-primary-hover">Return Home</Button>
        </Link>
      </div>
    </div>
  );
}
