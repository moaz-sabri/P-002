import { CanvasTexture, RepeatWrapping, SRGBColorSpace, NearestFilter, LinearMipmapLinearFilter } from 'three';

/** Original, code-generated floor tile: warm paper-like grain with a faint cell edge. */
export function floorTexture(repeat) {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const g = canvas.getContext('2d');
    g.fillStyle = '#c9bda5';
    g.fillRect(0, 0, size, size);
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 420; i++) {
        g.fillStyle = random() > 0.5 ? 'rgba(255,248,230,0.18)' : 'rgba(90,70,45,0.10)';
        g.fillRect(Math.floor(random() * size), Math.floor(random() * size), 2, 2);
    }
    g.strokeStyle = 'rgba(80,62,40,0.28)';
    g.lineWidth = 2;
    g.strokeRect(0, 0, size, size);

    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.wrapS = texture.wrapT = RepeatWrapping;
    texture.repeat.set(repeat, repeat);
    texture.magFilter = NearestFilter;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.anisotropy = 8;
    return texture;
}

function speckle(g, random, count, colors) {
    for (let i = 0; i < count; i++) {
        g.fillStyle = colors[Math.floor(random() * colors.length)];
        g.fillRect(Math.floor(random() * 32) * 2, Math.floor(random() * 32) * 2, 2, 2);
    }
}

const painters = {
    // Neutral, so the instance colour shows true.
    paint: ['#ffffff', (g, r) => speckle(g, r, 90, ['#f4f4f4', '#ececec'])],
    lamp: ['#ffdf9e', (g) => {
            g.fillStyle = '#fff6da';
            g.fillRect(12, 12, 40, 40);
            g.strokeStyle = '#a97b3c';
            g.lineWidth = 4;
            g.strokeRect(8, 8, 48, 48);
        }],
    picture: ['#e8e0cf', (g) => {
            g.fillStyle = '#9a8c74';
            g.beginPath();
            g.moveTo(10, 50);
            g.lineTo(26, 26);
            g.lineTo(38, 42);
            g.lineTo(44, 36);
            g.lineTo(56, 50);
            g.fill();
            g.fillRect(40, 14, 9, 9);
        }],
    pane: ['rgba(180,220,235,0.22)', (g) => {
            g.fillStyle = '#7a5434';
            for (const [x, y, w, h] of [[0, 0, 64, 6], [0, 58, 64, 6], [0, 0, 6, 64], [58, 0, 6, 64], [29, 0, 6, 64], [0, 29, 64, 6]]) {
                g.fillRect(x, y, w, h);
            }
        }],
    wood: ['#b9824a', (g, r) => {
            for (let y = 0; y < 64; y += 16) {
                g.fillStyle = 'rgba(70,40,15,0.45)';
                g.fillRect(0, y, 64, 2);
                g.fillRect(Math.floor(r() * 60), y, 2, 16);
                for (let i = 0; i < 6; i++)
                    g.fillRect(Math.floor(r() * 56), y + 4 + Math.floor(r() * 10), 8, 1);
            }
        }],
    stone: ['#98968f', (g, r) => speckle(g, r, 360, ['#aaa8a1', '#86847d', '#9f9d95'])],
    brick: ['#d8cbb8', (g, r) => {
            for (let row = 0; row < 4; row++)
                for (let x = row % 2 ? -16 : 0; x < 64; x += 32) {
                    g.fillStyle = ['#b45a3c', '#a94f35', '#bd6646'][Math.floor(r() * 3)];
                    g.fillRect(x + 1, row * 16 + 1, 30, 14);
                }
        }],
    concrete: ['#c2c0ba', (g, r) => speckle(g, r, 180, ['#cbc9c3', '#b6b4ae'])],
    metal: ['#8d9aa6', (g) => {
            for (let y = 0; y < 64; y += 4) {
                g.fillStyle = 'rgba(255,255,255,0.08)';
                g.fillRect(0, y, 64, 1);
            }
            g.fillStyle = '#5f6b76';
            for (const x of [6, 54])
                for (const y of [6, 54])
                    g.fillRect(x, y, 4, 4);
        }],
    glass: ['rgba(180,220,235,0.18)', (g) => {
            g.strokeStyle = 'rgba(255,255,255,0.75)';
            g.lineWidth = 3;
            g.beginPath();
            g.moveTo(12, 30);
            g.lineTo(30, 12);
            g.moveTo(16, 42);
            g.lineTo(42, 16);
            g.stroke();
            g.strokeRect(2, 2, 60, 60);
        }],
};

/** Original block textures with a soft bevel so neighbouring blocks stay readable. */
export function blockTexture(material) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const g = canvas.getContext('2d');
    const [base, paint] = painters[material];
    g.fillStyle = base;
    g.fillRect(0, 0, 64, 64);
    let seed = 11;
    paint(g, () => (seed = (seed * 16807) % 2147483647) / 2147483647);
    g.fillStyle = 'rgba(255,255,255,0.22)';
    g.fillRect(0, 0, 64, 2);
    g.fillRect(0, 0, 2, 64);
    g.fillStyle = 'rgba(0,0,0,0.22)';
    g.fillRect(0, 62, 64, 2);
    g.fillRect(62, 0, 2, 64);

    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.magFilter = NearestFilter;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.anisotropy = 4;
    return texture;
}
