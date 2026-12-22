/**
 * Original, synthesized game sound effects. No external audio files or
 * copyrighted music are used. OBS/Chromium may require one user interaction
 * before Web Audio is allowed to play; the small in-game control handles that.
 */
export class SoundEffects {
  constructor() {
    this.context = null;
    this.master = null;
    this.enabled = false;
    this.volume = 0.58;
    this.lastPlayed = new Map();
    this.lastCombatSoundAt = 0;
    this.noiseBuffer = null;
    this.createContext();
  }

  createContext() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    try {
      this.context = new AudioContextClass();
      this.master = this.context.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.context.destination);
      this.enabled = this.context.state === 'running';
      const length = Math.floor(this.context.sampleRate * 0.45);
      this.noiseBuffer = this.context.createBuffer(1, length, this.context.sampleRate);
      const channel = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) channel[i] = Math.random() * 2 - 1;
    } catch (error) {
      console.warn('[Team Battle] Web Audio unavailable:', error);
      this.context = null;
      this.master = null;
    }
  }

  async enable() {
    if (!this.context) this.createContext();
    if (!this.context) return false;
    try {
      await this.context.resume();
      this.enabled = this.context.state === 'running';
      if (this.enabled) this.play('toggle', { force: true });
      return this.enabled;
    } catch {
      this.enabled = false;
      return false;
    }
  }

  async disable() {
    this.enabled = false;
    if (this.context?.state === 'running') await this.context.suspend();
    return false;
  }

  async toggle() {
    return this.enabled ? this.disable() : this.enable();
  }

  setVolume(value) {
    this.volume = Math.max(0, Math.min(1, Number(value) || 0));
    if (this.master && this.context) {
      this.master.gain.setTargetAtTime(this.volume, this.context.currentTime, 0.025);
    }
  }

  tone({ frequency = 440, endFrequency = frequency, duration = 0.12, wave = 'sine', gain = 0.12, delay = 0, attack = 0.008 }) {
    if (!this.context || !this.master) return;
    const start = this.context.currentTime + delay;
    const oscillator = this.context.createOscillator();
    const envelope = this.context.createGain();
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(Math.max(20, frequency), start);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), start + Math.max(0.025, duration));
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + attack);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(envelope);
    envelope.connect(this.master);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);
  }

  noise({ duration = 0.12, gain = 0.08, delay = 0, filterFrequency = 1800 }) {
    if (!this.context || !this.master || !this.noiseBuffer) return;
    const start = this.context.currentTime + delay;
    const source = this.context.createBufferSource();
    const filter = this.context.createBiquadFilter();
    const envelope = this.context.createGain();
    source.buffer = this.noiseBuffer;
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFrequency, start);
    envelope.gain.setValueAtTime(Math.max(0.0001, gain), start);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.connect(filter);
    filter.connect(envelope);
    envelope.connect(this.master);
    source.start(start);
    source.stop(start + duration + 0.01);
  }

  play(name, { force = false } = {}) {
    if (!this.enabled || !this.context || this.context.state !== 'running') return;
    const now = performance.now();
    const cooldowns = {
      slash: 78, arrow: 110, heavy: 170, impact: 90,
      base: 180, death: 120, spawn: 90, join: 420,
      critical: 1100, countdown: 650, battle: 700, sudden: 1200,
      victory: 2200, defeat: 1600, toggle: 0, magic: 240, knight: 180, nature: 260, soul: 300, fire: 220, void: 280, holy: 320, heal: 380, gift: 260, giftLarge: 650, giftLegendary: 1800,
    };
    const last = this.lastPlayed.get(name) ?? 0;
    if (!force && now - last < (cooldowns[name] ?? 100)) return;
    this.lastPlayed.set(name, now);

    switch (name) {
      case 'slash':
        this.tone({ frequency: 560, endFrequency: 115, duration: 0.13, wave: 'sawtooth', gain: 0.055 });
        this.noise({ duration: 0.075, gain: 0.035, filterFrequency: 4200 });
        break;
      case 'arrow':
        this.tone({ frequency: 960, endFrequency: 260, duration: 0.19, wave: 'sine', gain: 0.045 });
        this.noise({ duration: 0.08, gain: 0.018, filterFrequency: 2400 });
        break;
      case 'heavy':
        this.tone({ frequency: 115, endFrequency: 42, duration: 0.26, wave: 'triangle', gain: 0.11 });
        this.noise({ duration: 0.18, gain: 0.09, filterFrequency: 900 });
        break;
      case 'impact':
        this.tone({ frequency: 190, endFrequency: 65, duration: 0.12, wave: 'triangle', gain: 0.065 });
        this.noise({ duration: 0.075, gain: 0.04, filterFrequency: 1450 });
        break;
      case 'magic':
        this.tone({ frequency: 620, endFrequency: 1240, duration: 0.22, wave: 'sine', gain: 0.07 });
        this.tone({ frequency: 980, endFrequency: 360, duration: 0.3, wave: 'triangle', gain: 0.045, delay: 0.09 });
        this.noise({ duration: 0.12, gain: 0.025, filterFrequency: 3200, delay: 0.08 });
        break;
      case 'knight':
        this.tone({ frequency: 360, endFrequency: 90, duration: 0.2, wave: 'sawtooth', gain: 0.07 });
        this.noise({ duration: 0.14, gain: 0.065, filterFrequency: 1250 });
        break;
      case 'nature':
        this.tone({ frequency: 510, endFrequency: 780, duration: 0.26, wave: 'sine', gain: 0.055 });
        this.tone({ frequency: 860, endFrequency: 1180, duration: 0.24, wave: 'triangle', gain: 0.035, delay: 0.08 });
        this.noise({ duration: 0.16, gain: 0.018, filterFrequency: 3600, delay: 0.06 });
        break;
      case 'soul':
        this.tone({ frequency: 190, endFrequency: 92, duration: 0.36, wave: 'sine', gain: 0.075 });
        this.tone({ frequency: 330, endFrequency: 220, duration: 0.4, wave: 'triangle', gain: 0.04, delay: 0.05 });
        break;
      case 'fire':
        this.tone({ frequency: 230, endFrequency: 58, duration: 0.24, wave: 'sawtooth', gain: 0.065 });
        this.noise({ duration: 0.2, gain: 0.075, filterFrequency: 1700 });
        this.tone({ frequency: 720, endFrequency: 280, duration: 0.18, wave: 'triangle', gain: 0.035, delay: 0.04 });
        break;
      case 'void':
        this.tone({ frequency: 145, endFrequency: 420, duration: 0.31, wave: 'sine', gain: 0.065 });
        this.tone({ frequency: 470, endFrequency: 105, duration: 0.26, wave: 'triangle', gain: 0.04, delay: 0.1 });
        break;
      case 'ice':
        this.tone({ frequency: 1040, endFrequency: 420, duration: 0.28, wave: 'sine', gain: 0.065 });
        this.tone({ frequency: 1560, endFrequency: 720, duration: 0.22, wave: 'triangle', gain: 0.035, delay: 0.04 });
        this.noise({ duration: 0.11, gain: 0.022, filterFrequency: 5200 });
        break;
      case 'gear':
        this.tone({ frequency: 310, endFrequency: 86, duration: 0.28, wave: 'square', gain: 0.06 });
        this.noise({ duration: 0.16, gain: 0.065, filterFrequency: 1250 });
        this.tone({ frequency: 880, endFrequency: 390, duration: 0.13, wave: 'triangle', gain: 0.03, delay: 0.08 });
        break;
      case 'monk':
        [523.25, 659.25, 783.99].forEach((frequency, index) => this.tone({ frequency, endFrequency: frequency * 1.04, duration: 0.3, wave: 'sine', gain: 0.04, delay: index * 0.08 }));
        break;
      case 'holy':
        [659.25, 783.99, 987.77].forEach((frequency, index) => this.tone({ frequency, endFrequency: frequency * 1.03, duration: 0.22, wave: 'sine', gain: 0.045, delay: index * 0.055 }));
        break;
      case 'heal':
        this.tone({ frequency: 523.25, endFrequency: 698.46, duration: 0.28, wave: 'sine', gain: 0.04 });
        this.tone({ frequency: 783.99, endFrequency: 1046.5, duration: 0.31, wave: 'sine', gain: 0.035, delay: 0.1 });
        break;
      case 'gift':
        this.tone({ frequency: 660, endFrequency: 990, duration: 0.12, wave: 'triangle', gain: 0.05 });
        this.tone({ frequency: 880, endFrequency: 1320, duration: 0.16, wave: 'sine', gain: 0.04, delay: 0.08 });
        break;
      case 'giftLarge':
        this.tone({ frequency: 523, endFrequency: 1046, duration: 0.2, wave: 'triangle', gain: 0.075 });
        this.tone({ frequency: 784, endFrequency: 1568, duration: 0.34, wave: 'sine', gain: 0.06, delay: 0.11 });
        this.noise({ duration: 0.13, gain: 0.025, filterFrequency: 4200, delay: 0.12 });
        break;
      case 'giftLegendary':
        [392, 523.25, 659.25, 783.99, 1046.5].forEach((frequency, index) => {
          this.tone({ frequency, endFrequency: frequency * 1.02, duration: 0.32, wave: 'triangle', gain: 0.075, delay: index * 0.09 });
        });
        this.noise({ duration: 0.22, gain: 0.035, filterFrequency: 5200, delay: 0.16 });
        break;
      case 'base':
        this.tone({ frequency: 82, endFrequency: 29, duration: 0.42, wave: 'sawtooth', gain: 0.11 });
        this.noise({ duration: 0.32, gain: 0.12, filterFrequency: 520 });
        break;
      case 'death':
        this.tone({ frequency: 260, endFrequency: 72, duration: 0.2, wave: 'triangle', gain: 0.055 });
        this.noise({ duration: 0.13, gain: 0.045, filterFrequency: 1100 });
        break;
      case 'spawn':
        this.tone({ frequency: 390, endFrequency: 760, duration: 0.14, wave: 'sine', gain: 0.05 });
        this.tone({ frequency: 590, endFrequency: 880, duration: 0.12, wave: 'triangle', gain: 0.025, delay: 0.045 });
        break;
      case 'join':
        this.tone({ frequency: 520, endFrequency: 690, duration: 0.1, wave: 'sine', gain: 0.035 });
        break;
      case 'critical':
        this.tone({ frequency: 620, endFrequency: 500, duration: 0.18, wave: 'square', gain: 0.045 });
        this.tone({ frequency: 740, endFrequency: 580, duration: 0.18, wave: 'square', gain: 0.04, delay: 0.2 });
        break;
      case 'countdown':
        this.tone({ frequency: 690, endFrequency: 560, duration: 0.085, wave: 'square', gain: 0.035 });
        break;
      case 'battle':
        this.tone({ frequency: 330, endFrequency: 440, duration: 0.16, wave: 'triangle', gain: 0.06 });
        this.tone({ frequency: 494, endFrequency: 660, duration: 0.19, wave: 'triangle', gain: 0.05, delay: 0.12 });
        break;
      case 'sudden':
        this.tone({ frequency: 180, endFrequency: 90, duration: 0.34, wave: 'sawtooth', gain: 0.09 });
        this.tone({ frequency: 440, endFrequency: 330, duration: 0.24, wave: 'square', gain: 0.035, delay: 0.08 });
        break;
      case 'victory': {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((frequency, index) => this.tone({ frequency, endFrequency: frequency * 1.015, duration: 0.25, wave: 'triangle', gain: 0.07, delay: index * 0.16 }));
        break;
      }
      case 'defeat':
        this.tone({ frequency: 392, endFrequency: 196, duration: 0.45, wave: 'triangle', gain: 0.065 });
        this.tone({ frequency: 293.66, endFrequency: 146.83, duration: 0.48, wave: 'triangle', gain: 0.055, delay: 0.25 });
        break;
      case 'toggle':
        this.tone({ frequency: 740, endFrequency: 980, duration: 0.075, wave: 'sine', gain: 0.04 });
        break;
      default:
        break;
    }
  }

  playCombat(event) {
    if (!event || event.type === 'burn_tick' || event.type === 'unit_dodged') return;
    // A large melee can create dozens of combat events in one tick. Limit the
    // synthesized combat mix to ~14 cues/sec so AudioNodes do not compete with
    // the OBS render thread during peak fights. Gift/phase alerts are separate.
    const now = performance.now();
    if (now - this.lastCombatSoundAt < 70) return;
    this.lastCombatSoundAt = now;
    if (event.type === 'base_hit') {
      this.play('base');
      return;
    }
    if (event.type === 'druid_bloom' || event.type === 'paladin_heal' || event.type === 'monk_mend') {
      this.play('heal');
      return;
    }

    const unitType = event.attacker?.unitType;
    const sounds = {
      mage: 'magic', warlock: 'void', druid: 'nature', necromancer: 'soul',
      elementalist: 'fire', knight: 'knight', paladin: 'holy', archer: 'arrow',
      monk: 'monk', cryomancer: 'ice', engineer: 'gear',
      tank: 'heavy', berserker: 'heavy', assassin: 'slash', basic: 'slash',
    };
    this.play(sounds[unitType] ?? 'impact');
    if (event.damage >= 30 && !['mage', 'warlock', 'druid', 'necromancer', 'elementalist', 'cryomancer', 'engineer', 'monk', 'tank'].includes(unitType)) {
      this.play('impact');
    }
  }
}
