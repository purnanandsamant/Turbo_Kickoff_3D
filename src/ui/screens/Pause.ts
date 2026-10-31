// The pause menu, with a reminder of the controls.
// (Settings and Quit to menu arrive in later milestones.)
export class PauseScreen {
  private root = document.createElement('div');

  constructor(onResume: () => void, onRestart: () => void) {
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
