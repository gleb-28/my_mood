.PHONY: run build test vet tidy fmt check

run:
	go run ./cmd/api

build:
	go build -o bin/api ./cmd/api

test:
	go test ./...

vet:
	go vet ./...

tidy:
	go mod tidy

fmt:
	gofmt -w .

check:
	@test -z "$$(gofmt -l .)" || (echo "gofmt needed; run 'make fmt'" >&2; gofmt -l .; exit 1)
	go vet ./...
	go test ./...
