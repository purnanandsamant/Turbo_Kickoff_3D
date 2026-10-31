// The in-match overlay: scoreboard and clock at the top, a big banner in
// the middle (countdown, GOAL!, OVERTIME) and a boost gauge in each
// player's corner.
export class Hud {
  private root = document.createElement('div');
  private gauges: { el: HTMLDivElement; value: HTMLSpanElement }[] = [];
  private scores: HTMLSpanElement[] = [];
  private clock = document.createElement('div');
  private banner = document.createElement('div');
  private bannerTimeLeft = 0;
  private ballCamLabels: HTMLDivElement[] = [];
  private divider = document.createElement('div');
  private teamBoxes: HTMLDivElement[] = [];
  private flashEl = document.createElement('div');
  private replayEl = document.createElement('div');

  constructor(playerColors: string[]) {
    this.root.className = 'hud';

    // ---- Scoreboard ----
    // Each team also has a symbol (circle / triangle), so color-blind
    // players can tell them apart.
    const board = document.createElement('div');
    board.className = 'scoreboard';
    const symbols = [
      '<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="8" /></svg>',
      '<svg viewBox="0 0 20 20"><polygon points="10,2 19,18 1,18" /></svg>',
    ];
    playerColors.forEach((color, i) => {
      const team = document.createElement('div');
      team.className = 'team-score';
      team.style.background = color;
      const symbol = document.createElement('span');
      symbol.className = 'team-symbol';
      symbol.innerHTML = symbols[i];
      const score = document.createElement('span');
      score.textContent = '0';
      team.append(symbol, score);
      this.scores.push(score);
      this.teamBoxes.push(team);
      if (i === 1) board.appendChild(this.clock);
      board.appendChild(team);
    });
    this.clock.className = 'clock';
    this.root.appendChild(board);

    // ---- Middle banner ----
    this.banner.className = 'banner';
    this.root.appendChild(this.banner);

    // ---- Boost gauges ----
    playerColors.forEach((color, i) => {
      const el = document.createElement('div');
      el.className = `boost-gauge ${i === 0 ? 'left' : 'right'}`;
      el.style.setProperty('--player-color', color);
      const value = document.createElement('span');
      el.appendChild(value);
      this.root.appendChild(el);
      this.gauges.push({ el, value });

      const label = document.createElement('div');
      label.className = `ballcam-label ${i === 0 ? 'left' : 'right'}`;
      label.textContent = 'BALL CAM';
      this.root.appendChild(label);
      this.ballCamLabels.push(label);
    });

    // A white flash over the whole screen when a goal goes in.
    this.flashEl.className = 'screen-flash';
    this.root.appendChild(this.flashEl);

    // "REPLAY" label shown while a goal replay plays.
    this.replayEl.className = 'replay-label';
    this.replayEl.innerHTML = '<span class="rec-dot"></span>REPLAY';
    this.root.appendChild(this.replayEl);

    // A line down the middle between the two players' views.
    this.divider.className = 'split-divider';
    this.root.appendChild(this.divider);

    document.body.appendChild(this.root);
  }

  setBoost(player: number, amount: number): void {
    const g = this.gauges[player];
    g.el.style.setProperty('--fill', `${amount}%`);
    setText(g.value, String(Math.floor(amount)));
  }

  // Use the players' paint colors for the scoreboard and boost gauges.
  setColors(colors: string[]): void {
    colors.forEach((c, i) => {
      this.teamBoxes[i].style.background = c;
      this.gauges[i].el.style.setProperty('--player-color', c);
    });
  }

  // Hide everything while the menus are up.
  setVisible(visible: boolean): void {
    this.root.hidden = !visible;
  }

  // Goal! Flash the screen and make the scorer's score box pulse.
  goalFlash(team: number, flashScreen: boolean): void {
    restartAnimation(this.teamBoxes[team], 'flash');
    if (flashScreen) restartAnimation(this.flashEl, 'on');
  }

  // A short message that fades away by itself.
  toast(text: string): void {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = text;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 4000);
  }

  // One player against the bot: only one view, one boost gauge.
  setSinglePlayer(on: boolean): void {
    this.root.classList.toggle('single', on);
  }

  setReplay(on: boolean): void {
    this.root.classList.toggle('replay', on);
  }

  setBallCam(player: number, on: boolean): void {
    this.ballCamLabels[player].classList.toggle('on', on);
  }

  // Hide the in-match pieces during the stadium fly-over.
  setSplit(split: boolean): void {
    this.root.classList.toggle('intro', !split);
  }

  setScore(score: number[]): void {
    score.forEach((s, i) => setText(this.scores[i], String(s)));
  }

  // Show the time left, or "+0:12" counting up in overtime, or the goal target.
  setClock(text: string, overtime: boolean): void {
    setText(this.clock, text);
    this.clock.classList.toggle('overtime', overtime);
  }

  // Show big text in the middle. seconds = 0 keeps it up until hideBanner().
  showBanner(text: string, color = '#ffffff', seconds = 0): void {
    setText(this.banner, text);
    this.banner.style.color = color;
    this.banner.classList.add('visible');
    this.bannerTimeLeft = seconds;
  }

  hideBanner(): void {
    this.banner.classList.remove('visible');
    this.bannerTimeLeft = 0;
  }

  // Call every frame so timed banners disappear on their own.
  update(dt: number): void {
    if (this.bannerTimeLeft > 0) {
      this.bannerTimeLeft -= dt;
      if (this.bannerTimeLeft <= 0) this.hideBanner();
    }
  }
}

// Play a CSS animation again from the start, even if it's already running.
function restartAnimation(el: HTMLElement, cls: string): void {
  el.classList.remove(cls);
  void el.offsetWidth; // makes the browser notice the class was removed
  el.classList.add(cls);
}

// Only touch the page when the text actually changes (cheaper for the browser).
function setText(el: HTMLElement, text: string): void {
  if (el.textContent !== text) el.textContent = text;
}

// Turn seconds into "2:59".
export function formatTime(seconds: number): string {
  const s = Math.ceil(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
