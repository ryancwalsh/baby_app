/**
 * A row of a list being reordered by dragging, as it was measured when the drag began.
 */
export type MeasuredRow = { readonly height: number; readonly key: string; readonly top: number };

/**
 * Where every row of a list being dragged belongs, worked out from where the rows were when the drag began. The list itself is not reordered until the finger lifts: the dragged row follows the finger and the others slide out of its way, each by `offsets`. Measuring only the starting layout means a row never moves under the finger that is judging where it goes, which is what made the rows flicker back and forth.
 *
 * The dragged row goes after every other row whose middle its own middle has passed.
 */
export function getDragLayout({ draggedKey, offsetY, rows }: { readonly draggedKey: string; readonly offsetY: number; readonly rows: readonly MeasuredRow[] }) {
  const draggedRow = rows.find((row) => row.key === draggedKey);
  const otherRows = rows.filter((row) => row.key !== draggedKey);
  const offsets = new Map<string, number>();
  let orderedRows = [...rows];

  if (draggedRow !== undefined) {
    const draggedMiddle = draggedRow.top + draggedRow.height / 2 + offsetY;
    const passedCount = otherRows.filter((row) => row.top + row.height / 2 < draggedMiddle).length;

    orderedRows = [...otherRows.slice(0, passedCount), draggedRow, ...otherRows.slice(passedCount)];
  }

  const [firstRow, secondRow] = rows;
  const gap = firstRow !== undefined && secondRow !== undefined ? secondRow.top - firstRow.top - firstRow.height : 0;
  let nextTop = firstRow?.top ?? 0;

  for (const row of orderedRows) {
    offsets.set(row.key, row.key === draggedKey ? offsetY : nextTop - row.top);
    nextTop += row.height + gap;
  }

  return { offsets, order: orderedRows.map((row) => row.key) };
}
