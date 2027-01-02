/** The rows of a collage: how wide each photo is beside the others in its row. Every row is full. */
const rows: Record<number, number[][]> = {
  1: [[1]],
  2: [[3, 2]],
  3: [[3, 2], [1]],
  4: [
    [3, 2],
    [2, 3],
  ],
  5: [
    [3, 2],
    [1, 1, 1],
  ],
  6: [[3, 2], [1, 1, 1], [1]],
  7: [
    [3, 2],
    [1, 1, 1],
    [1, 1],
  ],
  9: [
    [3, 2],
    [1, 1, 1, 1],
    [1, 1, 1],
  ],
  10: [
    [3, 2],
    [1, 1, 1, 1],
    [2, 3],
    [1, 1],
  ],
};
/** 8 photos have an arrangement of their own, so they are not here. */
export function collageRows(count: number): { at: number; wide: number }[][] {
  let at = 0;
  return (rows[count] ?? []).map((row) => row.map((wide) => ({ at: at++, wide })));
}
