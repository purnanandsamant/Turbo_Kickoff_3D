// The in-match overlay. For now: a round boost gauge in each player's corner.
// Milestone 3 adds the score and timer.
export class Hud {
  private root = document.createElement('div');
  private gauges: { el: HTMLDivElement; value: HTMLSpanElement }[] = [];

  constructor(playerColors: string[]) {
    this.root.className = 'hud';
    playerColors.forEach((color, i) => {
      const el = document.createElement('div');
      el.className = `boost-gauge ${i === 0 ? 'left' : 'right'}`;
      el.style.setProperty('--player-color', color);
      const value = document.createElement('span');
      el.appendChild(value);
      this.root.appendChild(el);
      this.gauges.push({ el, value });
    });
    document.body.appendChild(this.root);
  }

  setBoost(player: number, amount: number): void {
    const g = this.gauges[player];
    const rounded = Math.floor(amount);
    g.el.style.setProperty('--fill', `${amount}%`);
    if (g.value.textContent !== String(rounded)) g.value.textContent = String(rounded);
  }
}
