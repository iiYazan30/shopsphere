import { useParams } from 'react-router'

export function StorePage() {
  const { slug } = useParams<'slug'>()

  return <h1>Store: {slug}</h1>
}
