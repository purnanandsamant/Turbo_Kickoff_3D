// The pause menu. (Settings and Quit to menu arrive in later milestones.)
export class PauseScreen {
  private root = document.createElement('div');

  constructor(onResume: () => void, onRestart: () => void) {
    this.root.className = 'overlay pause';
    this.root.hidden = true;
    this.root.innerHTML = `
      <div class="panel">
        <h1>Paused</h1>
        <button class="big-button" data-action="resume">Resume</button>
        <button class="big-button secondary" data-action="restart">Restart match</button>
        <p class="hint">Press Esc to resume</p>
      </div>`;
    this.root.querySelector('[data-action="resume"]')!.addEventListener('click', onResume);
    this.root.querySelector('[data-action="restart"]')!.addEventListener('click', onRestart);
    document.body.appendChild(this.root);
  }

  show(): void {
    this.root.hidden = false;
  }

  hide(): void {
    this.root.hidden = true;
  }
}
