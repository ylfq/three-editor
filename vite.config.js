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

  plugins: [{
    transformIndexHtml: html => {
      if (process.env.NODE_ENV === 'production') {
        html = html.replace(/<head>/, `<head>\n
        <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-8697430839896878" crossorigin="anonymous"></script> 
        <script async src="https://www.googletagmanager.com/gtag/js?id=G-LKJQBJNGVF"></script>
        <script>
          window.dataLayer = window.dataLayer || [];
          function gtag(){dataLayer.push(arguments);}
          gtag('js', new Date());

          gtag('config', 'G-LKJQBJNGVF');
        </script>
        <script>
          var _hmt = _hmt || [];
          (function() {
            var hm = document.createElement("script");
            hm.src = "https://hm.baidu.com/hm.js?85aef82369b0fe002f0e62a775344e89";
            var s = document.getElementsByTagName("script")[0]; 
            s.parentNode.insertBefore(hm, s);
          })();
          </script>
        `)

      }
      return html
    }
  }, vue(), threeJsm()],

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
