import { defineStore } from 'pinia'
import { ref, shallowReactive, shallowRef } from 'vue'
import { geometries, lights } from './editor/assets'

/* 编辑器、资源库与场景源码 */
export const useEditorStore = defineStore('editor', () => {

    const editor = shallowRef(null)

    const sourceCode = ref([])

    const assets = shallowReactive({
        scenes: [],
        components: [],
        models: [],
        effects: [],
        scripts: [],
        environments: [],
        files: [],
        lights,
        geometries
    })

    return { editor, sourceCode, assets }

})
