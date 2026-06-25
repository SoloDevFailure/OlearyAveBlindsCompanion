export class SpeechAnnouncer {
  constructor(settings) {
    this.settings = settings;
    this.supported = "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
    this.audioContext = null;
    this.voice = null;
    if (this.supported) {
      this.pickVoice();
      window.speechSynthesis.addEventListener?.("voiceschanged", () => this.pickVoice());
    }
  }

  updateSettings(settings) {
    this.settings = settings;
  }

  warning() {
    this.say("One minute until blinds increase.");
    this.beep(660, 0.12);
  }

  tournamentStart(blindsText, levelDurationMinutes) {
    const minutes = Math.max(1, Number(levelDurationMinutes) || 1);
    const unit = minutes === 1 ? "minute" : "minutes";
    this.say(`Shuffle up and deal. Starting blinds are ${describeBlinds(blindsText)}, and will increase every ${minutes} ${unit}.`);
    this.beep(660, 0.12);
    window.setTimeout(() => this.beep(880, 0.16), 180);
  }

  levelChanged(levelNumber, blindsText) {
    this.say(`Level ${levelNumber}. Blinds are now ${describeBlinds(blindsText)}.`);
    this.beep(880, 0.16);
    window.setTimeout(() => this.beep(1175, 0.16), 180);
  }

  payout(text) {
    this.say(text);
  }

  say(text) {
    if (!this.settings.speechEnabled || !this.supported) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    if (this.voice) utterance.voice = this.voice;
    utterance.rate = 0.95;
    utterance.pitch = 1;
    window.speechSynthesis.speak(utterance);
  }

  pickVoice() {
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) return;
    this.voice = voices
      .filter((voice) => /^en[-_]/i.test(voice.lang))
      .sort((a, b) => scoreVoice(b) - scoreVoice(a))[0] || voices[0];
  }

  beep(frequency, seconds) {
    if (!this.settings.soundEnabled) return;
    try {
      this.audioContext ||= new AudioContext();
      const oscillator = this.audioContext.createOscillator();
      const gain = this.audioContext.createGain();
      oscillator.frequency.value = frequency;
      gain.gain.value = 0.035;
      oscillator.connect(gain).connect(this.audioContext.destination);
      oscillator.start();
      oscillator.stop(this.audioContext.currentTime + seconds);
    } catch {
      // Audio is optional; browsers can block it until user interaction.
    }
  }
}

function describeBlinds(blindsText) {
  const [small, big] = String(blindsText || "")
    .split("/")
    .map((part) => part.trim())
    .filter(Boolean);

  if (small && big) return `small blind ${small}, big blind ${big}`;
  return String(blindsText || "").replace(/\s*\/\s*/g, ", ");
}

function scoreVoice(voice) {
  const name = voice.name.toLowerCase();
  const lang = voice.lang.toLowerCase();
  let score = 0;
  if (lang === "en-au") score += 60;
  if (lang.startsWith("en-")) score += 20;
  if (voice.default) score += 8;
  if (voice.localService) score += 4;
  if (/(natural|neural|premium|enhanced|google|microsoft|samantha|karen|daniel|moira|serena)/i.test(name)) score += 30;
  return score;
}
