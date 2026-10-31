import { MenuAction } from '../../core/Input';
import { ButtonMenu } from '../menu';

// The first screen: a big logo over the stadium, with Play and How to Play.
// (Settings joins in Milestone 7.)
export class TitleScreen {
  private root = document.createElement('div');
  private main: HTMLDivElement;
  private howTo: HTMLDivElement;
  private mainMenu: ButtonMenu;
  private howToMenu: ButtonMenu;
  private showingHowTo = false;

  constructor(onPlay: () => void) {
    this.root.className = 'overlay title-screen';
    this.root.hidden = true;
    this.root.innerHTML = `
      <div class="title-main">
        <h1 class="logo"><span>TURBO</span><span>KICKOFF</span><span class="logo-3d">3D</span></h1>
        <div class="menu-buttons">
          <button class="big-button" data-action="play">Play</button>
          <button class="big-button secondary" data-action="howto">How to Play</button>
        </div>
      </div>
      <div class="panel how-to" hidden>
        <h1>How to Play</h1>
        <p>Drive into the giant ball and knock it into the other team's goal.
        Most goals when the time runs out wins! A tie goes to overtime: next goal wins.</p>
        <table class="controls-help">
          <tr><th></th><th style="color:#2f7bff">Player 1</th><th style="color:#ff8a1f">Player 2</th></tr>
          <tr><th>Drive</th><td>W A S D</td><td>Arrow keys</td></tr>
          <tr><th>Jump (press twice to flip)</th><td>Space</td><td>Right Ctrl or Enter</td></tr>
          <tr><th>Boost</th><td>Left Shift</td><td>Right Shift</td></tr>
          <tr><th>Handbrake (drift)</th><td>C</td><td>/</td></tr>
          <tr><th>Ball cam</th><td>Q</td><td>.</td></tr>
          <tr><th>Pause</th><td>Esc</td><td>Esc</td></tr>
        </table>
        <p>Drive over the glowing yellow pads to fill up your boost.</p>
        <button class="big-button" data-action="back">Got it!</button>
      </div>`;
    this.main = this.root.querySelector('.title-main')!;
    this.howTo = this.root.querySelector('.how-to')!;
    const btn = (a: string) => this.root.querySelector<HTMLButtonElement>(`[data-action="${a}"]`)!;
    btn('play').addEventListener('click', onPlay);
    btn('howto').addEventListener('click', () => this.setHowTo(true));
    btn('back').addEventListener('click', () => this.setHowTo(false));
    this.mainMenu = new ButtonMenu([btn('play'), btn('howto')]);
    this.howToMenu = new ButtonMenu([btn('back')]);
    document.body.appendChild(this.root);
  }

  private setHowTo(on: boolean): void {
    this.showingHowTo = on;
    this.main.hidden = on;
    this.howTo.hidden = !on;
  }

  show(): void {
    this.setHowTo(false);
    this.root.hidden = false;
  }

  hide(): void {
    this.root.hidden = true;
  }

  handle(actions: Set<MenuAction>): void {
    if (this.showingHowTo) {
      if (actions.has('back')) this.setHowTo(false);
      else this.howToMenu.handle(actions);
    } else {
      this.mainMenu.handle(actions);
    }
  }
}
