import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  // Rutas relativas: funciona igual en matecena.es y en muarckbucks.github.io/matecena
  base: './',
  plugins: [react()],
})
