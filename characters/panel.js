// Keep the map canvas mounted. Its camera, cutaway and comparison stay intact.
const link = document.getElementById('roster');
const root = document.getElementById('character-panel').shadowRoot;

// Older browsers and modified clicks still follow the standalone link.
if (root) {
    const panel = root.querySelector('dialog');
    const back = root.getElementById('return');
    // Loading a pose can disable the focused control. Keep shortcuts away
    // from the map's window handler even when focus falls back to the body.
    document.addEventListener('keydown', event => {
        if (panel.open) event.stopPropagation();
    });
    back.onclick = () => panel.close();
    link.setAttribute('aria-haspopup', 'dialog');
    link.onclick = e => {
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        const place = document.getElementById('name')?.textContent || 'Mega-Primus';
        back.textContent = `‹ ${place}`;
        panel.showModal();
        import('./viewer.js').catch(error => {
            root.querySelector('output').textContent = 'Could not open the roster. Reload to try again.';
            console.error(error);
        });
    };
}
