// The same board with OSC over UDP: it sends /sensor/distance, and /led switches its LED.
// For an ESP32 or an ESP8266. No library to install: a message with one number is short enough to write by hand.

#if defined(ESP8266)
  #include <ESP8266WiFi.h>
  const int SENSOR_PIN = A0;
  const float SENSOR_MOST = 1023;
  const int LED_ON = LOW;          // the lamp of these boards is on at LOW
#else
  #include <WiFi.h>
  const int SENSOR_PIN = 34;       // on an ESP32-S3 write 1, on an ESP32-C3 write 0
  const float SENSOR_MOST = 4095;
  const int LED_ON = HIGH;
#endif
#include <WiFiUdp.h>

// ---- write your own here ----
const char* WIFI_NAME     = "YOUR-WIFI";
const char* WIFI_PASSWORD = "YOUR-PASSWORD";
const char* PC_ADDRESS    = "PC-ADDRESS";   // the numbers that the app shows: Outputs > Devices > It sends to
const int   PC_PORT       = 9000;           // "Hear on port" in the app
const int   OUR_PORT      = 9001;           // "Send to" in the app: the address of this board, and this port
// -----------------------------

const int LED_PIN = 2;
WiFiUDP udp;
unsigned long lastLook = 0;

// Text in OSC ends with a zero, and fills up to a multiple of 4.
int putText(uint8_t* to, int at, const char* text) {
  int n = strlen(text);
  memcpy(to + at, text, n);
  at += n;
  do { to[at++] = 0; } while (at % 4);
  return at;
}

void sendNumber(const char* address, float value) {   // the address: at most 80 letters
  uint8_t message[100];
  int n = putText(message, 0, address);
  n = putText(message, n, ",f");
  uint32_t bits;
  memcpy(&bits, &value, 4);
  for (int shift = 24; shift >= 0; shift -= 8) message[n++] = bits >> shift;
  udp.beginPacket(PC_ADDRESS, PC_PORT);
  udp.write(message, n);
  udp.endPacket();
}

// True when this message has that address and one number.
bool readNumber(const uint8_t* message, int size, const char* address, float& value) {
  int n = strlen(address);
  int at = (n / 4 + 1) * 4;                           // where the types begin
  if (size < at + 8 || strcmp((const char*)message, address) != 0 || message[at] != ',') return false;
  uint32_t bits = 0;
  for (int i = 0; i < 4; i++) bits = (bits << 8) | message[at + 4 + i];
  if (message[at + 1] == 'f') { memcpy(&value, &bits, 4); return true; }
  if (message[at + 1] == 'i') { value = (int32_t)bits; return true; }
  return false;
}

void setup() {
  Serial.begin(115200);
  pinMode(LED_PIN, OUTPUT);
  digitalWrite(LED_PIN, !LED_ON);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_NAME, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) { delay(300); Serial.print("."); }
  Serial.print(" Wi-Fi is there. This board is ");
  Serial.println(WiFi.localIP());                     // write this in the app, at "Send to"
  udp.begin(OUR_PORT);
}

void loop() {
  uint8_t message[129];
  while (udp.parsePacket() > 0) {
    int size = udp.read(message, 128);
    if (size <= 0) break;
    message[size] = 0;                                // so that the text always has an end
    float value;
    if (readNumber(message, size, "/led", value)) digitalWrite(LED_PIN, value >= 0.5 ? LED_ON : !LED_ON);
  }

  if (millis() - lastLook < 50) return;
  lastLook = millis();
  sendNumber("/sensor/distance", analogRead(SENSOR_PIN) / SENSOR_MOST * 100.0);
}
