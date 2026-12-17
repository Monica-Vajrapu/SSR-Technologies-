import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { BrandMark } from './BrandMark';
import type { AuthUser } from '../../shared/types';

export type PublicRoute =
  | { name: 'catalog' }
  | { name: 'course'; courseId: number }
  | { name: 'membership-info' }
  | { name: 'login' }
  | { name: 'register' }
  | { name: 'membership-offer' }
  | { name: 'checkout' }
  | { name: 'dashboard' }
  | { name: 'membership-card' }
  | { name: 'admin-login' }
  | { name: 'admin-dashboard' };

interface TopBarProps {
  route: PublicRoute;
  user: AuthUser | null;
  onNavigate: (route: PublicRoute) => void;
  onLogout: () => void;
}

export function TopBar({ route, user, onNavigate, onLogout }: TopBarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const isStudent = user?.role === 'student';

  const navClick = (target: PublicRoute) => {
    setMobileOpen(false);
    onNavigate(target);
  };

  const linkClass = (active: boolean) =>
    `text-sm font-medium transition-colors whitespace-nowrap shrink-0 pb-0.5 border-b-2 ${
      active
        ? 'text-indigo-950 border-indigo-900'
        : 'text-slate-600 border-transparent hover:text-slate-950 hover:border-slate-300'
    }`;

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line brand logo */}
        <button
          type="button"
          onClick={() => navClick({ name: 'catalog' })}
          aria-label="SSR Technologies Home"
          className="flex items-center text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-900 rounded-md whitespace-nowrap shrink-0"
        >
          <BrandMark height={40} />
        </button>

        {/* Zone 2: 4 concise single-line nav links (NEVER any admin links for students) */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7"
        >
          <button
            type="button"
            onClick={() => navClick({ name: 'catalog' })}
            className={linkClass(route.name === 'catalog' || route.name === 'course')}
          >
            Courses
          </button>

          {isStudent ? (
            <>
              <button
                type="button"
                onClick={() => navClick({ name: 'dashboard' })}
                className={linkClass(route.name === 'dashboard')}
              >
                Dashboard
              </button>
              <button
                type="button"
                onClick={() =>
                  navClick(user.hasMembership ? { name: 'membership-card' } : { name: 'checkout' })
                }
                className={linkClass(
                  route.name === 'membership-card' || route.name === 'checkout'
                )}
              >
                {user.hasMembership ? 'Membership Card' : 'Buy Membership'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onLogout();
                }}
                className={linkClass(false)}
              >
                Sign Out
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => navClick({ name: 'membership-info' })}
                className={linkClass(route.name === 'membership-info')}
              >
                Membership
              </button>
              <button
                type="button"
                onClick={() => navClick({ name: 'login' })}
                className={linkClass(route.name === 'login')}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => navClick({ name: 'register' })}
                className={linkClass(route.name === 'register')}
              >
                Register
              </button>
            </>
          )}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          {isStudent ? (
            <button
              type="button"
              onClick={() => navClick({ name: 'dashboard' })}
              className="hidden sm:inline-flex items-center justify-center px-4 py-2 text-sm font-medium text-white bg-indigo-900 rounded-lg hover:bg-indigo-950 transition-colors whitespace-nowrap shrink-0 max-w-[180px]"
            >
              <span className="truncate">{user.name.split(' ')[0]}’s Portal</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() =>
                navClick(route.name === 'register' ? { name: 'login' } : { name: 'register' })
              }
              className="hidden sm:inline-flex items-center justify-center px-4 py-2 text-sm font-medium text-white bg-indigo-900 rounded-lg hover:bg-indigo-950 transition-colors whitespace-nowrap shrink-0"
            >
              {route.name === 'register' ? 'Sign In' : 'Get Started'}
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile menu drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-2">
          <button
            type="button"
            onClick={() => navClick({ name: 'catalog' })}
            className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-800 hover:bg-slate-50"
          >
            Courses
          </button>
          {isStudent ? (
            <>
              <button
                type="button"
                onClick={() => navClick({ name: 'dashboard' })}
                className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-800 hover:bg-slate-50"
              >
                Dashboard
              </button>
              <button
                type="button"
                onClick={() =>
                  navClick(user.hasMembership ? { name: 'membership-card' } : { name: 'checkout' })
                }
                className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-800 hover:bg-slate-50"
              >
                {user.hasMembership ? 'Membership Card' : 'Buy Membership (₹500)'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onLogout();
                }}
                className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-rose-700 hover:bg-rose-50"
              >
                Sign Out
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => navClick({ name: 'membership-info' })}
                className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-800 hover:bg-slate-50"
              >
                Membership Card (₹500)
              </button>
              <button
                type="button"
                onClick={() => navClick({ name: 'login' })}
                className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-800 hover:bg-slate-50"
              >
                Student Sign In
              </button>
              <button
                type="button"
                onClick={() => navClick({ name: 'register' })}
                className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-indigo-900 bg-indigo-50/70"
              >
                Online Student Registration
              </button>
            </>
          )}
        </div>
      )}
    </header>
  );
}
