import { Component, computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { ExecutionStore } from '../../../+state/execution.store';
import { WidgetStateService } from '../../services/widget-state.service';
import type { ShotFormLock, ShotSelectionGetter } from './shot-form-lock';
import { injectShotFormLock } from './shot-form-lock';

@Component({
  template: '',
})
class TestHostComponent {
  readonly selection = signal<ShotSelectionGetter>({ serie: null, disparo: null });
  readonly lock: ShotFormLock = injectShotFormLock(() => this.selection());
}

@Component({
  template: '',
})
class UnfiredShotsTestHostComponent {
  readonly selection = signal<ShotSelectionGetter>({ serie: null, disparo: null });
  readonly lock: ShotFormLock = injectShotFormLock({
    selectedSerieId: () => this.selection().serie,
    selectedShotId: () => this.selection().disparo,
    allowUnfiredShots: true,
  });
}

@Component({ template: '' })
class PreparationTestHostComponent {
  readonly selection = signal<ShotSelectionGetter>({ serie: null, disparo: null });
  readonly lock = injectShotFormLock({
    selectedSerieId: () => this.selection().serie,
    selectedShotId: () => this.selection().disparo,
    allowBeforeExecution: true,
  });
}

describe('injectShotFormLock', () => {
  function setup(
    options?: {
      activeSerieId?: string | null;
      activeShotId?: string | null;
      isTrialReadOnly?: boolean;
      isExecutionStarted?: boolean;
      allowBeforeExecution?: boolean;
      progress?: {
        series: Array<{
          seriesId: string;
          shots: Array<{ shotId: string; status?: string | null }>;
        }>;
      } | null;
    },
    allowUnfiredShots = false,
  ) {
    const activeSerieId = signal<string | null>(options?.activeSerieId ?? 's-1');
    const activeShotId = signal<string | null>(options?.activeShotId ?? 'sh-1');
    const isTrialReadOnly = signal<boolean>(options?.isTrialReadOnly ?? false);
    const isExecutionStarted = signal<boolean>(options?.isExecutionStarted ?? true);
    const executionProgress = signal(
      options?.progress ?? {
        series: [
          {
            seriesId: 's-1',
            shots: [
              { shotId: 'sh-1', status: 'ACTIVE' },
              { shotId: 'sh-2', status: 'FIRED' },
              { shotId: 'sh-3', status: 'PENDING' },
            ],
          },
        ],
      },
    );

    const executionCapabilities = computed(() => {
      const readOnly = isTrialReadOnly();
      return {
        canEditSetup: !readOnly,
        canUpdateParticipatingEquipment: !readOnly,
        canRegisterNewShots: !readOnly,
        canBrowseShots: true,
        canConfirmShotSelection: !readOnly,
        canFireShot: !readOnly,
        canEditExecutedShots: !readOnly,
        isReadOnly: readOnly,
      };
    });

    const mockStore = {
      activeSerieId: activeSerieId.asReadonly(),
      activeShotId: activeShotId.asReadonly(),
      executionCapabilities,
      isExecutionStarted: isExecutionStarted.asReadonly(),
      executionProgress: executionProgress.asReadonly(),
    };

    TestBed.configureTestingModule({
      providers: [{ provide: ExecutionStore, useValue: mockStore }, WidgetStateService],
    });

    const fixture = options?.allowBeforeExecution
      ? TestBed.createComponent(PreparationTestHostComponent)
      : allowUnfiredShots
        ? TestBed.createComponent(UnfiredShotsTestHostComponent)
        : TestBed.createComponent(TestHostComponent);
    const host = fixture.componentInstance;
    const widgetState = TestBed.inject(WidgetStateService);

    return { fixture, host, widgetState, mockStore, isExecutionStarted };
  }

  it('allows opt-in preparation without an active execution and relocks pending shots after start', () => {
    const { fixture, host, isExecutionStarted } = setup({ allowBeforeExecution: true, isExecutionStarted: false });
    host.selection.set({ serie: 's-1', disparo: 'sh-3' });
    fixture.detectChanges();
    expect(host.lock.readOnly()).toBe(false);
    expect(host.lock.shotStatus()).toBe('PENDIENTE');

    isExecutionStarted.set(true);
    fixture.detectChanges();
    expect(host.lock.readOnly()).toBe(true);
  });

  it.each([
    { serie: null, disparo: null },
    { serie: 's-1', disparo: null },
    { serie: 's-1', disparo: 'sh-2' },
  ])('blocks missing or FIRED selections before execution: $serie / $disparo', (selection) => {
    const { fixture, host } = setup({ allowBeforeExecution: true, isExecutionStarted: false });
    host.selection.set(selection);
    fixture.detectChanges();
    expect(host.lock.readOnly()).toBe(true);
  });

  it('does not bypass read-only capabilities for opt-in preparation', () => {
    const { fixture, host } = setup({
      allowBeforeExecution: true,
      isExecutionStarted: false,
      isTrialReadOnly: true,
    });
    host.selection.set({ serie: 's-1', disparo: 'sh-3' });
    fixture.detectChanges();
    expect(host.lock.readOnly()).toBe(true);
  });

  it('preserves explicit historical editing for widgets allowing pre-execution data', () => {
    const { fixture, host } = setup({ allowBeforeExecution: true });
    host.selection.set({ serie: 's-1', disparo: 'sh-2' });
    fixture.detectChanges();
    expect(host.lock.readOnly()).toBe(true);
    expect(host.lock.canEnableHistoricalEdit()).toBe(true);
    host.lock.enableHistoricalEdit();
    expect(host.lock.readOnly()).toBe(false);
  });

  it('keeps form active by default for current in-progress shot', () => {
    const { fixture, host } = setup();

    host.selection.set({ serie: 's-1', disparo: 'sh-1' });
    fixture.detectChanges();

    expect(host.lock.isCurrentShot()).toBe(true);
    expect(host.lock.readOnly()).toBe(false);
    expect(host.lock.canEnableHistoricalEdit()).toBe(false);
    expect(host.lock.shotStatus()).toBe('EN_CURSO');
  });

  it('locks executed shot by default and allows enabling edit', () => {
    const { fixture, host } = setup();

    host.selection.set({ serie: 's-1', disparo: 'sh-2' });
    fixture.detectChanges();

    expect(host.lock.isCurrentShot()).toBe(false);
    expect(host.lock.isHistoricalFiredShot()).toBe(true);
    expect(host.lock.readOnly()).toBe(true);
    expect(host.lock.canEnableHistoricalEdit()).toBe(true);
    expect(host.lock.shotStatus()).toBe('EJECUTADA');

    host.lock.enableHistoricalEdit();
    fixture.detectChanges();

    expect(host.lock.readOnly()).toBe(false);
    expect(host.lock.canEnableHistoricalEdit()).toBe(false);
  });

  it('keeps pending shot disabled without edit permission', () => {
    const { fixture, host } = setup();

    host.selection.set({ serie: 's-1', disparo: 'sh-3' });
    fixture.detectChanges();

    expect(host.lock.isCurrentShot()).toBe(false);
    expect(host.lock.isUnexecutedShot()).toBe(true);
    expect(host.lock.readOnly()).toBe(true);
    expect(host.lock.canEnableHistoricalEdit()).toBe(false);
    expect(host.lock.shotStatus()).toBe('PENDIENTE');
  });

  it('allows editing pending shots when unfired-shot editing is enabled', () => {
    const { fixture, host } = setup({ isExecutionStarted: false }, true);

    host.selection.set({ serie: 's-1', disparo: 'sh-3' });
    fixture.detectChanges();

    expect(host.lock.isUnexecutedShot()).toBe(true);
    expect(host.lock.readOnly()).toBe(false);
    expect(host.lock.canEnableHistoricalEdit()).toBe(false);
    expect(host.lock.shotStatus()).toBe('PENDIENTE');
  });

  it('keeps FIRED shots read-only when unfired-shot editing is enabled', () => {
    const { fixture, host } = setup(undefined, true);

    host.selection.set({ serie: 's-1', disparo: 'sh-2' });
    fixture.detectChanges();

    expect(host.lock.isHistoricalFiredShot()).toBe(true);
    expect(host.lock.readOnly()).toBe(true);
    expect(host.lock.canEnableHistoricalEdit()).toBe(false);
    expect(host.lock.shotStatus()).toBe('EJECUTADA');
  });

  it('keeps unfired shots read-only when setup editing is not permitted', () => {
    const { fixture, host } = setup({ isTrialReadOnly: true }, true);

    host.selection.set({ serie: 's-1', disparo: 'sh-3' });
    fixture.detectChanges();

    expect(host.lock.readOnly()).toBe(true);
  });

  it('locks all shots when trial is in read-only mode', () => {
    const { fixture, host } = setup({ isTrialReadOnly: true });

    host.selection.set({ serie: 's-1', disparo: 'sh-2' });
    fixture.detectChanges();

    expect(host.lock.readOnly()).toBe(true);
    expect(host.lock.canEnableHistoricalEdit()).toBe(false);
  });

  it('automatically locks back when selection changes', () => {
    const { fixture, host } = setup();

    host.selection.set({ serie: 's-1', disparo: 'sh-2' });
    fixture.detectChanges();

    host.lock.enableHistoricalEdit();
    fixture.detectChanges();
    expect(host.lock.readOnly()).toBe(false);

    host.selection.set({ serie: 's-1', disparo: 'sh-1' });
    fixture.detectChanges();
    expect(host.lock.readOnly()).toBe(false); // Current shot is active

    host.selection.set({ serie: 's-1', disparo: 'sh-2' });
    fixture.detectChanges();
    expect(host.lock.readOnly()).toBe(true); // Re-locked
  });

  it('automatically locks back when widget state save completes', async () => {
    const { fixture, host, widgetState } = setup();

    host.selection.set({ serie: 's-1', disparo: 'sh-2' });
    fixture.detectChanges();

    host.lock.enableHistoricalEdit();
    fixture.detectChanges();
    expect(host.lock.readOnly()).toBe(false);

    await widgetState.saveAllDirtyForms();
    fixture.detectChanges();

    expect(host.lock.readOnly()).toBe(true);
    expect(host.lock.canEnableHistoricalEdit()).toBe(true);
  });

  it('marks active shot as PENDIENTE when execution is not started', () => {
    const { fixture, host } = setup({ isExecutionStarted: false });

    host.selection.set({ serie: 's-1', disparo: 'sh-1' });
    fixture.detectChanges();

    expect(host.lock.isCurrentShot()).toBe(false);
    expect(host.lock.shotStatus()).toBe('PENDIENTE');
    expect(host.lock.statusLabel()).toBe('Pendiente');
    expect(host.lock.statusClass()).toBe('bg-slate-100 text-slate-700');
    expect(host.lock.readOnly()).toBe(true);
  });
});
