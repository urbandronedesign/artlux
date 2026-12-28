// A small board that speaks with ArtLux Interactive over Wi-Fi: one sensor in, one LED out.
// For an ESP32 or an ESP8266 (D1 mini, NodeMCU).
//
// In the Library Manager of the Arduino IDE, install:
//   "WebSockets" by Markus Sattler   (licence LGPL-2.1)
//   "ArduinoJson" by Benoit Blanchon (licence MIT)
//
// The board sends  {"distance": 12.3}  and gets  {"led": true}

#if defined(ESP8266)
  #include <ESP8266WiFi.h>
  const int SENSOR_PIN = A0;
  const float SENSOR_MOST = 1023;
  const int LED_ON = LOW;          // the lamp of these boards is on at LOW
#else
  #include <WiFi.h>
  const int SENSOR_PIN = 34;       // an input that works together with Wi-Fi. On an ESP32-S3 write 1, on an ESP32-C3 write 0
  const float SENSOR_MOST = 4095;
  const int LED_ON = HIGH;
#endif
#include <WebSocketsClient.h>
#include <ArduinoJson.h>

// ---- write your own here ----
const char* WIFI_NAME     = "YOUR-WIFI";
const char* WIFI_PASSWORD = "YOUR-PASSWORD";
const char* PC_ADDRESS    = "PC-ADDRESS";   // the numbers that the app shows: Outputs > Devices > It connects to
const int   PC_PORT       = 8090;             // the number after the last colon there
// -----------------------------

const int LED_PIN = 2;             // the small lamp on many boards. Yours has another pin, or none? Then write it here
const unsigned long EVERY = 50;    // look at the sensor every 50 ms: 20 times in a second

WebSocketsClient webSocket;
unsigned long lastLook = 0;
float lastSent = -1000;

// Called for everything that happens on the connection.
void onSocket(WStype_t type, uint8_t* payload, size_t length) {
  if (type == WStype_CONNECTED) {
    Serial.println("Connected to the PC");
    lastSent = -1000;              // say the value again: the PC may have started anew
  }
  if (type == WStype_DISCONNECTED) Serial.println("Not connected. Trying again...");
  if (type == WStype_TEXT) {
    JsonDocument message;
    if (deserializeJson(message, payload, length)) return;   // not JSON: leave it
    if (!message["led"].isNull()) digitalWrite(LED_PIN, message["led"].as<bool>() ? LED_ON : !LED_ON);
  }
}

void setup() {
  Serial.begin(115200);
  pinMode(LED_PIN, OUTPUT);
  digitalWrite(LED_PIN, !LED_ON);

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_NAME, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) { delay(300); Serial.print("."); }
  Serial.println(" Wi-Fi is there");

  webSocket.onEvent(onSocket);
  webSocket.begin(PC_ADDRESS, PC_PORT, "/");
  webSocket.setReconnectInterval(2000);          // when it is lost, try again every 2 seconds
  webSocket.enableHeartbeat(5000, 3000, 2);      // notice it when the PC is gone
}

void loop() {
  webSocket.loop();                   // as often as possible: no delay() in loop()

  if (millis() - lastLook < EVERY) return;
  lastLook = millis();

  // Your sensor here. This one is a turning knob or a light sensor, from 0 to 100.
  float distance = analogRead(SENSOR_PIN) / SENSOR_MOST * 100.0;

  // Only when it has moved: a sensor always trembles a little.
  if (webSocket.isConnected() && fabs(distance - lastSent) >= 0.5) {
    JsonDocument message;
    message["distance"] = distance;
    String text;
    serializeJson(message, text);
    webSocket.sendTXT(text);
    lastSent = distance;
  }
}
