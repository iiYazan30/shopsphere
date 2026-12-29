export function signInPath({ pathname, search, hash }: { pathname: string; search: string; hash: string }) {
  return `/signin?next=${encodeURIComponent(pathname + search + hash)}`
}
