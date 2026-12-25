// THE DOOR to ArtLux Show: its QR code and its rule of the hours, imported, never copied. Both files know nothing of its app.
// Its pairing (auth.ts) stays behind: it is tied to Electron and to one file of its own, and keeps the tokens in clear. See pair.ts.
export { toSvg } from '@artlux/plugin-show-control/qr';
export { repeatOf, parseHM, parseYMD, ymd, hm } from '@artlux/plugin-show-control/recurrence';
