// What a tick at a column of a sheet writes into Columns of its TableFile. Pure: table-columns.tsx draws it.
import { columnLine, FIRST_COLUMNS, readColumns, sameName } from '@artlux/ix-contracts';
import type { Edit, GraphNode, GraphPath, Id, Value } from '@artlux/ix-contracts';
import type { CanvasApi } from './api.ts';

const linesOf = (text: Value | undefined): string => readColumns(text).columns.map(c => columnLine(c.column, c.kind)).join('\n');
/** Columns with this one, or without it. `line`: as the file has it, `Year: number`. What the author wrote for another column stays. */
export function tickColumn(text: Value | undefined, line: string): string {
  const { column } = readColumns(line).columns[0]!, { columns } = readColumns(text), rest = columns.filter(c => sameName(c.column) !== sameName(column));
  return [...rest.map(c => columnLine(c.column, c.kind)), ...(rest.length === columns.length ? [line] : [])].join('\n');
}
/** Another file for a node that has no columns yet: it gets the first ones. */
export async function takeTable(api: CanvasApi, columns: (file: string) => Promise<readonly string[]>, path: GraphPath, id: Id, node: GraphNode, file: string): Promise<void> {
  const l = linesOf(node.set?.Columns) ? [] : await columns(file).catch(() => []);
  api.send([{ do: 'setSetting', graph: path, id, name: 'File', value: file }, ...(l.length ? [{ do: 'setSetting', graph: path, id, name: 'Columns', value: l.slice(0, FIRST_COLUMNS).join('\n') } as Edit] : [])]);
}
