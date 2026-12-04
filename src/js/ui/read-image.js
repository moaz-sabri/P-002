const MAX_SIDE = 1024;
const MAX_ASPECT = 2;
const MAX_FILE = 60 * 1024 * 1024;

/** The centred part of a picture to keep, and the size to store it at. */
export function fitPicture(width, height) {
    // Very long pictures lose their ends instead of being refused.
    const sw = Math.min(width, height * MAX_ASPECT);
    const sh = Math.min(height, width * MAX_ASPECT);
    const scale = Math.min(1, MAX_SIDE / Math.max(sw, sh));
    return {
        sx: (width - sw) / 2,
        sy: (height - sh) / 2,
        sw,
        sh,
        width: Math.max(1, Math.round(sw * scale)),
        height: Math.max(1, Math.round(sh * scale)),
    };
}

/** Turns any picture the browser can open into a size that is cheap to store and draw. */
export async function readImage(file) {
    if (file.size > MAX_FILE)
        throw new Error('Image too large');
    const url = URL.createObjectURL(file);
    try {
        // An <img> opens more formats than createImageBitmap, depending on the browser.
        const image = new Image();
        image.src = url;
        await image.decode();
        const f = fitPicture(image.naturalWidth || MAX_SIDE, image.naturalHeight || MAX_SIDE);
        const canvas = document.createElement('canvas');
        canvas.width = f.width;
        canvas.height = f.height;
        const g = canvas.getContext('2d');
        g.fillStyle = '#ffffff';
        g.fillRect(0, 0, f.width, f.height);
        g.drawImage(image, f.sx, f.sy, f.sw, f.sh, 0, 0, f.width, f.height);
        return canvas.toDataURL('image/jpeg', 0.85);
    }
    finally {
        URL.revokeObjectURL(url);
    }
}
