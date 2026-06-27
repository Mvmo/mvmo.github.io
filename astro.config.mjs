import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
    site: 'https://mvmo.github.io',
    integrations: [sitemap()],
    devToolbar: { enabled: false },
    vite: {
        plugins: [tailwindcss()],
    },
});
