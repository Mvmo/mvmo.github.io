export const PROFILE = {
    name: 'Maurice Schmidt',
    handle: 'mvmo',
    user: 'maurice',
    host: 'mvmo',
    tagline: 'I build tools for developers: languages, build systems and small, fast libraries.',
    location: 'Germany',
};

export const LINKS = {
    github: 'https://github.com/Mvmo',
    x: 'https://x.com/xmvmo',
    xkit: 'https://xkit.build',
    xkitPlugins: 'https://github.com/xkit-build/plugins',
    duck: 'https://duck-lang.org',
    duckGithub: 'https://github.com/duck-compiler/duckc',
    rusticFuzz: 'https://crates.io/crates/rustic-fuzz',
    rusticFuzzGithub: 'https://github.com/Mvmo/rustic-fuzz',
    rusticFuzzDocs: 'https://docs.rs/rustic-fuzz',
};

export type Lang = 'md' | 'toml' | 'yaml' | 'rust' | 'duck' | 'build' | 'lua' | 'text';

export interface Project {
    id: 'xkit' | 'duck' | 'rustic-fuzz';
    name: string;
    url: string;
    repo: string;
    tagline: string;
    stack: string;
    accent: 'orange' | 'yellow' | 'aqua';
    branch: string;
    note?: string;
    showcase: string;
    autorun: string[];
    files: Record<string, { lang: Lang; content: string }>;
}

export const PROJECTS: Project[] = [
    {
        id: 'xkit',
        name: 'xkit',
        url: LINKS.xkit,
        repo: LINKS.xkitPlugins,
        tagline: 'One build tool for C, C++, Go, Java, Kotlin, Android and Vulkan shaders.',
        stack: 'Rust',
        accent: 'orange',
        branch: 'main',
        note: 'developed with AI in the loop: I write, AI refines and reviews',
        showcase: 'project.build',
        autorun: ['cat project.build', 'xkit build'],
        files: {
            'README.md': {
                lang: 'md',
                content: `# xkit

One build script, every language.
xkit builds, runs and tests C, C++, Go, Java, Kotlin and Android
modules, translates Vulkan shaders and installs libraries for them.

## Try it

\`\`\`sh
xkit new cpp:vulkan hello
cd hello && xkit run
\`\`\`

Modules that did not change are up to date. Plugins live in
xkit-build/plugins: \`use go\`, \`use vulkan\` and you are done.

## built with AI

xkit is developed with AI in the loop. I write the code,
AI refines and reviews it, tests decide if it stays, and
I decide what ships.

more: ${LINKS.xkit}`,
            },
            'project.build': {
                lang: 'build',
                content: `use cpp
use vulkan

# shaders are a module like any other
shaders = build_shaders(
    "vulkan-xkit-shaders",
    list("shaders/*.comp"),
)

app = build_cpp(
    "vulkan-xkit",
    list(vulkan()) + shaders,
    program = true,
)`,
            },
        },
    },
    {
        id: 'duck',
        name: 'duck',
        url: LINKS.duck,
        repo: LINKS.duckGithub,
        tagline: 'A compiled language for full-stack web dev: duck typing, JSX templates, compiles to Go.',
        stack: 'Rust, compiles to Go',
        accent: 'yellow',
        branch: 'main',
        showcase: 'main.duck',
        autorun: ['cat main.duck', 'dargo run'],
        files: {
            'README.md': {
                lang: 'md',
                content: `# Duck

The programming language for modern full-stack web development.

- compiles to a native Go binary
- structural "duck" typing: if the shape matches, it fits
- mutations are explicit: \`&mut\`
- server-side templates and React components are first-class
- duckwind: a Tailwind alternative, written in Rust, built in

\`\`\`sh
brew tap duck-compiler/duckup && brew install duckup
\`\`\`

more: ${LINKS.duck}`,
            },
            'main.duck': {
                lang: 'duck',
                content: `use std::web::{HttpServer, Req, Res};

type Todo = {
    done: Bool,
    title: String,
};

template Hello(props: { name: String }) duckx {
    return (
        <h1 class="text-amber-500">quack, {props.name}!</h1>
    )
}

fn main() {
    HttpServer::new(.verbose)
        .serve_template("/", Hello, { name: "visitor" })
        .handle("POST /todo", fn (req: Req, res: &mut Res) {
            const todo = match req.json<Todo>() {
                Todo @todo => todo,
                else => {
                    res.status(400).json({ message: "bad request" });
                    return;
                },
            };
            res.json({ message: "created " + todo.title });
        })
        .listen(":8080");
}`,
            },
        },
    },
    {
        id: 'rustic-fuzz',
        name: 'rustic-fuzz',
        url: LINKS.rusticFuzz,
        repo: LINKS.rusticFuzzGithub,
        tagline: 'Sort, filter and rank strings by Levenshtein distance. Fast, zero dependencies.',
        stack: 'Rust crate',
        accent: 'aqua',
        branch: 'main',
        showcase: 'examples/did_you_mean.rs',
        autorun: ['cargo add rustic-fuzz', 'cat examples/did_you_mean.rs', 'fuzz banan'],
        files: {
            'README.md': {
                lang: 'md',
                content: `# rustic-fuzz

Sort, filter and rank strings by their Levenshtein distance
to an input string. Small, fast and without dependencies.

Typical uses: "did you mean X?" suggestions, autocomplete,
matching user input against a list of known commands.

\`\`\`sh
cargo add rustic-fuzz
\`\`\`

This terminal uses it too: mistype a command and see.
Or try \`fuzz <word>\`.

more: ${LINKS.rusticFuzz}`,
            },
            'Cargo.toml': {
                lang: 'toml',
                content: `[package]
name = "rustic-fuzz"
version = "2.1.0"
edition = "2021"
description = "Sort, filter and rank strings by Levenshtein distance."
license = "MIT"
keywords = ["fuzzy", "levenshtein", "edit-distance"]

[dependencies]
# none :)`,
            },
            'examples/did_you_mean.rs': {
                lang: 'rust',
                content: `use rustic_fuzz::{fuzzy_best_match, fuzzy_filter};

fn main() {
    let commands = ["build", "run", "test", "clean"];

    // "did you mean X?"
    if let Some(cmd) = fuzzy_best_match(&commands, "buidl") {
        println!("did you mean \`{cmd}\`?");
    }

    // only close matches, distant ones are rejected early
    let found = fuzzy_filter(&["apple", "apply", "banana"], "appel", 2);
    assert_eq!(found, [(&"apple", 2), (&"apply", 2)]);
}`,
            },
        },
    },
];

export const ABOUT_MD = `# hi, i'm maurice

${PROFILE.tagline}

I like software that is small, fast and explains itself.
Most of my evenings go into compilers, build tooling and
the parts of a stack nobody wants to touch.

## what i'm working on

- **xkit**         one build tool for every language
                 ${LINKS.xkit}
- **duck**         a language for full-stack web dev
                 ${LINKS.duck}
- **rustic-fuzz**  fuzzy matching crate for rust
                 ${LINKS.rusticFuzz}

I started at 11 with batch scripts. The rest is in timeline.md.

## my setup

- terminal  ghostty
- editor    neovim, zed (vim mode, of course)
- theme     gruvbox dark, you are looking at it
- langs     all of them

## say hi

- github    ${LINKS.github}
- x         ${LINKS.x}
`;

export const NVIM_INIT = `-- the real one is longer, promise
vim.g.mapleader = " "
vim.opt.number = true
vim.opt.relativenumber = true
vim.opt.expandtab = true
vim.opt.shiftwidth = 4

vim.cmd.colorscheme("gruvbox")`;

export interface TimelineItem {
    name: string;
    what: string;
    lang: string;
    url?: string;
}
export const TIMELINE: { year: number; items: TimelineItem[] }[] = [
    {
        year: 2013,
        items: [
            { name: 'batch scripts', what: 'age 11: my first scripts, then one batch program with a menu that started all my PC utilities', lang: 'Batch' },
            { name: 'visual basic', what: 'a little, next to batch', lang: 'VB' },
            { name: 'first websites', what: 'plain HTML pages, then CSS', lang: 'HTML/CSS' },
        ],
    },
    {
        year: 2015,
        items: [
            { name: '"PHP 5.6 und MySQL 5.7"', what: 'the book I wished for my birthday. first real language, and suddenly my sites were dynamic', lang: 'PHP' },
        ],
    },
    {
        year: 2016,
        items: [
            { name: 'java', what: 'started learning it around this time', lang: 'Java' },
            { name: 'language tinkering', what: 'first attempts at my own languages, back in the PHP days', lang: 'PHP' },
        ],
    },
    {
        year: 2018,
        items: [
            { name: 'minecraft', what: 'spigot plugins, joined server networks and founded my own', lang: 'Java' },
            { name: 'TeamKyudo', what: 'joined the minecraft network', lang: 'Java' },
            { name: 'TeamKatana', what: 'founded it when Kyudo closed for the first time', lang: 'Java' },
            { name: 'MvTodo', what: 'a little todo app', lang: 'Go', url: 'https://github.com/Mvmo/MvTodo' },
            { name: 'bwinf-37', what: 'tasks for the German computer science competition', lang: 'Java', url: 'https://github.com/Mvmo/bwinf-37' },
            { name: 'learning repos', what: 'C, D, Elixir and shell, all in the same week', lang: 'many' },
            { name: 'mvmo.github.io', what: 'the first version of this site', lang: 'HTML', url: 'https://github.com/Mvmo/mvmo.github.io' },
        ],
    },
    {
        year: 2019,
        items: [
            { name: 'NeruxVace', what: 'joined the minecraft server after Kyudo, learned Spring Boot there', lang: 'Java' },
            { name: 'minigames', what: 'game modes and network plugins for minecraft servers', lang: 'Java' },
            { name: 'armorstandedit', what: 'edit armor stands in game', lang: 'Java', url: 'https://github.com/Mvmo/armorstandedit' },
            { name: 'game jams', what: 'small games in C, built in a weekend', lang: 'C' },
            { name: 'SQL-Diet', what: 'a tiny SQL helper', lang: 'D', url: 'https://github.com/Mvmo/SQL-Diet' },
            { name: 'dotfiles', what: 'started back then, still in use', lang: 'Lua', url: 'https://github.com/Mvmo/dotfiles' },
        ],
    },
    {
        year: 2020,
        items: [{ name: 'webzig', what: 'a simple web server in zig 0.6.0', lang: 'Zig', url: 'https://github.com/Mvmo/webzig' }],
    },
    {
        year: 2021,
        items: [
            { name: 'TeamKyudo', what: 'back as lead for the second big reopening, server software in Java and Kotlin', lang: 'Java/Kotlin' },
            { name: 'sicklang', what: 'my first real language implementation', lang: 'Java', url: 'https://github.com/Mvmo/sicklang' },
            { name: 'rasorlang', what: 'parsing experiments', lang: 'F#', url: 'https://github.com/Mvmo/rasorlang' },
            { name: 'clisp', what: 'a lisp written in C', lang: 'C', url: 'https://github.com/Mvmo/clisp' },
            { name: 'yacc calculators', what: 'infix and reverse polish notation', lang: 'Yacc', url: 'https://github.com/Mvmo/infix-notation-calculator-yacc' },
            { name: 'random-memes', what: 'a random memes web service', lang: 'Elixir', url: 'https://github.com/Mvmo/random-memes' },
        ],
    },
    {
        year: 2022,
        items: [
            { name: 'oppo', what: 'stack based language, compiles to SickVM', lang: 'Python', url: 'https://github.com/Mvmo/oppo' },
            { name: 'sick-virtual-machine', what: 'the VM oppo runs on', lang: 'Go', url: 'https://github.com/Mvmo/sick-virtual-machine' },
            { name: 'rockvm', what: 'virtual machine experiments', lang: 'Rust', url: 'https://github.com/Mvmo/rockvm' },
            { name: 'mvos', what: 'a small experimental operating system', lang: 'Rust', url: 'https://github.com/Mvmo/mvos' },
            { name: 'desktop widgets', what: 'clock bar and menu for my own desktop', lang: 'JavaScript', url: 'https://github.com/Mvmo/clock-bar-uebersicht' },
        ],
    },
    {
        year: 2023,
        items: [
            { name: 'letter', what: 'a task tracker for the terminal', lang: 'Rust', url: 'https://github.com/Mvmo/letter' },
            { name: 'rustic-fuzz', what: 'fuzzy matching crate, still maintained', lang: 'Rust', url: LINKS.rusticFuzzGithub },
            { name: 'ischnix', what: 'a DSL that calls into rust library code', lang: 'Rust', url: 'https://github.com/Mvmo/ischnix' },
        ],
    },
    {
        year: 2024,
        items: [{ name: 'web work', what: 'sites and apps for clients and friends', lang: 'TypeScript' }],
    },
    {
        year: 2025,
        items: [
            { name: 'mcc', what: 'my own C compiler', lang: 'Rust', url: 'https://github.com/Mvmo/mcc' },
            { name: 'duck', what: 'a language for full-stack web dev, compiles to Go', lang: 'Rust', url: LINKS.duckGithub },
            { name: 'duck tooling', what: 'tree-sitter grammar, zed extension, duckup installer, duckwind', lang: 'Rust', url: 'https://github.com/duck-compiler' },
        ],
    },
    {
        year: 2026,
        items: [
            { name: 'nicethon', what: 'typed language on top of python, built with AI agents as an experiment', lang: 'Rust', url: 'https://github.com/Mvmo/nicethon' },
            { name: 'xkit', what: 'one build tool for every language', lang: 'Rust', url: LINKS.xkit },
        ],
    },
];

const timelineYears = TIMELINE.map((year) => {
    const items = year.items.map((item) => {
        const url = item.url
            ? `\n  ${item.url}`
            : '';

        return `- **${item.name}** (${item.lang}): ${item.what}${url}`;
    });

    return `## ${year.year}\n\n${items.join('\n')}`;
});

export const TIMELINE_MD = `# timeline

From batch scripts at 11 to compilers. Not all of it was good.

${timelineYears.join('\n\n')}
`;
