import { ABOUT_MD, PROFILE, PROJECTS } from '../data/content';
import { mountGame } from './game';
import { Shell } from './shell';
import { highlight, reducedMotion, sleep } from './util';

export function initPhone() {
    const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;

    const phone = $('#phone');
    const home = $('#home');
    const lock = $('#lock');
    const layer = $('#app-layer');
    const bar = $('#home-bar');

    const body = layer.querySelector<HTMLElement>('[data-app-body]')!;
    const title = layer.querySelector<HTMLElement>('[data-app-title]')!;

    const bootedAt = Date.now();
    const views = new Map<string, HTMLElement>();

    let locked = true;
    let current: string | null = null;

    function tick() {
        const now = new Date();
        const time = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

        phone.querySelectorAll('[data-clock]').forEach((el) => {
            el.textContent = time;
        });

        lock.querySelector('[data-date]')!.textContent = now.toLocaleDateString('en-GB', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
        });
    }

    function unlock() {
        if (!locked) {
            return;
        }

        locked = false;
        lock.style.transform = 'translateY(-105%)';

        home.animate(
            [
                { scale: 1.08, opacity: 0.4 },
                { scale: 1, opacity: 1 },
            ],
            { duration: reducedMotion() ? 1 : 450, easing: 'cubic-bezier(.2,.8,.2,1)' },
        );

        setTimeout(() => lock.classList.add('invisible'), 520);
    }

    function view(app: string): HTMLElement {
        const existing = views.get(app);

        if (existing) {
            return existing;
        }

        const v = document.createElement('div');
        v.className = 'absolute inset-0';

        body.append(v);
        views.set(app, v);

        if (app === 'browser') {
            mountGame(v);

            return v;
        }

        if (app === 'nvim') {
            v.className += ' overflow-y-auto scrollbar-thin px-4 py-4 text-[13px] leading-[1.6] whitespace-pre-wrap break-words';
            v.innerHTML = highlight(ABOUT_MD, 'md');

            return v;
        }

        const project = PROJECTS.find((p) => p.id === app);

        const term = document.createElement('div');
        term.className = 'absolute inset-0 px-3.5 pt-3 pb-2 text-[12.5px] leading-[1.55]';
        v.append(term);

        const shell = new Shell(term, { kind: 'phone', bootedAt, close: closeApp }, project ? `~/projects/${app}` : '~');

        let autorun = ['fastfetch'];

        if (project) {
            autorun = project.autorun;
        } else if (app === 'timeline') {
            autorun = ['timeline'];
        }

        (async () => {
            await sleep(450);

            for (const command of autorun) {
                await shell.type(command);
                await sleep(240);
            }
        })();

        return v;
    }

    function openApp(app: string, from: HTMLElement) {
        if (current) {
            return;
        }

        current = app;

        views.forEach((v, key) => v.classList.toggle('hidden', key !== app));
        view(app).classList.remove('hidden');

        const project = PROJECTS.find((p) => p.id === app);

        if (app === 'nvim') {
            title.textContent = 'nvim ~/about.md';
        } else if (app === 'browser') {
            title.textContent = 'browser (offline)';
        } else {
            title.textContent = `${PROFILE.user}@${PROFILE.host}: ${project ? `~/projects/${app}` : '~'}`;
        }

        const phoneRect = phone.getBoundingClientRect();
        const rect = from.getBoundingClientRect();

        const x = rect.left + rect.width / 2 - phoneRect.left;
        const y = rect.top + rect.height / 2 - phoneRect.top;

        layer.classList.replace('hidden', 'flex');
        layer.style.transformOrigin = `${x}px ${y}px`;

        layer.animate(
            [
                { scale: 0.12, opacity: 0, borderRadius: '40px' },
                { scale: 1, opacity: 1, borderRadius: '0px' },
            ],
            { duration: reducedMotion() ? 1 : 380, easing: 'cubic-bezier(.2,.9,.25,1)' },
        );

        home.style.scale = '0.94';
        home.style.filter = 'blur(6px)';
    }

    function closeApp() {
        if (!current) {
            return;
        }

        current = null;
        (document.activeElement as HTMLElement | null)?.blur();

        const animation = layer.animate(
            [
                { scale: 1, opacity: 1 },
                { scale: 0.3, opacity: 0, borderRadius: '40px' },
            ],
            { duration: reducedMotion() ? 1 : 260, easing: 'cubic-bezier(.4,0,.8,.4)' },
        );

        animation.onfinish = () => layer.classList.replace('flex', 'hidden');

        home.style.scale = '';
        home.style.filter = '';
    }

    function homeBarAction() {
        if (locked) {
            unlock();
        } else {
            closeApp();
        }
    }

    tick();
    setInterval(tick, 10_000);

    swipeUp(
        lock,
        unlock,
        (dy) => {
            lock.style.transform = `translateY(${Math.min(0, dy)}px)`;
        },
        () => {
            lock.style.transform = '';
        },
    );

    lock.addEventListener('click', unlock);

    home.addEventListener('click', (e) => {
        const button = (e.target as HTMLElement).closest<HTMLElement>('[data-open]');

        if (button) {
            openApp(button.dataset.open!, button);
        }
    });

    layer.querySelector('[data-close]')!.addEventListener('click', closeApp);

    bar.addEventListener('click', homeBarAction);
    swipeUp(bar, homeBarAction);
}

function swipeUp(el: HTMLElement, done: () => void, move?: (dy: number) => void, cancel?: () => void) {
    let startY = 0;
    let startTime = 0;
    let active = false;

    el.addEventListener('pointerdown', (e) => {
        active = true;
        startY = e.clientY;
        startTime = performance.now();
    });

    el.addEventListener('pointermove', (e) => {
        if (active) {
            move?.(e.clientY - startY);
        }
    });

    el.addEventListener('pointerup', (e) => {
        if (!active) {
            return;
        }

        active = false;

        const dy = e.clientY - startY;
        const velocity = dy / Math.max(1, performance.now() - startTime);

        if (dy < -60 || velocity < -0.5) {
            done();
        } else {
            cancel?.();
        }
    });

    el.addEventListener('pointercancel', () => {
        active = false;
        cancel?.();
    });
}
