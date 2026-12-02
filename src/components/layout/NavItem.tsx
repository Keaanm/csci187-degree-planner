import { NavLink } from 'react-router';
import { cn } from '@/lib/utils';
import { TOUCH_TARGET } from '@/lib/touchTarget';

export default function NavItem({ to, children }: { to: string; children: string }) {
  return (
    <NavLink
      to={to}
      end={to === '/'}
      className={({ isActive }) =>
        cn(TOUCH_TARGET, 'text-sm text-muted-foreground hover:text-foreground', isActive && 'font-medium text-foreground')
      }
    >
      {children}
    </NavLink>
  );
}
