FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY src ./src
USER node
EXPOSE 4000
HEALTHCHECK --interval=15s --timeout=5s --retries=3 CMD wget -qO- --header='content-type: application/json' --post-data='{"query":"{__typename}"}' http://localhost:4000/ || exit 1
CMD ["node", "src/index.js"]
