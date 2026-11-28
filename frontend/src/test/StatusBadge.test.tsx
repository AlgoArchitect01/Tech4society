// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import React from 'react';
import { render, screen } from '@testing-library/react';
import { StatusBadge } from '../components/common/StatusBadge';

describe('StatusBadge Component', () => {
  it('renders normal status with appropriate styling', () => {
    render(<StatusBadge status="NORMAL" />);
    expect(screen.getByText('Normal')).toBeDefined();
  });

  it('renders critical congestion status', () => {
    render(<StatusBadge status="CRITICAL" />);
    expect(screen.getByText('Critical')).toBeDefined();
  });

  it('renders busy waiting status', () => {
    render(<StatusBadge status="BUSY" />);
    expect(screen.getByText('Busy')).toBeDefined();
  });

  it('renders custom label when provided', () => {
    render(<StatusBadge status="NORMAL" label="All Counters Active" />);
    expect(screen.getByText('All Counters Active')).toBeDefined();
  });
});
