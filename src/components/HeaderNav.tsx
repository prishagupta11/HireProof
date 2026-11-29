/**
 * @file src/components/HeaderNav.tsx
 * Modern, high-contrast, sticky navigation bar for HireProof.
 * Displays wordmark "HireProof", live system trust metrics,
 * semantic navigation links, instant Demo Guest Mode for hackathon judges,
 * Google profile avatar, role switcher, and sign-out controls.
 */

import React from 'react';
import type { AuthSession, AccountType } from '../types';

export type AppView = 'landing' | 'check' | 'candidate_my_offers' | 'hr' | 'auditor' | 'auth';

export interface TrustStats {
  verifiedCount: number;
  fraudBlockedCount: number;
  blacklistedCount: number;
}

interface HeaderNavProps {
  session: AuthSession | null;
  activeView: AppView;
  onNavigate: (view: AppView, anchor?: string) => void;
  onSignOut: () => void;
  isSessionExpiringSoon: boolean;
  onExtendSession: () => void;
  trustStats?: TrustStats;
  onSwitchRole?: (role: AccountType, company?: string) => void;
  onSignInWithGoogle?: () => void;
  onSignInAsGuest?: (role?: AccountType) => void;
}

export const HeaderNav: React.FC<HeaderNavProps> = ({
  session,
  activeView,
  onNavigate,
  onSignOut,
  isSessionExpiringSoon,
  onExtendSession,
  trustStats = { verifiedCount: 18, fraudBlockedCount: 7, blacklistedCount: 14 },
  onSwitchRole,
  onSignInWithGoogle,
  onSignInAsGuest,
}) => {
  const user = session?.user;

  const handleHowItWorksClick = () => {
    onNavigate('landing', 'how-it-works');
  };

  const handleToggleRole = () => {
    if (!onSwitchRole || !user) return;
    const nextRole: AccountType = user.accountType === 'candidate' ? 'hr' : 'candidate';
    onSwitchRole(nextRole, nextRole === 'hr' ? 'Google' : undefined);
    onNavigate(nextRole === 'hr' ? 'hr' : 'check');
  };

  return (
    <header className="app-header sticky-header" role="banner">
      {/* Idle Session Warning Banner */}
      {isSessionExpiringSoon && (
        <div className="session-warning-bar" role="alert" aria-live="assertive">
          <div className="session-warning-content">
            <span>Your session is about to expire due to inactivity.</span>
            <button
              type="button"
              className="btn-editorial-sm btn-editorial-outline"
              onClick={onExtendSession}
              aria-label="Stay signed in and extend session"
            >
              Stay signed in
            </button>
          </div>
        </div>
      )}

      {/* Guest / Evaluation Session Banner */}
      {(session?.isSample || session?.isGuest) && (
        <div className="sample-session-bar" role="status" aria-label="Active evaluation mode">
          <div className="sample-session-content">
            <span className="sample-pill">
              {session.isGuest ? 'Judge Demo Mode' : 'Evaluation Session'}
            </span>
            <span className="sample-desc">
              Acting as <strong>{user?.fullName}</strong> ({user?.accountType === 'hr' ? `Corporate HR for ${user.company || 'Google'}` : 'Candidate'}).
              You can explore all roles freely.
            </span>
            {onSwitchRole && (
              <button
                type="button"
                className="btn-pill-switch"
                onClick={handleToggleRole}
                aria-label={`Switch role to ${user?.accountType === 'candidate' ? 'HR Verifier' : 'Candidate'}`}
              >
                Switch to {user?.accountType === 'candidate' ? '🏢 HR Verifier' : '👤 Candidate'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Live System Trust Statistics Bar */}
      <div className="trust-stats-strip" aria-label="System Trust Statistics">
        <div className="trust-stats-container">
          <span className="trust-stat-item">
            <span className="stat-bullet stat-emerald" aria-hidden="true" />
            <strong className="stat-number">{trustStats.verifiedCount}</strong> Verified Offers
          </span>
          <span className="stat-divider" aria-hidden="true">/</span>
          <span className="trust-stat-item">
            <span className="stat-bullet stat-rose" aria-hidden="true" />
            <strong className="stat-number">{trustStats.fraudBlockedCount}</strong> Fraud Blocked
          </span>
          <span className="stat-divider" aria-hidden="true">/</span>
          <span className="trust-stat-item">
            <span className="stat-bullet stat-amber" aria-hidden="true" />
            <strong className="stat-number">{trustStats.blacklistedCount}</strong> Scams Blacklisted
          </span>
          <span className="trust-stat-badge" title="Cryptographically verified recruitment ecosystem">
            Firebase Google Auth Active
          </span>
        </div>
      </div>

      <div className="header-container">
        {/* Brand: Plain text wordmark "HireProof" */}
        <div className="brand-wordmark-wrapper">
          <button
            type="button"
            className="brand-wordmark-btn"
            onClick={() => onNavigate('landing')}
          >
            HireProof
          </button>
          <span className="brand-live-tag">LIVE</span>
        </div>

        {/* Semantic Navigation Links */}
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
            className={`nav-link-editorial ${activeView === 'check' ? 'is-active' : ''}`}
            onClick={() => onNavigate('check')}
          >
            Check an offer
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
            className={`nav-link-editorial ${activeView === 'hr' ? 'is-active' : ''}`}
            onClick={() => onNavigate('hr')}
          >
            {user?.accountType === 'hr' ? (user.company ? `${user.company} HR` : 'HR Portal') : 'HR Portal'}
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

          {/* User Account / Sign In / Demo Guest Controls */}
          {user ? (
            <div className="header-user-menu" aria-label="User profile">
              {/* Profile Photo or Initials */}
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.fullName}
                  className="header-user-avatar"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="header-user-initials" aria-hidden="true">
                  {user.fullName.charAt(0).toUpperCase()}
                </div>
              )}

              <div className="header-user-info">
                <span className="header-user-name" title={user.email}>
                  {user.fullName}
                </span>
                <span className="header-role-badge">
                  {user.isGoogle && <span className="google-indicator">G</span>}
                  {user.accountType === 'hr' ? (user.company || 'HR') : 'Candidate'}
                </span>
              </div>

              {/* Quick Role Toggle for Google & Guest Evaluators */}
              {onSwitchRole && (
                <button
                  type="button"
                  className="btn-switch-role-inline"
                  onClick={handleToggleRole}
                  title={`Switch to ${user.accountType === 'candidate' ? 'HR Verifier' : 'Candidate'}`}
                  aria-label={`Switch role to ${user.accountType === 'candidate' ? 'HR Verifier' : 'Candidate'}`}
                >
                  ⇄ {user.accountType === 'candidate' ? 'HR View' : 'Candidate View'}
                </button>
              )}

              <button
                type="button"
                className="editorial-signout-btn"
                onClick={onSignOut}
                aria-label="Sign out of HireProof"
              >
                Sign out
              </button>
            </div>
          ) : (
            <div className="header-guest-cta-group">
              {/* 1-Click Demo Guest Button for Judges */}
              {onSignInAsGuest && (
                <button
                  type="button"
                  className="btn-guest-instant"
                  onClick={() => onSignInAsGuest('candidate')}
                  title="Explore all 3 roles instantly with zero login required"
                  aria-label="Continue as Demo Guest without login"
                >
                  ⚡ Demo Guest
                </button>
              )}

              {/* Sign in with Google quick button */}
              {onSignInWithGoogle && (
                <button
                  type="button"
                  className="btn-google-nav"
                  onClick={onSignInWithGoogle}
                  aria-label="Sign in with Google"
                >
                  <svg className="google-g-icon" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                  </svg>
                  <span>Google</span>
                </button>
              )}

              <button
                type="button"
                className={`nav-link-editorial ${activeView === 'auth' ? 'is-active' : ''}`}
                onClick={() => onNavigate('auth')}
              >
                Sign in
              </button>
            </div>
          )}
        </nav>
      </div>
    </header>
  );
};
