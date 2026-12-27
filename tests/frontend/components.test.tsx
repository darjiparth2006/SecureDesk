// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  PriorityIndicator,
  SlaStatusIndicator,
  TicketStatusIndicator,
} from '../../src/components/common/StatusDisplay';
import { ToastProvider } from '../../src/components/ui';
import { AuthProvider } from '../../src/contexts/AuthContext';
import { ThemeProvider, useTheme } from '../../src/contexts/ThemeContext';
import { LoginPage } from '../../src/pages/LoginPage';
import { escapeCsvCell } from '../../src/utils/export';
import { computeClientSlaStatus, formatMinutesDuration } from '../../src/utils/sla';

function ThemeProbe() {
  const { theme, resolvedTheme, setTheme, toggleTheme } = useTheme();
  return (
    <div>
      <span data-testid="theme-mode">{theme}</span>
      <span data-testid="resolved-theme">{resolvedTheme}</span>
      <button type="button" onClick={toggleTheme}>
        Toggle Theme
      </button>
      <button type="button" onClick={() => setTheme('dark')}>
        Set Dark
      </button>
      <button type="button" onClick={() => setTheme('light')}>
        Set Light
      </button>
      <button type="button" onClick={() => setTheme('system')}>
        Set System
      </button>
    </div>
  );
}

describe('Frontend SLA & CSV Utilities', () => {
  it('formats minutes into readable durations', () => {
    expect(formatMinutesDuration(45)).toBe('45m');
    expect(formatMinutesDuration(120)).toBe('2h');
    expect(formatMinutesDuration(150)).toBe('2h 30m');
    expect(formatMinutesDuration(2880)).toBe('2d');
  });

  it('evaluates resolved tickets as SLA Met or Resolved Late accurately', () => {
    const met = computeClientSlaStatus({
      status: 'RESOLVED',
      priority: 'HIGH',
      createdAt: '2026-12-26T10:00:00Z',
      dueAt: '2026-12-26T14:00:00Z',
      resolvedAt: '2026-12-26T13:00:00Z',
    });
    expect(met.state).toBe('MET');
    expect(met.label).toBe('SLA Met');

    const late = computeClientSlaStatus({
      status: 'RESOLVED',
      priority: 'CRITICAL',
      createdAt: '2026-12-26T10:00:00Z',
      dueAt: '2026-12-26T11:00:00Z',
      resolvedAt: '2026-12-26T11:30:00Z',
    });
    expect(late.state).toBe('BREACHED');
    expect(late.label).toBe('Resolved Late');
  });

  it('escapes potentially dangerous CSV cell prefixes on the client', () => {
    expect(escapeCsvCell('=HYPERLINK("http://evil")')).toBe(`"'=HYPERLINK(""http://evil"")"`);
    expect(escapeCsvCell('Normal text')).toBe('Normal text');
  });
});

describe('ThemeProvider', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
    document.documentElement.style.colorScheme = '';
  });

  it('defaults to light mode, toggles to dark mode, and persists preference', () => {
    render(
      <ThemeProvider>
        <ThemeProbe />
      </ThemeProvider>
    );

    expect(screen.getByTestId('theme-mode')).toHaveTextContent('light');
    expect(screen.getByTestId('resolved-theme')).toHaveTextContent('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Toggle Theme' }));

    expect(screen.getByTestId('theme-mode')).toHaveTextContent('dark');
    expect(screen.getByTestId('resolved-theme')).toHaveTextContent('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(window.localStorage.getItem('securedesk_theme')).toBe('dark');

    fireEvent.click(screen.getByRole('button', { name: 'Set Light' }));
    expect(screen.getByTestId('theme-mode')).toHaveTextContent('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(window.localStorage.getItem('securedesk_theme')).toBe('light');

    fireEvent.click(screen.getByRole('button', { name: 'Set System' }));
    expect(screen.getByTestId('theme-mode')).toHaveTextContent('system');
    expect(window.localStorage.getItem('securedesk_theme')).toBe('system');
  });

  it('restores saved dark mode preference from localStorage on mount', () => {
    window.localStorage.setItem('securedesk_theme', 'dark');

    render(
      <ThemeProvider>
        <ThemeProbe />
      </ThemeProvider>
    );

    expect(screen.getByTestId('theme-mode')).toHaveTextContent('dark');
    expect(screen.getByTestId('resolved-theme')).toHaveTextContent('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });
});

describe('SecureDesk UI Components', () => {
  it('renders ticket priority, status, and SLA indicators clearly', () => {
    render(
      <div>
        <PriorityIndicator priority="CRITICAL" />
        <TicketStatusIndicator status="IN_PROGRESS" />
        <SlaStatusIndicator state="AT_RISK" label="At Risk" />
      </div>
    );

    expect(screen.getByText('Critical')).toBeInTheDocument();
    expect(screen.getByText('In Progress')).toBeInTheDocument();
    expect(screen.getByText('At Risk')).toBeInTheDocument();
  });

  it('renders the LoginPage with email/password fields and preview workspace option', () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <AuthProvider>
            <ToastProvider>
              <MemoryRouter>
                <LoginPage />
              </MemoryRouter>
            </ToastProvider>
          </AuthProvider>
        </ThemeProvider>
      </QueryClientProvider>
    );

    expect(screen.getByRole('heading', { name: /Sign in/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Email Address/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Password/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sign In/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Return to SecureDesk Dashboard Preview/i })).toBeInTheDocument();
  });
});
