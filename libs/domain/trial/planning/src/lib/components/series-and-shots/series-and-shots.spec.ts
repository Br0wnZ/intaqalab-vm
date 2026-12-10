import type { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { MatDialog } from '@angular/material/dialog';
import { MatExpansionPanelHarness } from '@angular/material/expansion/testing';
import { By } from '@angular/platform-browser';
import { provideTestingEnvironment } from '@intaqalab/config';
import {
  TEST_CONSTANTS,
  createMockMatDialog,
  createMockPlanningGeneralDataStore,
  createMockSeriesAndShotsStore,
  createSeries,
} from '@intaqalab/utils';
import { provideTranslateService } from '@ngx-translate/core';
import { render, screen, waitFor, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';

import { PlanningGeneralDataStore } from '../../+state/planning-general-data.store';
import { SeriesAndShotsStore } from '../../+state/series-and-shots.store';
import type { Serie } from '../../utils-models/series-and-shots.model';
import { SeriesAndShots } from './series-and-shots';

describe('SeriesAndShots', () => {
  let mockPlanningStore: ReturnType<typeof createMockPlanningGeneralDataStore>;
  let mockSeriesStore: ReturnType<typeof createMockSeriesAndShotsStore>;
  let mockDialog: ReturnType<typeof createMockMatDialog>;

  const createSeriesData = (count = 3, shotsPerSerie = 2): Serie[] =>
    createSeries(count, shotsPerSerie).map((serie, index) => ({
      id: `${serie.id}`,
      name: `${serie.name}`,
      shotQuantity: serie.shots.length,
      executionOrder: index + 1,
      observations: `${serie.observations}`,
      shots: serie.shots.map((shot) => ({
        id: `${shot.id}`,
        globalNumber: shot.globalNumber,
        observation: shot.observation,
      })),
    }));

  const runSetup = async (
    series: Serie[] = createSeriesData(3, 2),
    fireTrialId: string | null = TEST_CONSTANTS.IDS.TRIAL.DEFAULT,
  ) => {
    mockPlanningStore = createMockPlanningGeneralDataStore({
      fireTrialId: fireTrialId ?? undefined,
      fireTrial: { status: 'planned', code: 'TRIAL-2025-001' },
    });
    mockSeriesStore = createMockSeriesAndShotsStore({
      series,
      fireTrialId: fireTrialId ?? undefined,
    });

    mockDialog = createMockMatDialog({ defaultResult: null });

    const user = userEvent.setup();

    const view = await render(SeriesAndShots, {
      providers: [
        provideTestingEnvironment(),
        { provide: PlanningGeneralDataStore, useValue: mockPlanningStore },
        { provide: MatDialog, useValue: mockDialog },
        provideTranslateService(),
      ],
      componentProviders: [{ provide: SeriesAndShotsStore, useValue: mockSeriesStore }],
    });

    const container = view.fixture.nativeElement as HTMLElement;
    const loader = TestbedHarnessEnvironment.loader(view.fixture);

    return { user, view, container, loader };
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const expandPanelByIndex = async (loader: HarnessLoader, index: number) => {
    const panels = await loader.getAllHarnesses(MatExpansionPanelHarness);
    expect(panels.length).toBeGreaterThan(index);
    await panels[index].expand();
    return panels[index];
  };

  describe('Initial rendering', () => {
    it('should render the section title heading', async () => {
      await runSetup();
      expect(screen.getByText('TRIAL-2025-001')).toBeInTheDocument();
    });

    it('should render the create series button', async () => {
      await runSetup();
      expect(screen.getByText('TRIAL_PLANNING.SERIES_AND_SHOTS_SECTION.CREATE_SERIE_BUTTON')).toBeInTheDocument();
    });

    it('should render the table headers', async () => {
      await runSetup();
      expect(screen.getByText(/SERIES_TABLE.SERIE_NAME/i)).toBeInTheDocument();
      expect(screen.getByText(/SERIES_TABLE.EXECUTION_ORDER/i)).toBeInTheDocument();
      expect(screen.getByText(/SERIES_TABLE.OBSERVATIONS/i)).toBeInTheDocument();
      expect(screen.getByText(/SERIES_TABLE.ACTIONS/i)).toBeInTheDocument();
    });

    it('should render all series names', async () => {
      await runSetup();
      expect(screen.getByText('Serie A')).toBeInTheDocument();
      expect(screen.getByText('Serie B')).toBeInTheDocument();
      expect(screen.getByText('Serie C')).toBeInTheDocument();
    });

    it('should render actions for each series', async () => {
      await runSetup();
      const seriesNames = ['Serie A', 'Serie B', 'Serie C'];
      const seriesHeaders = seriesNames.map((name) => screen.getByRole('button', { name: new RegExp(name) }));

      expect(seriesHeaders.flatMap((header) => within(header).getAllByLabelText(/COMMONS\.EDIT|Editar/i))).toHaveLength(
        3,
      );
      expect(
        seriesHeaders.flatMap((header) => within(header).getAllByLabelText(/COMMONS\.DELETE|Eliminar/i)),
      ).toHaveLength(3);
      expect(screen.getAllByTitle(/COMMONS\.DRAG_TO_REORDER|Arrastrar para reordenar/i)).toHaveLength(3);
    });
  });

  it('should prevent changing observations for executed shots in execution modification mode', async () => {
    const series = createSeriesData(1, 1);
    const firstSerie = series[0];
    const firstShot = firstSerie?.shots[0];
    if (!firstSerie || !firstShot) throw new Error('Expected a series with one shot');

    const { view } = await runSetup(series);
    const component = view.fixture.componentInstance;
    view.fixture.componentRef.setInput('detectPlanningChanges', true);
    view.fixture.componentRef.setInput('executedShotIds', [firstShot.id]);
    view.fixture.detectChanges();
    await waitFor(() => expect(component.shotsSets()?.length).toBe(1));

    component.onShotObservationChange(firstSerie.id, firstShot.id, 'Edited observation');

    expect(component.shotsSets()?.[0]?.shots[0]?.observation).toBe(firstShot.observation);
  });

  it('should allow changing a non-fired shot when another shot in the same series has fired', async () => {
    const series = createSeriesData(1, 2);
    const firstSerie = series[0];
    const firedShot = firstSerie?.shots[0];
    const pendingShot = firstSerie?.shots[1];
    if (!firstSerie || !firedShot || !pendingShot) throw new Error('Expected two shots in the series');

    const { view } = await runSetup(series);
    const component = view.fixture.componentInstance;
    view.fixture.componentRef.setInput('detectPlanningChanges', true);
    view.fixture.componentRef.setInput('executedShotIds', [firedShot.id]);
    view.fixture.detectChanges();
    await waitFor(() => expect(component.shotsSets()?.length).toBe(1));

    component.onShotObservationChange(firstSerie.id, firedShot.id, 'Fired edit');
    component.onShotObservationChange(firstSerie.id, pendingShot.id, 'Unfired edit');

    expect(component.shotsSets()?.[0]?.shots[0]?.observation).toBe(firedShot.observation);
    expect(component.shotsSets()?.[0]?.shots[1]?.observation).toBe('Unfired edit');
  });

  describe('Data interactions', () => {
    it('should load series on initialization', async () => {
      await runSetup();
      expect(mockSeriesStore.loadSeries).toHaveBeenCalled();
    });

    it('should not load series if trialId is missing', async () => {
      await runSetup([], null);
      expect(mockSeriesStore.loadSeries).not.toHaveBeenCalled();
      expect(screen.queryByText('Serie A')).not.toBeInTheDocument();
    });
  });

  describe('Expansion Panels', () => {
    it('should expand a panel', async () => {
      const { loader } = await runSetup();
      const panel = await expandPanelByIndex(loader, 0);

      expect(await panel.isExpanded()).toBe(true);
    });

    it('should collapse a previously expanded panel', async () => {
      const { loader } = await runSetup();
      const panel = await expandPanelByIndex(loader, 0);
      expect(await panel.isExpanded()).toBe(true);

      await panel.collapse();
      expect(await panel.isExpanded()).toBe(false);
    });

    it('should set openSerieId when opening a panel', async () => {
      const { view, loader } = await runSetup();
      await expandPanelByIndex(loader, 0);

      const instance = view.fixture.componentInstance as SeriesAndShots;
      expect(instance.openSerieId()).toBe('1');
    });
  });

  describe('Series Management', () => {
    it('should open create series dialog', async () => {
      const { user } = await runSetup();
      const createButton = screen.getByRole('button', {
        name: /TRIAL_PLANNING\.SERIES_AND_SHOTS_SECTION\.CREATE_SERIE_BUTTON/i,
      });

      await user.click(createButton);

      expect(mockDialog.open).toHaveBeenCalledWith(
        expect.any(Function),
        expect.objectContaining({
          data: expect.objectContaining({ isEditing: false }),
        }),
      );
    });

    it('should open edit series dialog', async () => {
      const { user } = await runSetup();
      const editButtons = screen.getAllByLabelText(/COMMONS\.EDIT|Editar/i);

      await user.click(editButtons[0]);

      expect(mockDialog.open).toHaveBeenCalledWith(
        expect.any(Function),
        expect.objectContaining({
          data: expect.objectContaining({
            isEditing: true,
            name: 'Serie A',
          }),
        }),
      );
    });

    it('should open delete series dialog on click', async () => {
      const { user } = await runSetup();
      const deleteButtons = screen.getAllByLabelText(/COMMONS\.DELETE|Eliminar/i);

      await user.click(deleteButtons[0]);

      expect(mockDialog.open).toHaveBeenCalled();
    });
  });

  describe('Shot Management', () => {
    it('should show shot table when series is expanded', async () => {
      const { loader } = await runSetup();
      const panel = await expandPanelByIndex(loader, 0);

      const content = await panel.getTextContent();
      expect(content).toContain('TRIAL_PLANNING.SERIES_AND_SHOTS_SECTION.SERIES_SHOTS');
    });

    it('should call addShotToSerie when clicking add shot button', async () => {
      const { user, view, loader } = await runSetup();
      await expandPanelByIndex(loader, 0);

      const expandedPanelDe = view.fixture.debugElement.query(By.css('mat-expansion-panel.mat-expanded'));
      expect(expandedPanelDe).not.toBeNull();

      const addShotButton = within(expandedPanelDe.nativeElement as HTMLElement).getByRole('button', {
        name: /TRIAL_PLANNING\.SERIES_AND_SHOTS_SECTION\.ADD_SHOT_BUTTON/i,
      });

      await user.click(addShotButton);

      expect(mockSeriesStore.addShotToSerie).toHaveBeenCalledWith({ serieId: '1' });
    });

    it('should allow editing a shot observation', async () => {
      const { view, loader } = await runSetup();
      await expandPanelByIndex(loader, 0);

      await waitFor(() => {
        expect(view.fixture.debugElement.query(By.css('mat-expansion-panel.mat-expanded'))).not.toBeNull();
      });

      const expandedPanelDe = view.fixture.debugElement.query(By.css('mat-expansion-panel.mat-expanded'));
      const panelQueries = within(expandedPanelDe.nativeElement as HTMLElement);

      const editButtons = panelQueries.getAllByTitle(/COMMONS\.EDIT|Editar/i);
      expect(editButtons.length).toBeGreaterThan(0);
      await userEvent.setup().click(editButtons[0]);
      view.fixture.detectChanges();

      await waitFor(() => {
        const saveButton = panelQueries.getByTitle(/COMMONS\.SAVE|Guardar/i);
        expect(saveButton).toBeInTheDocument();
      });

      const inputDe = expandedPanelDe.query(By.css('input:not([disabled])'));
      expect(inputDe).not.toBeNull();
      const input = inputDe.nativeElement as HTMLInputElement;

      const user = userEvent.setup();
      await user.clear(input);
      await user.type(input, 'New Observation');
      view.fixture.detectChanges();

      const saveButton = panelQueries.getByTitle(/COMMONS\.SAVE|Guardar/i);
      await user.click(saveButton);
      view.fixture.detectChanges();

      expect(mockSeriesStore.updateShot).toHaveBeenCalledWith(
        expect.objectContaining({
          shotId: '1',
          observation: 'New Observation',
        }),
      );
    });

    it('should show empty state when no shots exist', async () => {
      const emptySeries = createSeriesData(1, 0);
      emptySeries[0].shots = [];
      emptySeries[0].shotQuantity = 0;

      const { loader } = await runSetup(emptySeries);
      const panel = await expandPanelByIndex(loader, 0);

      const content = await panel.getTextContent();
      expect(content).toContain('NOT_SHOTS_IN_SERIE');
    });

    it('should disable shot deletion and show tooltip when series has a single shot', async () => {
      const singleShotSeries = createSeriesData(1, 1);
      const { user, view, loader } = await runSetup(singleShotSeries);
      await expandPanelByIndex(loader, 0);

      const expandedPanelDe = view.fixture.debugElement.query(By.css('mat-expansion-panel.mat-expanded'));
      expect(expandedPanelDe).not.toBeNull();

      const panelQueries = within(expandedPanelDe.nativeElement as HTMLElement);
      const deleteButtons = panelQueries.getAllByLabelText(/COMMONS\.DELETE|Eliminar/i);
      const shotDeleteButton = deleteButtons.find((button) => button.hasAttribute('disabled'));

      expect(shotDeleteButton).toBeDefined();
      const disabledBtnDe = expandedPanelDe
        .queryAll(By.css('button[disabled]'))
        .find((de) => de.nativeElement === shotDeleteButton);
      const hoverTarget = disabledBtnDe?.parent?.nativeElement as HTMLElement;
      expect(hoverTarget).toBeDefined();

      await user.hover(hoverTarget);

      expect(
        panelQueries.getByText('TRIAL_PLANNING.SERIES_AND_SHOTS_SECTION.SINGLE_SHOT_DELETE_TOOLTIP'),
      ).toBeInTheDocument();

      await user.click(shotDeleteButton as HTMLElement);

      expect(mockDialog.open).not.toHaveBeenCalled();
    });
  });
});
