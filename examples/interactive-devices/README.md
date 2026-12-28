# Two small boards for ArtLux Interactive

Two Arduino sketches for an ESP32 or an ESP8266: one sensor in, one LED out. How to use them, step by step:
[devices](../../docs/INTERACTIVE-DEVICES.md).

| Sketch | How it speaks | Libraries |
|---|---|---|
| [`esp32_websocket`](esp32_websocket/esp32_websocket.ino) | It connects to the PC, sends `{"distance": 12.3}` and gets `{"led": true}` | [WebSockets](https://github.com/Links2004/arduinoWebSockets) by Markus Sattler (LGPL-2.1), [ArduinoJson](https://arduinojson.org) by Benoit Blanchon (MIT) |
| [`esp32_osc`](esp32_osc/esp32_osc.ino) | OSC over UDP: it sends `/sensor/distance` and gets `/led` | none |

Before you upload one, write the name and the password of your Wi-Fi and the address of the PC at the top of the file. Do not
give the file away with your password in it.

**Not tested yet:** these sketches were not compiled and not tried on a real board.
