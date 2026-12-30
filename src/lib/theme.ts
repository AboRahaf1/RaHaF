export type ThemeMode = 'light' | 'dark';
export type AccentTheme = 'purple' | 'blue' | 'emerald' | 'amber';
export type FontChoice = 'IBM Plex Sans Arabic' | 'Cairo' | 'Tajawal' | 'Almarai';

export interface UIPreferences {
  mode: ThemeMode;
  accent: AccentTheme;
  font: FontChoice;
  fontScale: number;
  soundAlerts: boolean;
  browserNotifications: boolean;
}

const PREFS_KEY = 'makhzani_ui_prefs_v1';

export const DEFAULT_PREFS: UIPreferences = {
  mode: 'light',
  accent: 'purple',
  font: 'IBM Plex Sans Arabic',
  fontScale: 1,
  soundAlerts: true,
  browserNotifications: false,
};

export function loadUIPrefs(): UIPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function saveUIPrefs(prefs: UIPreferences) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
  applyUIPrefs(prefs);
}

export function applyUIPrefs(prefs: UIPreferences) {
  const root = document.documentElement;
  root.classList.toggle('dark', prefs.mode === 'dark');
  root.setAttribute('data-accent', prefs.accent);
  root.style.setProperty('--app-font', `'${prefs.font}', 'Cairo', sans-serif`);
  root.style.setProperty('--font-scale', String(prefs.fontScale));
}

export function playAlertTone(kind: 'sale' | 'warning' = 'sale') {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(kind === 'sale' ? 880 : 440, ctx.currentTime);
    if (kind === 'sale') {
      osc.frequency.exponentialRampToValueAtTime(1174, ctx.currentTime + 0.08);
    }
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
    osc.start();
    osc.stop(ctx.currentTime + 0.24);
  } catch {
    // audio blocked
  }
}
