# Optional build method. Railpack is the default. If needed configure the
# hosting service to use this Dockerfile path with repository root context.
FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY src ./src
COPY public ./public
RUN mkdir -p /app/data /app/backups && chown -R node:node /app
ENV NODE_ENV=production HOST=0.0.0.0
USER node
EXPOSE 3000
CMD ["node","src/index.js"]
