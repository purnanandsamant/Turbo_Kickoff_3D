import { MATCH_LENGTHS } from '../../config/game';
import { MenuAction } from '../../core/Input';
import { ButtonMenu } from '../menu';

// Pick how long the match lasts. (1 player vs bot arrives in Milestone 7.)
export class ModeSelectScreen {
  private root = document.createElement('div');
  private menu: ButtonMenu;
  private buttons: HTMLButtonElement[];

  constructor(onPick: (lengthId: string) => void, private onBack: () => void) {
    this.root.className = 'overlay mode-select';
    this.root.hidden = true;
    this.root.innerHTML = `
      <div class="panel">
        <h1>2 Players</h1>
        <p class="subtitle">Split screen · How long should the match be?</p>
        ${MATCH_LENGTHS.map((m) => `<button class="big-button" data-length="${m.id}">${m.name}</button>`).join('')}
        <button class="big-button secondary" data-action="back">Back</button>
      </div>`;
    this.buttons = [...this.root.querySelectorAll<HTMLButtonElement>('button')];
    for (const b of this.buttons) {
      b.addEventListener('click', () => (b.dataset.length ? onPick(b.dataset.length) : onBack()));
    }
    this.menu = new ButtonMenu(this.buttons);
    document.body.appendChild(this.root);
  }

  // Highlight the length picked last time.
  show(lengthId: string): void {
    const i = this.buttons.findIndex((b) => b.dataset.length === lengthId);
    this.menu.select(Math.max(0, i));
    this.root.hidden = false;
  }

  hide(): void {
    this.root.hidden = true;
  }

  handle(actions: Set<MenuAction>): void {
    if (actions.has('back')) this.onBack();
    else this.menu.handle(actions);
  }
}
