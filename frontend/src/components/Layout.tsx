import type { ReactNode } from 'react';
import { NavLink, Outlet } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { Logo } from './Logo';
import { Button } from './ui';

const icon = (path: string) => (
  <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={path} />
  </svg>
);

const NAV = [
  { to: '/', label: 'Genel bakış', end: true, icon: icon('M4 13h4v7H4zM10 4h4v16h-4zM16 9h4v11h-4z') },
  { to: '/transfer', label: 'Para hareketi', end: false, icon: icon('M4 8h13l-3-3M20 16H7l3 3') },
  { to: '/transactions', label: 'İşlemler', end: false, icon: icon('M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01') },
  { to: '/customers', label: 'Müşteriler', end: false, icon: icon('M16 19v-1a4 4 0 0 0-8 0v1M12 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6M20 19v-1a3 3 0 0 0-2-2.8M17 5.2a3 3 0 0 1 0 5.6') },
  { to: '/reports', label: 'Raporlar', end: false, icon: icon('M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6') },
];

const LOGOUT_ICON = icon('M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10');

export function Layout() {
  const { logout } = useAuth();
  return (
    <div className="min-h-screen md:flex">
      <aside className="bg-flow-dark bg-brand-800 text-cream-100 md:sticky md:top-0 md:flex md:h-screen md:w-64 md:shrink-0 md:flex-col">
        <div className="flex items-center justify-between px-5 py-5">
          <Logo onDark subtitle="Operasyon paneli" />
          <Button variant="inverse" className="md:hidden" onClick={logout}>
            {LOGOUT_ICON}
            Çıkış
          </Button>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-1 md:flex-col md:overflow-visible">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex shrink-0 items-center gap-3 rounded-lg border-l-[3px] px-3 py-2 text-sm font-medium transition ${
                  isActive
                    ? 'border-signal-500 bg-white/10 text-cream-50'
                    : 'border-transparent text-cream-200/80 hover:bg-white/5 hover:text-cream-50'
                }`
              }
            >
              {item.icon}
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="hidden px-3 pb-5 md:block">
          <Button variant="inverse" className="w-full" onClick={logout}>
            {LOGOUT_ICON}
            Çıkış yap
          </Button>
        </div>
      </aside>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 md:px-8 md:py-8">
        <Outlet />
      </main>
    </div>
  );
}

export const PageHeader = ({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) => (
  <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
    <div>
      <h1 className="text-2xl font-semibold tracking-tight text-brand-900">{title}</h1>
      {subtitle && <p className="mt-1 text-sm text-stone-500">{subtitle}</p>}
    </div>
    {actions}
  </div>
);
