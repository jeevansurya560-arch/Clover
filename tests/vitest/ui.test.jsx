// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { AuthScreen } from '../../apps/web/components/AuthScreen.jsx';
import { ErrorBanner, EmptyState } from '../../apps/web/components/ui/Primitives.jsx';

const mockUseRoomSync = vi.fn();
vi.mock('../../apps/web/lib/context.jsx', () => ({
  useRoomSync: () => mockUseRoomSync()
}));

describe('RoomSync UI Component Tests (Dreamhouse Arcade)', () => {
  beforeEach(() => {
    mockUseRoomSync.mockReturnValue({
      login: vi.fn(),
      register: vi.fn(),
      demoSwitch: vi.fn(),
      demoProfiles: [
        { id: '1', full_name: 'Aman', avatar_url: 'avatar-aman' },
        { id: '2', full_name: 'Riya', avatar_url: 'avatar-riya' },
        { id: '3', full_name: 'You (Alex)', avatar_url: 'avatar-you' }
      ]
    });
  });

  it('renders AuthScreen with Dreamhouse Arcade copy, Sign In / Create Account tabs, and demo access', () => {
    render(<AuthScreen />);
    expect(screen.getByText('Clover')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign In' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create Account' })).toBeInTheDocument();
    expect(screen.getByText('Aman')).toBeInTheDocument();
    expect(screen.getByText('Riya')).toBeInTheDocument();
  });

  it('renders ErrorBanner with retry action and EmptyState cleanly', () => {
    const onRetry = vi.fn();
    render(
      <div>
        <ErrorBanner error="Network offline" onRetry={onRetry} />
        <EmptyState title="Nothing here" description="Add an item to begin." />
      </div>
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Network offline');
    expect(screen.getByRole('button', { name: /Retry/i })).toBeInTheDocument();
    expect(screen.getByText('Nothing here')).toBeInTheDocument();
  });
});
