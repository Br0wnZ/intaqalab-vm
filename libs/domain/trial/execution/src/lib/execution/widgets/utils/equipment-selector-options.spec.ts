import { describe, expect, it } from 'vitest';

import { uniqueEquipmentSelectorOptions, zipEquipmentSelectionRows } from './equipment-selector-options';

describe('equipment selector option helpers', () => {
  it('should pair equipment selections by configuration index instead of producing a cartesian product', () => {
    const radarSelections = ['radar-1', 'radar-2'];
    const antennaSelections = ['antenna-1', 'antenna-2'];

    expect(zipEquipmentSelectionRows([radarSelections, antennaSelections])).toEqual([
      ['radar-1', 'antenna-1'],
      ['radar-2', 'antenna-2'],
    ]);
  });

  it('should preserve missing configuration slots while zipping categories', () => {
    const radarSelections = ['radar-1', 'radar-2'];
    const antennaSelections = ['antenna-1'];

    expect(zipEquipmentSelectionRows([radarSelections, antennaSelections])).toEqual([
      ['radar-1', 'antenna-1'],
      ['radar-2', undefined],
    ]);
  });

  it('should keep only the first option for each composite equipment value', () => {
    const options = [
      { value: 'radar-1|antenna-1', label: 'First label' },
      { value: 'radar-1|antenna-1', label: 'Duplicate label' },
      { value: 'radar-2|antenna-2', label: 'Second configuration' },
    ];

    expect(uniqueEquipmentSelectorOptions(options)).toEqual([options[0], options[2]]);
  });
});
