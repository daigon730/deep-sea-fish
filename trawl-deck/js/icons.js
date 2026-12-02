const paths = {
    ship: '<path d="M2 14h20l-3.5 5H6zM7 14V8h9l2 6M11 8V3l5 2-5 1M2 21q2 1.6 4 0 2 1.6 4 0 2 1.6 4 0 2 1.6 4 0 2 1.6 4 0"/>',
    book: '<path d="M3 4q5-2 9 1 4-3 9-1v15q-5-2-9 1-4-3-9-1zM12 5v15"/>',
    log: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 3v18M11 9h6m-6 4h5"/>',
    sliders: '<path d="M3 7h8m5 0h5M3 17h3m5 0h10"/><circle cx="13.5" cy="7" r="2.5"/><circle cx="8.5" cy="17" r="2.5"/>',
    pin: '<path d="M19 9c0 5-7 12-7 12S5 14 5 9a7 7 0 1 1 14 0z"/><circle cx="12" cy="9" r="2"/>',
    compass: '<circle cx="12" cy="12" r="9"/><path d="m16.5 7.5-3 6-6 3 3-6z"/>',
    net: '<path d="M12 2v3M9 6h6l4 8c2 5-2 8-7 8s-9-3-7-8zM7 10l10 10M5 14l8 8M10 7l9 9M17 10 7 20m12-6-8 8m3-15-9 9"/>',
    basket: '<path d="m3 10 2.5 10h13L21 10zM2 9h20M7 9l4-6m6 6-4-6M9 13l.7 4m4.6 0 .7-4"/>',
    arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>', back: '<path d="M20 12H5m6 6-6-6 6-6"/>',
    check: '<path d="m5 12 4 4L19 6"/>', close: '<path d="m5 5 14 14m0-14L5 19"/>',
    center: '<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/><circle cx="12" cy="12" r="2"/>',
    eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    zoom: '<circle cx="10" cy="10" r="6.5"/><path d="m15 15 6 6M7 10h6m-3-3v6"/>',
    play: '<path d="m7 4 13 8-13 8z"/>', pause: '<path d="M8 4v16m8-16v16"/>',
    replay: '<path d="M4 11a8 8 0 1 1 2 6m-2-10v5h5"/>'
};
export const icon = (name) => '<svg aria-hidden="true" viewBox="0 0 24 24">' + (paths[name] ?? '') + '</svg>';
export function paintIcons() {
    document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = icon(el.dataset.icon || ''); });
}
