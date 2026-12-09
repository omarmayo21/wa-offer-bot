FROM node:22-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY src ./src
RUN mkdir -p /data && chown -R node:node /data /app
ENV IN_DOCKER=1 QR_HOST=0.0.0.0 QR_PORT=3000 DATA_DIR=/data TZ=Africa/Cairo
VOLUME /data
USER node
CMD ["node", "src/index.js"]
