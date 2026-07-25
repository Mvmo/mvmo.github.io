import { LINKS, PROFILE, PROJECTS, TIMELINE } from '../data/content';
import { lookup, pretty, resolve } from './fs';
import { esc, fuzzySort, highlight, sleep } from './util';

export interface ShellHost {
    kind: 'desktop' | 'phone';
    bootedAt: number;
    close?(): void;
    edit?(path: string[]): void;
    reboot?(): void;
    cwdChanged?(cwd: string): void;
}

type Cmd = (args: string[], sh: Shell) => void | Promise<void>;

function cmdBtn(cmd: string, label = cmd): string {
    return `<button type="button" class="t-cmd" data-cmd="${esc(cmd)}">${esc(label)}</button>`;
}

function link(url: string, label = url.replace(/^https?:\/\//, '')): string {
    return `<a class="t-link" href="${url}" target="_blank" rel="noopener">${esc(label)}</a>`;
}

function c(color: string, s: string): string {
    return `<span class="text-${color}">${s}</span>`;
}

function tag(color: string, label: string): string {
    return c(color, `<b>${label.padStart(12)}</b>`);
}

async function steps(sh: Shell, lines: [number, string][]) {
    for (const [ms, line] of lines) {
        await sleep(ms);
        sh.print(line);
    }
}

function uptime(since: number): string {
    const seconds = Math.max(1, Math.floor((Date.now() - since) / 1000));

    const [n, unit] = seconds < 60
        ? [seconds, 'sec']
        : [Math.floor(seconds / 60), 'min'];

    return n === 1
        ? `${n} ${unit}`
        : `${n} ${unit}s`;
}

const HELP: [string, string][] = [
    ['help', 'this list'],
    ['fastfetch', 'who is this'],
    ['projects', 'what i build'],
    ['timeline', 'what i built since 2013'],
    ['ls', 'list files'],
    ['cd <dir>', 'change directory'],
    ['cat <file>', 'print a file'],
    ['nvim <file>', 'open a file in neovim'],
    ['open <name>', 'open a project or link'],
    ['fuzz <word>', 'rustic-fuzz, live'],
    ['socials', 'where to find me'],
    ['clear', 'clear the screen'],
];

const FUZZ_WORDS = [
    'apple', 'banana', 'cherry', 'xkit', 'duck', 'rustic-fuzz', 'maurice',
    'gruvbox', 'ghostty', 'neovim', 'rust', 'golang', 'vulkan',
];

const LINE_ALIASES: Record<string, string> = {
    ll: 'ls -la',
    la: 'ls -a',
    l: 'ls',
    '..': 'cd ..',
    '~': 'cd ~',
};

const NAME_ALIASES: Record<string, string> = {
    neofetch: 'fastfetch',
    links: 'socials',
    bat: 'cat',
    less: 'cat',
    vim: 'nvim',
    vi: 'nvim',
    zed: 'nvim',
    duck: 'dargo',
};

const LOGO = [
    ' __  __ ',
    '|  \\/  |',
    '| \\  / |',
    '| |\\/| |',
    '| |  | |',
    '|_|  |_|',
];

const LOGO_COLORS = ['yellow', 'yellow', 'orange', 'orange', 'red', 'red'];

const SWATCHES = ['bg0', 'red', 'green', 'yellow', 'blue', 'purple', 'aqua', 'fg'];

const COMMANDS: Record<string, Cmd> = {
    help(_, sh) {
        const rows = HELP.map(([cmd, description]) => {
            const name = cmd.split(' ')[0];
            const gap = ' '.repeat(Math.max(1, 14 - cmd.length));

            return `  ${cmdBtn(name)}${c('gray', esc(cmd.slice(name.length)))}${gap}${c('fg4', description)}`;
        });

        sh.print(
            `${c('yellow', 'commands')} ${c('gray', '(click one or type it)')}\n`
            + `${rows.join('\n')}\n\n`
            + c('gray', 'tab completes, up/down walks the history'),
        );
    },

    fastfetch(_, sh) {
        const row = (key: string, value: string) => `${c('yellow', `<b>${key.padEnd(9)}</b>`)} ${value}`;

        const logo = LOGO.map((line, i) => c(LOGO_COLORS[i], line)).join('\n');
        const projects = PROJECTS.map((p) => cmdBtn(`cd ~/projects/${p.id}`, p.id)).join(' ');
        const swatches = SWATCHES.map((color) => `<span class="inline-block h-3.5 w-6 bg-${color}"></span>`).join('');

        const info = [
            `${c('yellow', `<b>${PROFILE.user}</b>`)}@${c('yellow', `<b>${PROFILE.host}</b>`)}`,
            c('bg3', '-'.repeat(17)),
            row('Name', esc(PROFILE.name)),
            row('OS', `mvOS 26.12 ${c('gray', '(web)')}`),
            row('Uptime', uptime(sh.host.bootedAt)),
            row('Shell', 'mvsh'),
            row('Terminal', 'ghostty'),
            row('Editor', `nvim, zed ${c('gray', '(vim mode)')}`),
            row('Theme', 'gruvbox-dark'),
            row('Langs', 'all of them'),
            row('Projects', projects),
            '',
            swatches,
        ].join('\n');

        sh.print(
            `<div class="flex flex-wrap gap-x-6 gap-y-2 whitespace-pre"><div class="leading-[1.15] pt-1">${logo}</div><div>${info}</div></div>\n`
            + `<div class="mt-3 text-fg3">${esc(PROFILE.tagline)}</div>\n`
            + `<div class="mt-1 text-gray">new here? try ${cmdBtn('help')} ${cmdBtn('projects')} ${cmdBtn('timeline')} ${cmdBtn('nvim about.md', 'about.md')}</div>`,
        );
    },

    whoami(_, sh) {
        sh.print(`${PROFILE.user} ${c('gray', `(${PROFILE.name}, @${PROFILE.handle})`)}`);
    },

    projects(_, sh) {
        const blocks = PROJECTS.map((p) => {
            const note = p.note
                ? `  ${c('purple', '*')} ${c('fg4', esc(p.note))}\n`
                : '';

            return `${c(p.accent, '*')} ${cmdBtn(`cd ~/projects/${p.id}`, p.name)}  ${c('gray', esc(p.stack))}\n`
                + `  ${esc(p.tagline)}\n`
                + note
                + `  ${link(p.url)}  ${c('bg3', '|')}  ${link(p.repo, 'source')}`;
        });

        sh.print(`${blocks.join('\n\n')}\n\n${c('gray', 'older stuff, back to 2013:')} ${cmdBtn('timeline')}`);
    },

    timeline(_, sh) {
        const bar = c('bg3', '|');

        const years = TIMELINE.map((year) => {
            const items = year.items.map((item) => {
                const name = item.url
                    ? link(item.url, item.name)
                    : c('fg', esc(item.name));

                return `  ${bar} ${name} ${c('gray', `(${esc(item.lang)})`)}\n  ${bar}   ${c('fg4', esc(item.what))}`;
            });

            return `${c('yellow', `<b>${year.year}</b>`)}\n${items.join('\n')}`;
        });

        sh.print(
            `${c('gray', 'the short version. the full list is on')} ${link(LINKS.github, 'github')}\n\n`
            + `${years.join('\n')}\n\n`
            + `${c('gray', 'now:')} ${cmdBtn('projects')}`,
        );
    },

    socials(_, sh) {
        sh.print(
            `${c('fg4', 'github')}  ${link(LINKS.github)}\n`
            + `${c('fg4', 'x     ')}  ${link(LINKS.x)}\n`
            + `${c('fg4', 'crates')}  ${link(LINKS.rusticFuzz)}`,
        );
    },

    pwd(_, sh) {
        sh.print(esc(pretty(sh.cwd).replace('~', `/home/${PROFILE.user}`)));
    },

    ls(args, sh) {
        const showHidden = args.some((a) => ['-a', '-la', '-al'].includes(a));
        const target = args.find((a) => !a.startsWith('-'));

        const parts = target
            ? resolve(sh.cwd, target)
            : sh.cwd;

        const node = lookup(parts);

        if (!node) {
            sh.print(c('red', `ls: ${esc(target!)}: No such file or directory`));
            return;
        }

        if (node.type === 'file') {
            sh.print(esc(target!));
            return;
        }

        const entries = Object.entries(node.children)
            .filter(([name]) => showHidden || !name.startsWith('.'))
            .sort(([a, x], [b, y]) => {
                if (x.type === y.type) {
                    return a.localeCompare(b);
                }

                return x.type === 'dir'
                    ? -1
                    : 1;
            })
            .map(([name, child]) => {
                const full = esc(pretty([...parts, name]));

                return child.type === 'dir'
                    ? `<button type="button" class="t-dir" data-cmd="cd ${full}">${esc(name)}/</button>`
                    : `<button type="button" class="t-file" data-cmd="cat ${full}">${esc(name)}</button>`;
            });

        sh.print(entries.join('   ') || c('gray', '(empty)'));
    },

    cd(args, sh) {
        const parts = resolve(sh.cwd, args[0] ?? '~');
        const node = lookup(parts);

        if (!node) {
            sh.print(c('red', `cd: no such file or directory: ${esc(args[0])}`));
            return;
        }

        if (node.type !== 'dir') {
            sh.print(c('red', `cd: not a directory: ${esc(args[0])}`));
            return;
        }

        sh.cwd = parts;

        if (parts[0] === 'projects' && parts.length === 2) {
            COMMANDS.ls([], sh);
        }
    },

    cat(args, sh) {
        if (!args.length) {
            sh.print(`${c('gray', 'usage: cat <file>   (try ')}${cmdBtn('ls')}${c('gray', ')')}`);
            return;
        }

        for (const arg of args) {
            const node = lookup(resolve(sh.cwd, arg));

            if (!node) {
                sh.print(c('red', `cat: ${esc(arg)}: No such file or directory`));
            } else if (node.type === 'dir') {
                sh.print(c('red', `cat: ${esc(arg)}: Is a directory`));
            } else {
                sh.print(highlight(node.content, node.lang));
            }
        }
    },

    nvim(args, sh) {
        const parts = resolve(sh.cwd, args[0] ?? '~/about.md');
        const node = lookup(parts);

        if (node?.type === 'dir') {
            sh.print(c('red', `nvim: ${esc(args[0])} is a directory`));
        } else if (node && sh.host.edit) {
            sh.host.edit(parts);
        } else {
            COMMANDS.cat([pretty(parts)], sh);
        }
    },

    open(args, sh) {
        const arg = args[0] ?? '';
        const what = arg.toLowerCase().replace(/\/$/, '').split('/').pop()!;

        const url = PROJECTS.find((p) => p.id === what || p.name === what)?.url
            ?? (LINKS as Record<string, string>)[what]
            ?? (/^https?:\/\//.test(arg) ? arg : null);

        if (!url) {
            const options = [...PROJECTS.map((p) => p.id), 'github', 'x']
                .map((name) => cmdBtn(`open ${name}`, name))
                .join(' ');

            sh.print(`${c('gray', 'open what?')} ${options}`);
            return;
        }

        window.open(url, '_blank', 'noopener');
        sh.print(`${c('gray', 'opening')} ${link(url)}`);
    },

    echo(args, sh) {
        sh.print(esc(args.join(' ')));
    },

    date(_, sh) {
        sh.print(esc(new Date().toString().replace(/ \(.*\)$/, '')));
    },

    uptime(_, sh) {
        sh.print(`up ${uptime(sh.host.bootedAt)}, 1 user, load average: 0.42 0.13 0.37`);
    },

    history(_, sh) {
        const rows = sh.history.map((entry, i) => `${c('gray', String(i + 1).padStart(4))}  ${esc(entry)}`);

        sh.print(rows.join('\n') || c('gray', '(empty)'));
    },

    clear(_, sh) {
        sh.out.innerHTML = '';
    },

    exit(_, sh) {
        if (sh.host.close) {
            sh.host.close();
        } else {
            sh.print(`${c('gray', 'there is no escape. try ')}${cmdBtn('help')}`);
        }
    },

    reboot(_, sh) {
        sh.host.reboot?.();
    },

    sudo(_, sh) {
        sh.print(`${esc(PROFILE.user)} is not in the sudoers file. ${c('red', 'This incident will be reported.')}`);
    },

    rm(args, sh) {
        const message = args.some((a) => a.includes('r'))
            ? 'nice try.'
            : 'rm: permission denied: this is my website';

        sh.print(c('red', message));
    },

    fuzz(args, sh) {
        const query = args.join(' ');

        if (!query) {
            sh.print(`${c('gray', 'usage: fuzz <word>   e.g. ')}${cmdBtn('fuzz banan')} ${cmdBtn('fuzz gost')}`);
            return;
        }

        const ranked = fuzzySort(FUZZ_WORDS, query).slice(0, 5);
        const max = Math.max(...ranked.map(([, d]) => d), 1);

        const rows = ranked.map(([word, distance], i) => {
            const bar = '#'.repeat(Math.max(1, Math.round(((max - distance) / max) * 12) + 1));

            const [wordColor, barColor] = i === 0
                ? ['aqua', 'aqua']
                : ['fg4', 'bg3'];

            return `${c(wordColor, word.padEnd(12))} ${c('gray', `d=${distance}`)}  ${c(barColor, bar)}`;
        });

        sh.print(`${c('gray', `fuzzy_sort_with_scores(&words, "${esc(query)}")`)}\n${rows.join('\n')}`);
    },

    async xkit(args, sh) {
        const project = sh.project();
        const sub = args[0] ?? 'build';

        if (sub === '--version' || sub === '-V') {
            sh.print('xkit 0.1.0');
            return;
        }

        if (sub === 'help' || sub === '--help') {
            sh.print(`usage: xkit [build] | run | test | new &lt;kind&gt; &lt;path&gt; | plugins\n${c('gray', 'docs:')} ${link(LINKS.xkit)}`);
            return;
        }

        if (project?.id !== 'xkit') {
            sh.print(`${c('red', 'xkit: no project.build in this directory')}  ${c('gray', 'try')} ${cmdBtn('cd ~/projects/xkit')}`);
            return;
        }

        if (sub === 'plugins') {
            sh.print(`go  vulkan  cpp  c  java  kotlin  android\n${c('gray', 'from')} ${link(LINKS.xkitPlugins)}`);
            return;
        }

        await steps(sh, [
            [120, `${tag('green', 'Loading')} plugins cpp, vulkan`],
            [260, `${tag('green', 'Compiling')} vulkan-xkit-shaders ${c('gray', '(shaders/double.comp)')}`],
            [420, `${tag('green', 'Compiling')} vulkan-xkit ${c('gray', '(src/main.cpp)')}`],
            [380, `${tag('green', 'Linking')} vulkan-xkit`],
            [160, `${tag('aqua', 'Finished')} 2 modules ${c('gray', 'in 1.18s')}`],
        ]);

        if (project.note) {
            sh.print(`${tag('purple', 'Note')} ${c('fg3', esc(project.note))}`);
        }

        if (sub === 'run') {
            await steps(sh, [[200, `gpu doubled [1, 2, 3, 4] into ${c('orange', '[2, 4, 6, 8]')}`]]);
        }
    },

    async dargo(args, sh) {
        const sub = args[0] ?? 'build';

        if (sub === '--version') {
            sh.print('dargo 0.1.0 (duck alpha)');
            return;
        }

        if (sh.project()?.id !== 'duck') {
            sh.print(`${c('red', 'dargo: no dargo.toml found')}  ${c('gray', 'try')} ${cmdBtn('cd ~/projects/duck')}`);
            return;
        }

        await steps(sh, [
            [150, `${tag('yellow', 'Parsing')} main.duck`],
            [300, `${tag('yellow', 'Checking')} types ${c('gray', '(if it quacks, it fits)')}`],
            [260, `${tag('yellow', 'Duckwind')} 1 class generated`],
            [420, `${tag('yellow', 'Go build')} .dargo/bin/main`],
            [140, `${tag('aqua', 'Finished')} ${c('gray', 'in 0.94s')}`],
        ]);

        if (sub === 'run') {
            await steps(sh, [[250, `listening on ${c('aqua', ':8080')}   ${link(LINKS.duck)}`]]);
        }
    },

    async cargo(args, sh) {
        const [sub, crate] = args;

        if (sub === '--version') {
            sh.print('cargo 1.91.0');
            return;
        }

        if (sh.project()?.id !== 'rustic-fuzz') {
            sh.print(`${c('red', 'error: could not find `Cargo.toml` in this directory')}  ${c('gray', 'try')} ${cmdBtn('cd ~/projects/rustic-fuzz')}`);
            return;
        }

        if (sub === 'add') {
            await steps(sh, [
                [200, `${tag('green', 'Updating')} crates.io index`],
                [380, `${tag('green', 'Adding')} ${esc(crate ?? 'rustic-fuzz')} v2.1.0 to dependencies`],
                [160, `${tag('green', 'Locking')} 1 package to latest compatible version`],
            ]);
        } else if (sub === 'test') {
            await steps(sh, [
                [200, `${tag('green', 'Compiling')} rustic-fuzz v2.1.0`],
                [500, `${tag('green', 'Finished')} \`test\` profile in 0.71s`],
                [200, `test result: ${c('green', 'ok')}. ${c('gray', 'zero dependencies, zero failures.')}`],
            ]);
        } else {
            await steps(sh, [
                [200, `${tag('green', 'Compiling')} rustic-fuzz v2.1.0`],
                [450, `${tag('green', 'Finished')} \`dev\` profile in 0.48s`],
                [120, `${tag('green', 'Running')} \`target/debug/examples/did_you_mean\``],
                [120, 'did you mean `build`?'],
            ]);
        }
    },

    git(args, sh) {
        const project = sh.project();

        if (!project) {
            sh.print(c('red', 'fatal: not a git repository (or any of the parent directories): .git'));
        } else if (args[0] === 'log') {
            sh.print(`${c('yellow', 'commit a3f9c1e')} ${c('aqua', '(HEAD, main)')}\n${c('gray', 'Author:')} ${esc(PROFILE.name)}\n\n    keep shipping`);
        } else {
            sh.print(`On branch ${project.branch}\nnothing to commit, working tree clean\n${c('gray', 'source:')} ${link(project.repo)}`);
        }
    },
};

const ALL_CMDS = [...Object.keys(COMMANDS), ...Object.keys(NAME_ALIASES)];

export class Shell {
    cwd: string[];
    history: string[] = [];
    busy = false;

    readonly out: HTMLElement;
    readonly input: HTMLInputElement;

    private hIdx = 0;
    private readonly line: HTMLElement;
    private readonly promptEl: HTMLElement;

    constructor(
        readonly root: HTMLElement,
        readonly host: ShellHost,
        cwd = '~',
    ) {
        this.cwd = resolve([], cwd);

        root.classList.add('overflow-y-auto', 'scrollbar-thin', 'cursor-text');
        root.innerHTML = `<div class="whitespace-pre-wrap break-words" data-out></div>
<label class="flex gap-2 items-baseline" data-line><span data-prompt class="shrink-0"></span><input data-input class="min-w-0 flex-1 bg-transparent outline-none caret-yellow text-fg p-0 border-0" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="go" aria-label="terminal input" /></label>`;

        this.out = root.querySelector('[data-out]')!;
        this.line = root.querySelector('[data-line]')!;
        this.promptEl = root.querySelector('[data-prompt]')!;
        this.input = root.querySelector('[data-input]')!;

        this.renderPrompt();

        this.input.addEventListener('keydown', (e) => this.onKey(e));

        root.addEventListener('click', (e) => {
            const target = e.target as HTMLElement;
            const button = target.closest<HTMLElement>('[data-cmd]');

            if (button) {
                e.preventDefault();
                this.exec(button.dataset.cmd!, true);
            } else if (!target.closest('a') && !getSelection()?.toString()) {
                this.focus();
            }
        });
    }

    project() {
        if (this.cwd[0] !== 'projects') {
            return undefined;
        }

        return PROJECTS.find((p) => p.id === this.cwd[1]);
    }

    focus() {
        if (!this.busy) {
            this.input.focus({ preventScroll: true });
        }
    }

    prompt(): string {
        const project = this.project();

        const branch = project
            ? ` ${c('fg4', 'on')} ${c('purple', `<b>${project.branch}</b>`)}`
            : '';

        return `${c('aqua', `<b>${esc(pretty(this.cwd))}</b>`)}${branch} ${c('green', '$')}`;
    }

    private renderPrompt() {
        this.promptEl.innerHTML = this.prompt();
        this.host.cwdChanged?.(pretty(this.cwd));
    }

    print(html: string) {
        const row = document.createElement('div');
        row.innerHTML = html;

        this.out.append(row);
        this.root.scrollTop = this.root.scrollHeight;
    }

    async type(cmd: string) {
        this.busy = true;
        this.input.value = '';

        for (const ch of cmd) {
            this.input.value += ch;
            await sleep(22 + Math.random() * 40);
        }

        await sleep(180);

        this.busy = false;
        await this.exec(cmd);
    }

    async exec(raw: string, fromClick = false) {
        if (this.busy) {
            return;
        }

        const cmdline = raw.trim();

        this.print(`${this.prompt()} ${esc(cmdline)}`);
        this.input.value = '';

        if (!cmdline) {
            return;
        }

        if (this.history.at(-1) !== cmdline) {
            this.history.push(cmdline);
        }

        this.hIdx = this.history.length;

        const [typed, ...args] = (LINE_ALIASES[cmdline] ?? cmdline).split(/\s+/);
        const name = NAME_ALIASES[typed.toLowerCase()] ?? typed.toLowerCase();
        const fn = COMMANDS[name];

        this.busy = true;
        this.line.classList.add('invisible');

        try {
            if (fn) {
                await fn(args, this);
            } else {
                const [best, distance] = fuzzySort(ALL_CMDS, typed)[0];

                const hint = distance <= Math.max(2, Math.floor(typed.length / 2))
                    ? `${c('gray', 'did you mean')} ${cmdBtn(best)}${c('gray', '?  (ranked by rustic-fuzz)')}`
                    : `${c('gray', 'type')} ${cmdBtn('help')}`;

                this.print(`${c('red', 'mvsh: command not found:')} ${esc(typed)}\n${hint}`);
            }
        } finally {
            this.busy = false;
            this.line.classList.remove('invisible');

            this.renderPrompt();
            this.root.scrollTop = this.root.scrollHeight;

            if (!fromClick || this.host.kind === 'desktop') {
                this.focus();
            }
        }
    }

    private onKey(e: KeyboardEvent) {
        const key = e.ctrlKey
            ? `ctrl+${e.key}`
            : e.key;

        if (!['Enter', 'ArrowUp', 'ArrowDown', 'Tab', 'ctrl+l', 'ctrl+c'].includes(key)) {
            return;
        }

        e.preventDefault();

        if (key === 'Enter') {
            this.exec(this.input.value);
        } else if (key === 'ArrowUp') {
            this.hIdx = Math.max(0, this.hIdx - 1);
            this.input.value = this.history[this.hIdx] ?? '';
        } else if (key === 'ArrowDown') {
            this.hIdx = Math.min(this.history.length, this.hIdx + 1);
            this.input.value = this.history[this.hIdx] ?? '';
        } else if (key === 'Tab') {
            this.complete();
        } else if (key === 'ctrl+l') {
            this.out.innerHTML = '';
        } else {
            this.print(`${this.prompt()} ${esc(this.input.value)}${c('gray', '^C')}`);
            this.input.value = '';
        }
    }

    private complete() {
        const value = this.input.value;
        const words = value.split(/\s+/);
        const last = words.at(-1) ?? '';
        const isCommand = words.length === 1;

        const prefix = isCommand
            ? ''
            : last.slice(0, last.lastIndexOf('/') + 1);

        let options = ALL_CMDS;

        if (!isCommand) {
            const dir = lookup(resolve(this.cwd, prefix || '.'));

            options = dir?.type === 'dir'
                ? Object.entries(dir.children).map(([name, node]) => node.type === 'dir' ? `${name}/` : name)
                : [];
        }

        const hits = options.filter((o) => o.startsWith(last.slice(prefix.length)));

        if (hits.length === 1) {
            const suffix = hits[0].endsWith('/') || !isCommand
                ? ''
                : ' ';

            words[words.length - 1] = prefix + hits[0] + suffix;
            this.input.value = words.join(' ');
        } else if (hits.length > 1) {
            this.print(`${this.prompt()} ${esc(value)}\n${hits.map(esc).join('  ')}`);
        }
    }
}
