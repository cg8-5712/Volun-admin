FROM golang:1.26.4-alpine AS api-build
ARG GOPROXY=https://proxy.golang.org,direct
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY cmd ./cmd
COPY internal ./internal
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/api ./cmd/api

FROM alpine:3.22 AS api
RUN apk add --no-cache ca-certificates tzdata && adduser -D -u 10001 app
WORKDIR /app
COPY --from=api-build --chmod=0555 /out/api /app/api
USER 10001:10001
EXPOSE 8080
ENTRYPOINT ["/app/api"]

FROM node:24-bookworm-slim AS web-build
WORKDIR /src
COPY web/package.json web/yarn.lock web/.yarnrc ./
RUN yarn install --frozen-lockfile --non-interactive
COPY web/index.html web/tsconfig.json web/vite.config.ts web/postcss.config.js web/tailwind.config.js ./
COPY web/src ./src
RUN yarn build

FROM nginxinc/nginx-unprivileged:1.28-alpine AS web
COPY --from=web-build /src/dist /usr/share/nginx/html
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
USER root
RUN sed -i -e 's/X-Forwarded-Proto https;/X-Forwarded-Proto $scheme;/' \
    -e '/External TLS entry is always HTTPS/d' /etc/nginx/conf.d/default.conf
USER 101
EXPOSE 8080
