import { Link } from 'react-router'
import type { PlacedOrder } from '../../api/types'
import { DataTable, type TableColumn } from '../../components/DataTable'
import { money } from '../../money'
import { OrderDate, statusWords } from './OrdersPage'

type DashboardOrder = Omit<PlacedOrder, 'id'> & {
  id: number | string
  itemCount: number
  customerName: string
  createdAt?: string
}

export function DashboardOrdersTable({ caption, rows, ordersPath }: {
  caption: string
  rows: DashboardOrder[]
  ordersPath?: string
}) {
  const columns: TableColumn<DashboardOrder>[] = [
    { id: 'order', heading: 'Order', cell: row => ordersPath
      ? <Link to={`${ordersPath}/${row.id}`}>{row.orderNumber}</Link>
      : row.orderNumber },
    { id: 'customer', heading: 'Customer', cell: row => row.customerName },
    { id: 'status', heading: 'Status', cell: row => statusWords(row.status) },
    { id: 'items', heading: 'Products', cell: row => row.itemCount, numeric: true },
    { id: 'total', heading: 'Total', cell: row => money(row.total, row.currency), numeric: true },
  ]
  if (ordersPath) columns.splice(1, 0, {
    id: 'date', heading: 'Date', cell: row => row.createdAt && <OrderDate value={row.createdAt} />,
  })
  return <DataTable caption={caption} columns={columns} rows={rows} rowKey={row => row.id} />
}
