'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePathname } from 'next/navigation';
import DraggableFab from '@/components/draggable-fab';
import { useOptionalUser } from '@/components/user-context';
import IrisMark from '@/components/iris/iris-mark';
import { welcomeName } from '@/lib/welcome-name';
import IrisPanel from '@/components/iris/iris-panel';
import { REGION_COOKIE } from '@/lib/market';

// Public auth and help routes have no UserProvider. Read only the market hint.
function publicMarket(intl?: boolean) {
  try {
    const value = document.cookie.split('; ').find(c => c.startsWith(REGION_COOKIE + '='))?.split('=')[1]?.split('.')[0];
    if (value === 'EU') return 'EU';
    if (value === 'US') return 'US';
  } catch { /* Cookies can be unavailable in private browsing. */ }
  return intl ? 'US' : 'IN';
}

// These pages sit outside the student layout. Direct feedback links in old emails still work.
export function PublicIris() {
  const path = usePathname();
  if (!/^\/($|us(\/.*)?$|login$|signup$|forgot-password$|about$|pricing$|refund$|privacy$|terms$|methodology$|glossary$|testimonials$|insights(\/.*)?$)/.test(path)) return null;
  return <IrisLauncher intl={path === '/us' || path.startsWith('/us/')} />;
}

export default function IrisLauncher({ intl, exceptDashboard, completed = 0 }: {
  intl?: boolean; exceptDashboard?: boolean; completed?: number;
}) {
  const path = usePathname();
  const session = useOptionalUser();
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => { setMounted(true); }, []);
  useEffect(() => { setOpen(false); }, [path]);
  if (!mounted || (exceptDashboard && path === '/dashboard') ||
      /^\/(cases\/|admin\b|crm\b|interview-intelligence\/(session|live|room))/.test(path)) return null;
  const signedIn = !!session?.user && !session.user.is_guest;
  const market = session?.market ?? publicMarket(intl);
  function close() {
    setOpen(false);
    requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }));
  }

  return createPortal(
    <>
      <DraggableFab storageKey="mece:fab:iris" initial={{ right: 18 }} className={open ? 'invisible bottom-24 xl:bottom-7' : 'bottom-24 xl:bottom-7'} zIndex={49}>
        <button ref={trigger} type="button" onClick={() => setOpen(true)}
          onPointerDown={e => e.currentTarget.setPointerCapture?.(e.pointerId)}
          aria-label="Ask Iris, MECE support" aria-haspopup="dialog" aria-expanded={open}
          className="iris-launch">
          <IrisMark paused={open} />
          <span><span className="hidden sm:inline">Ask </span>Iris</span>
        </button>
      </DraggableFab>
      {open && (
        <IrisPanel firstName={signedIn ? welcomeName(session?.user?.full_name, session?.user?.name) : null}
          path={path} market={market} signedIn={signedIn} tier={signedIn ? session?.tier : undefined}
          completed={completed} close={close} left={(trigger.current?.getBoundingClientRect().left ?? innerWidth) < innerWidth / 2} />
      )}
    </>, document.body
  );
}
