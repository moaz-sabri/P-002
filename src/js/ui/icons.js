/** One stroke icon set for the whole interface; no dependency, colour follows the text. */
const PATHS = {
    menu: 'M4 6h16M4 12h16M4 18h16',
    settings: 'M4 7h10M18 7h2M4 17h4M12 17h8M16 5a2 2 0 100 4 2 2 0 000-4zM10 15a2 2 0 100 4 2 2 0 000-4z',
    hud: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
    sizing: 'M4 4h16v16H4zM4 12h16M12 4v16',
    undo: 'M9 5L4 10l5 5M4 10h11a5 5 0 010 10h-3',
    redo: 'M15 5l5 5-5 5M20 10H9a5 5 0 000 10h3',
    select: 'M4 8V4h4M11 4h2M16 4h4v4M20 11v2M20 16v4h-4M13 20h-2M8 20H4v-4M4 13v-2',
    pick: 'M12 3v4M12 17v4M3 12h4M17 12h4M12 8a4 4 0 100 8 4 4 0 000-8z',
    run: 'M6 6l6 6-6 6M13 6l6 6-6 6',
    interact: 'M6 21V3h12v18M3 21h18M14 12h.01',
    paint: 'M4 4h13v6H4zM17 7h3v6h-8v3M10 16h4v5h-4z',
    rotate: 'M20 12a8 8 0 11-2.3-5.7M20 3v5h-5',
    remove: 'M5 12h14',
    place: 'M12 5v14M5 12h14',
    jump: 'M5 5h14M12 21V9M7 14l5-5 5 5',
    play: 'M7 4l13 8-13 8z',
    new: 'M12 5v14M5 12h14',
    worlds: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9',
    import: 'M12 15V4M7 9l5-5 5 5M4 15v5h16v-5',
    about: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 11v6M12 7h.01',
    install: 'M12 4v11M7 10l5 5 5-5M4 20h16',
    update: 'M20 12a8 8 0 11-2.3-5.7M20 3v5h-5',
    close: 'M6 6l12 12M18 6L6 18',
    library: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
    car: 'M3 16v-4l3-5h10l3 5 2 1v3h-3M8 16h8M6 14a2 2 0 100 4 2 2 0 000-4zM18 14a2 2 0 100 4 2 2 0 000-4z',
};

export const icon = (name) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[name]}"/></svg>`;

export const LOGO = `<svg class="logo" viewBox="0 0 48 48" aria-hidden="true"><path fill="#bef264" d="M24 3l19 10.5L24 24 5 13.5z"/><path fill="#a3e635" d="M5 13.500L24 24v21L5 34.500z"/><path fill="#65a30d" d="M43 13.500L24 24v21l19-10.500z"/></svg>`;
