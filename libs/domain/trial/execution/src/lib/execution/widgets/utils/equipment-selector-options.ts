export function zipEquipmentSelectionRows<T>(
  selectionsByCategory: readonly (readonly T[])[],
): Array<Array<T | undefined>> {
  const rowCount = Math.max(0, ...selectionsByCategory.map((selections) => selections.length));
  return Array.from({ length: rowCount }, (_, index) => selectionsByCategory.map((selections) => selections[index]));
}

export function uniqueEquipmentSelectorOptions<T extends { value: string }>(options: readonly T[]): T[] {
  const seen = new Set<string>();
  return options.filter((option) => {
    if (seen.has(option.value)) return false;
    seen.add(option.value);
    return true;
  });
}
