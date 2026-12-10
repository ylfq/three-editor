import { ThreeEditor } from 'three-editor-ai'
import * as THREE from 'three'
import * as gsap from 'gsap'
import * as postprocessing from 'postprocessing'
import * as tweakpane from 'tweakpane'
import * as vue from 'vue'
import * as elementPlus from 'element-plus'

export * from 'three-editor-ai-agent'

const BASE_URL = import.meta.env.BASE_URL

/* draco 路径 */
ThreeEditor.dracoPath = 'https://z2586300277.github.io/threejs-editor/draco/'

/* 远程组件、效果与脚本中的 import 都从这里解析 */
ThreeEditor.inject({

    vue, gsap, postprocessing, tweakpane, three: THREE, 'element-plus': elementPlus,

    'three/addons/': `${BASE_URL}three/examples/jsm/`,

    'three/examples/jsm/': `${BASE_URL}three/examples/jsm/`,

    echarts: 'https://cdn.jsdelivr.net/npm/echarts@5.6.0/dist/echarts.esm.min.js'

})

export { ThreeEditor }

/* 加载远程模块，返回默认导出 */
export async function loadESModule(str, type = 'url') {

    let module

    if (type == 'url') module = await import(/* @vite-ignore */ str)

    else if (type == 'code') module = await import(/* @vite-ignore */ URL.createObjectURL(new Blob([str], { type: 'text/javascript' })))

    return module.default

}