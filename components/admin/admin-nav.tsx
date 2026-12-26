'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard, MessageSquareQuote, Users, Megaphone, FileText,
  FolderLock, Flag, Sparkles, Activity, BadgeCheck, BarChart3,
  UsersRound, TicketPercent, Award, Cpu, Bot, Rocket, Globe, ClipboardCheck, Contact,
  Swords, MailCheck, CreditCard,
} from 'lucide-react';

const SECTIONS: { href: string; label: string; icon: React.FC<{ className?: string }> }[] = [
  { href: '/admin', label: 'Operations', icon: LayoutDashboard },
  { href: '/crm', label: 'CRM', icon: Contact },
  { href: '/crm/m/contacts', label: 'Users → CRM', icon: UsersRound },
  { href: '/admin/us-market', label: 'US & Europe', icon: Globe },
  { href: '/admin/usd-demo', label: 'USD checkout check', icon: CreditCard },
  { href: '/admin/journeys', label: 'Analytics', icon: BarChart3 },
  { href: '/admin/coupons', label: 'Coupons', icon: TicketPercent },
  { href: '/admin/status', label: 'Status', icon: Activity },
  { href: '/admin/ai-providers', label: 'AI providers', icon: Cpu },
  { href: '/admin/agentic', label: 'Agentic AI', icon: Bot },
  { href: '/admin/arena', label: 'Interviewer arena', icon: Swords },
  { href: '/admin/prep-copilot', label: 'Prep Copilot', icon: Sparkles },
  { href: '/admin/interview-intelligence', label: 'Interview Intelligence', icon: ClipboardCheck },
  { href: '/admin/growth', label: 'Growth (SEO)', icon: Rocket },
  { href: '/admin/certificates', label: 'Certificates', icon: Award },
  { href: '/admin/testimonials', label: 'Testimonials', icon: MessageSquareQuote },
  { href: '/admin/endorsements', label: 'Endorsements', icon: BadgeCheck },
  { href: '/admin/team', label: 'Who builds MECE', icon: Users },
  { href: '/admin/cases', label: 'Cases', icon: Sparkles },
  { href: '/admin/broadcast', label: 'Broadcast', icon: Megaphone },
  { href: '/admin/daily-email', label: 'Daily email', icon: MailCheck },
  { href: '/admin/decks', label: 'Deck Vault', icon: FolderLock },
  { href: '/crm/m/cases?view=feedback', label: 'Feedback → CRM', icon: Flag },
];

export default function AdminNav() {
  const pathname = usePathname();

  return (
    <nav className="space-y-0.5">
      {SECTIONS.map(({ href, label, icon: Icon }) => {
        // Exact match for /admin; prefix match for the rest.
        const active = href === '/admin' ? pathname === '/admin' : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            className={`flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors ${
              active ? 'bg-muted font-semibold text-navy' : 'text-muted-foreground hover:bg-muted/40 hover:text-foreground'
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className="truncate">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
