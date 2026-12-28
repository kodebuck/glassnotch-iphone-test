module glassnotch-test

go 1.26.0

require (
	github.com/quic-go/quic-go v0.66.0
	github.com/quic-go/webtransport-go v0.14.0
)

require (
	github.com/dunglas/httpsfv v1.1.1 // indirect
	github.com/quic-go/qpack v0.6.0 // indirect
	golang.org/x/crypto v0.54.0 // indirect
	golang.org/x/net v0.56.0 // indirect
	golang.org/x/sys v0.47.0 // indirect
	golang.org/x/text v0.40.0 // indirect
)

replace (
	go.yaml.in/yaml/v3 => github.com/yaml/go-yaml/v3 v3.0.5
	golang.org/x/crypto => github.com/golang/crypto v0.54.0
	golang.org/x/net => github.com/golang/net v0.56.0
	golang.org/x/sync => github.com/golang/sync v0.22.0
	golang.org/x/sys => github.com/golang/sys v0.47.0
	golang.org/x/text => github.com/golang/text v0.40.0
)
