/* De Platenbak: Datums, speelduur en veilige tekst. */

function extractYear(dateStr) {
    if (!dateStr) return '';
    const match = String(dateStr).match(/^(\d{4})/);
    return match ? match[1] : '';
}

function formatFullReleaseDate(dateStr, fallbackYear) {
    if (!dateStr) return fallbackYear || '';
    try {
        const parsed = new Date(dateStr);
        if (isNaN(parsed.getTime())) return fallbackYear || '';
        if (dateStr.endsWith('-01-01') && fallbackYear) return fallbackYear;
        return parsed.toLocaleDateString('nl-NL', {
            day: 'numeric',
            month: 'short',
            year: 'numeric'
        });
    } catch (e) {
        return fallbackYear || '';
    }
}

function formatDuration(ms) {
    if (!ms || isNaN(ms)) return '';
    const totalSec = Math.floor(ms / 1000);
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function formatTotalDuration(totalMs, tracks) {
    let ms = Number(totalMs) || 0;
    if (!ms && Array.isArray(tracks) && tracks.length > 0) {
        ms = tracks.reduce((acc, t) => acc + (Number(t.durationMs) || 0), 0);
    }
    if (!ms) return '';
    const totalMins = Math.round(ms / 60000);
    if (totalMins < 60) return `${totalMins} min.`;
    const hours = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    return `${hours} u ${mins} min.`;
}

function estimateLpFormat(totalMs, trackCount) {
    const ms = Number(totalMs) || 0;
    if (ms > 0) {
        const mins = ms / 60000;
        if (mins > 88) return '3LP';
        if (mins > 48) return '2LP';
        return '1LP';
    }
    if (trackCount > 14) return '2LP';
    if (trackCount > 0) return '1LP';
    return '';
}

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}
