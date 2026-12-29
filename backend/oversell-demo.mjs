// The customers of oversell-demo.sh: each registers, puts one piece in the cart, and then all check out together.
const [api, count] = [process.argv[2], Number(process.argv[3])]

async function customer(i) {
  const cookies = new Map()
  const call = async (method, path, body, headers = {}) => {
    const response = await fetch(api + path, {
      method, body: body && JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', 'X-XSRF-TOKEN': cookies.get('XSRF-TOKEN') ?? '',
        Cookie: [...cookies].map(([k, v]) => `${k}=${v}`).join('; '), ...headers },
    })
    for (const line of response.headers.getSetCookie()) {
      const [, name, value] = line.match(/^([^=]+)=([^;]*)/)
      cookies.set(name, value)
    }
    await response.arrayBuffer()
    return response.status
  }
  await call('GET', '/api/auth/me')
  const registered = await call('POST', '/api/auth/register',
    { email: `buyer${i}@example.test`, password: `buyer-number-${i}`, fullName: `Buyer ${i}` })
  if (registered !== 201) throw new Error(`register: ${registered}`)
  await call('GET', '/api/auth/me')
  const added = await call('PUT', '/api/cart/items/1', { quantity: 1 })
  if (added !== 200) throw new Error(`cart: ${added}`)
  const key = crypto.randomUUID()
  return async () => {
    const began = performance.now()
    const status = await call('POST', '/api/checkout',
      { paymentMethod: 'card', expectedTotal: 44.99, city: 'Nablus', countryCode: 'PS' }, { 'Idempotency-Key': key })
    return { status, ms: performance.now() - began }
  }
}

const buyers = []
for (let i = 0; i < count; i += 16) {
  buyers.push(...await Promise.all(Array.from({ length: Math.min(16, count - i) }, (_, j) => customer(i + j))))
}
console.log(`${buyers.length} customers with one piece each in the cart, 100 pieces in stock. All check out now:`)
const began = performance.now()
const answers = await Promise.all(buyers.map(buy => buy()))
const seconds = ((performance.now() - began) / 1000).toFixed(1)
const byStatus = Object.groupBy(answers, answer => answer.status)
for (const [status, list] of Object.entries(byStatus)) {
  const slowest = Math.max(...list.map(answer => answer.ms)).toFixed(0)
  console.log(`  ${status}: ${list.length} customers (slowest answer ${slowest} ms)`)
}
console.log(`  finished in ${seconds} s`)
if (Object.keys(byStatus).some(status => status !== '201' && status !== '409') || byStatus[201]?.length !== 100) process.exit(1)
