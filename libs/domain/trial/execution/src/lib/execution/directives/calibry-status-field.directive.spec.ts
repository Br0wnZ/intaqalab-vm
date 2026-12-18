import { Component, signal } from '@angular/core';
import { render, screen } from '@testing-library/angular';
import { describe, expect, it } from 'vitest';

import type { CalibryCalculationStatus } from '../models';
import { CalibryStatusField } from './calibry-status-field.directive';

@Component({
  imports: [CalibryStatusField],
  template: `
    <div data-testid="target" [intaCalibryStatus]="status()"></div>
  `,
})
class HostComponent {
  readonly status = signal<CalibryCalculationStatus | null | undefined>(undefined);
}

describe('CalibryStatusField', () => {
  it('adds no state attribute when the calculation has not started', async () => {
    await render(HostComponent);

    const target = screen.getByTestId('target');
    expect(target).not.toHaveAttribute('data-calibry-state');
    expect(target).not.toHaveAttribute('aria-busy');
  });

  it('updates the state attribute at runtime when the status changes', async () => {
    const { fixture } = await render(HostComponent);
    const target = screen.getByTestId('target');

    fixture.componentInstance.status.set('PENDING');
    fixture.detectChanges();
    expect(target).toHaveAttribute('data-calibry-state', 'pending');

    fixture.componentInstance.status.set('UP_TO_DATE');
    fixture.detectChanges();
    expect(target).toHaveAttribute('data-calibry-state', 'up-to-date');

    fixture.componentInstance.status.set(undefined);
    fixture.detectChanges();
    expect(target).not.toHaveAttribute('data-calibry-state');
  });

  it('marks the element busy only while calculating', async () => {
    const { fixture } = await render(HostComponent);
    const target = screen.getByTestId('target');

    fixture.componentInstance.status.set('CALCULATING');
    fixture.detectChanges();
    expect(target).toHaveAttribute('aria-busy', 'true');

    fixture.componentInstance.status.set('ERROR');
    fixture.detectChanges();
    expect(target).not.toHaveAttribute('aria-busy');
    expect(target).toHaveAttribute('data-calibry-state', 'error');
  });
});
