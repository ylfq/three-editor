<template>
    <main ref="viewportDom" class="preview-viewport"></main>
</template>

<script setup>
import { onMounted, onUnmounted, ref } from 'vue'
import { ThreeEditor } from './editor-sdk'

const viewportDom = ref(null)

let threeEditor = null

onMounted(() => {

    // 还原本地参数
    let EDITOR_CONFIG = localStorage.getItem('EDITOR_CONFIG')
    let sceneParams = EDITOR_CONFIG ? JSON.parse(EDITOR_CONFIG).data : {}
    const list = sceneParams.SOURCE_CODE || []
    const findCode = (type, id) => list.find(item => item.type === type && item.id === id)?.code

    threeEditor = new ThreeEditor(viewportDom.value)

    threeEditor.needRegister(async (type, id, storage) => {
        const module = await import(/* @vite-ignore */ URL.createObjectURL(new Blob([findCode(type, id)], { type: 'text/javascript' })))
        threeEditor.register(type, module.default, storage)
    })

    threeEditor.setEditorStorage(sceneParams)

    list.filter(item => item.type === 'script').map(item => import(/* @vite-ignore */ URL.createObjectURL(new Blob([item.code], { type: 'text/javascript' }))).then(r => r.default.execute(threeEditor)))

    window.addEventListener('resize', threeEditor.resizeSceneRender)
    
})

onUnmounted(() => {
    window.removeEventListener('resize', threeEditor?.resizeSceneRender)
    threeEditor?.destroySceneRender()
    threeEditor = null
})
</script>
<style lang="less" scoped>
.preview-viewport {
    width: 100vw;
    height: 100dvh;
}
</style>
