import { MenuAction } from '../../core/Input';
import { ButtonMenu } from '../menu';

export interface PauseActions {
  resume: () => void;
  restart: () => void;
  quit: () => void;
}

// The pause menu, with a reminder of the controls.
// (Settings arrives in Milestone 7.)
export class PauseScreen {
  private root = document.createElement('div');
  private menu: ButtonMenu;

  constructor(actions: PauseActions) {
    this.root.className = 'overlay pause';
    this.root.hidden = true;
    this.root.innerHTML = `
      <div class="panel">
        <h1>Paused</h1>
        <table class="controls-help">
          <tr><th></th><th style="color:#2f7bff">Player 1</th><th style="color:#ff8a1f">Player 2</th></tr>
          <tr><th>Drive</th><td>W A S D</td><td>Arrow keys</td></tr>
          <tr><th>Jump / flip</th><td>Space</td><td>Right Ctrl or Enter</td></tr>
          <tr><th>Boost</th><td>Left Shift</td><td>Right Shift</td></tr>
          <tr><th>Handbrake</th><td>C</td><td>/</td></tr>
          <tr><th>Ball cam</th><td>Q</td><td>.</td></tr>
        </table>
        <button class="big-button" data-action="resume">Resume</button>
        <button class="big-button secondary" data-action="restart">Restart match</button>
        <button class="big-button secondary" data-action="quit">Quit to menu</button>
        <p class="hint">Press Esc to resume</p>
      </div>`;
    const btn = (a: string) => this.root.querySelector<HTMLButtonElement>(`[data-action="${a}"]`)!;
    btn('resume').addEventListener('click', actions.resume);
    btn('restart').addEventListener('click', actions.restart);
    btn('quit').addEventListener('click', actions.quit);
    this.menu = new ButtonMenu([btn('resume'), btn('restart'), btn('quit')]);
    document.body.appendChild(this.root);
  }

  show(): void {
    this.menu.select(0);
    this.root.hidden = false;
  }

  hide(): void {
    this.root.hidden = true;
  }

  // Esc is handled by the game (it resumes), so only arrows and confirm here.
  handle(actions: Set<MenuAction>): void {
    this.menu.handle(actions);
  }
}
