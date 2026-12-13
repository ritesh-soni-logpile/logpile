const { defineConfig } = require('vite')
const react = require('@vitejs/plugin-react')

const prodCspPlugin = () => ({
  name: 'inject-production-csp',
  apply: 'build',
  transformIndexHtml(html) {
    const csp = "default-src 'self' local-file: data: blob:; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' local-file: data: blob: https:; media-src 'self' local-file: data: blob:; connect-src 'self' local-file:; font-src 'self' data:; object-src 'none'; frame-src 'none'; base-uri 'self'; form-action 'none';"
    return html.replace(
      '<head>',
      `<head>\n    <meta http-equiv="Content-Security-Policy" content="${csp}" />`
    )
  },
})

module.exports = defineConfig({
  plugins: [react(), prodCspPlugin()],
  base: './',
  optimizeDeps: {
    entries: ['index.html'],
  },
  server: {
    watch: {
      ignored: ['**/logpile_data/**', '**/UserData/**', '**/app-dist/**', '**/website/**'],
    },
  },
  build: {
    outDir: 'app-dist',
    emptyOutDir: true,
  },
})

