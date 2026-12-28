# 轻后端镜像：零 npm 依赖（node:http + node:sqlite + node:crypto）
FROM node:22-alpine
WORKDIR /app
COPY app.mjs index.mjs ./
ENV NODE_ENV=production PORT=8787 DB_PATH=/data/starbond.sqlite
VOLUME ["/data"]
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8787/api/health || exit 1
USER node
CMD ["node", "index.mjs"]
