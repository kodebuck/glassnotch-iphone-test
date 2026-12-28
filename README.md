# GlassNotch iPhone test

A small test for the next version of [GlassNotch](https://github.com/kodebuck/GlassNotch): can an iPhone take large files from a Windows PC in Safari, encrypted, with nothing installed and without filling its memory?

- `index.html` and the scripts next to it are the phone's page. It's served by GitHub Pages, so nobody on the Wi-Fi can change it.
- `sender` is the PC's side (Go). It only sends made-up data, never a file of yours.

The phone and the PC talk directly over the local network with WebTransport (QUIC, TLS 1.3). The code on the PC's screen carries the fingerprint of the PC's certificate and a one-time secret, both after the `#`, a part of a link that browsers never send to a server. Files are written to storage piece by piece, or passed on to the browser's own download.

To build the sender you need Go 1.26: `cd sender`, then `go build -o GlassNotch-iPhone-test.exe`, then `START-IPHONE-TEST.cmd`.

MIT licence. The QR code is drawn with [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (MIT).
