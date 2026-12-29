// artlux-sound: plays Pure Data patches for ArtLux Interactive.
//   artlux-sound host [--silent]     orders come as lines of JSON on stdin, what happens goes out the same way. --silent opens no sound card: for tests.
//   artlux-sound worker <file> …     one patch, started by the host.
//   artlux-sound even                      numbers of the head filter, before and after what evens it out.
//   artlux-sound render <patch> <wav> <seconds> [pin=value …] [--other=7] [--moves=<file>]     to a file, as fast as it goes; --other: another chance; --moves: lines "second pin value" or "second pin !", in order.
// Each patch has a process of its own: one that hangs or dies is started again, and the others play on. It makes its sound a little ahead,
// into memory that both see. The host never waits for it: what is not there in time is silence.
//
// Orders:  {"do":"play","id":"a","patch":"C:/…/wind.pd","channels":1,"volume":1,"pan":0,"around":null,"pins":{"strength":0.5}}   again with the same id and patch: only what changed
//          {"do":"hit","id":"a","pin":"slap"}   {"do":"stop","id":"a","fade":0.5}   {"do":"master","volume":1,"ms":20,"delay":0}   {"do":"device","name":""}   {"do":"end"}
// Said:    {"is":"ready","device":"…"}   {"is":"wrong","id":"a","why":"…"}   {"is":"levels","of":{"a":0.12}}   {"is":"card","device":"","why":"…"}
#include "core.h"
#include <cstdio>
#include <iostream>
#include <thread>
#ifdef _WIN32
 #include <windows.h>
 #include <mmsystem.h>
 #define EXTERN extern   // libpd is inside this program, not in a DLL
#endif
extern "C" {
#include "z_libpd.h"
}
using Clock = std::chrono::steady_clock;
static double since(Clock::time_point t) { return std::chrono::duration<double>(Clock::now() - t).count(); }

// ---- the memory that the host and one patch share ------------------------------------------------------------------
constexpr int kRing = 16384, kPins = 32, kName = 48, kTick = 64;
struct Pin { char name[kName]; std::atomic<float> value; std::atomic<uint32_t> set, hits; };
struct Shared {
  std::atomic<uint64_t> wrote, read; std::atomic<uint32_t> ahead, stop, state /* 1: open, 2: cannot be opened */, pins; std::atomic<uint32_t> beat; float rate; int channels;
  Pin pin[kPins]; char said[400]; float ring[kRing * 2];
};
static_assert(std::atomic<uint64_t>::is_always_lock_free && std::atomic<float>::is_always_lock_free, "both processes must see one number");

// ---- one patch ---------------------------------------------------------------------------------------------------------
static Shared* toTell = nullptr;
static void onPrint(const char* s) { if (toTell) { const size_t n = strlen(toTell->said); if (n + 2 < sizeof toTell->said) juce::String(s).copyToUTF8(toTell->said + n, sizeof toTell->said - n); } }
/** Pure Data gives each new [noise~] and [random] the next start of one fixed row, so every start would sound the same, and two copies of a patch
    as one. A throwaway patch with some of both moves the row on. */
static void shuffle(const juce::File& f, int by) {
  juce::String t("#N canvas 0 0 100 100 12;\n"); for (int i = 0; i < by; ++i) t << "#X obj 9 9 noise~;\n#X obj 9 9 random 9;\n"; f.replaceWithText(t);
  if (auto* p = libpd_openfile(f.getFileName().toRawUTF8(), f.getParentDirectory().getFullPathName().replaceCharacter('\\', '/').toRawUTF8())) libpd_closefile(p); f.deleteFile();
}
struct Patch {
  void* file = nullptr; int ch;
  Patch(const juce::File& f, int channels, double rate, const juce::File& spare = {}, int other = 0) : ch(channels) {
    libpd_init(); libpd_set_printhook(onPrint); libpd_init_audio(0, ch, (int) rate); if (other > 0) shuffle(spare, other);
    libpd_start_message(1); libpd_add_float(1); libpd_finish_message("pd", "dsp"); file = libpd_openfile(f.getFileName().toRawUTF8(), f.getParentDirectory().getFullPathName().replaceCharacter('\\', '/').toRawUTF8());
  }
  ~Patch() { if (file) libpd_closefile(file); }
};
static int worker(const juce::String& path, const juce::File& patch) {
 #ifdef _WIN32
  timeBeginPeriod(1);
 #endif
  juce::Process::setPriority(juce::Process::HighPriority);
  juce::MemoryMappedFile map(juce::File(path), juce::MemoryMappedFile::readWrite); if (!map.getData() || map.getSize() < sizeof(Shared)) return 2;
  auto* s = static_cast<Shared*>(map.getData()); toTell = s;
  Patch p(patch, s->channels, s->rate, juce::File(path + ".pd"), 1 + juce::Random::getSystemRandom().nextInt(6000)); if (!p.file) { s->state = 2; return 3; }
  uint32_t set[kPins] {}, hits[kPins] {}; float x[kTick * 2]; uint32_t beat = s->beat; auto last = Clock::now();
  for (int i = 0; i < kPins; ++i) hits[i] = 0;
  // What a patch wants to do at its beginning comes first, then the values of its pins.
  s->state = 1;
  while (!s->stop) {
    if (const uint32_t b = s->beat; b != beat) { beat = b; last = Clock::now(); } else if (since(last) > 5) return 0;   // the host is gone
    const uint64_t w = s->wrote; if (w - s->read >= s->ahead) { std::this_thread::sleep_for(std::chrono::milliseconds(1)); continue; }
    for (uint32_t i = 0, n = juce::jmin((uint32_t) kPins, s->pins.load()); i < n; ++i) { auto& q = s->pin[i];
      if (const uint32_t v = q.set; v != set[i]) { set[i] = v; libpd_float(q.name, q.value); }
      if (const uint32_t v = q.hits; v != hits[i]) { hits[i] = v; libpd_bang(q.name); } }
    libpd_process_float(1, nullptr, x); for (int i = 0; i < kTick; ++i) for (int c = 0; c < 2; ++c) s->ring[((w + (uint64_t) i) % kRing) * 2 + (uint64_t) c] = x[i * p.ch + juce::jmin(c, p.ch - 1)];
    s->wrote = w + kTick;
  }
  return 0;
}

// ---- the host ------------------------------------------------------------------------------------------------------------
static std::mutex outLock;
static void say(juce::DynamicObject* o) { const std::lock_guard<std::mutex> g(outLock); const auto t = juce::JSON::toString(juce::var(o), true); std::fwrite(t.toRawUTF8(), 1, t.getNumBytesAsUTF8(), stdout); std::fputc('\n', stdout); std::fflush(stdout); }
static juce::DynamicObject* told(const char* is) { auto* o = new juce::DynamicObject(); o->setProperty("is", is); return o; }

/** The head filter of the engine takes bass away and lifts 2.5 kHz, wherever a sound is placed. This undoes what is the same all around;
    what differs from place to place, by which one hears the direction, stays. */
struct Even {
  static constexpr int kTaps = 1024; std::array<float, 2 * kTaps + 8192> x {}; float wet = 0;
  static std::vector<float>& taps() { static std::vector<float> h; return h; }
  /** l and r become one evened sound while `on`. */
  void run(float* l, float* r, int n, bool on) {
    const auto& h = taps(); if (h.empty() || n > 8192) return; auto* now = x.data() + kTaps;
    for (int k = 0; k < n; ++k) now[k] = 0.5f * (l[k] + (r ? r[k] : l[k]));
    if (on || wet > 0) { std::array<float, 8192> y; juce::FloatVectorOperations::clear(y.data(), n); for (int j = 0; j < kTaps; ++j) juce::FloatVectorOperations::addWithMultiply(y.data(), now - j, h[(size_t) j], n);
      for (int k = 0; k < n; ++k) { wet = juce::jlimit(0.f, 1.f, wet + (on ? 0.002f : -0.002f)); l[k] += (y[(size_t) k] - l[k]) * wet; if (r) r[k] += (y[(size_t) k] - r[k]) * wet; } }
    std::memmove(x.data(), x.data() + n, sizeof(float) * kTaps);
  }
  /** One click, placed at 24 places around: the mean power at both ears for each of kSize / 2 + 1 frequencies. */
  static constexpr int kOrder = 13, kSize = 1 << kOrder;
  static std::vector<double> around(double rate, bool evened) {
    struct Click : juce::PositionableAudioSource { Even e; bool evened = false; juce::int64 at = 0;
      void prepareToPlay(int, double) override {} void releaseResources() override {}
      void getNextAudioBlock(const juce::AudioSourceChannelInfo& i) override { i.clearActiveBufferRegion(); if (at <= 4096 && at + i.numSamples > 4096) for (int c = 0; c < i.buffer->getNumChannels(); ++c) i.buffer->setSample(c, i.startSample + (int) (4096 - at), 1.f);
        if (evened) { e.wet = 1; e.run(i.buffer->getWritePointer(0, i.startSample), i.buffer->getNumChannels() > 1 ? i.buffer->getWritePointer(1, i.startSample) : nullptr, i.numSamples, true); } at += i.numSamples; }
      void setNextReadPosition(juce::int64 p) override { at = p; } juce::int64 getNextReadPosition() const override { return at; } juce::int64 getTotalLength() const override { return 1 << 30; } bool isLooping() const override { return false; } };
    std::vector<double> sum(kSize / 2 + 1, 0.0); juce::dsp::FFT fft(kOrder); constexpr int kWay = 24, kBlock = 512;
    for (int w = 0; w < kWay; ++w) { Click click; click.evened = evened; SpatialBus bus; bus.renderingOffline = true; bus.setMode(OutMode::Binaural, "stereo"); bus.setOutputChannels(2); bus.prepareToPlay(kBlock, rate);
      auto c = std::make_unique<Clip>(); c->channels = 2; c->sampleRate = rate; c->transport = std::make_unique<juce::AudioTransportSource>(); c->transport->setSource(&click, 0, nullptr, 0, 2); auto* t = c->transport.get(); bus.addClip("a", std::move(c));
      const float a = juce::MathConstants<float>::twoPi * (float) w / kWay; bus.setSpatial("a", std::sin(a), 0, std::cos(a), false); t->start();
      juce::AudioBuffer<float> all(2, 4096 + kSize); all.clear(); for (int k = 0; k + kBlock <= all.getNumSamples(); k += kBlock) { juce::AudioSourceChannelInfo i(&all, k, kBlock); bus.getNextAudioBlock(i); }
      for (int q = 0; q < 2; ++q) { std::vector<float> f((size_t) kSize * 2, 0.f); std::copy_n(all.getReadPointer(q) + 4096, kSize, f.begin()); fft.performRealOnlyForwardTransform(f.data(), true); for (size_t k = 0; k < sum.size(); ++k) sum[k] += ((double) f[2 * k] * f[2 * k] + (double) f[2 * k + 1] * f[2 * k + 1]) / (2 * kWay); }
      bus.removeClip("a"); }
    return sum;
  }
  static void make(double rate) {
    static double made = 0; if (made == rate) return; made = rate; taps().clear(); const auto p = around(rate, false); const int half = kSize / 2; const double bin = rate / kSize;
    std::vector<double> db((size_t) half + 1); // a third of an octave wide; nothing is lifted below 40 Hz or above 14 kHz more than at these
    for (int k = 0; k <= half; ++k) { const double f = juce::jlimit(40.0, juce::jmin(14000.0, rate * 0.45), k * bin); const int a = juce::jmax(1, (int) (f / 1.122 / bin)), b = juce::jmin(half, juce::jmax(a + 1, (int) std::ceil(f * 1.122 / bin))); double m = 0; for (int j = a; j <= b; ++j) m += p[(size_t) j]; db[(size_t) k] = -10 * std::log10(juce::jmax(1e-9, m / (b - a + 1))); }
    double mid = 0, of = 0; for (int k = 1; k <= half; ++k) if (k * bin > 100 && k * bin < 10000) { mid += db[(size_t) k] / k; of += 1.0 / k; } mid /= of; if (!std::isfinite(mid) || std::abs(mid) > 40) return;
    // From loudness alone to a filter without delay, by way of the cepstrum.
    using C = juce::dsp::Complex<float>; juce::dsp::FFT fft(kOrder); std::vector<C> a((size_t) kSize), b((size_t) kSize);
    for (int k = 0; k < kSize; ++k) a[(size_t) k] = (float) ((mid + juce::jlimit(-14.0, 14.0, db[(size_t) juce::jmin(k, kSize - k)] - mid)) * std::log(10.0) / 20);
    fft.perform(a.data(), b.data(), true); for (int k = 1; k < kSize; ++k) b[(size_t) k] *= k < half ? 2.f : k == half ? 1.f : 0.f;
    fft.perform(b.data(), a.data(), false); for (auto& z : a) z = std::exp(z); fft.perform(a.data(), b.data(), true);
    std::vector<float> h((size_t) kTaps); for (int k = 0; k < kTaps; ++k) { h[(size_t) k] = b[(size_t) k].real() * (k < kTaps / 2 ? 1.f : 0.5f + 0.5f * std::cos(juce::MathConstants<float>::pi * (float) (k - kTaps / 2) / (kTaps / 2))); if (!std::isfinite(h[(size_t) k])) return; }
    taps() = h;
  }
};

/** A patch as JUCE sees it: a source without an end. It never waits, and no bad number gets past it. */
struct Sound : juce::PositionableAudioSource {
  juce::String id; juce::File patch, file; std::unique_ptr<juce::MemoryMappedFile> map; Shared* s = nullptr; juce::ChildProcess child; juce::int64 at = 0;
  std::atomic<float> pan { 0 }, level { 0 }; float panNow = 0; std::atomic<bool> up { false }, leaving { false }; float in = 0; uint64_t seen = 0; Clock::time_point moved, born, gone; int again = 0; bool given = false;
  double fade = 0; float volume = 1; int channels = 2; bool placed = false; float around = 0; Even even;
  ~Sound() override { if (s) s->stop = 1; if (!child.waitForProcessToFinish(200)) child.kill(); s = nullptr; map.reset(); file.deleteFile(); }
  void prepareToPlay(int n, double) override { if (s) s->ahead = (uint32_t) juce::jlimit(960, kRing / 2, n * 2 + 480); }
  void releaseResources() override {}
  void getNextAudioBlock(const juce::AudioSourceChannelInfo& i) override {
    i.clearActiveBufferRegion(); at += i.numSamples; auto* m = s; if (!m || m->state != 1) return;
    const uint64_t r = m->read, w = m->wrote, have = w >= r ? w - r : 0; const int n = (int) juce::jmin<uint64_t>(have, (uint64_t) i.numSamples);
    if (!up) { if (have < m->ahead / 2) return; up = true; in = 0; }
    auto* l = i.buffer->getWritePointer(0, i.startSample); auto* rr = i.buffer->getNumChannels() > 1 ? i.buffer->getWritePointer(1, i.startSample) : nullptr; float top = 0; const float to = placed ? 0.f : pan.load();
    for (int k = 0; k < n; ++k) { const float* q = m->ring + ((r + (uint64_t) k) % kRing) * 2; float a = q[0], b = q[1]; if (!std::isfinite(a)) a = 0; if (!std::isfinite(b)) b = 0; a = juce::jlimit(-1.f, 1.f, a); b = juce::jlimit(-1.f, 1.f, b);
      in = juce::jmin(1.f, in + 0.001f); panNow += (to - panNow) * 0.001f; a *= in * juce::jmin(1.f, 1.f - panNow); b *= in * juce::jmin(1.f, 1.f + panNow); l[k] = a; if (rr) rr[k] = b; top = juce::jmax(top, std::abs(a), std::abs(b)); }
    if (n > 0) even.run(l, rr, n, placed);
    if (n < i.numSamples) in = 0;   // a gap: it comes back softly
    m->read = r + (uint64_t) n; level = juce::jmax(top, level.load() * 0.9f);
  }
  void setNextReadPosition(juce::int64 p) override { at = p; }
  juce::int64 getNextReadPosition() const override { return at; }
  juce::int64 getTotalLength() const override { return std::numeric_limits<juce::int64>::max() / 4; }
  bool isLooping() const override { return false; }
};

/** Everything a little later, so that it fits the pictures; and never above full. */
struct Out : juce::AudioSource {
  SpatialBus& bus; std::atomic<float> later { 0 }, loud { 1 }, ms { 20 }; float loudNow = 0; std::vector<float> line; int ch = 2, at = 0; double rate = 48000;
  explicit Out(SpatialBus& b) : bus(b) {}
  void prepareToPlay(int n, double sr) override { rate = sr; bus.prepareToPlay(n, sr); line.assign((size_t) (sr * 1.1) * (size_t) ch, 0.f); at = 0; }
  void releaseResources() override { bus.releaseResources(); }
  void getNextAudioBlock(const juce::AudioSourceChannelInfo& i) override {
    bus.getNextAudioBlock(i); const int size = (int) line.size() / ch, d = juce::jlimit(0, size - 1, (int) (later * rate));
    const float step = 1000.f / (juce::jmax(1.f, ms.load()) * (float) rate), to = loud;
    for (int k = 0; k < i.numSamples; ++k, at = (at + 1) % size) { loudNow += juce::jlimit(-step, step, to - loudNow); for (int c = 0; c < juce::jmin(ch, i.buffer->getNumChannels()); ++c) { auto* p = i.buffer->getWritePointer(c, i.startSample) + k; line[(size_t) (at * ch + c)] = *p; float x = line[(size_t) (((at - d + size) % size) * ch + c)]; const float a = std::abs(x); if (a > 0.7f) x = std::copysign(0.7f + 0.3f * std::tanh((a - 0.7f) / 0.3f), x); *p = x * loudNow; } }
  }
};

class Host {
public:
  explicit Host(bool silent_) : silent(silent_), out(bus), folder(juce::File::getSpecialLocation(juce::File::tempDirectory).getChildFile("artlux-sound-" + juce::Uuid().toString())) {
    folder.createDirectory(); bus.setMode(OutMode::Binaural, "stereo"); bus.setOutputChannels(2); }
  ~Host() { closeCard(); bus.renderingOffline = true; for (auto& kv : sounds) bus.removeClip(kv.first); sounds.clear(); folder.deleteRecursively(); }
  int run() {
    openCard({}); std::atomic<bool> over { false }; std::mutex m; std::vector<juce::var> orders;
    std::thread reads([&] { std::string t; while (std::getline(std::cin, t)) { auto v = juce::JSON::parse(juce::String::fromUTF8(t.c_str())); if (!v.isObject()) continue; const std::lock_guard<std::mutex> g(m); orders.push_back(v); if (v["do"] == juce::var("end")) break; } over = true; });
    for (int turn = 0; !over; ++turn) { std::vector<juce::var> now; { const std::lock_guard<std::mutex> g(m); now.swap(orders); } for (auto& v : now) order(v); if (silent) pull(); watch(); if (turn % 20 == 19) levels(); std::this_thread::sleep_for(std::chrono::milliseconds(5)); }
    reads.join(); return 0;
  }
private:
  bool silent; SpatialBus bus; Out out; juce::File folder; std::map<std::string, std::unique_ptr<Sound>> sounds; juce::AudioDeviceManager card; juce::AudioSourcePlayer player; juce::String wanted; double rate = 48000; int block = 480; bool open = false; juce::AudioBuffer<float> dry; Clock::time_point began = Clock::now(), asked = Clock::now(); juce::int64 pulled = 0; int count = 0;

  void closeCard() { if (open) { card.removeAudioCallback(&player); player.setSource(nullptr); card.closeAudioDevice(); open = false; } }
  void openCard(const juce::String& name) {
    wanted = name; asked = Clock::now(); closeCard(); if (silent) { Even::make(rate); dry.setSize(2, block); out.prepareToPlay(block, rate); auto* o = told("ready"); o->setProperty("device", "none"); o->setProperty("rate", rate); say(o); return; }
    juce::String error, use; for (auto* t : card.getAvailableDeviceTypes()) { t->scanForDevices(); if (t->getTypeName() != card.getCurrentAudioDeviceType() && card.getCurrentAudioDeviceType().isNotEmpty()) continue; const auto l = t->getDeviceNames(false); for (auto& n : l) if (name.isNotEmpty() && (n == name || name.contains(n) || n.contains(name))) use = n; if (use.isEmpty() && l.size()) use = l[juce::jlimit(0, l.size() - 1, t->getDefaultDeviceIndex(false))]; if (use.isNotEmpty()) { card.setCurrentAudioDeviceType(t->getTypeName(), true); break; } }
    juce::AudioDeviceManager::AudioDeviceSetup s; s.outputDeviceName = use; s.useDefaultInputChannels = false; s.inputChannels.clear(); s.useDefaultOutputChannels = false; s.outputChannels.setRange(0, 2, true); error = card.setAudioDeviceSetup(s, true); auto* d = card.getCurrentAudioDevice();
    if (error.isNotEmpty() || !d) { auto* o = told("card"); o->setProperty("why", error.isNotEmpty() ? error : juce::String("no sound card was found")); say(o); return; }
    // A patch that runs was made for the old rate: it begins again.
    const double was = rate; rate = d->getCurrentSampleRate(); block = d->getCurrentBufferSizeSamples(); Even::make(rate); player.setSource(&out); card.addAudioCallback(&player); open = true; if (was != rate) for (auto& kv : sounds) start(*kv.second);
    auto* o = told("ready"); o->setProperty("device", d->getName()); o->setProperty("rate", rate); say(o);
  }
  /** Without a card: as much as the time that has passed. */
  void pull() { const auto due = (juce::int64) (since(began) * rate); if (due - pulled > (juce::int64) rate) pulled = due - block; while (pulled + block <= due) { juce::AudioSourceChannelInfo i(&dry, 0, block); out.getNextAudioBlock(i); pulled += block; } }

  /** A new process with new memory. The pins keep their values. */
  void start(Sound& s) {
    std::vector<std::pair<juce::String, float>> pins; if (s.s) { for (uint32_t i = 0; i < s.s->pins; ++i) if (s.s->pin[i].set) pins.push_back({ s.s->pin[i].name, s.s->pin[i].value.load() }); }
    { const juce::ScopedLock l(bus.lock); if (s.s) s.s->stop = 1; s.s = nullptr; s.up = false; } if (s.child.isRunning()) s.child.kill(); s.map.reset(); s.file.deleteFile();
    s.file = folder.getChildFile(juce::String(++count)); { juce::FileOutputStream f(s.file); f.setPosition(0); juce::HeapBlock<char> zero(sizeof(Shared), true); f.write(zero, sizeof(Shared)); }
    s.map = std::make_unique<juce::MemoryMappedFile>(s.file, juce::MemoryMappedFile::readWrite); auto* m = static_cast<Shared*>(s.map->getData()); if (!m) { wrong(s, "its memory cannot be opened"); return; }
    m->rate = (float) rate; m->channels = s.channels; m->ahead = (uint32_t) juce::jlimit(960, kRing / 2, block * 2 + 480); for (auto& [n, v] : pins) put(m, n, v);
    if (!s.child.start(juce::StringArray { juce::File::getSpecialLocation(juce::File::currentExecutableFile).getFullPathName(), "worker", s.file.getFullPathName(), s.patch.getFullPathName() }, 0)) { wrong(s, "its program cannot be started"); return; }
    s.born = s.moved = Clock::now(); s.seen = 0; const juce::ScopedLock l(bus.lock); s.s = m;
  }
  static Pin* find(Shared* m, const juce::String& name) { const auto n = m->pins.load(); for (uint32_t i = 0; i < n; ++i) if (name == juce::String::fromUTF8(m->pin[i].name)) return &m->pin[i]; if (n >= kPins || name.getNumBytesAsUTF8() >= kName) return nullptr; name.copyToUTF8(m->pin[n].name, kName); m->pins = n + 1; return &m->pin[n]; }
  static void put(Shared* m, const juce::String& name, float v) { if (!std::isfinite(v)) return; if (auto* p = find(m, name); p && (!p->set || p->value != v)) { p->value = v; ++p->set; } }
  void wrong(Sound& s, const juce::String& why) { if (s.given) return; s.given = true; auto* o = told("wrong"); o->setProperty("id", s.id); o->setProperty("why", why); say(o); }

  void order(const juce::var& v) {
    const auto what = v["do"].toString(); const auto id = v["id"].toString(); const auto key = id.toStdString(); const auto it = sounds.find(key);
    if (what == "play") play(v, id, key);
    else if (what == "hit" && it != sounds.end() && it->second->s) { if (auto* p = find(it->second->s, v["pin"].toString())) ++p->hits; }
    else if (what == "stop" && it != sounds.end()) { auto& s = *it->second; if (!s.leaving) { s.leaving = true; s.gone = Clock::now(); s.fade = juce::jlimit(0.02, 60.0, (double) v.getProperty("fade", 0.02)); } }
    else if (what == "master") { if (v.hasProperty("volume")) { out.ms = juce::jlimit(1.f, 60000.f, (float) v.getProperty("ms", 20)); out.loud = juce::jlimit(0.f, 1.f, (float) v["volume"]); } if (v.hasProperty("delay")) out.later = juce::jlimit(0.f, 1.f, (float) v["delay"]); }
    else if (what == "device" && v["name"].toString() != wanted) openCard(v["name"].toString());
  }
  void play(const juce::var& v, const juce::String& id, const std::string& key) {
    const juce::File patch(v["patch"].toString()); auto it = sounds.find(key); if (it != sounds.end() && it->second->patch != patch) { bus.removeClip(key); sounds.erase(it); it = sounds.end(); }
    if (it == sounds.end()) {
      if (sounds.size() >= 32) return; it = sounds.emplace(key, std::make_unique<Sound>()).first; auto& s = *it->second; s.id = id; s.patch = patch; s.channels = juce::jlimit(1, 2, (int) v.getProperty("channels", 2)); if (!patch.existsAsFile()) { wrong(s, "the patch is not there"); return; }
      start(s); if (!s.s) return;
      auto c = std::make_unique<Clip>(); c->channels = 2; c->sampleRate = rate; c->transport = std::make_unique<juce::AudioTransportSource>(); c->transport->setSource(&s, 0, nullptr, 0, 2); c->transport->setGain(0); auto* t = c->transport.get(); bus.addClip(key, std::move(c)); t->start();
    }
    auto& s = *it->second; s.leaving = false; if (!s.s) return;
    if (auto* pins = v["pins"].getDynamicObject()) for (auto& p : pins->getProperties()) put(s.s, p.name.toString(), (float) p.value);
    if (v.hasProperty("volume")) s.volume = juce::jlimit(0.f, 1.f, (float) v["volume"]); if (v.hasProperty("pan")) s.pan = juce::jlimit(-1.f, 1.f, (float) v["pan"]);
    if (v.hasProperty("around")) { const auto a = v["around"]; if (a.isVoid()) { if (s.placed) { s.placed = false; bus.clearSpatial(key); } } else { const float r = juce::degreesToRadians((float) a); s.placed = true; if (r != s.around || !bus.clips[key]->spatial) { s.around = r; bus.setSpatial(key, std::sin(r), 0, std::cos(r), false); } } }
    gain(key, s.volume);
  }
  void gain(const std::string& key, float g) { const juce::ScopedLock l(bus.lock); const auto it = bus.clips.find(key); if (it != bus.clips.end()) it->second->transport->setGain(g); }
  void watch() {
    for (auto it = sounds.begin(); it != sounds.end();) { auto& s = *it->second;
      if (s.leaving) { const double t = since(s.gone) / s.fade; gain(it->first, s.volume * (float) juce::jmax(0.0, 1 - t)); if (t > 1.05 || !s.s) { bus.removeClip(it->first); it = sounds.erase(it); continue; } }
      if (s.s) { ++s.s->beat; const uint64_t w = s.s->wrote; if (w != s.seen) { s.seen = w; s.moved = Clock::now(); if (since(s.born) > 10) s.again = 0; }
        const bool full = w - s.s->read >= s.s->ahead, stuck = !full && since(s.moved) > (w == 0 ? 4.0 : 0.1);
        if (s.s->state == 2) { wrong(s, "Pure Data cannot open it"); }
        else if (stuck || (since(s.born) > 0.5 && !s.child.isRunning())) { if (++s.again > 5) { const juce::ScopedLock l(bus.lock); s.child.kill(); s.s = nullptr; wrong(s, "it hangs or stops again and again"); } else start(s); }
        else if (!s.given && s.s->said[0] && (strstr(s.s->said, "error") || strstr(s.s->said, "couldn't create"))) wrong(s, "Pure Data says: " + juce::String::fromUTF8(s.s->said, (int) strnlen(s.s->said, 399)).trim()); }
      ++it; }
    // A card that was pulled out: once in two seconds it is looked for.
    if (!silent && since(asked) > 2 && !card.getCurrentAudioDevice()) openCard(wanted);
  }
  void levels() { auto* o = told("levels"); auto* of = new juce::DynamicObject(); for (auto& kv : sounds) of->setProperty(juce::Identifier(kv.second->id), std::round(kv.second->level.load() * kv.second->volume * 1000) / 1000); o->setProperty("of", juce::var(of)); say(o); }
};

static int render(int c, char** v) {
  static Shared told; toTell = &told; const double rate = 48000; int other = 0; for (int i = 5; i < c; ++i) if (juce::String(v[i]).startsWith("--other=")) other = juce::String(v[i]).substring(8).getIntValue();
  Patch p(juce::File::getCurrentWorkingDirectory().getChildFile(juce::String::fromUTF8(v[2])), 2, rate, juce::File::createTempFile(".pd"), other); if (!p.file) { std::printf("cannot be opened. %s\n", told.said); return 1; }
  for (int i = 5; i < c; ++i) { const juce::String a(v[i]); libpd_float(a.upToFirstOccurrenceOf("=", false, false).toRawUTF8(), a.fromFirstOccurrenceOf("=", false, false).getFloatValue()); }
  const auto f = juce::File::getCurrentWorkingDirectory().getChildFile(juce::String::fromUTF8(v[3])); f.deleteFile(); juce::WavAudioFormat w; std::unique_ptr<juce::AudioFormatWriter> to(w.createWriterFor(new juce::FileOutputStream(f), rate, 2, 24, {}, 0)); if (!to) return 1;
  std::vector<std::tuple<double, std::string, float, bool>> moves; for (int i = 5; i < c; ++i) if (juce::String(v[i]).startsWith("--moves=")) for (auto& l : juce::StringArray::fromLines(juce::File::getCurrentWorkingDirectory().getChildFile(juce::String::fromUTF8(v[i]).substring(8)).loadFileAsString())) { const auto w = juce::StringArray::fromTokens(l, false); if (w.size() == 3) moves.push_back({ w[0].getDoubleValue(), w[1].toStdString(), w[2].getFloatValue(), w[2] == "!" }); }
  size_t move = 0; juce::AudioBuffer<float> b(2, kTick); float x[kTick * 2], top = 0; const int n = (int) (juce::String(v[4]).getDoubleValue() * rate / kTick);
  for (int i = 0; i < n; ++i) { for (; move < moves.size() && std::get<0>(moves[move]) * rate <= (double) i * kTick; ++move) { const auto& [t, pin, value, hit] = moves[move]; if (hit) libpd_bang(pin.c_str()); else libpd_float(pin.c_str(), value); }
    libpd_process_float(1, nullptr, x); for (int k = 0; k < kTick; ++k) for (int q = 0; q < 2; ++q) b.setSample(q, k, x[k * 2 + q]); top = juce::jmax(top, b.getMagnitude(0, kTick)); to->writeFromAudioSampleBuffer(b, 0, kTick); }
  std::printf("peak %.3f. %s\n", top, told.said); return 0;
}
/** For a check: how loud each part of the sound is, all around, before and after. */
static int even() {
  for (double rate : { 44100.0, 48000.0, 96000.0 }) { Even::make(rate); const auto a = Even::around(rate, false), b = Even::around(rate, true); std::printf("%.0f\n   Hz  before   after (dB)\n", rate);
    for (double f = 50; f < 16001; f *= 1.4983) { const double bin = rate / Even::kSize; const int from = (int) (f / 1.122 / bin), to = (int) std::ceil(f * 1.122 / bin); double x = 0, y = 0; for (int k = from; k <= to; ++k) { x += a[(size_t) k]; y += b[(size_t) k]; } std::printf("%5.0f  %6.1f  %6.1f\n", f, 10 * std::log10(x / (to - from + 1)), 10 * std::log10(y / (to - from + 1))); } }
  return 0;
}
int main(int c, char** v) {
  juce::ScopedJuceInitialiser_GUI up; const juce::String what(c > 1 ? v[1] : "");
  if (what == "worker" && c > 3) return worker(juce::String::fromUTF8(v[2]), juce::File(juce::String::fromUTF8(v[3])));
  if (what == "render" && c > 4) return render(c, v);
  if (what == "even") return even();
  if (what == "host") { Host h(c > 2 && juce::String(v[2]) == "--silent"); return h.run(); }
  std::printf("artlux-sound host [--silent] | render <patch> <wav> <seconds> [pin=value …]\n"); return 1;
}
