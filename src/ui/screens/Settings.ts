import { KeyLayout } from '../../config/controls';
import { Input, MenuAction } from '../../core/Input';
import { GameSettings, Quality, SENSITIVITY_RANGE, defaultKeys } from '../../core/Settings';
import { keyNames } from '../keys';

// The Settings screen: volume sliders, graphics quality, options for players
// sensitive to motion, and changing any keyboard control.

interface Row {
  label: string;
  value: () => string;
  left?: () => void;
  right?: () => void;
  confirm?: () => void;
  section?: string; // a heading shown above this row
}

const QUALITIES: Quality[] = ['low', 'medium', 'high'];
const ACTIONS: { key: keyof KeyLayout; label: string }[] = [
  { key: 'forward', label: 'Accelerate' },
  { key: 'reverse', label: 'Reverse' },
  { key: 'left', label: 'Steer left' },
  { key: 'right', label: 'Steer right' },
  { key: 'jump', label: 'Jump' },
  { key: 'boost', label: 'Boost' },
  { key: 'handbrake', label: 'Handbrake' },
  { key: 'ballCam', label: 'Ball cam' },
];

export class SettingsScreen {
  private root = document.createElement('div');
  private list: HTMLDivElement;
  private rows: Row[] = [];
  private rowEls: HTMLDivElement[] = [];
  private index = 0;
  private settings!: GameSettings;
  private capturing: { player: number; action: keyof KeyLayout } | null = null;
  private lastPadStatus = '';

  constructor(private input: Input, private onChange: (s: GameSettings) => void, private onClose: () => void) {
    this.root.className = 'overlay settings';
    this.root.hidden = true;
    this.root.innerHTML = `
      <div class="panel settings-panel">
        <h1>Settings</h1>
        <div class="settings-list"></div>
        <p class="hint">↑ ↓ choose · ← → change · Enter or Jump to pick · Esc to go back</p>
      </div>`;
    this.list = this.root.querySelector('.settings-list')!;
    document.body.appendChild(this.root);
  }

  get visible(): boolean {
    return !this.root.hidden;
  }

  open(settings: GameSettings): void {
    this.settings = settings;
    this.index = 0;
    this.buildRows();
    this.render();
    this.root.hidden = false;
  }

  hide(): void {
    this.root.hidden = true;
    this.capturing = null;
  }

  handle(actions: Set<MenuAction>): void {
    const padNow = this.padStatus();
    if (padNow !== this.lastPadStatus) {
      this.lastPadStatus = padNow;
      this.render();
    }
    if (this.capturing) return; // waiting for a key press
    if (actions.has('back')) return this.onClose();
    if (actions.has('up')) this.select(this.index - 1);
    if (actions.has('down')) this.select(this.index + 1);
    const row = this.rows[this.index];
    if (actions.has('left') && row.left) this.change(row.left);
    if (actions.has('right') && row.right) this.change(row.right);
    if (actions.has('confirm') && row.confirm) this.change(row.confirm);
  }

  // ---------- Rows ----------

  private buildRows(): void {
    const s = this.settings;
    const volume = (key: 'music' | 'effects' | 'crowd', label: string, section?: string): Row => ({
      label, section,
      value: () => `<span class="meter">${'■'.repeat(Math.round(s.volumes[key] * 10))}<span class="off">${'■'.repeat(10 - Math.round(s.volumes[key] * 10))}</span></span> ${Math.round(s.volumes[key] * 100)}%`,
      left: () => (s.volumes[key] = Math.max(0, Math.round(s.volumes[key] * 10 - 1) / 10)),
      right: () => (s.volumes[key] = Math.min(1, Math.round(s.volumes[key] * 10 + 1) / 10)),
    });
    const toggle = (key: 'shake' | 'flash' | 'slowMotion', label: string, section?: string): Row => {
      const flip = () => (s[key] = !s[key]);
      return { label, section, value: () => (s[key] ? 'On' : 'Off'), left: flip, right: flip, confirm: flip };
    };
    const cycleQuality = (dir: number) => {
      const i = QUALITIES.indexOf(s.quality);
      s.quality = QUALITIES[(i + dir + QUALITIES.length) % QUALITIES.length];
    };

    const sensitivityMeter = () => {
      const span = SENSITIVITY_RANGE.max - SENSITIVITY_RANGE.min;
      const blocks = Math.max(1, Math.min(10, Math.round(((s.sensitivity - SENSITIVITY_RANGE.min) / span) * 9) + 1));
      return `<span class="meter">${'■'.repeat(blocks)}<span class="off">${'■'.repeat(10 - blocks)}</span></span> ${Math.round(s.sensitivity * 100)}%`;
    };
    const stepSensitivity = (dir: number) => {
      const next = Math.round((s.sensitivity + dir * SENSITIVITY_RANGE.step) * 10) / 10;
      s.sensitivity = Math.max(SENSITIVITY_RANGE.min, Math.min(SENSITIVITY_RANGE.max, next));
    };

    this.rows = [
      {
        label: 'Steering sensitivity (matches bot)', section: 'Driving',
        value: sensitivityMeter,
        left: () => stepSensitivity(-1),
        right: () => stepSensitivity(1),
      },
      volume('music', 'Music', 'Sound'),
      volume('effects', 'Effects'),
      volume('crowd', 'Crowd'),
      {
        label: 'Graphics quality', section: 'Graphics',
        value: () => s.quality[0].toUpperCase() + s.quality.slice(1),
        left: () => cycleQuality(-1), right: () => cycleQuality(1), confirm: () => cycleQuality(1),
      },
      toggle('shake', 'Camera shake', 'Motion'),
      toggle('flash', 'Screen flash on goals'),
      toggle('slowMotion', 'Slow motion on goals'),
    ];
    for (const player of [0, 1]) {
      ACTIONS.forEach((a, i) => {
        this.rows.push({
          label: a.label,
          section: i === 0 ? `Player ${player + 1} keys` : undefined,
          value: () => (this.capturing?.player === player && this.capturing.action === a.key ? '<em>Press a key…</em>' : keyNames(s.keys[player][a.key])),
          confirm: () => this.startCapture(player, a.key),
        });
      });
    }
    this.rows.push(
      { label: 'Reset keys to normal', section: ' ', value: () => '', confirm: () => (s.keys = defaultKeys()) },
      { label: 'Gamepads', value: () => this.padStatus() },
      { label: 'Done', value: () => '', confirm: () => this.onClose() },
    );
  }

  private padStatus(): string {
    const p = [0, 1].map((i) => this.input.padName(i) ?? '—');
    return `P1: ${p[0]} · P2: ${p[1]}`;
  }

  // Wait for the next key and use it for this action.
  private startCapture(player: number, action: keyof KeyLayout): void {
    this.capturing = { player, action };
    this.render();
    this.input.captureNextKey((code) => {
      this.capturing = null;
      if (code !== 'Escape') {
        // A key can only do one thing: take it away from any other action first.
        for (const layout of this.settings.keys) {
          for (const k of Object.keys(layout) as (keyof KeyLayout)[]) {
            if (k !== 'pause') layout[k] = layout[k].filter((c) => c !== code);
          }
        }
        this.settings.keys[player][action] = [code];
        this.onChange(this.settings);
      }
      this.render();
    });
  }

  private change(fn: () => void): void {
    fn();
    this.onChange(this.settings);
    this.render();
  }

  private select(i: number): void {
    this.index = (i + this.rows.length) % this.rows.length;
    this.rowEls.forEach((el, j) => el.classList.toggle('focused', j === this.index));
    this.rowEls[this.index].scrollIntoView({ block: 'nearest' });
  }

  // ---------- Drawing ----------

  private render(): void {
    const scrollTop = this.list.scrollTop;
    this.lastPadStatus = this.padStatus();
    this.list.innerHTML = '';
    this.rowEls = this.rows.map((row, i) => {
      if (row.section) {
        const h = document.createElement('h3');
        h.textContent = row.section;
        this.list.appendChild(h);
      }
      const el = document.createElement('div');
      el.className = 'settings-row' + (i === this.index ? ' focused' : '');
      el.innerHTML = `
        ${row.left ? '<button class="arrow" data-dir="left" aria-label="Less">‹</button>' : '<span class="arrow-gap"></span>'}
        <span class="row-label">${row.label}</span>
        <span class="row-value">${row.value()}</span>
        ${row.right ? '<button class="arrow" data-dir="right" aria-label="More">›</button>' : '<span class="arrow-gap"></span>'}`;
      // Mouse support.
      el.addEventListener('mouseenter', () => this.select(i));
      el.querySelector('[data-dir="left"]')?.addEventListener('click', (e) => { e.stopPropagation(); this.change(row.left!); });
      el.querySelector('[data-dir="right"]')?.addEventListener('click', (e) => { e.stopPropagation(); this.change(row.right!); });
      if (row.confirm) el.addEventListener('click', () => this.change(row.confirm!));
      this.list.appendChild(el);
      return el;
    });
    this.list.scrollTop = scrollTop;
  }
}
