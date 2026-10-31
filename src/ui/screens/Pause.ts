import { KeyLayout } from '../../config/controls';
import { MenuAction } from '../../core/Input';
import { ButtonMenu } from '../menu';
import { controlsTable } from '../keys';

export interface PauseActions {
  resume: () => void;
  restart: () => void;
  settings: () => void;
  quit: () => void;
}

// The pause menu, with a reminder of the controls.
export class PauseScreen {
  private root = document.createElement('div');
  private menu: ButtonMenu;

  constructor(actions: PauseActions) {
    this.root.className = 'overlay pause';
    this.root.hidden = true;
    this.root.innerHTML = `
      <div class="panel">
        <h1>Paused</h1>
        <div class="controls-slot"></div>
        <button class="big-button" data-action="resume">Resume</button>
        <button class="big-button secondary" data-action="restart">Restart match</button>
        <button class="big-button secondary" data-action="settings">Settings</button>
        <button class="big-button secondary" data-action="quit">Quit to menu</button>
        <p class="hint">Press Esc to resume</p>
      </div>`;
    const btn = (a: string) => this.root.querySelector<HTMLButtonElement>(`[data-action="${a}"]`)!;
    btn('resume').addEventListener('click', actions.resume);
    btn('restart').addEventListener('click', actions.restart);
    btn('settings').addEventListener('click', actions.settings);
    btn('quit').addEventListener('click', actions.quit);
    this.menu = new ButtonMenu([btn('resume'), btn('restart'), btn('settings'), btn('quit')]);
    document.body.appendChild(this.root);
  }

  // Show the menu with the current keys (they can be changed in Settings).
  show(layouts: KeyLayout[], singlePlayer: boolean, keepSelection = false): void {
    this.root.querySelector('.controls-slot')!.innerHTML = controlsTable(layouts, singlePlayer);
    if (!keepSelection) this.menu.select(0);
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
