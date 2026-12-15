import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Builds dist-widget/widget.js: one self-contained IIFE for client websites.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  build: {
    outDir: 'dist-widget',
    emptyOutDir: true,
    lib: { entry: 'src/widget/embed.tsx', name: 'BlackDivisionWidget', formats: ['iife'], fileName: () => 'widget.js' },
  },
})
