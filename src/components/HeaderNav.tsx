/**
 * @file src/components/HeaderNav.tsx
 * Editorial header for HireProof.
 * Displays text wordmark "HireProof" (no logo emoji, no shield icon),
 * links: How it works, Scam reports, Check an offer, and Sign in (or user menu if signed in).
 * Active page is subtly underlined.
 */

import React from 'react';
import type { AuthSession } from '../types';

export type AppView = 'landing' | 'check' | 'candidate_my_offers' | 'hr' | 'auditor' | 'companies' | 'auth';

interface HeaderNavProps {
  session: AuthSession | null;
  activeView: AppView;
  onNavigate: (view: AppView, anchor?: string) => void;
  onSignOut: () => void;
  isSessionExpiringSoon: boolean;
  onExtendSession: () => void;
}

export const HeaderNav: React.FC<HeaderNavProps> = ({
  session,
  activeView,
  onNavigate,
  onSignOut,
  isSessionExpiringSoon,
  onExtendSession,
}) => {
  const user = session?.user;

  const handleHowItWorksClick = () => {
    onNavigate('landing', 'how-it-works');
  };

  return (
    <header className="app-header">
      {/* Idle Session Warning Banner */}
      {isSessionExpiringSoon && (
        <div className="session-warning-bar" role="alert" aria-live="assertive">
          <div className="session-warning-content">
            <span>Your session is about to expire due to inactivity.</span>
            <button
              type="button"
              className="btn-editorial-sm btn-editorial-outline"
              onClick={onExtendSession}
            >
              Stay signed in
            </button>
          </div>
        </div>
      )}

      {/* Sample Session Banner */}
      {session?.isSample && (
        <div className="sample-session-bar" role="status">
          <div className="sample-session-content">
            <span className="sample-pill">Sample evaluation session</span>
            <span>
              Acting as {user?.fullName} ({user?.accountType === 'hr' ? `HR for ${user.company}` : 'Candidate'}). Changes are local.
            </span>
          </div>
        </div>
      )}

      <div className="header-container">
        {/* Brand: Plain text wordmark "HireProof" without icons */}
        <div className="brand-wordmark-wrapper">
          <button
            type="button"
            className="brand-wordmark-btn"
            onClick={() => onNavigate('landing')}
          >
            HireProof
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="header-nav-links" aria-label="Main navigation">
          <button
            type="button"
            className="nav-link-editorial"
            onClick={handleHowItWorksClick}
          >
            How it works
          </button>

          <button
            type="button"
            className={`nav-link-editorial ${activeView === 'auditor' ? 'is-active' : ''}`}
            onClick={() => onNavigate('auditor')}
          >
            Scam reports
          </button>

          <button
            type="button"
            className={`nav-link-editorial ${activeView === 'companies' ? 'is-active' : ''}`}
            onClick={() => onNavigate('companies')}
          >
            Companies
          </button>

          <button
            type="button"
            className={`nav-link-editorial ${activeView === 'check' ? 'is-active' : ''}`}
            onClick={() => onNavigate('check')}
          >
            Check an offer
          </button>

          {user?.accountType === 'candidate' && (
            <button
              type="button"
              className={`nav-link-editorial ${activeView === 'candidate_my_offers' ? 'is-active' : ''}`}
              onClick={() => onNavigate('candidate_my_offers')}
            >
              My offers
            </button>
          )}

          {user?.accountType === 'hr' && (
            <button
              type="button"
              className={`nav-link-editorial ${activeView === 'hr' ? 'is-active' : ''}`}
              onClick={() => onNavigate('hr')}
            >
              {user.company ? `${user.company} HR` : 'HR portal'}
            </button>
          )}

          {/* User Account / Sign In */}
          {user ? (
            <div className="header-user-menu">
              <span className="header-user-label">
                <strong>{user.fullName}</strong>
                <span className="header-user-role">
                  {user.accountType === 'hr' ? ` (${user.company || 'HR'})` : ' (Candidate)'}
                </span>
              </span>
              <button
                type="button"
                className="editorial-signout-btn"
                onClick={onSignOut}
              >
                Sign out
              </button>
            </div>
          ) : (
            <button
              type="button"
              className={`nav-link-editorial ${activeView === 'auth' ? 'is-active' : ''}`}
              onClick={() => onNavigate('auth')}
            >
              Sign in
            </button>
          )}
        </nav>
      </div>
    </header>
  );
};
