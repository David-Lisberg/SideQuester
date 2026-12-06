FROM golang:1.27 AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY backend/ ./backend/
RUN CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -o /out/dailyquester ./backend

FROM gcr.io/distroless/static-debian12
WORKDIR /app
COPY --from=build /out/dailyquester /app/dailyquester
COPY frontend/ /app/frontend/
EXPOSE 10000
ENTRYPOINT ["/app/dailyquester"]
