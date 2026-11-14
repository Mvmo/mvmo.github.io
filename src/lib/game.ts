const PX = 3;
const MAX_WIDTH = 640;
const HEIGHT = 170;
const GROUND = 150;

const GRAVITY = 2100;
const JUMP = -660;

const COLORS: Record<string, string> = {
    y: '#fabd2f',
    d: '#d79921',
    o: '#fe8019',
    k: '#1d2021',
    w: '#fbf1c7',
    b: '#8f5b2e',
    n: '#6b4220',
    l: '#b57a43',
    c: '#83a598',
    g: '#a89984',
    r: '#fb4934',
};

const DUCK_RUN = [
    [
        '......yyyy....',
        '.....yyyyyy...',
        '.....yyykyyoo.',
        '.....yyyyyyooo',
        '......yyyyy...',
        'y....yyyyy....',
        'yy..yyyyyyy...',
        'yyyyyyyyyyyy..',
        'yyyyyyddddyy..',
        '.yyyyyyyyyyy..',
        '..yyyyyyyyy...',
        '....o...o.....',
        '....oo..oo....',
    ],
    [
        '......yyyy....',
        '.....yyyyyy...',
        '.....yyykyyoo.',
        '.....yyyyyyooo',
        '......yyyyy...',
        'y....yyyyy....',
        'yy..yyyyyyy...',
        'yyyyyyyyyyyy..',
        'yyyyyyddddyy..',
        '.yyyyyyyyyyy..',
        '..yyyyyyyyy...',
        '.....o.o......',
        '.....ooooo....',
    ],
];

const DUCK_DUCKED = [
    [
        '..........yyyy..',
        'y........yyykyoo',
        'yy..yyyyyyyyyooo',
        'yyyyyyyyyyyyy...',
        'yyyyyyddddyy....',
        '.yyyyyyyyyy.....',
        '..yyyyyyyy......',
        '....o...o.......',
        '....oo..oo......',
    ],
    [
        '..........yyyy..',
        'y........yyykyoo',
        'yy..yyyyyyyyyooo',
        'yyyyyyyyyyyyy...',
        'yyyyyyddddyy....',
        '.yyyyyyyyyy.....',
        '..yyyyyyyy......',
        '.....o.o........',
        '.....ooooo......',
    ],
];

const POOP_SMALL = [
    '....l.....',
    '...bbb....',
    '....bbb...',
    '..bbbbbb..',
    '.bbbbbbbb.',
    'bbbbbbbbbb',
    'nnnnnnnnnn',
];

const POOP_BIG = [
    '.....l.......',
    '....bbb......',
    '.....bbbb....',
    '...bbbbbbb...',
    '..bbbbbbbbb..',
    '...bbbbbbbb..',
    '.bbbbbbbbbbb.',
    'bbbbbbbbbbbbb',
    'nnnnnnnnnnnnn',
];

const GOPHER_PLANE = [
    [
        '.......cc..cc.......',
        '......cccccccc......',
        '......cwkccwkc......',
        '......cccwwccc......',
        'k.gggggggggggggg.gg.',
        '.gggggggggggggggggg.',
        'k..ggrrrrrrrrrgggg..',
        '.....rrrrrrrrr......',
    ],
    [
        '.......cc..cc.......',
        '......cccccccc......',
        '......cwkccwkc......',
        '......cccwwccc......',
        '..gggggggggggggg.gg.',
        'kgggggggggggggggggg.',
        '...ggrrrrrrrrrgggg..',
        '.....rrrrrrrrr......',
    ],
];

type Sprite = string[];

interface Obstacle {
    x: number;
    y: number;
    frames: Sprite[];
}

function spriteSize(sprite: Sprite) {
    return {
        w: sprite[0].length * PX,
        h: sprite.length * PX,
    };
}

export function mountGame(root: HTMLElement) {
    root.tabIndex = 0;
    root.className += ' flex flex-col bg-bg0 outline-none';
    root.innerHTML = `
<div class="flex shrink-0 items-center gap-2 border-b border-bg1 bg-bg0h px-3 py-2 text-xs">
  <span class="text-bg4">&lt;  &gt;  o</span>
  <div class="flex-1 truncate rounded-md bg-bg1 px-3 py-1 text-fg4">https://<span class="text-fg3">the-internet</span></div>
</div>
<div class="flex flex-1 min-h-0 flex-col items-center justify-center gap-3 px-6 py-4">
  <div class="w-full max-w-[640px] text-sm">
    <div class="font-bold text-fg2">no internet</div>
    <div class="mt-1 text-xs text-gray">the router is quacking. try: checking the cable, blaming dns, or playing a round.</div>
  </div>
  <canvas data-game width="${MAX_WIDTH}" height="${HEIGHT}" class="w-full max-w-[640px] [image-rendering:pixelated]"></canvas>
  <div class="hidden text-xs text-bg4 lg:block">space / up: jump, down: duck</div>
  <div class="flex w-full max-w-[640px] gap-3 lg:hidden">
    <button type="button" data-hold="duck" class="flex-1 rounded-xl bg-bg1 py-3 text-sm text-fg3 select-none active:bg-bg2">duck</button>
    <button type="button" data-hold="jump" class="flex-1 rounded-xl bg-bg1 py-3 text-sm text-fg3 select-none active:bg-bg2">jump</button>
  </div>
</div>`;

    const canvas = root.querySelector<HTMLCanvasElement>('[data-game]')!;
    const ctx = canvas.getContext('2d')!;

    let state: 'idle' | 'running' | 'over' = 'idle';
    let y = 0;
    let vy = 0;
    let ducking = false;
    let speed = 0;
    let score = 0;
    let best = 0;
    let spawnIn = 0;
    let time = 0;
    let groundOffset = 0;
    let obstacles: Obstacle[] = [];
    let last = performance.now();
    let width = MAX_WIDTH;

    function reset() {
        state = 'running';
        y = 0;
        vy = 0;
        speed = 320;
        score = 0;
        spawnIn = 1;
        obstacles = [];
    }

    function jump() {
        if (state !== 'running') {
            reset();
            return;
        }

        if (y === 0) {
            vy = JUMP;
        }
    }

    function draw(sprite: Sprite, x: number, top: number) {
        sprite.forEach((row, r) => {
            for (let col = 0; col < row.length; col++) {
                const color = COLORS[row[col]];

                if (!color) {
                    continue;
                }

                ctx.fillStyle = color;
                ctx.fillRect(Math.round(x + col * PX), Math.round(top + r * PX), PX, PX);
            }
        });
    }

    function spawn() {
        const plane = score > 120 && Math.random() < 0.35;

        if (plane) {
            const high = Math.random() < 0.3;
            const { h } = spriteSize(GOPHER_PLANE[0]);

            obstacles.push({
                x: width,
                y: high
                    ? GROUND - 90 - h
                    : GROUND - 26 - h,
                frames: GOPHER_PLANE,
            });

            return;
        }

        const sprite = Math.random() < 0.6
            ? POOP_SMALL
            : POOP_BIG;

        obstacles.push({
            x: width,
            y: GROUND - spriteSize(sprite).h,
            frames: [sprite],
        });
    }

    function update(dt: number) {
        time += dt;

        if (state !== 'running') {
            return;
        }

        speed = Math.min(700, speed + dt * 9);
        score += dt * speed / 40;
        groundOffset = (groundOffset + speed * dt) % 24;

        vy += GRAVITY * dt;
        y = Math.min(0, y + vy * dt);

        if (y === 0) {
            vy = 0;
        }

        for (const o of obstacles) {
            o.x -= speed * dt * (o.frames === GOPHER_PLANE ? 1.15 : 1);
        }

        obstacles = obstacles.filter((o) => o.x > -80);

        spawnIn -= dt;

        if (spawnIn <= 0) {
            spawn();
            spawnIn = (0.7 + Math.random() * 1.1) * (420 / speed);
        }

        const duck = ducking && y === 0
            ? DUCK_DUCKED[0]
            : DUCK_RUN[0];

        const size = spriteSize(duck);
        const duckBox = { x: 48 + 6, y: GROUND + y - size.h + 4, w: size.w - 12, h: size.h - 6 };

        for (const o of obstacles) {
            const s = spriteSize(o.frames[0]);
            const box = { x: o.x + 4, y: o.y + 4, w: s.w - 8, h: s.h - 6 };

            const hit = duckBox.x < box.x + box.w
                && duckBox.x + duckBox.w > box.x
                && duckBox.y < box.y + box.h
                && duckBox.y + duckBox.h > box.y;

            if (hit) {
                state = 'over';
                best = Math.max(best, Math.floor(score));
            }
        }
    }

    function render() {
        ctx.clearRect(0, 0, width, HEIGHT);

        ctx.fillStyle = '#665c54';
        ctx.fillRect(0, GROUND, width, 2);

        for (let x = -groundOffset; x < width; x += 24) {
            ctx.fillRect(x, GROUND + 7, 6, 2);
        }

        const frame = Math.floor(time * 10) % 2;

        for (const o of obstacles) {
            draw(o.frames[frame % o.frames.length], o.x, o.y);
        }

        const runFrame = state === 'running'
            ? frame
            : 0;

        const duck = ducking && y === 0
            ? DUCK_DUCKED[runFrame]
            : DUCK_RUN[runFrame];

        draw(duck, 48, GROUND + y - spriteSize(duck).h);

        ctx.fillStyle = '#a89984';
        ctx.font = '12px "JetBrains Mono Variable", monospace';
        ctx.textAlign = 'right';
        ctx.fillText(`hi ${String(best).padStart(5, '0')}  ${String(Math.floor(score)).padStart(5, '0')}`, width - 8, 18);

        ctx.textAlign = 'center';

        if (state === 'idle') {
            ctx.fillText('jump to quack off', width / 2, 70);
        } else if (state === 'over') {
            ctx.fillStyle = '#fb4934';
            ctx.fillText('game over. you stepped in it.', width / 2, 62);
            ctx.fillStyle = '#a89984';
            ctx.fillText('jump to try again', width / 2, 82);
        }
    }

    function loop(now: number) {
        if (!root.isConnected) {
            return;
        }

        const visible = root.offsetParent !== null && !root.closest('[data-min]');

        if (visible) {
            const fit = Math.max(320, Math.min(MAX_WIDTH, canvas.parentElement!.clientWidth - 48));

            if (fit !== width) {
                width = fit;
                canvas.width = width;
            }

            update(Math.min(0.05, (now - last) / 1000));
            render();
        }

        last = now;
        requestAnimationFrame(loop);
    }

    root.addEventListener('keydown', (e) => {
        if ([' ', 'ArrowUp', 'w'].includes(e.key)) {
            e.preventDefault();
            jump();
        } else if (['ArrowDown', 's'].includes(e.key)) {
            e.preventDefault();
            ducking = true;
        }
    });

    root.addEventListener('keyup', (e) => {
        if (['ArrowDown', 's'].includes(e.key)) {
            ducking = false;
        }
    });

    root.querySelector('[data-hold="jump"]')!.addEventListener('pointerdown', jump);

    const duckButton = root.querySelector('[data-hold="duck"]')!;

    duckButton.addEventListener('pointerdown', () => {
        ducking = true;
    });

    for (const type of ['pointerup', 'pointerleave', 'pointercancel']) {
        duckButton.addEventListener(type, () => {
            ducking = false;
        });
    }

    canvas.addEventListener('pointerdown', () => {
        root.focus({ preventScroll: true });
        jump();
    });

    requestAnimationFrame(loop);
}
