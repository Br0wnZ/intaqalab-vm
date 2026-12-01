import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { injectExecutionEndpoint } from '@intaqalab/config';
import type { FireTrial } from '@intaqalab/models';
import { firstValueFrom } from 'rxjs';

import type { CalibryProcedure, CalibryProcedureCalculation } from '../../../execution/models';
import { executionTrialUrl } from '../shared/execution-endpoints';

@Service()
export class CalibryCalculationService {
  readonly #http = inject(HttpClient);
  readonly #executionUrl = injectExecutionEndpoint();

  async recalculateCalibryCalculation(
    fireTrialId: FireTrial['id'],
    procedure: CalibryProcedure,
  ): Promise<CalibryProcedureCalculation> {
    const calculations = await firstValueFrom(
      this.#http.post<CalibryProcedureCalculation[]>(
        executionTrialUrl(this.#executionUrl, fireTrialId, 'calibry-calculation'),
        null,
        { params: { procedure } },
      ),
    );
    const calculation = calculations[0];
    if (!calculation || calculation.procedure !== procedure) {
      throw new Error('Invalid Calibry calculation response');
    }
    return calculation;
  }
}
