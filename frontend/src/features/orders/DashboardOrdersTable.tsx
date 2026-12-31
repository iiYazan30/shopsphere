import { Link } from 'react-router'
import type { PlacedOrder } from '../../api/types'
import { DataTable, type TableColumn } from '../../components/DataTable'
import { money } from '../../money'
import { OrderDate, StatusBadge } from './OrdersPage'

type DashboardOrder = PlacedOrder & {
  itemCount: number
  customerName: string
  createdAt: string
}

export function DashboardOrdersTable({ caption, rows, ordersPath }: {
  caption: string
  rows: DashboardOrder[]
  ordersPath: string
}) {
  const columns: TableColumn<DashboardOrder>[] = [
    { id: 'order', heading: 'Order', cell: row => <Link to={`${ordersPath}/${row.id}`}>{row.orderNumber}</Link> },
    { id: 'date', heading: 'Date', cell: row => <OrderDate value={row.createdAt} /> },
    { id: 'customer', heading: 'Customer', cell: row => row.customerName },
    { id: 'status', heading: 'Status', cell: row => <StatusBadge status={row.status} /> },
    { id: 'items', heading: 'Products', cell: row => row.itemCount, numeric: true },
    { id: 'total', heading: 'Total', cell: row => money(row.total, row.currency), numeric: true },
  ]
  return <DataTable caption={caption} columns={columns} rows={rows} rowKey={row => row.id} />
}
