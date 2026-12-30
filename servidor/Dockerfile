FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY servidor.mjs bots.mjs ./
COPY api ./api
COPY public ./public
USER node
CMD ["node", "--no-warnings", "servidor.mjs"]
