import { ABOUT_MD, NVIM_INIT, PROJECTS, TIMELINE_MD, type Lang } from '../data/content';

export type FsFile = { type: 'file'; lang: Lang; content: string };
export type FsDir = { type: 'dir'; children: Record<string, FsNode> };
export type FsNode = FsFile | FsDir;

export const HOME: FsDir = { type: 'dir', children: {} };

function put(path: string, lang: Lang, content: string) {
    const parts = path.split('/');
    const name = parts.pop()!;

    let current = HOME;

    for (const part of parts) {
        current.children[part] ??= { type: 'dir', children: {} };
        current = current.children[part] as FsDir;
    }

    current.children[name] = { type: 'file', lang, content };
}

put('about.md', 'md', ABOUT_MD);
put('timeline.md', 'md', TIMELINE_MD);
put('.config/nvim/init.lua', 'lua', NVIM_INIT);

for (const project of PROJECTS) {
    for (const [name, f] of Object.entries(project.files)) {
        put(`projects/${project.id}/${name}`, f.lang, f.content);
    }
}

export function resolve(cwd: string[], path: string): string[] {
    let parts = path.startsWith('~') || path.startsWith('/')
        ? []
        : [...cwd];

    for (const seg of path.replace(/^~\/?|^\//, '').split('/')) {
        if (!seg || seg === '.') {
            continue;
        }

        if (seg === '..') {
            parts.pop();
        } else {
            parts.push(seg);
        }
    }

    return parts;
}

export function lookup(parts: string[]): FsNode | null {
    let node: FsNode = HOME;

    for (const part of parts) {
        if (node.type !== 'dir' || !(part in node.children)) {
            return null;
        }

        node = node.children[part];
    }

    return node;
}

export function pretty(parts: string[]): string {
    if (!parts.length) {
        return '~';
    }

    return `~/${parts.join('/')}`;
}
