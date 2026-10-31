import { PlayerStats } from '../../core/Match';
import { MenuAction } from '../../core/Input';
import { ButtonMenu } from '../menu';

export interface ResultsActions {
  rematch: () => void;
  changeCars: () => void;
  mainMenu: () => void;
}

// The end-of-match screen: winner, final score, stats and what to do next.
export class ResultsScreen {
  private root = document.createElement('div');
  private menu: ButtonMenu | null = null;

  constructor(private actions: ResultsActions) {
    this.root.className = 'overlay results';
    this.root.hidden = true;
    document.body.appendChild(this.root);
  }

  get visible(): boolean {
    return !this.root.hidden;
  }

  show(score: number[], stats: PlayerStats[], winner: number | null, names: string[], colors: string[]): void {
    const title = winner === null ? "It's a tie!" : names[winner] === 'You' ? 'You win!' : `${names[winner]} wins!`;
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
        <button class="big-button" data-action="rematch">Rematch</button>
        <button class="big-button secondary" data-action="cars">Change cars</button>
        <button class="big-button secondary" data-action="menu">Main menu</button>
      </div>`;
    const btn = (a: string) => this.root.querySelector<HTMLButtonElement>(`[data-action="${a}"]`)!;
    btn('rematch').addEventListener('click', this.actions.rematch);
    btn('cars').addEventListener('click', this.actions.changeCars);
    btn('menu').addEventListener('click', this.actions.mainMenu);
    this.menu = new ButtonMenu([btn('rematch'), btn('cars'), btn('menu')]);
    this.root.hidden = false;
  }

  hide(): void {
    this.root.hidden = true;
  }

  handle(actions: Set<MenuAction>): void {
    this.menu?.handle(actions);
  }
}
