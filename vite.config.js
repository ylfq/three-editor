import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import fs from 'fs'
import path from 'path'

const jsmRoot = path.resolve(import.meta.dirname, 'node_modules/three/examples/jsm')

const threeJsm = () => ({

  name: 'three-jsm',

  configureServer(server) {

    server.middlewares.use('/three/examples/jsm', (req, res, next) => {

      const rel = decodeURIComponent((req.url || '/').split('?')[0]).replace(/^\/+/, '')

      const file = path.resolve(jsmRoot, rel)

      if (!file.startsWith(jsmRoot) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return next()

      res.setHeader('Content-Type', 'text/javascript')

      fs.createReadStream(file).pipe(res)

    })

  },

  writeBundle(options) {

    fs.cpSync(jsmRoot, path.resolve(options.dir, 'three/examples/jsm'), { recursive: true })

  }

})

export default defineConfig({

  define: {

    __isProduction__: process.env.NODE_ENV === 'production'

  },

  plugins: [vue(), threeJsm()],

  resolve: {

    alias: {

      'three': path.resolve(import.meta.dirname, 'node_modules/three')

    }

  },

  base: './',

  server: {

    port: 8860,

    open: true,

    host: '0.0.0.0'

  }

})
