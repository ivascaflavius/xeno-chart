// Says so when the browser stops keeping the game, and offers a way out.
import { el } from './components/dom.js';
import { button } from './components/kit.js';
import { toast } from './components/toast.js';
import { exportSaveToFile } from '../save/saveManager.js';

let bar = null;

export function showSaveState(gs, ok) {
  bar?.remove();
  if (ok) {
    if (bar) toast({ tier: 'minor', title: 'Saving again', body: 'Your expedition is safe', iconName: 'save' });
    bar = null;
    return;
  }
  bar = el('div', { className: 'update-bar save-bar', role: 'alert' }, [
    el('span', { text: 'Your browser is not saving this game: its storage is full or turned off. Export a copy before you close it.' }),
    button('Export', () => exportSaveToFile(gs.save), { kind: 'primary' }),
    button('Hide', () => bar.remove(), { kind: 'quiet' }),
  ]);
  document.body.append(bar);
}
