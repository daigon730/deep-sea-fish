// A depth section shows the net where it cannot be seen from the stern.
export function drawSection(canvas, tow, progress) {
    const ctx = canvas.getContext('2d');
    if (!ctx)
        return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio, 1.6);
    const w = rect.width, h = rect.height;
    if (!w || !h)
        return;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const horizon = h * .27, bed = h * .76;
    const sky = ctx.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, '#a8cdce');
    sky.addColorStop(1, '#ffe0ab');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, horizon + 1);
    ctx.fillStyle = '#87a6a1';
    ctx.beginPath();
    ctx.moveTo(0, horizon);
    for (let i = 0; i <= 100; i++) {
        const x = i / 100;
        ctx.lineTo(w * x, horizon - h * (.03 + .04 * Math.sin(x * 14) + .025 * Math.cos(x * 25)) * (1 - x));
    }
    ctx.lineTo(w, horizon);
    ctx.fill();
    const water = ctx.createLinearGradient(0, horizon, 0, bed);
    water.addColorStop(0, '#489799');
    water.addColorStop(.4, '#266d77');
    water.addColorStop(1, '#143e50');
    ctx.fillStyle = water;
    ctx.fillRect(0, horizon, w, h);
    const line = (points, stroke, width) => {
        ctx.beginPath();
        points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
        ctx.strokeStyle = stroke;
        ctx.lineWidth = width;
        ctx.stroke();
    };
    const fill = (points, color) => {
        ctx.beginPath();
        points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
    };
    for (let i = 0; i < 12; i++)
        fill([[i * w / 10, horizon], [i * w / 10 + w * .05, horizon], [i * w / 10 - w * .1, bed], [i * w / 10 - w * .11, bed]], 'rgba(197,229,209,.045)');
    for (let i = 0; i < 150; i++) {
        const x = (Math.sin(i * 451.2) * .5 + .5) * w, y = horizon + (Math.cos(i * 94.2) * .5 + .5) * (bed - horizon);
        line([[x, y], [x + 2 + i % 8, y]], '#a2c6bb48', 1);
    }
    const floor = (x) => bed + Math.sin(x / w * 7.8) * h * .009;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w + 2; x += 2)
        ctx.lineTo(x, floor(x));
    ctx.lineTo(w, h);
    ctx.fillStyle = '#bca47b';
    ctx.fill();
    for (let i = 0; i < 190; i++) {
        const x = (Math.sin(i * 541.74) * .5 + .5) * w, y = floor(x) + 1 + (Math.cos(i * 13.38) * .5 + .5) * h * .24;
        line([[x, y], [x + 3 + i % 9, y - 1]], '#7f745950', 1);
    }
    const boatX = w * (tow ? .63 + .10 * progress : .64), hull = Math.min(w * .17, 114), by = horizon - 2;
    fill([[boatX - hull * .5, by - 10], [boatX + hull * .65, by - 15], [boatX + hull * .46, by + 3], [boatX - hull * .4, by + 5]], '#f2edd7');
    line([[boatX - hull * .42, by + 4], [boatX + hull * .47, by + 2]], '#bd6d4d', 3);
    ctx.fillStyle = '#e9e3c8';
    ctx.fillRect(boatX - hull * .04, by - 27, hull * .37, 15);
    ctx.fillStyle = '#30585d';
    ctx.fillRect(boatX, by - 25, hull * .12, 7);
    ctx.fillRect(boatX + hull * .17, by - 25, hull * .115, 7);
    line([[boatX - hull * .29, by - 10], [boatX - hull * .3, by - 33], [boatX - hull * .55, by - 14]], '#495f59', 2.6);
    line([[boatX + hull * .1, by - 27], [boatX + hull * .1, by - 39]], '#586350', 2);
    const netX = w * (tow ? .25 + .1 * progress : .34), netY = tow ? floor(netX) - 3 : by + (bed - by - 5) * (.27 + .73 * progress);
    const nw = Math.min(w * .11, 80), nh = nw * .46;
    line([[boatX - hull * .5, by - 11], [(netX + boatX) / 2, by + (netY - by) * .43], [netX + nw * .5, netY - nh * .6]], '#e4cd96', 2);
    const points = [[netX + nw * .5, netY - nh], [netX + nw * .48, netY], [netX - nw * .51, netY - nh * .1], [netX - nw * .58, netY - nh * .3]];
    fill(points, '#bb935b');
    line([...points, points[0]], '#f4d5a1', 2);
    ctx.save();
    ctx.clip();
    for (let j = -12; j < 14; j++) {
        const x = netX + j * 7;
        line([[x, netY - nh], [x + nh, netY]], '#604f3f', 1);
        line([[x, netY - nh], [x - nh, netY]], '#695741', 1);
    }
    ctx.restore();
    ctx.font = '600 12px sans-serif';
    ctx.fillStyle = '#f8eed7';
    ctx.fillText('海面', 16, horizon + 18);
    ctx.fillText('海底', 16, bed - 10);
    const direction = tow ? 1 : 0, ax = tow ? boatX + hull * .70 : netX + nw * .8, ay = tow ? by - 6 : netY - nh * .7;
    line([[ax, ay], [ax + direction * 24, ay + (1 - direction) * 18]], '#fae0a4', 2.8);
    line(tow ? [[ax + 17, ay - 5], [ax + 24, ay], [ax + 17, ay + 5]] : [[ax - 5, ay + 12], [ax, ay + 18], [ax + 5, ay + 12]], '#fae0a4', 2.8);
}
