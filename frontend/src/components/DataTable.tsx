import { useId, type Key, type ReactNode } from 'react'

export type TableColumn<Row> = {
  id: string
  heading: string
  cell: (row: Row) => ReactNode
  numeric?: boolean
}

type DataTableProps<Row> = {
  caption: string
  columns: readonly TableColumn<Row>[]
  rows: readonly Row[]
  rowKey: (row: Row) => Key
}

export function DataTable<Row>({ caption, columns, rows, rowKey }: DataTableProps<Row>) {
  const captionId = useId()

  // The roles stay written out because phones show the rows as cards, and `display` would drop the table's meaning.
  return (
    <div className="table-scroll" role="region" aria-labelledby={captionId} tabIndex={0}>
      <table role="table">
        <caption id={captionId}>{caption}</caption>
        <thead role="rowgroup">
          <tr role="row">
            {columns.map(column => (
              <th key={column.id} role="columnheader" scope="col" className={column.numeric ? 'end' : undefined}>{column.heading}</th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map(row => (
            <tr key={rowKey(row)} role="row">
              {columns.map(column => (
                <td key={column.id} role="cell" data-label={column.heading} className={column.numeric ? 'end number' : undefined}>{column.cell(row)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
