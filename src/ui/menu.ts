import { MenuAction } from '../core/Input';

// Moves a highlight up and down a list of buttons with the keyboard
// (or gamepad), and "clicks" the highlighted one on confirm.
export class ButtonMenu {
  private index = 0;

  constructor(private buttons: HTMLButtonElement[]) {
    // Moving the mouse over a button highlights it too.
    buttons.forEach((b, i) => b.addEventListener('mouseenter', () => this.select(i)));
    this.select(0);
  }

  select(i: number): void {
    this.index = (i + this.buttons.length) % this.buttons.length;
    this.buttons.forEach((b, j) => b.classList.toggle('focused', j === this.index));
  }

  handle(actions: Set<MenuAction>): void {
    if (actions.has('up') || actions.has('left')) this.select(this.index - 1);
    if (actions.has('down') || actions.has('right')) this.select(this.index + 1);
    if (actions.has('confirm')) this.buttons[this.index].click();
  }
}
