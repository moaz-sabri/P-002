/** Original pictures drawn by code. */
export function drawArt(id) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 512;
    const g = canvas.getContext('2d');
    const fill = (color, path) => {
        g.fillStyle = color;
        g.beginPath();
        path();
        g.fill();
    };

    if (id === 'art:tiles') {
        const colors = ['#2f6f8f', '#f1c443', '#e8dcc2', '#c8663a'];
        for (let y = 0; y < 4; y++)
            for (let x = 0; x < 4; x++) {
                fill(colors[(x + y) % 4], () => g.rect(x * 128, y * 128, 128, 128));
                fill(colors[(x + y + 2) % 4], () => g.arc(x * 128 + 64, y * 128 + 64, 44, 0, 7));
            }
    }
    else {
        const dusk = id === 'art:sunset';
        const sky = g.createLinearGradient(0, 0, 0, 512);
        sky.addColorStop(0, dusk ? '#3b3a6e' : '#7fb8e6');
        sky.addColorStop(1, dusk ? '#f29a5c' : '#e8f2dc');
        g.fillStyle = sky;
        g.fillRect(0, 0, 512, 512);
        fill(dusk ? '#ffd27a' : '#fff4b8', () => g.arc(dusk ? 256 : 390, dusk ? 300 : 110, 62, 0, 7));
        const layers = dusk ? ['#8a4a5c', '#5c3150', '#2f1f3a'] : ['#9cc46a', '#6fa352', '#3f7a45'];
        layers.forEach((color, i) => fill(color, () => {
            const base = 340 + i * 55;
            g.moveTo(0, base);
            g.quadraticCurveTo(128, base - 110 + i * 30, 256, base);
            g.quadraticCurveTo(384, base + 50 - i * 60, 512, base - 20);
            g.lineTo(512, 512);
            g.lineTo(0, 512);
        }));
    }
    return canvas.toDataURL('image/png');
}
