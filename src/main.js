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
