import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

export default defineConfig({
    base: './',
    plugins: [svelte()],
    build: {
        outDir: '../ui/manager',
        emptyOutDir: true,
        license: { fileName: 'THIRD-PARTY.txt' },
        target: ['chrome116', 'firefox140'],
        modulePreload: false,
        rollupOptions: {
            preserveEntrySignatures: 'strict',
            input: { manager: 'index.html', options: 'src/options.ts' },
            output: {
                entryFileNames: '[name].js',
                chunkFileNames: '[name].js',
                assetFileNames: '[name][extname]',
                manualChunks: { shared: ['./src/ui/index.ts'] }
            }
        }
    }
});
