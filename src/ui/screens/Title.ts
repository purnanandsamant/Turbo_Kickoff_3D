import { KeyLayout } from '../../config/controls';
import { MenuAction } from '../../core/Input';
import { ButtonMenu } from '../menu';
import { controlsTable } from '../keys';

// The first screen: a big logo over the stadium, with Play, Settings and How to Play.
export class TitleScreen {
  private root = document.createElement('div');
  private main: HTMLDivElement;
  private howTo: HTMLDivElement;
  private mainMenu: ButtonMenu;
  private howToMenu: ButtonMenu;
  private showingHowTo = false;

  constructor(onPlay: () => void, onSettings: () => void) {
    this.root.className = 'overlay title-screen';
    this.root.hidden = true;
    this.root.innerHTML = `
      <div class="title-main">
        <h1 class="logo"><span>TURBO</span><span>KICKOFF</span><span class="logo-3d">3D</span></h1>
        <div class="menu-buttons">
          <button class="big-button" data-action="play">Play</button>
          <button class="big-button secondary" data-action="settings">Settings</button>
          <button class="big-button secondary" data-action="howto">How to Play</button>
        </div>
      </div>
      <div class="panel how-to" hidden>
        <h1>How to Play</h1>
        <p>Drive into the giant ball and knock it into the other team's goal.
        Most goals when the time runs out wins! A tie goes to overtime: next goal wins.</p>
        <div class="controls-slot"></div>
        <p>Drive over the glowing yellow pads to fill up your boost.</p>
        <button class="big-button" data-action="back">Got it!</button>
      </div>`;
    this.main = this.root.querySelector('.title-main')!;
    this.howTo = this.root.querySelector('.how-to')!;
    const btn = (a: string) => this.root.querySelector<HTMLButtonElement>(`[data-action="${a}"]`)!;
    btn('play').addEventListener('click', onPlay);
    btn('settings').addEventListener('click', onSettings);
    btn('howto').addEventListener('click', () => this.setHowTo(true));
    btn('back').addEventListener('click', () => this.setHowTo(false));
    this.mainMenu = new ButtonMenu([btn('play'), btn('settings'), btn('howto')]);
    this.howToMenu = new ButtonMenu([btn('back')]);
    document.body.appendChild(this.root);
  }

  private setHowTo(on: boolean): void {
    this.showingHowTo = on;
    this.main.hidden = on;
    this.howTo.hidden = !on;
  }

  show(layouts: KeyLayout[], keepSelection = false): void {
    this.root.querySelector('.controls-slot')!.innerHTML = controlsTable(layouts) + '<p>Press Esc (or Start on a gamepad) to pause.</p>';
    if (!keepSelection) {
      this.setHowTo(false);
      this.mainMenu.select(0);
    }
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
