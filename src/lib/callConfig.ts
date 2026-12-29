// WebRTC ICE server configuration & lightweight synthesized call ringtones.
// Never stores hardcoded TURN secrets; optional TURN credentials come from VITE_TURN_* env vars.

export function buildRtcConfiguration(): RTCConfiguration {
  const iceServers: RTCIceServer[] = [
    {
      urls: [
        'stun:stun.l.google.com:19302',
        'stun:stun1.l.google.com:19302',
        'stun:stun2.l.google.com:19302',
      ],
    },
  ];

  const turnUrl = (import.meta.env.VITE_TURN_URL as string | undefined)?.trim();
  const turnUsername = (import.meta.env.VITE_TURN_USERNAME as string | undefined)?.trim();
  const turnCredential = (import.meta.env.VITE_TURN_CREDENTIAL as string | undefined)?.trim();

  if (turnUrl) {
    const urls = turnUrl
      .split(',')
      .map((u) => u.trim())
      .filter(Boolean);
    if (urls.length > 0) {
      iceServers.push({
        urls,
        ...(turnUsername ? { username: turnUsername } : {}),
        ...(turnCredential ? { credential: turnCredential } : {}),
      });
    }
  }

  return {
    iceServers,
    iceCandidatePoolSize: 10,
  };
}

export function formatCallDuration(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  if (hrs > 0) {
    return `${hrs}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export class CallTonePlayer {
  private ctx: AudioContext | null = null;
  private timer: number | null = null;
  private active = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playPulse(freqA: number, freqB: number, durationMs: number, volume: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(volume, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationMs / 1000);

      const oscA = ctx.createOscillator();
      oscA.type = 'sine';
      oscA.frequency.setValueAtTime(freqA, now);

      const oscB = ctx.createOscillator();
      oscB.type = 'sine';
      oscB.frequency.setValueAtTime(freqB, now);

      oscA.connect(gain);
      oscB.connect(gain);
      gain.connect(ctx.destination);

      oscA.start(now);
      oscB.start(now);
      oscA.stop(now + durationMs / 1000 + 0.05);
      oscB.stop(now + durationMs / 1000 + 0.05);
    } catch {
      // Autoplay policies may block audio prior to user gesture; ignore gracefully.
    }
  }

  startIncomingRing(): void {
    this.stop();
    this.active = true;
    const ringOnce = () => {
      if (!this.active) return;
      this.playPulse(480, 620, 420, 0.08);
      window.setTimeout(() => {
        if (this.active) this.playPulse(480, 620, 420, 0.08);
      }, 520);
    };
    ringOnce();
    this.timer = window.setInterval(ringOnce, 2400);
  }

  startOutgoingRing(): void {
    this.stop();
    this.active = true;
    const ringOnce = () => {
      if (!this.active) return;
      this.playPulse(440, 480, 900, 0.045);
    };
    ringOnce();
    this.timer = window.setInterval(ringOnce, 3000);
  }

  playEndBeep(): void {
    this.stop();
    this.playPulse(420, 320, 180, 0.04);
  }

  stop(): void {
    this.active = false;
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }

  dispose(): void {
    this.stop();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

export const callTonePlayer = new CallTonePlayer();
