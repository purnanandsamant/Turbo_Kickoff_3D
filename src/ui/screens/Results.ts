import { PlayerStats } from '../../core/Match';

// The end-of-match screen: winner, final score, stats and a Rematch button.
// (Milestone 5 adds "Change cars" and "Main menu".)
export class ResultsScreen {
  private root = document.createElement('div');

  constructor(private onRematch: () => void) {
    this.root.className = 'overlay results';
    this.root.hidden = true;
    document.body.appendChild(this.root);
  }

  get visible(): boolean {
    return !this.root.hidden;
  }

  show(score: number[], stats: PlayerStats[], winner: number | null, names: string[], colors: string[]): void {
    const title = winner === null ? "It's a tie!" : `${names[winner]} wins!`;
    const titleColor = winner === null ? '#ffffff' : colors[winner];
    const row = (label: string, get: (s: PlayerStats) => number) =>
      `<tr><td>${get(stats[0])}</td><th>${label}</th><td>${get(stats[1])}</td></tr>`;

    this.root.innerHTML = `
      <div class="panel">
        <h1 style="color:${titleColor}">${title}</h1>
        <div class="final-score">
          <span style="color:${colors[0]}">${score[0]}</span>
          <span class="dash">-</span>
          <span style="color:${colors[1]}">${score[1]}</span>
        </div>
        <table class="stats">
          <tr><td style="color:${colors[0]}">${names[0]}</td><th></th><td style="color:${colors[1]}">${names[1]}</td></tr>
          ${row('Goals', (s) => s.goals)}
          ${row('Shots', (s) => s.shots)}
          ${row('Saves', (s) => s.saves)}
          ${row('Boost used', (s) => Math.round(s.boostUsed))}
        </table>
        <button class="big-button">Rematch</button>
        <p class="hint">Press Enter or Space</p>
      </div>`;
    this.root.querySelector('button')!.addEventListener('click', () => this.onRematch());
    this.root.hidden = false;
  }

  hide(): void {
    this.root.hidden = true;
  }
}
