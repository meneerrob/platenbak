/* De Platenbak: Het bevestigingsvenster en de meldingen onderin. */

// Eigen bevestigingsvenster. Geeft een Promise met de value van de gekozen knop, of null bij annuleren.
let appDialogResolve = null;
let appDialogReturnFocus = null;

function closeAppDialog(value) {
    const dialog = document.getElementById('app-dialog');
    if (!dialog || dialog.classList.contains('hidden')) return;
    dialog.classList.add('hidden');
    const resolve = appDialogResolve;
    appDialogResolve = null;
    if (appDialogReturnFocus && typeof appDialogReturnFocus.focus === 'function') {
        try { appDialogReturnFocus.focus(); } catch (e) { /* negeren */ }
    }
    appDialogReturnFocus = null;
    if (resolve) resolve(value);
}

function showAppDialog({ title, message = '', buttons = [] }) {
    const dialog = document.getElementById('app-dialog');
    if (appDialogResolve) closeAppDialog(null);
    document.getElementById('app-dialog-title').textContent = title || '';
    document.getElementById('app-dialog-message').textContent = message;
    const box = document.getElementById('app-dialog-buttons');
    box.innerHTML = '';
    const styles = {
        primary: 'bg-burnt hover:bg-burnt-hover text-paper shadow-sm',
        danger: 'bg-burnt hover:bg-burnt-hover text-paper shadow-sm',
        secondary: 'bg-walnut hover:bg-ink text-paper',
        cancel: 'border border-walnut/30 text-walnut hover:bg-walnut/10'
    };
    let focusTarget = null;
    buttons.forEach(btnDef => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = btnDef.label;
        btn.className = `px-4 py-2.5 rounded-xl text-sm font-bold transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-burnt focus-visible:ring-offset-2 ${styles[btnDef.style] || styles.cancel}`;
        btn.addEventListener('click', () => closeAppDialog(btnDef.value === undefined ? null : btnDef.value));
        box.appendChild(btn);
        if (btnDef.style === 'cancel' || !focusTarget) focusTarget = btn;
    });
    appDialogReturnFocus = document.activeElement;
    dialog.classList.remove('hidden');
    if (focusTarget) focusTarget.focus();
    return new Promise(resolve => { appDialogResolve = resolve; });
}

function appConfirm(title, message, confirmLabel = 'OK', danger = false) {
    return showAppDialog({
        title,
        message,
        buttons: [
            { label: 'Annuleren', value: false, style: 'cancel' },
            { label: confirmLabel, value: true, style: danger ? 'danger' : 'primary' }
        ]
    }).then(v => v === true);
}

function bindAppDialog() {
    const dialog = document.getElementById('app-dialog');
    dialog.addEventListener('click', (e) => {
        if (e.target === dialog) closeAppDialog(null);
    });
    // Escape sluit alleen het bevestigingsvenster, niet het venster eronder.
    window.addEventListener('keydown', (e) => {
        if (dialog.classList.contains('hidden')) return;
        if (e.key === 'Escape') {
            e.preventDefault();
            e.stopImmediatePropagation();
            closeAppDialog(null);
        } else if (e.key === 'Tab') {
            const focusables = Array.from(dialog.querySelectorAll('button'));
            if (focusables.length === 0) return;
            const first = focusables[0];
            const last = focusables[focusables.length - 1];
            if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
            else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        }
    }, true);
}

function showToast(message, type = 'success', options = {}) {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    const bgClass = type === 'error'
        ? 'bg-burnt text-paper'
        : type === 'info'
            ? 'bg-walnut text-paper'
            : 'bg-ink text-paper';

    toast.className = `${bgClass} px-4 py-2.5 rounded-xl shadow-lg text-xs sm:text-sm font-medium border border-paper/15 transition-all duration-300 opacity-0 translate-y-2 flex items-center gap-3 pointer-events-auto max-w-full`;

    const textSpan = document.createElement('span');
    textSpan.className = 'min-w-0 break-words leading-snug';
    textSpan.textContent = message;
    toast.appendChild(textSpan);

    if (typeof options.undoCallback === 'function') {
        const undoBtn = document.createElement('button');
        undoBtn.type = 'button';
        undoBtn.textContent = options.actionLabel || 'Ongedaan maken';
        undoBtn.className = 'px-2.5 py-1 rounded-lg bg-mustard text-onmustard font-bold text-xs hover:bg-mustard-hover transition cursor-pointer shrink-0';
        undoBtn.addEventListener('click', () => {
            options.undoCallback();
            toast.remove();
        });
        toast.appendChild(undoBtn);
    }

    container.appendChild(toast);

    requestAnimationFrame(() => {
        toast.classList.remove('opacity-0', 'translate-y-2');
    });

    const baseDuration = typeof options.undoCallback === 'function' ? 5500 : 3200;
    // Langere meldingen blijven langer staan, zodat ze uit te lezen zijn.
    const duration = Math.min(9000, baseDuration + Math.max(0, String(message).length - 50) * 40);
    setTimeout(() => {
        if (!toast.parentNode) return;
        toast.classList.add('opacity-0', 'translate-y-2');
        setTimeout(() => toast.remove(), 300);
    }, duration);
}
