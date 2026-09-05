import { lookup, pretty } from './fs';
import { esc, highlight } from './util';

const LANG_NAME: Record<string, string> = {
    md: 'markdown',
    toml: 'toml',
    yaml: 'yaml',
    rust: 'rust',
    duck: 'duck',
    build: 'xkit',
    lua: 'lua',
    text: 'text',
};

const QUIT_COMMANDS = ['q', 'q!', 'wq', 'x', 'qa', 'wqa'];
const NORMAL_KEYS = ['j', 'k', 'ArrowDown', 'ArrowUp', 'g', 'G', ':', 'i', 'a', 'o'];

export function mountEditor(root: HTMLElement, path: string[], close: () => void) {
    const node = lookup(path);

    if (!node || node.type !== 'file') {
        return;
    }

    const lines = highlight(node.content, node.lang).split('\n');
    const width = String(lines.length).length + 1;

    let cur = 0;
    let mode: 'normal' | 'cmd' = 'normal';
    let cmd = '';
    let pendingG = false;

    root.tabIndex = 0;
    root.className += ' flex flex-col text-[13px] leading-[1.6] outline-none bg-bg0';
    root.innerHTML = `
<div data-scroll class="flex-1 min-h-0 overflow-y-auto scrollbar-thin py-1">
  <div data-lines></div>
  <div class="text-blue-dim select-none">${'<div class="pl-2">~</div>'.repeat(30)}</div>
</div>
<div class="flex items-stretch shrink-0 bg-bg1 text-xs leading-6">
  <span data-mode class="px-2.5 font-bold bg-fg4 text-bg0">NORMAL</span>
  <span class="px-2 bg-bg2 text-fg2"> main</span>
  <span class="px-2.5 text-fg3 truncate">${esc(pretty(path))} <span class="text-gray">[RO]</span></span>
  <span class="ml-auto px-2.5 text-fg4">${LANG_NAME[node.lang]}</span>
  <span class="px-2.5 bg-bg2 text-fg2">utf-8</span>
  <span data-pos class="px-2.5 font-bold bg-fg4 text-bg0"></span>
</div>
<div data-msg class="h-6 shrink-0 px-2 text-xs leading-6 text-fg3 truncate"></div>`;

    const linesEl = root.querySelector<HTMLElement>('[data-lines]')!;
    const modeEl = root.querySelector<HTMLElement>('[data-mode]')!;
    const posEl = root.querySelector<HTMLElement>('[data-pos]')!;
    const msgEl = root.querySelector<HTMLElement>('[data-msg]')!;

    function move(to: number) {
        cur = Math.max(0, Math.min(lines.length - 1, to));

        linesEl.innerHTML = lines.map((line, i) => {
            const number = i === cur
                ? `<span class="text-yellow font-bold">${String(i + 1).padEnd(width)}</span>`
                : String(Math.abs(i - cur)).padStart(width);

            const bg = i === cur
                ? 'bg-bg1'
                : '';

            return `<div data-ln="${i}" class="flex ${bg}">`
                + `<span class="select-none shrink-0 text-bg4 pl-2 pr-3 whitespace-pre">${number}</span>`
                + `<span class="whitespace-pre-wrap break-words min-w-0 pr-3">${line || ' '}</span>`
                + `</div>`;
        }).join('');

        posEl.textContent = `${cur + 1}:1`;

        linesEl
            .querySelector<HTMLElement>(`[data-ln="${cur}"]`)
            ?.scrollIntoView({ block: 'nearest' });
    }

    function runCmd(q: string) {
        if (QUIT_COMMANDS.includes(q)) {
            close();
            return;
        }

        if (/^\d+$/.test(q)) {
            move(Number(q) - 1);
            return;
        }

        if (q === 'w') {
            msgEl.innerHTML = '<span class="text-red">E45: \'readonly\' option is set (add ! to override)</span>';
        } else if (q === 'help') {
            msgEl.innerHTML = 'you found the help. it says: <span class="text-yellow">:q</span>';
        } else {
            msgEl.innerHTML = `<span class="text-red">E492: Not an editor command: ${esc(q)}</span>`;
        }
    }

    root.addEventListener('keydown', (e) => {
        if (e.metaKey || e.ctrlKey || e.altKey) {
            return;
        }

        const key = e.key;

        if (mode === 'cmd') {
            e.preventDefault();

            if (key === 'Enter') {
                mode = 'normal';
                runCmd(cmd.trim());
                return;
            }

            if (key === 'Escape' || (key === 'Backspace' && !cmd)) {
                mode = 'normal';
                msgEl.innerHTML = '';
                return;
            }

            if (key === 'Backspace') {
                cmd = cmd.slice(0, -1);
            } else if (key.length === 1) {
                cmd += key;
            }

            msgEl.innerHTML = `:${esc(cmd)}<span class="animate-blink">_</span>`;
            return;
        }

        if (NORMAL_KEYS.includes(key)) {
            e.preventDefault();
        }

        if (key === 'g') {
            if (pendingG) {
                move(0);
            }

            pendingG = !pendingG;
            return;
        }

        pendingG = false;

        if (key === 'j' || key === 'ArrowDown') {
            move(cur + 1);
        } else if (key === 'k' || key === 'ArrowUp') {
            move(cur - 1);
        } else if (key === 'G') {
            move(lines.length - 1);
        } else if (key === ':') {
            mode = 'cmd';
            cmd = '';
            msgEl.innerHTML = ':<span class="animate-blink">_</span>';
        } else if (key === 'i' || key === 'a' || key === 'o') {
            modeEl.textContent = 'INSERT';
            modeEl.classList.replace('bg-fg4', 'bg-blue');
            msgEl.innerHTML = '<span class="text-red">W10: Warning: Changing a readonly file</span> <span class="text-gray">nice try</span>';

            setTimeout(() => {
                modeEl.textContent = 'NORMAL';
                modeEl.classList.replace('bg-blue', 'bg-fg4');
            }, 900);
        }
    });

    linesEl.addEventListener('click', (e) => {
        const target = e.target as HTMLElement;
        const line = target.closest<HTMLElement>('[data-ln]');

        if (line && !target.closest('a')) {
            move(Number(line.dataset.ln));
        }
    });

    root.querySelector('[data-scroll]')!.addEventListener('mousedown', () => {
        root.focus({ preventScroll: true });
    });

    msgEl.innerHTML = `"${esc(path.at(-1)!)}" [readonly] ${lines.length}L  <span class="text-gray">(j/k to move, :q to quit)</span>`;
    move(0);
}
