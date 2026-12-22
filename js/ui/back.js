// The phone's back gesture. The game is one page, so without this a swipe from
// the edge would leave it. Instead the browser's history holds one entry for
// each step the player is away from the title screen, and going back takes one.

/**
 * `depth()` says how many steps back() could take right now; `back()` takes one.
 * Returns a function to call whenever that depth may have changed.
 */
export function startBack({ depth, back }) {
  let entries = window.history.state?.xv || 0; // still there after a reload
  let settling = false; // on the way back to the first entry
  const go = (n) => { try { window.history.go(n); } catch { settling = false; } };

  function sync() {
    if (settling) return;
    const want = Math.min(8, depth());
    // On the title screen nothing is left to undo, so the next swipe should leave.
    if (want === 0 && entries > 0) { settling = true; go(-entries); return; }
    try { while (entries < want) { window.history.pushState({ xv: entries + 1 }, ''); entries += 1; } } catch { /* some embeds forbid it */ }
  }

  window.addEventListener('popstate', (e) => {
    const at = e.state?.xv || 0;
    const forward = at > entries;
    entries = at;
    if (settling) { settling = false; sync(); return; }
    if (!forward && depth() > 0) back();
    sync();
  });
  sync();
  return sync;
}
