FROM golang:1.23 AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -o /out/dailyquester .

FROM gcr.io/distroless/static-debian12
WORKDIR /app
COPY --from=build /out/dailyquester /app/dailyquester
COPY *.html *.css *.js /app/
EXPOSE 10000
ENTRYPOINT ["/app/dailyquester"]
