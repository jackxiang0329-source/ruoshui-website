import type { Table } from 'mdast'
import { plainText } from './plainReplyText.js'

export function tableFields(table: Table): string[][] {
  const size = Math.max(0, ...table.children.map((row) => row.children.length))
  return table.children.map((row) =>
    Array.from({ length: size }, (_, index) => {
      const cell = row.children[index]
      return cell ? plainText(cell).trim() : ''
    })
  )
}

// Spreadsheet programs may evaluate formula-like values when a file is opened or text is pasted.
const spreadsheetCell = (cell: string) => {
  const formulaLike = /^[\s\uFEFF]*[=+\-@]/.test(cell) && !/^[+-]?\d+(?:\.\d+)?$/.test(cell)
  return formulaLike ? "'" + cell : cell
}

export const tableTsv = (rows: string[][]) =>
  rows
    .map((row) => row.map((cell) => spreadsheetCell(cell.replace(/[\t\r\n]+/g, ' '))).join('\t'))
    .join('\n')

const csvCell = (cell: string) => '"' + spreadsheetCell(cell).replaceAll('"', '""') + '"'

export const tableCsv = (rows: string[][]) =>
  '\uFEFF' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n'
