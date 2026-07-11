import type { Lang } from '../data/content';

export function esc(s: string): string {
    return s
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

export function reducedMotion(): boolean {
    if (typeof matchMedia === 'undefined') {
        return false;
    }

    return matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function sleep(ms: number): Promise<void> {
    const delay = reducedMotion()
        ? 0
        : ms;

    return new Promise((resolve) => setTimeout(resolve, delay));
}

export function levenshtein(a: string, b: string): number {
    if (a === b) {
        return 0;
    }

    if (!a.length) {
        return b.length;
    }

    if (!b.length) {
        return a.length;
    }

    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    let cur = new Array<number>(b.length + 1);

    for (let i = 1; i <= a.length; i++) {
        cur[0] = i;

        for (let j = 1; j <= b.length; j++) {
            const cost = a[i - 1] === b[j - 1]
                ? 0
                : 1;

            cur[j] = Math.min(
                prev[j] + 1,
                cur[j - 1] + 1,
                prev[j - 1] + cost,
            );
        }

        [prev, cur] = [cur, prev];
    }

    return prev[b.length];
}

export function fuzzySort(items: string[], query: string): [string, number][] {
    const q = query.toLowerCase();

    return items
        .map((s): [string, number] => [s, levenshtein(s.toLowerCase(), q)])
        .sort((x, y) => x[1] - y[1] || x[0].localeCompare(y[0]));
}

function linkify(escaped: string): string {
    return escaped.replace(
        /(https?:\/\/[^\s)]+)/g,
        (url) => `<a class="t-link" href="${url}" target="_blank" rel="noopener">${url}</a>`,
    );
}

const KEYWORDS: Partial<Record<Lang, string[]>> = {
    rust: ['use', 'fn', 'let', 'mut', 'if', 'else', 'match', 'return', 'pub', 'struct', 'impl', 'for', 'in', 'Some', 'None'],
    duck: ['use', 'type', 'fn', 'let', 'const', 'mut', 'return', 'match', 'else', 'template', 'component', 'duckx', 'jsx', 'if', 'for'],
    build: ['use', 'list', 'true', 'false'],
    lua: ['local', 'function', 'end', 'true', 'false', 'return'],
    toml: ['true', 'false'],
    yaml: ['true', 'false', 'null'],
};

const HASH_COMMENT_LANGS: Lang[] = ['toml', 'yaml', 'build'];

export function highlight(src: string, lang: Lang): string {
    if (lang === 'md') {
        return highlightMd(src);
    }

    if (lang === 'text') {
        return linkify(esc(src));
    }

    const keywords = new Set(KEYWORDS[lang] ?? []);

    let comment = /^\/\/.*/;

    if (lang === 'lua') {
        comment = /^--.*/;
    } else if (HASH_COMMENT_LANGS.includes(lang)) {
        comment = /^#.*/;
    }

    let out = '';
    let i = 0;

    while (i < src.length) {
        const rest = src.slice(i);
        let m: RegExpMatchArray | null;
        let cls = '';

        if ((m = rest.match(comment))) {
            cls = 'text-gray italic';
        } else if ((m = rest.match(/^"(?:[^"\\\n]|\\.)*"/))) {
            cls = 'text-green';
        } else if (lang === 'toml' && (m = rest.match(/^\[[^\]\n]+\]/))) {
            cls = 'text-yellow font-bold';
        } else if ((m = rest.match(/^\d+(?:\.\d+)?/))) {
            cls = 'text-purple';
        } else if ((m = rest.match(/^<\/?[a-zA-Z][\w-]*/))) {
            cls = 'text-aqua';
        } else if ((m = rest.match(/^[A-Za-z_][\w]*!?/))) {
            const word = m[0];
            const after = rest.slice(word.length);

            if (keywords.has(word)) {
                cls = 'text-red';
            } else if (/^[A-Z]/.test(word)) {
                cls = 'text-yellow';
            } else if (after.startsWith('(') || word.endsWith('!')) {
                cls = 'text-aqua';
            } else if (lang === 'toml' && /^\s*=/.test(after)) {
                cls = 'text-blue';
            } else if (lang === 'yaml' && after.startsWith(':')) {
                cls = 'text-blue';
            } else {
                cls = 'text-fg';
            }
        } else if ((m = rest.match(/^(->|=>|::|&mut|&|\.\.)/))) {
            cls = 'text-orange';
        } else {
            m = [rest[0]];
        }

        const text = esc(m[0]);

        out += cls
            ? `<span class="${cls}">${text}</span>`
            : text;

        i += m[0].length;
    }

    return out;
}

function highlightMd(src: string): string {
    let inCode = false;

    const lines = src.split('\n').map((line) => {
        if (line.startsWith('```')) {
            inCode = !inCode;

            return `<span class="text-gray">${esc(line)}</span>`;
        }

        if (inCode) {
            return `<span class="text-aqua">${esc(line)}</span>`;
        }

        if (/^#{1,6} /.test(line)) {
            const color = line.startsWith('## ')
                ? 'text-orange'
                : 'text-yellow';

            return `<span class="${color} font-bold">${esc(line)}</span>`;
        }

        const html = esc(line)
            .replace(/\*\*([^*]+)\*\*/g, '<span class="text-orange font-bold">**$1**</span>')
            .replace(/`([^`]+)`/g, '<span class="text-aqua">`$1`</span>');

        return linkify(html).replace(/^(\s*)([-*]) /, '$1<span class="text-red">$2</span> ');
    });

    return lines.join('\n');
}
