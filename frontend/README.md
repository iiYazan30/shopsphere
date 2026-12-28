# ShopSphere frontend

Use Node.js 24 and npm. Run these commands from `frontend/`.

```sh
npm install
npm run dev
npm run build
npm test
```

The dev server listens on port 5173 and proxies `/api` to
`http://localhost:8081`. Set `API_PROXY_TARGET` in your environment or
`.env.local` to override the backend URL. The build checks types and writes
to `dist/`. The tests run once.
