// The PC's side of the iPhone test for GlassNotch 1.1.
//
// It offers made-up data (never a file of yours) to a phone on the same network over WebTransport: QUIC with TLS 1.3. The
// phone gets this PC's certificate fingerprint and a one-time secret from the code it scans, so it only talks to this PC,
// and this PC only answers that phone. Close the window to stop it.
package main

import (
	"bufio"
	"context"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	_ "embed"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"log"
	"math/big"
	"net"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"time"

	"github.com/quic-go/quic-go"
	"github.com/quic-go/quic-go/http3"
	"github.com/quic-go/webtransport-go"
)

//go:embed qrcode.js
var qrcode string

//go:embed pc.html
var pcPage string

const mib = 1 << 20

var (
	port   = flag.Int("port", 51774, "UDP port for the phone")
	site   = flag.String("page", "https://kodebuck.github.io/glassnotch-iphone-test/", "where the phone's page lives")
	quiet  = flag.Bool("no-browser", false, "don't open the page with the code")
	self   = flag.Bool("self", false, "only this PC can connect: for checking the sender itself")
	secret = random(16)

	mu     sync.Mutex
	recent []string
)

func random(n int) string {
	b := make([]byte, n)
	if _, err := rand.Read(b); err != nil {
		panic(err)
	}
	return base64.RawURLEncoding.EncodeToString(b)
}

func say(format string, a ...any) {
	line := time.Now().Format("15:04:05  ") + fmt.Sprintf(format, a...)
	mu.Lock()
	defer mu.Unlock()
	recent = append(recent, line)
	fmt.Println(line)
	if f, err := os.OpenFile(beside("results.txt"), os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0o644); err == nil {
		fmt.Fprintln(f, line)
		f.Close()
	}
}

func beside(name string) string {
	exe, err := os.Executable()
	if err != nil {
		return name
	}
	return filepath.Join(filepath.Dir(exe), name)
}

// A certificate made for this run only. Browsers accept a fingerprint only for an ECDSA one that lasts under two weeks.
func certificate() (tls.Certificate, string) {
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		log.Fatal(err)
	}
	serial, _ := rand.Int(rand.Reader, big.NewInt(1<<62))
	now := time.Now()
	t := x509.Certificate{SerialNumber: serial, Subject: pkix.Name{CommonName: "GlassNotch test"}, NotBefore: now.Add(-time.Hour), NotAfter: now.Add(10 * 24 * time.Hour),
		KeyUsage: x509.KeyUsageDigitalSignature, ExtKeyUsage: []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth}, BasicConstraintsValid: true, DNSNames: []string{"glassnotch.local"}}
	der, err := x509.CreateCertificate(rand.Reader, &t, &t, &key.PublicKey, key)
	if err != nil {
		log.Fatal(err)
	}
	sum := sha256.Sum256(der)
	return tls.Certificate{Certificate: [][]byte{der}, PrivateKey: key}, base64.RawURLEncoding.EncodeToString(sum[:])
}

// This PC's addresses on private networks, the likeliest first. The phone tries them all.
func addresses() []string {
	var good, rest []string
	all, _ := net.Interfaces()
	for _, i := range all {
		if i.Flags&net.FlagUp == 0 || i.Flags&net.FlagLoopback != 0 {
			continue
		}
		of, _ := i.Addrs()
		for _, a := range of {
			n, ok := a.(*net.IPNet)
			if !ok || n.IP.To4() == nil || !n.IP.IsPrivate() {
				continue
			}
			name := strings.ToLower(i.Name)
			if strings.Contains(name, "vethernet") || strings.Contains(name, "virtual") || strings.Contains(name, "warp") || strings.Contains(name, "docker") {
				rest = append(rest, n.IP.String())
			} else {
				good = append(good, n.IP.String())
			}
		}
	}
	good = append(good, rest...)
	if len(good) > 4 {
		good = good[:4]
	}
	return good
}

type ask struct {
	Key  string `json:"key"`
	Do   string `json:"do"` // hello | get | put | result
	From int64  `json:"from"`
	Size int64  `json:"size"`
	Text string `json:"text"`
}

func serve(s *webtransport.Session) {
	who := s.RemoteAddr().String()
	say("Phone connected from %s, encrypted", who)
	for {
		st, err := s.AcceptStream(context.Background())
		if err != nil {
			say("Phone gone")
			return
		}
		go func() {
			if err := answer(st); err != nil && !errors.Is(err, io.EOF) {
				say("A transfer stopped: %v", err)
				st.CancelRead(1)
				st.CancelWrite(1)
			}
		}()
	}
}

func answer(st *webtransport.Stream) error {
	in := bufio.NewReaderSize(st, mib)
	_ = st.SetReadDeadline(time.Now().Add(20 * time.Second))
	line, err := in.ReadSlice('\n')
	if err != nil {
		return err
	}
	_ = st.SetReadDeadline(time.Time{})
	var q ask
	if err := json.Unmarshal(line, &q); err != nil {
		return err
	}
	if subtle.ConstantTimeCompare([]byte(q.Key), []byte(secret)) != 1 {
		say("Refused: wrong secret")
		st.CancelRead(3)
		st.CancelWrite(3)
		return nil
	}
	start := time.Now()
	speed := func(n int64) string {
		return fmt.Sprintf("%d MB in %.1f s, %.0f MB/s", n/1000/1000, time.Since(start).Seconds(), float64(n)/1e6/max(0.001, time.Since(start).Seconds()))
	}
	switch q.Do {
	case "hello":
		_, err = st.Write([]byte("GlassNotch"))
	case "get":
		// Made-up data: every MiB is the same noise, stamped with its own number, so the phone can check that all of it
		// arrived and in the right place.
		if q.From%mib != 0 || q.From < 0 || q.Size < q.From || q.Size > 64<<30 {
			return errors.New("odd request")
		}
		block := noise()
		for at := q.From; at < q.Size; at += mib {
			binary.LittleEndian.PutUint64(block, uint64(at/mib))
			if _, err = st.Write(block[:min(mib, q.Size-at)]); err != nil {
				return err
			}
		}
		say("Sent to the phone: %s", speed(q.Size-q.From))
	case "put":
		n, e := io.Copy(io.Discard, in)
		if e != nil {
			return e
		}
		say("From the phone: %s", speed(n))
		_, err = fmt.Fprintf(st, "%d", n)
	case "result":
		text := q.Text
		if len(text) > 4000 {
			text = text[:4000]
		}
		say("Phone says: %s", strings.ReplaceAll(text, "\n", "\n           "))
		_, err = st.Write([]byte("ok"))
	}
	if err != nil {
		return err
	}
	return st.Close()
}

func noise() []byte {
	b := make([]byte, mib)
	x := uint64(0x9E3779B97F4A7C15)
	for i := 0; i < mib; i += 8 {
		x ^= x << 13
		x ^= x >> 7
		x ^= x << 17
		binary.LittleEndian.PutUint64(b[i:], x)
	}
	return b
}

func main() {
	flag.Parse()
	cert, print := certificate()
	home, err := url.Parse(*site)
	if err != nil {
		log.Fatal(err)
	}
	mux := http.NewServeMux()
	h3 := &http3.Server{Addr: fmt.Sprintf(":%d", *port), Handler: mux,
		TLSConfig:  &tls.Config{Certificates: []tls.Certificate{cert}, NextProtos: []string{http3.NextProtoH3}, MinVersion: tls.VersionTLS13},
		QUICConfig: &quic.Config{MaxIdleTimeout: 60 * time.Second, KeepAlivePeriod: 10 * time.Second, EnableDatagrams: true, EnableStreamResetPartialDelivery: true, MaxStreamReceiveWindow: 16 * mib, MaxConnectionReceiveWindow: 32 * mib}}
	webtransport.ConfigureHTTP3Server(h3)
	wt := &webtransport.Server{H3: h3, CheckOrigin: func(r *http.Request) bool {
		o, err := url.Parse(r.Header.Get("Origin"))
		return err == nil && o.Scheme == home.Scheme && o.Host == home.Host
	}}
	mux.HandleFunc("/glassnotch", func(w http.ResponseWriter, r *http.Request) {
		s, err := wt.Upgrade(w, r)
		if err != nil {
			say("Could not connect: %v", err)
			return
		}
		serve(s)
	})

	at := strings.Join(addresses(), ",")
	if *self {
		h3.Addr, at = fmt.Sprintf("127.0.0.1:%d", *port), "127.0.0.1"
	}
	link := fmt.Sprintf("%s#a=%s&p=%d&h=%s&k=%s", *site, at, *port, print, secret)
	// The code to scan: a page only this PC can open.
	l, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		log.Fatal(err)
	}
	host := l.Addr().String()
	local := http.NewServeMux()
	local.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		if r.Host != host {
			http.Error(w, "", http.StatusForbidden)
			return
		}
		mu.Lock()
		defer mu.Unlock()
		if r.URL.Path == "/log" {
			_ = json.NewEncoder(w).Encode(recent)
			return
		}
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		where, _ := json.Marshal(link)
		io.WriteString(w, strings.NewReplacer("/*QR*/", qrcode, "\"{{LINK}}\"", string(where)).Replace(pcPage))
	})
	go http.Serve(l, local)

	say("Ready on %s, UDP port %d", at, *port)
	if *self {
		say("Link for this PC: %s", link)
	}
	if *quiet {
		fmt.Println("LINK", link)
	}
	fmt.Println("\nKeep this window open during the test. Close it when you're done.")
	if !*quiet && !*self && runtime.GOOS == "windows" {
		_ = exec.Command("rundll32", "url.dll,FileProtocolHandler", "http://"+host+"/").Start()
	}
	log.Fatal(wt.ListenAndServe())
}
