import { PROFILE, PROJECTS } from '../data/content';
import { mountEditor } from './editor';
import { mountGame } from './game';
import { pretty } from './fs';
import { Shell } from './shell';
import { reducedMotion, sleep } from './util';

type Rect = { x: number; y: number; w: number; h: number };

interface Win {
    id: string;
    app: string;
    el: HTMLElement;
    body: HTMLElement;
    titleEl: HTMLElement;
    title: string;
    minimized: boolean;
    maxRect?: Rect;
    focus?: () => void;
}

interface TerminalOptions {
    cwd?: string;
    autorun?: string[];
    app?: string;
    rect?: Rect;
    id?: string;
    delay?: number;
}

const MIN_W = 380;
const MIN_H = 220;
const DOCK_SPACE = 92;

const WINDOW_CLASS = [
    'group/win absolute flex flex-col overflow-hidden rounded-xl border border-bg2 bg-bg0',
    'shadow-[0_30px_70px_-20px_rgba(0,0,0,.85)] animate-pop transition-[border-color] duration-200',
    'data-[active]:border-orange/60 data-[active]:shadow-[0_40px_90px_-20px_rgba(0,0,0,.95)]',
    'data-[min]:invisible',
].join(' ');

const LIGHTS = [
    ['close', 'group-data-[active]/win:bg-red group-hover/lights:bg-red', 'x'],
    ['min', 'group-data-[active]/win:bg-yellow group-hover/lights:bg-yellow', '-'],
    ['max', 'group-data-[active]/win:bg-green group-hover/lights:bg-green', '+'],
].map(([act, colors, glyph]) => `<button type="button" data-act="${act}" aria-label="${act}" class="grid place-items-center size-3 rounded-full bg-bg2 ${colors} text-[9px] leading-none font-bold text-transparent group-hover/lights:text-bg0h/70">${glyph}</button>`).join('');

const WINDOW_HTML = `
<header data-drag class="h-9 shrink-0 flex items-center gap-3 px-3.5 bg-bg0h border-b border-bg1 cursor-grab active:cursor-grabbing select-none">
  <div class="flex gap-2 group/lights">${LIGHTS}</div>
  <div data-title class="flex-1 min-w-0 text-center text-xs text-gray group-data-[active]/win:text-fg3 truncate"></div>
  <div class="flex w-[52px] justify-end"><span class="size-1.5 rounded-full bg-bg3 group-data-[active]/win:bg-orange/70"></span></div>
</header>
<div data-body class="relative flex-1 min-h-0"></div>
<div data-resize class="absolute right-0 bottom-0 size-5 cursor-se-resize"></div>`;

export class Desktop {
    private wins = new Map<string, Win>();
    private z = 10;
    private active?: Win;
    private seq = 0;

    bootedAt = Date.now();

    constructor(
        private area: HTMLElement,
        private dock: HTMLElement,
        private titleOut: HTMLElement,
    ) {
        dock.addEventListener('click', (e) => {
            const app = (e.target as HTMLElement).closest<HTMLElement>('[data-app]')?.dataset.app;

            if (!app) {
                return;
            }

            if (app === 'nvim') {
                this.openEditor(['about.md']);
                return;
            }

            const last = [...this.wins.values()]
                .filter((w) => w.app === app)
                .at(-1);

            if (!last) {
                if (app === 'terminal') {
                    this.openTerminal({ autorun: ['help'] });
                } else if (app === 'browser') {
                    this.openBrowser();
                } else {
                    this.openProject(app);
                }
            } else if (last.minimized) {
                this.restore(last);
            } else if (this.active === last) {
                this.minimize(last);
            } else {
                this.focus(last);
            }
        });

        area.addEventListener('pointerdown', (e) => {
            if (e.target === area) {
                this.setActive(undefined);
            }
        });

        addEventListener('resize', () => {
            for (const win of this.wins.values()) {
                const el = win.el;

                const x = Math.min(Math.max(el.offsetLeft, 90 - el.offsetWidth), this.area.clientWidth - 90);
                const y = Math.min(Math.max(el.offsetTop, 0), this.area.clientHeight - 60);

                el.style.left = `${x}px`;
                el.style.top = `${y}px`;
            }
        });
    }

    openTerminal(opts: TerminalOptions = {}) {
        const app = opts.app ?? 'terminal';
        const id = opts.id ?? `${app}-${++this.seq}`;

        const win = this.createWindow(id, app, '', opts.rect ?? this.cascade(640, 420));
        win.body.className += ' bg-bg0/95 px-3.5 pt-2.5 pb-2 text-[13px] leading-[1.55]';

        const shell = new Shell(
            win.body,
            {
                kind: 'desktop',
                bootedAt: this.bootedAt,
                close: () => this.close(win),
                edit: (path) => this.openEditor(path),
                reboot: () => document.dispatchEvent(new CustomEvent('mvmo:reboot')),
                cwdChanged: (cwd) => this.setTitle(win, `${PROFILE.user}@${PROFILE.host}: ${cwd}`),
            },
            opts.cwd,
        );

        win.focus = () => shell.focus();

        (async () => {
            await sleep(opts.delay ?? 0);

            for (const command of opts.autorun ?? []) {
                await shell.type(command);
                await sleep(260);
            }
        })();

        return win;
    }

    openProject(id: string, rect?: Rect, delay = 0) {
        const existing = [...this.wins.values()].find((w) => w.app === id);

        if (existing) {
            return this.restore(existing);
        }

        return this.openTerminal({
            app: id,
            id,
            cwd: `~/projects/${id}`,
            autorun: PROJECTS.find((p) => p.id === id)!.autorun,
            rect,
            delay,
        });
    }

    openEditor(path: string[]) {
        const id = `nvim:${path.join('/')}`;
        const existing = this.wins.get(id);

        if (existing) {
            return this.restore(existing);
        }

        const title = `nvim ${path.at(-1)} (${pretty(path.slice(0, -1))})`;
        const win = this.createWindow(id, 'nvim', title, this.cascade(720, 520));

        mountEditor(win.body, path, () => this.close(win));

        win.focus = () => win.body.focus({ preventScroll: true });
        win.focus();

        return win;
    }

    openBrowser() {
        const win = this.createWindow('browser', 'browser', 'browser (offline)', this.cascade(720, 400));

        mountGame(win.body);

        win.focus = () => win.body.focus({ preventScroll: true });
        win.focus();

        return win;
    }

    async bootLayout() {
        const w = this.area.clientWidth;
        const h = this.area.clientHeight - DOCK_SPACE;

        const rect = (x: number, y: number, rw: number, rh: number): Rect => ({
            x: Math.round(x * w),
            y: Math.round(y * h),
            w: Math.max(MIN_W, Math.round(rw * w)),
            h: Math.max(MIN_H, Math.round(rh * h)),
        });

        this.openTerminal({ id: 'main', rect: rect(0.025, 0.035, 0.44, 0.6), autorun: ['fastfetch'], delay: 300 });
        await sleep(140);

        this.openProject('xkit', rect(0.49, 0.03, 0.47, 0.5), 900);
        await sleep(140);

        this.openProject('rustic-fuzz', rect(0.545, 0.47, 0.43, 0.52), 1500);
        await sleep(140);

        this.openProject('duck', rect(0.1, 0.5, 0.42, 0.49), 1200);
        await sleep(140);

        this.focus(this.wins.get('main')!);
    }

    closeAll() {
        for (const win of this.wins.values()) {
            win.el.remove();
        }

        this.wins.clear();
        this.active = undefined;
        this.updateChrome();
    }

    private cascade(w: number, h: number): Rect {
        const n = this.wins.size % 6;

        const width = Math.min(w, this.area.clientWidth - 40);
        const y = 24 + n * 28;
        const height = Math.max(MIN_H, Math.min(h, this.area.clientHeight - DOCK_SPACE - y));
        const x = Math.round((this.area.clientWidth - width) / 2 - 90 + n * 32);

        return { x, y, w: width, h: height };
    }

    private createWindow(id: string, app: string, title: string, rect: Rect): Win {
        const el = document.createElement('section');

        el.className = WINDOW_CLASS;
        el.setAttribute('role', 'dialog');
        el.innerHTML = WINDOW_HTML;

        el.addEventListener('animationend', () => el.classList.remove('animate-pop'), { once: true });

        this.area.append(el);

        const win: Win = {
            id,
            app,
            el,
            body: el.querySelector('[data-body]')!,
            titleEl: el.querySelector('[data-title]')!,
            title,
            minimized: false,
        };

        this.setRect(win, rect);
        this.setTitle(win, title);
        this.wins.set(id, win);

        el.addEventListener('pointerdown', () => this.focus(win, false));

        el.addEventListener('click', (e) => {
            const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;

            if (act === 'close') {
                this.close(win);
            } else if (act === 'min') {
                this.minimize(win);
            } else if (act === 'max') {
                this.toggleMax(win);
            }
        });

        const header = el.querySelector<HTMLElement>('[data-drag]')!;

        header.addEventListener('dblclick', (e) => {
            if (!(e.target as HTMLElement).closest('[data-act]')) {
                this.toggleMax(win);
            }
        });

        this.drag(header, (dx, dy, start) => {
            if (win.maxRect) {
                const prev = win.maxRect;
                win.maxRect = undefined;

                start.x = Math.max(0, start.px - prev.w / 2);
                start.w = prev.w;
                start.h = prev.h;

                this.setRect(win, { x: start.x, y: start.y, w: prev.w, h: prev.h });
            }

            const x = Math.min(this.area.clientWidth - 90, Math.max(90 - start.w, start.x + dx));
            const y = Math.min(this.area.clientHeight - 60, Math.max(0, start.y + dy));

            el.style.left = `${x}px`;
            el.style.top = `${y}px`;
        });

        this.drag(el.querySelector<HTMLElement>('[data-resize]')!, (dx, dy, start) => {
            win.maxRect = undefined;

            el.style.width = `${Math.max(MIN_W, start.w + dx)}px`;
            el.style.height = `${Math.max(MIN_H, start.h + dy)}px`;
        });

        this.focus(win);

        return win;
    }

    private drag(handle: HTMLElement, onMove: (dx: number, dy: number, start: Rect & { px: number }) => void) {
        handle.addEventListener('pointerdown', (e) => {
            if (e.button !== 0 || (e.target as HTMLElement).closest('[data-act]')) {
                return;
            }

            const el = handle.closest<HTMLElement>('section')!;

            const start = {
                x: el.offsetLeft,
                y: el.offsetTop,
                w: el.offsetWidth,
                h: el.offsetHeight,
                px: e.clientX,
            };

            const startY = e.clientY;

            handle.setPointerCapture(e.pointerId);
            el.style.transition = 'none';
            document.body.classList.add('select-none');

            const move = (ev: PointerEvent) => {
                onMove(ev.clientX - start.px, ev.clientY - startY, start);
            };

            const up = () => {
                handle.removeEventListener('pointermove', move);
                handle.removeEventListener('pointerup', up);
                handle.removeEventListener('pointercancel', up);

                el.style.transition = '';
                document.body.classList.remove('select-none');
            };

            handle.addEventListener('pointermove', move);
            handle.addEventListener('pointerup', up);
            handle.addEventListener('pointercancel', up);
        });
    }

    private setRect(win: Win, r: Rect) {
        Object.assign(win.el.style, {
            left: `${r.x}px`,
            top: `${r.y}px`,
            width: `${r.w}px`,
            height: `${r.h}px`,
        });
    }

    private setTitle(win: Win, title: string) {
        win.title = title;
        win.titleEl.textContent = title;

        if (this.active === win) {
            this.titleOut.textContent = title;
        }
    }

    focus(win: Win, focusContent = true) {
        if (this.active !== win) {
            win.el.style.zIndex = String(++this.z);
            this.setActive(win);
        }

        if (focusContent) {
            requestAnimationFrame(() => win.focus?.());
        }
    }

    private setActive(win: Win | undefined) {
        this.active?.el.removeAttribute('data-active');
        this.active = win;
        win?.el.setAttribute('data-active', '');

        this.updateChrome();
    }

    private topmostVisible(): Win | undefined {
        return [...this.wins.values()]
            .filter((w) => !w.minimized)
            .sort((a, b) => Number(b.el.style.zIndex) - Number(a.el.style.zIndex))[0];
    }

    private toDock(win: Win): Keyframe {
        const icon = this.dock
            .querySelector<HTMLElement>(`[data-app="${win.app}"]`)
            ?.getBoundingClientRect();

        if (!icon) {
            return { transform: 'translateY(40px) scale(0.6)', opacity: 0 };
        }

        const rect = win.el.getBoundingClientRect();

        const dx = icon.left + icon.width / 2 - (rect.left + rect.width / 2);
        const dy = icon.top + icon.height / 2 - (rect.top + rect.height / 2);

        const scaleX = Math.max(0.04, icon.width / rect.width);
        const scaleY = Math.max(0.04, icon.height / rect.height);

        return {
            transform: `translate(${dx}px, ${dy}px) scale(${scaleX}, ${scaleY})`,
            opacity: 0,
        };
    }

    private restore(win: Win) {
        if (win.minimized) {
            win.minimized = false;
            win.el.removeAttribute('data-min');

            win.el.animate(
                [this.toDock(win), { transform: 'none', opacity: 1 }],
                { duration: reducedMotion() ? 1 : 300, easing: 'cubic-bezier(.2,.9,.3,1)' },
            );
        }

        this.focus(win);

        return win;
    }

    private minimize(win: Win) {
        win.minimized = true;

        const animation = win.el.animate(
            [{ transform: 'none', opacity: 1 }, this.toDock(win)],
            { duration: reducedMotion() ? 1 : 300, easing: 'cubic-bezier(.5,0,.75,0)' },
        );

        animation.onfinish = () => {
            if (win.minimized) {
                win.el.setAttribute('data-min', '');
            }
        };

        const next = this.topmostVisible();

        this.setActive(next);
        next?.focus?.();
    }

    private toggleMax(win: Win) {
        if (win.maxRect) {
            this.setRect(win, win.maxRect);
            win.maxRect = undefined;

            return;
        }

        const el = win.el;

        win.maxRect = {
            x: el.offsetLeft,
            y: el.offsetTop,
            w: el.offsetWidth,
            h: el.offsetHeight,
        };

        this.setRect(win, {
            x: 8,
            y: 8,
            w: this.area.clientWidth - 16,
            h: this.area.clientHeight - DOCK_SPACE - 8,
        });
    }

    close(win: Win) {
        win.el.style.transition = 'opacity 140ms, scale 140ms';
        win.el.style.opacity = '0';
        win.el.style.scale = '0.96';

        this.wins.delete(win.id);

        setTimeout(() => win.el.remove(), reducedMotion() ? 0 : 150);

        if (this.active !== win) {
            this.updateChrome();
            return;
        }

        const next = this.topmostVisible();
        this.active = undefined;

        if (next) {
            this.focus(next);
        } else {
            this.updateChrome();
        }
    }

    private updateChrome() {
        this.titleOut.textContent = this.active?.title ?? 'desktop';

        const running = new Set([...this.wins.values()].map((w) => w.app));

        for (const button of this.dock.querySelectorAll<HTMLElement>('[data-app]')) {
            const app = button.dataset.app!;

            button.toggleAttribute('data-running', running.has(app));
            button.toggleAttribute('data-focused', this.active?.app === app);
        }
    }
}
