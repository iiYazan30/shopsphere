FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY collector.mjs metrics.mjs ./
USER node
CMD ["node", "collector.mjs"]
