import { STADIUMS } from '../../config/stadiums';
import { MenuAction } from '../../core/Input';
import { ButtonMenu } from '../menu';

// Four big cards with a moving preview of each stadium. Either player can
// pick one, or choose Random.
export class StadiumSelectScreen {
  private root = document.createElement('div');
  private menu: ButtonMenu;
  private buttons: HTMLButtonElement[];

  constructor(onPick: (stadiumId: string) => void, private onBack: () => void) {
    this.root.className = 'overlay stadium-select';
    this.root.hidden = true;
    this.root.innerHTML = `
      <div class="panel">
        <h1>Pick a stadium</h1>
        <div class="stadium-cards">
          ${STADIUMS.map((s) => `
            <button class="stadium-card" data-stadium="${s.id}">
              <img alt="" />
              <div class="card-text"><div class="card-name">${s.name}</div><div class="card-desc">${s.description}</div></div>
            </button>`).join('')}
        </div>
        <button class="big-button secondary" data-stadium="random">Random</button>
        <button class="big-button secondary" data-action="back">Back</button>
      </div>`;
    this.buttons = [...this.root.querySelectorAll<HTMLButtonElement>('button')];
    for (const b of this.buttons) {
      b.addEventListener('click', () => {
        const id = b.dataset.stadium;
        if (!id) return onBack();
        onPick(id === 'random' ? STADIUMS[Math.floor(Math.random() * STADIUMS.length)].id : id);
      });
    }
    this.menu = new ButtonMenu(this.buttons);
    document.body.appendChild(this.root);
  }

  // Pictures of each stadium (made by the game when it starts).
  setPreviews(images: Record<string, string>): void {
    this.root.querySelectorAll<HTMLButtonElement>('.stadium-card').forEach((card) => {
      const src = images[card.dataset.stadium!];
      if (src) card.querySelector('img')!.src = src;
    });
  }

  show(lastStadium: string): void {
    const i = this.buttons.findIndex((b) => b.dataset.stadium === lastStadium);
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
