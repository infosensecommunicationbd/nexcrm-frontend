# Vendored libraries

These are unmodified third-party single-file builds, bundled locally so the
extension never loads remote scripts (CSP stays `script-src 'self'`). The TOTP
seed is therefore decoded/rendered entirely on-device.

| File | Library | Version | License | Global |
|------|---------|---------|---------|--------|
| `jsQR.js` | [jsQR](https://github.com/cozmo/jsQR) | ^1.4 | Apache-2.0 | `jsQR(imageData, width, height)` |
| `qrcode.js` | [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) | ^1.4 | MIT | `qrcode(typeNumber, errorCorrectionLevel)` |

`jsQR` decodes a QR from canvas `ImageData` (used for "scan current page" /
"upload image"). `qrcode` renders the stored `otpauth://` URI back to a QR for
the "View QR" / save-for-later feature. To refresh, re-copy from
`node_modules/jsqr/dist/jsQR.js` and `node_modules/qrcode-generator/qrcode.js`.
