import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { createRouter, createWebHashHistory, RouterView } from 'vue-router'
import ElementPlus from 'element-plus'
import 'element-plus/dist/index.css'
import * as ElementPlusIconsVue from '@element-plus/icons-vue'
import 'element-plus/theme-chalk/dark/css-vars.css'
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import Editor from './editor.vue'
import Preview from './preview.vue'
import './editor/theme.less'

/* 页面路由：编辑与预览 */
const router = createRouter({

    history: createWebHashHistory(),

    routes: [

        { path: '/editor', name: 'editor', component: Editor },

        { path: '/preview', name: 'preview', component: Preview },

        { path: '/:pathMatch(.*)*', redirect: '/editor' }

    ]

})

const app = createApp(RouterView)

app.use(createPinia())

app.use(ElementPlus, { locale: zhCn })

for (const [name, icon] of Object.entries(ElementPlusIconsVue)) app.component(name, icon) // 全局图标

app.use(router)

app.mount('#app')

navigator.serviceWorker?.register('./sw.js') // 提供本地上传文件，见 public/sw.js

/* 页脚链接 */
window.footerLinks = {
    left: [
        { text: '🍃开源案例', url: 'https://z2586300277.github.io/three-cesium-examples' },
        { text: '🍁说明文档', url: 'https://z2586300277.github.io/editor-docs/' }
    ], 
    right: [
        { text: '☘️源码下载', url: 'https://github.com/ylfq/three-editor' },
        { text: '🏬企业官网', url: 'https://ciyuan3d.com/' }
    ]
}

const footerHtml = side => `<div class="footer-links ${side}-footer">${window.footerLinks[side].map(({ text, url }) => `<a href="${url}" target="_blank">${text}</a>`).join('')}</div>`

document.body.insertAdjacentHTML('beforeend', `<style>.footer-links{position:fixed;bottom:8px;z-index:1000;display:flex;gap:40px}.left-footer{left:16px}.right-footer{right:16px}.footer-links a{color:var(--text-primary);font-size:14px;text-decoration:none;transition:color .2s}.footer-links a:hover{color:var(--accent-color)}</style>${footerHtml('left')}${footerHtml('right')}`)
