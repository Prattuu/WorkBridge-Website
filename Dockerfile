FROM node:20-alpine

WORKDIR /app

# Install production dependencies first for fast Docker layer caching
COPY backend/package*.json ./backend/
RUN npm --prefix backend ci --omit=dev

# Copy backend API + static frontend portals
COPY backend ./backend
COPY frontend ./frontend

RUN mkdir -p /app/backend/uploads /app/backend/backups

ENV NODE_ENV=production
ENV PORT=3000

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "backend/server.js"]
