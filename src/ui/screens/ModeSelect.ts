import { MATCH_LENGTHS } from '../../config/game';
import { MenuAction } from '../../core/Input';
import { ButtonMenu } from '../menu';

// 'two' = two players, split screen. 'easy' / 'medium' / 'hard' = one player against the bot.
export type PlayMode = 'two' | 'easy' | 'medium' | 'hard';

const MODES: { id: PlayMode; name: string }[] = [
  { id: 'two', name: '2 Players · split screen' },
  { id: 'easy', name: '1 Player vs Bot · Easy' },
  { id: 'medium', name: '1 Player vs Bot · Medium' },
  { id: 'hard', name: '1 Player vs Bot · Hard' },
];

// Two quick questions: who's playing, and how long is the match?
export class ModeSelectScreen {
  private root = document.createElement('div');
  private pages: { el: HTMLDivElement; menu: ButtonMenu; buttons: HTMLButtonElement[] }[] = [];
  private page = 0;
  private mode: PlayMode = 'two';

  constructor(onPick: (mode: PlayMode, lengthId: string) => void, private onBack: () => void) {
    this.root.className = 'overlay mode-select';
    this.root.hidden = true;
    this.root.innerHTML = `
      <div class="panel" data-page="0">
        <h1>Who's playing?</h1>
        ${MODES.map((m) => `<button class="big-button" data-mode="${m.id}">${m.name}</button>`).join('')}
        <button class="big-button secondary" data-action="back">Back</button>
      </div>
      <div class="panel" data-page="1" hidden>
        <h1>How long?</h1>
        <p class="subtitle"></p>
        ${MATCH_LENGTHS.map((m) => `<button class="big-button" data-length="${m.id}">${m.name}</button>`).join('')}
        <button class="big-button secondary" data-action="back">Back</button>
      </div>`;
    this.root.querySelectorAll<HTMLDivElement>('.panel').forEach((el) => {
      const buttons = [...el.querySelectorAll<HTMLButtonElement>('button')];
      this.pages.push({ el, buttons, menu: new ButtonMenu(buttons) });
    });
    this.pages[0].buttons.forEach((b) =>
      b.addEventListener('click', () => (b.dataset.mode ? this.pickMode(b.dataset.mode as PlayMode) : onBack())),
    );
    this.pages[1].buttons.forEach((b) =>
      b.addEventListener('click', () => (b.dataset.length ? onPick(this.mode, b.dataset.length) : this.showPage(0))),
    );
    document.body.appendChild(this.root);
  }

  private pickMode(mode: PlayMode): void {
    this.mode = mode;
    this.root.querySelector('.subtitle')!.textContent = MODES.find((m) => m.id === mode)!.name;
    this.showPage(1);
  }

  private showPage(n: number): void {
    this.page = n;
    this.pages.forEach((p, i) => (p.el.hidden = i !== n));
  }

  // Highlight the choices from last time.
  show(mode: PlayMode, lengthId: string): void {
    this.mode = mode;
    const select = (page: number, attr: string, value: string) => {
      const i = this.pages[page].buttons.findIndex((b) => b.dataset[attr] === value);
      this.pages[page].menu.select(Math.max(0, i));
    };
    select(0, 'mode', mode);
    select(1, 'length', lengthId);
    this.showPage(0);
    this.root.hidden = false;
  }

  hide(): void {
    this.root.hidden = true;
  }

  handle(actions: Set<MenuAction>): void {
    if (actions.has('back')) {
      if (this.page === 1) this.showPage(0);
      else this.onBack();
      return;
    }
    this.pages[this.page].menu.handle(actions);
  }
}
