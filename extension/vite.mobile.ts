import { renameSync } from 'node:fs'
import { join } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      // Android asset merging silently decompresses and strips .gz files.
      // Preserve the same compressed dictionary that the Chrome reader uses.
      name: 'android-dictionary',
      writeBundle({ dir }) {
        const base = join(dir!, 'phonetics', 'inflections')
        renameSync(base + '.gz', base + '.bin')
      },
    },
  ],
  build: {
    target: 'chrome111',
    outDir: '../android/app/build/generated/learning',
    emptyOutDir: true,
    rollupOptions: { input: 'mobile/panel.html' },
  },
})
