import { KeyLayout } from '../config/controls';

// Turn a key code like "ShiftLeft" into a friendly name like "Left Shift".
export function keyName(code: string): string {
  const special: Record<string, string> = {
    ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
    Space: 'Space', Enter: 'Enter', Escape: 'Esc', Slash: '/', Period: '.', Comma: ',',
    Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Backslash: '\\', Minus: '-', Equal: '=',
    Backquote: '`', Tab: 'Tab', Backspace: 'Backspace',
  };
  if (special[code]) return special[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'Num ' + code.slice(6);
  const side = code.match(/^(Shift|Control|Alt|Meta)(Left|Right)$/);
  if (side) return `${side[2]} ${side[1] === 'Control' ? 'Ctrl' : side[1]}`;
  return code;
}

export function keyNames(codes: string[]): string {
  return codes.length ? codes.map(keyName).join(' or ') : '(none)';
}

// The rows of the controls table shown in How to Play and the pause menu.
export function controlsTable(layouts: KeyLayout[], singlePlayer = false): string {
  const both = (pick: (l: KeyLayout) => string[]) => layouts.map((l) => `<td>${keyNames(pick(l))}</td>`).join('');
  const drive = (l: KeyLayout) => [l.forward, l.left, l.reverse, l.right].map((k) => keyNames(k)).join(' ');
  const header = singlePlayer
    ? '<tr><th></th><th>Keys</th><th>Or</th></tr>'
    : '<tr><th></th><th style="color:#2f7bff">Player 1</th><th style="color:#ff8a1f">Player 2</th></tr>';
  return `<table class="controls-help">
    ${header}
    <tr><th>Drive</th>${layouts.map((l) => `<td>${drive(l)}</td>`).join('')}</tr>
    <tr><th>Jump (twice = flip)</th>${both((l) => l.jump)}</tr>
    <tr><th>Boost</th>${both((l) => l.boost)}</tr>
    <tr><th>Handbrake (drift)</th>${both((l) => l.handbrake)}</tr>
    <tr><th>Ball cam</th>${both((l) => l.ballCam)}</tr>
    <tr><th>Gamepad</th><td colspan="2">Triggers drive · Stick steers · A jump · B boost · X handbrake · Y ball cam</td></tr>
  </table>`;
}
