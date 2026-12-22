/* De Platenbak: Tekent het LP-icoon (180x180) voor het beginscherm van de iPhone. */

(function generateVinylAppleTouchIcon() {
    try {
        const size = 180;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.fillStyle = '#231D1A';
        ctx.fillRect(0, 0, size, size);

        const vinylX = 112;
        const vinylY = 92;
        ctx.beginPath();
        ctx.arc(vinylX, vinylY, 54, 0, Math.PI * 2);
        ctx.fillStyle = '#12100E';
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#3D342E';
        ctx.stroke();

        [44, 36, 28].forEach(r => {
            ctx.beginPath();
            ctx.arc(vinylX, vinylY, r, 0, Math.PI * 2);
            ctx.lineWidth = 1.2;
            ctx.strokeStyle = '#2B2521';
            ctx.stroke();
        });

        ctx.beginPath();
        ctx.arc(vinylX, vinylY, 19, 0, Math.PI * 2);
        ctx.fillStyle = '#D95D39';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(vinylX, vinylY, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = '#F7F2E7';
        ctx.fill();

        const sx = 24, sy = 32, sw = 88, sh = 120, sr = 8;
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.beginPath();
        ctx.roundRect(sx + 4, sy + 5, sw, sh, sr);
        ctx.fill();

        ctx.fillStyle = '#EFE6D5';
        ctx.beginPath();
        ctx.roundRect(sx, sy, sw, sh, sr);
        ctx.fill();

        ctx.fillStyle = '#E3A857';
        ctx.beginPath();
        ctx.roundRect(sx, sy, sw, 28, [sr, sr, 0, 0]);
        ctx.fill();

        ctx.fillStyle = '#D95D39';
        ctx.fillRect(sx, sy + 28, sw, 6);

        ctx.beginPath();
        ctx.arc(sx + sw / 2, sy + 82, 18, 0, Math.PI * 2);
        ctx.fillStyle = '#3A2E28';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(sx + sw / 2, sy + 82, 6, 0, Math.PI * 2);
        ctx.fillStyle = '#EFE6D5';
        ctx.fill();

        const pngUrl = canvas.toDataURL('image/png');
        const existingAppleLink = document.getElementById('apple-touch-icon-link');
        if (existingAppleLink) existingAppleLink.remove();

        const freshAppleLink = document.createElement('link');
        freshAppleLink.id = 'apple-touch-icon-link';
        freshAppleLink.rel = 'apple-touch-icon';
        freshAppleLink.sizes = '180x180';
        freshAppleLink.href = pngUrl;
        document.head.appendChild(freshAppleLink);
    } catch (e) {
        // Stil falen als canvas niet beschikbaar is
    }
})();
