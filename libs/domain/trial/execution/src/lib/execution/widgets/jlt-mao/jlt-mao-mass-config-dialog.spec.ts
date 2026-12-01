import { manualChangeDetection } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatSelectHarness } from '@angular/material/select/testing';
import { provideTestingEnvironment } from '@intaqalab/config';
import { provideTranslateService } from '@ngx-translate/core';
import { render } from '@testing-library/angular';
import { describe, expect, it, vi } from 'vitest';

import { JltMaoAngleUnitEnum as AngleUnitEnum } from '../../models/shot-jlt-mao.models';
import type { JltMaoMassConfigDialogData } from './jlt-mao-mass-config-dialog';
import { JltMaoMassConfigDialog } from './jlt-mao-mass-config-dialog';

const data: JltMaoMassConfigDialogData = {
  serieOptions: [
    { value: 'one', label: 'One' },
    { value: 'two', label: 'Two' },
  ],
  backendShots: {
    one: [{ jltMaoData: { shootingAngleReadOnly: false, fuseGraduationReadOnly: false } }],
    two: [
      { jltMaoData: {} },
      {
        jltMaoData: {
          shootingAngle: 0,
          shootingAngleReadOnly: true,
          fuseGraduation: 3.46,
          fuseGraduationReadOnly: true,
          lineOfFireOrientation: 15,
          lineOfFireOrientationUnit: AngleUnitEnum.DEGREES,
          lineOfFireOrientationReadOnly: true,
        },
      },
    ],
  },
  piquetaOptions: [{ value: '21250', label: 'B-4' }],
  currentPiqueta: null,
  current: {
    velocidadInicial: null,
    distanciaPique: null,
    derivaTabular: null,
    tiempoVuelo: null,
    diferenciaAngular: null,
    anguloTiro: null,
    graduacionEspoleta: null,
    alturaFuncionamiento: null,
    distanciaFuncionamiento: null,
  },
};

describe('JltMaoMassConfigDialog', () => {
  const setup = async () => {
    const close = vi.fn();
    const view = await render(JltMaoMassConfigDialog, {
      providers: [
        provideTestingEnvironment(),
        provideTranslateService(),
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close } },
      ],
    });
    return { ...view, close };
  };

  it('locks fields if any target shot is read-only, including non-first shots', async () => {
    const { fixture, close } = await setup();
    const component = fixture.componentInstance;
    component['formModel'].set({ series: ['one', 'two'], piqueta: '21250' });
    component['velocidadInicialField'].set({ value: '812.345678901', unit: 'm/s' });
    fixture.detectChanges();
    await fixture.whenStable();
    expect(component['piquetaReadOnly']()).toBe(true);
    expect(component['massForm'].piqueta().disabled()).toBe(true);
    await manualChangeDetection(async () => {
      fixture.detectChanges();
      const picket = await TestbedHarnessEnvironment.loader(fixture).getHarness(
        MatSelectHarness.with({
          label: 'TRIAL_EXECUTION.WIDGETS.JLT_MAO.PIQUETA_LABEL',
        }),
      );
      expect(await picket.isDisabled()).toBe(true);
    });
    expect(component['anguloTiroReadOnly']()).toBe(true);
    expect(component['graduacionEspoletaReadOnly']()).toBe(true);
    component.apply();
    expect(close).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'apply',
        series: ['one', 'two'],
        anguloTiro: undefined,
        graduacionEspoleta: undefined,
        diferenciaAngular: undefined,
      }),
    );
    expect(close.mock.calls[0][0]).not.toHaveProperty('picketId');
    expect(close.mock.calls[0][0]).not.toHaveProperty('orientation');
  });

  it('allows angular-difference-only configuration without requiring client-side OLT calculation', async () => {
    const { fixture, close } = await setup();
    const component = fixture.componentInstance;
    component['formModel'].set({ series: ['one'], piqueta: '21250' });
    component['diferenciaAngularField'].set({ value: '3.46123456789', unit: AngleUnitEnum.MILS });
    expect(component['canApply']()).toBe(true);
    component.apply();
    expect(close).toHaveBeenCalledWith(
      expect.objectContaining({
        picketId: 21250,
        diferenciaAngular: { value: '3.46123456789', unit: AngleUnitEnum.MILS },
      }),
    );
    expect(close.mock.calls[0][0]).not.toHaveProperty('orientation');
  });

  it('requires loaded target data and at least one editable value', async () => {
    const { fixture, close } = await setup();
    fixture.componentInstance.apply();
    fixture.componentInstance['formModel'].set({ series: ['missing'], piqueta: null });
    fixture.componentInstance['velocidadInicialField'].set({ value: '800', unit: 'm/s' });
    fixture.componentInstance.apply();
    expect(close).not.toHaveBeenCalled();
  });

  it('retains the entered OLT precision and unit without calculating a replacement', async () => {
    const { fixture, close } = await setup();
    fixture.componentInstance['formModel'].set({ series: ['one'], piqueta: null });
    fixture.componentInstance.onOltChanged({ value: '3.46123456789', unit: AngleUnitEnum.DEGREES });
    fixture.componentInstance.onOltChanged({ value: '3.46123456789', unit: AngleUnitEnum.DEGREES });
    fixture.componentInstance.apply();
    expect(close).toHaveBeenCalledWith(
      expect.objectContaining({
        orientation: {
          seriesIds: ['one'],
          lineOfFireOrientation: 3.46123456789,
          lineOfFireOrientationUnit: AngleUnitEnum.DEGREES,
        },
      }),
    );
  });
});
