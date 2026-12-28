<template>
  <div class="editor-layout">
    <!-- 顶部：新建、重置、预览与保存 -->
    <TopPanel :name="sceneName" @new-scene="newScene" @reset-scene="resetScene" @preview-scene="previewScene" @save-scene="saveScene().catch(() => ElMessage.error('保存失败'))"
      @open-panel="() => threeEditor.openEditorPanel()" @clear-cache="clearCache().catch(() => ElMessage.error('清除失败'))" />

    <!-- 左侧：资源分类与列表 -->
    <LeftPanel :class="{ 'is-open': mobilePanel === '资源' }" :assets="assets" @open-scene="openScene" @remove-scene="removeScene"
      @drag-item="draggedAsset = $event" />

    <!-- 中间：三维画布 -->
    <main ref="viewportDom" class="editor-viewport" aria-label="三维场景" @dblclick="selectSceneObject"
      @dragover="event => draggedAsset && event.preventDefault()" @drop="dropAsset">
      <ModelLoad ref="modelLoad" />
    </main>

    <!-- 操作栏：中央 -->
    <ViewportBar ref="viewportBar" :three-editor="editorRef" />

    <!-- 底部：统计 说明 -->
    <StatusBar :three-editor="editorRef" />

    <!-- 右侧：场景、设置、动画、事件与脚本 -->
    <RightPanel ref="rightPanel" :class="{ 'is-open': mobilePanel === '属性' }" :environments="assets.environments" :source-code="SOURCE_CODE"
      :three-editor="editorRef" @drop="dropAsset" />

    <el-button-group class="mobile-panels" size="large">
      <el-button v-for="name in ['资源', '属性']" :key="name" :aria-pressed="mobilePanel === name"
        :type="mobilePanel === name ? 'primary' : 'default'" @click="mobilePanel = mobilePanel === name ? '' : name">
        {{ name }}
      </el-button>
    </el-button-group>
    <AiPanel v-if="editorRef" @change="rightPanel?.syncSettings(), viewportBar?.sync()" />
    <CodePage v-if="codeTarget" />
  </div>
</template>

<script setup>
import { onMounted, onUnmounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ThreeEditor, loadESModule } from './editor-sdk'
import { useEditorStore } from './store'
import * as api from './api'
import sceneInit from './sceneInit.json'
import TopPanel from './editor/TopPanel.vue'
import LeftPanel from './editor/LeftPanel.vue'
import RightPanel from './editor/RightPanel.vue'
import ViewportBar from './editor/ViewportBar.vue'
import StatusBar from './editor/StatusBar.vue'
import ModelLoad from './editor/ModelLoad.vue'
import { createSceneItem, loadAssets } from './editor/assets'
import { compressImage, fitObjectView, getDropPosition } from './utils'
import { createWithInitParameters } from './editor/properties'
import AiPanel from './ai/AiPanel.vue'
import CodePage, { codeTarget } from './code.vue'

defineOptions({
  async beforeRouteEnter({ query: { sceneId } }) {
    if (!sceneId) return
    const scene = await api.getScene(sceneId).catch(() => null)
    if (scene?.online) localStorage.setItem('EDITOR_CONFIG', JSON.stringify(scene))
    else ElMessage.error('云端场景不存在或加载失败')
  }
})

const viewportDom = ref(null)
const mobilePanel = ref('')
const sceneName = ref('未命名')
const viewportBar = ref(null)
const rightPanel = ref(null)
const modelLoad = ref(null)
const store = useEditorStore()
const { editor: editorRef } = storeToRefs(store)
const SOURCE_CODE = store.sourceCode // [{ type, id, code }]
const assets = store.assets
let threeEditor = null
let componentRegisterListener = null

/*  统一提示框 */
const confirm = (message, title, confirmButtonText, cancelButtonText = '取消') => new Promise(resolve => {
  ElMessageBox.confirm(message, title, { confirmButtonText, cancelButtonText, type: 'warning' }).then(resolve, reason => {
    if (reason !== 'cancel' && reason !== 'close') ElMessage.error(reason?.message || '操作失败')
  })
})

/* 放下资源：效果直接启用，组件确认参数后在落点创建 */
let draggedAsset = null
const dropAsset = async event => {

  if (!draggedAsset) return
  const { item, type } = draggedAsset
  event.preventDefault()
  draggedAsset = null

  if (['effects', 'components', 'scripts'].includes(type) && !item.module) {
    // 公共组件
    if (item.url) {
      item.module = await loadESModule(item.url)
      item.module.CODE = await fetch(item.url).then(res => res.text())
    }
    // 场景组件 代码存储进json的数据
    else if (item.code) {
      item.module = await loadESModule(item.code, 'code')
      item.module.CODE = item.code
    }
  }

  // 后期效果
  if (type === 'effects') {
    const EFFECT = item.module
    const pass = await createWithInitParameters(EFFECT, () => threeEditor.register('effect', EFFECT))
    if (!pass) return
    pass.enabled = true
    rightPanel.value?.syncSettings() //同步设置
    rightPanel.value?.showEffect(EFFECT.id)
  }

  // 组件
  else if (['components', 'models', 'lights', 'geometries'].includes(type)) {
    const position = getDropPosition(threeEditor, event)
    const COMPONENT = item.module || threeEditor.INNER_SHEETS.component[item.id]  // 外部组件 / 内核组件 

    // 如果没有注册过就注册
    if (!threeEditor.getRegisterSheet('component')[COMPONENT.id]) threeEditor.register('component', item.module)

    // init 前置参数配置
    const object = await createWithInitParameters(COMPONENT, () => {

      // 设置初始参数
      if (type === 'lights') COMPONENT.initParams.type = item.key
      else if (type === 'models') COMPONENT.initParams.url = item.modelUrl
      else if (type === 'geometries') COMPONENT.initParams.geometryType = item.key

      const create = () => threeEditor.createComponent(COMPONENT.id)
      return type === 'models' ? modelLoad.value.track(item, create) : create()
    })

    if (!object || !threeEditor) return
    if (position) object.position.copy(object.parent.worldToLocal(position))
    fitObjectView(threeEditor, object)

    threeEditor.handler.toSelect(object) // 选中物体
    rightPanel.value?.showProperties(object) // 展示物体属性
    if (type === 'models') rightPanel.value?.syncAnimation()
  }

  else if (type === 'scripts') SOURCE_CODE.push({ type: 'script', id: item.module.id, code: item.module.CODE })
}

/* 场景树点击 画布双击：SDK 负责选中，这里同步属性面板 */
function selectSceneObject(event) {
  if (event.target.tagName !== 'CANVAS') return
  let object = null
  threeEditor.getSceneEvent(event, info => object = threeEditor.handler.selectChildEnabled ? info.object : info.rootObject)
  rightPanel.value?.showProperties(object) // 显示配置属性
}

/* 场景自带的源码接到左侧原列表，卡片用 scene 标出 */
function updateSourceCode(data = {}) {

  SOURCE_CODE.splice(0, SOURCE_CODE.length, ...data.SOURCE_CODE || []); // 清空并更新
  assets['components'] = assets['components'].filter(item => !item.inScene) // 重置

  // 添加场景组件到列表
  assets['components'].push(...(data.SOURCE_CODE || []).filter(i => i.type === 'component').map(({ id, code }) => ({ key: 'scene-' + id, id, inScene: true, name: id, code, online: false })))
  assets.effects = assets.effects.filter(item => !item.inScene)
  assets.effects.push(...(data.SOURCE_CODE || []).filter(i => i.type === 'effect').map(({ id, code }) => ({ key: 'scene-' + id, id, inScene: true, name: id, code, online: false })))
}

function syncRegisteredComponentAsset(component) {
  const id = component?.id
  if (!id || ['light', 'model', 'inner'].includes(id)) return
  const matches = item => item.key === id || item.id === id || item.module?.id === id
  const previous = assets.components.find(matches)
  const next = {
    ...previous,
    key: previous?.key || id,
    id,
    module: component,
    inScene: true,
    name: component.name || id,
    ...(typeof component.CODE === 'string' ? { code: component.CODE } : {}),
  }
  assets.components = [...assets.components.filter(item => !matches(item)), next]
  const source = typeof component.CODE === 'string' ? component.CODE : null
  if (!source) return
  const index = SOURCE_CODE.findIndex(item => item.type === 'component' && item.id === id)
  const entry = { type: 'component', id, code: source }
  if (index >= 0) SOURCE_CODE.splice(index, 1, entry)
  else SOURCE_CODE.push(entry)
}

/* 打开场景：确认后读取场景数据 */
const openScene = item => confirm(`切换到「${item.name}」？未保存的修改将丢失。`, '切换场景', '切换场景', '继续编辑').then(
  async () => {
    const CONFIG = await api.getScene(item.id)
    updateSourceCode(CONFIG.data) // 加载场景资源库
    threeEditor.resetEditorStorage(CONFIG.data) // 加载场景参数
    rightPanel.value?.syncSettings() // 同步配置
    viewportBar.value?.sync()
    localStorage.setItem('EDITOR_CONFIG', JSON.stringify(CONFIG))  //更新本地存储
    sceneName.value = CONFIG.name || item.name
  }).catch(() => ElMessage.error('场景加载失败'))

/* 重置场景：已保存的场景重新读取，未保存的回到初始场景 */
const resetScene = async () => {
  const EDITOR_CONFIG = JSON.parse(localStorage.getItem('EDITOR_CONFIG')) || { data: sceneInit }
  confirm('还原到未编辑时的场景？当前未保存的修改将丢失。', '重置场景', '重置').then(() => {
    updateSourceCode(EDITOR_CONFIG.data)  // 加载场景资源库
    threeEditor.resetEditorStorage(EDITOR_CONFIG.data) // 加载场景参数
    rightPanel.value?.syncSettings() // 同步配置
    viewportBar.value?.sync()
  })
}

/* 删除场景：删除当前场景后，下次保存会新建 */
const removeScene = async item => {
  await confirm(`删除场景「${item.name}」？此操作无法恢复。`, '删除场景', '删除')
  await api.deleteScene(item.id)
  if (JSON.parse(localStorage.getItem('EDITOR_CONFIG'))?.id === item.id) {
    localStorage.removeItem('EDITOR_CONFIG')
    sceneName.value = '未命名'
  }
  assets.scenes = assets.scenes.filter(scene => scene.id !== item.id)
}

/* 新建场景 */
const newScene = async() => {
  await confirm('新建场景？未保存的修改将丢失。', '新建场景', '新建场景', '继续编辑')
  rightPanel.value?.showProperties(null) // 销毁属性面板
  updateSourceCode(sceneInit) // 加载场景资源库
  threeEditor.resetEditorStorage(sceneInit) // 加载场景参数
  rightPanel.value?.syncSettings() // 同步配置
  viewportBar.value?.sync()
  localStorage.removeItem('EDITOR_CONFIG')
  sceneName.value = '未命名'
}

/* 保存场景：读取数据时 SDK 会取消选中，截图不带变换控制器 */
const saveScene = async () => {
  const storage = threeEditor.getEditorStorage() // 获取存储
  const sheets = threeEditor.getSheetsByStorage(storage) // 获取额外的表

  // 根据真实存储获取需要保存CODE 到场景JSON
  const arr = []
  Object.keys(sheets.component).forEach(i => arr.push({ id: i, type: 'component', code: sheets.component[i].CODE }))
  Object.keys(sheets.effect).forEach(i => arr.push({ id: i, type: 'effect', code: sheets.effect[i].originInfo.CODE }))
  arr.push(...SOURCE_CODE.filter(item => item.type === 'script'))
  storage.SOURCE_CODE = arr

  // 截图作为封面
  const blob = await compressImage(threeEditor.getSceneImage(['image/png', 1]))
  const { url: cover } = await api.uploadFile(blob)

  // 本地存储：线上场景或本地记录已不存在时另存为新场景
  let EDITOR_CONFIG = JSON.parse(localStorage.getItem('EDITOR_CONFIG'))
  EDITOR_CONFIG = EDITOR_CONFIG && !EDITOR_CONFIG.online && await api.updateScene(EDITOR_CONFIG.id, { data: storage, cover })
  if (!EDITOR_CONFIG) {
    const { value } = await ElMessageBox.prompt('场景名称', '保存场景', { inputValue: '场景' + (assets.scenes.length + 1) }).catch(() => ({}))
    if (!value) return
    EDITOR_CONFIG = await api.createScene({ name: value, data: storage, cover })
  }
  assets.scenes = [createSceneItem(EDITOR_CONFIG), ...assets.scenes.filter(scene => scene.id !== EDITOR_CONFIG.id)] // 刷新卡片并置顶
  localStorage.setItem('EDITOR_CONFIG', JSON.stringify(EDITOR_CONFIG))
  sceneName.value = EDITOR_CONFIG.name
  ElMessage.success('已保存场景')
}

/* 清除缓存：清掉 localStorage 与本地库后刷新 */
const clearCache = async () => {
  await confirm('清除本地存储和本地库？此操作无法恢复。', '清除缓存', '清除')
  await api.clearLocalData()
  window.__editorClearing = true // 刷新前不再把会话写回 localStorage
  location.reload()
}

/* 预览场景：写入预览数据后打开预览页 */
const previewScene = () => window.open(`${import.meta.env.BASE_URL}#/preview`, '_blank')

onMounted(async () => {
  threeEditor = new ThreeEditor(viewportDom.value)
  editorRef.value = threeEditor

  componentRegisterListener = ({ COMPONENT } = {}) => syncRegisteredComponentAsset(COMPONENT)
  threeEditor.events?.on('component-register', componentRegisterListener)

  // 请求加载组件 只需要还原 SOURCE_CODE 的组件
  threeEditor.needRegister(async (type, id, storage) => {
    const code = SOURCE_CODE.find(i => i.type == type && i.id == id)?.code
    if (!code) return
    const module = await loadESModule(code, 'code')
    module.CODE = code
    threeEditor.register(type, module, storage)
    if (type === 'effect') rightPanel.value?.syncSettings() //同步配置
  })

  await loadAssets(threeEditor, assets) // 加载左侧资源

  // 还原本地参数
  const savedScene = JSON.parse(localStorage.getItem('EDITOR_CONFIG') || 'null')
  sceneName.value = savedScene?.name || '未命名'
  let sceneParams = savedScene?.data || sceneInit
  updateSourceCode(sceneParams) // 加载场景资源库
  threeEditor.setEditorStorage(sceneParams)

  rightPanel.value?.attach(threeEditor) // 绑定树
  rightPanel.value?.syncSettings() // 同步设置
  viewportBar.value?.sync()
  window.addEventListener('resize', threeEditor.resizeSceneRender) // 适配尺寸
})

onUnmounted(() => {
  if (componentRegisterListener) threeEditor?.events?.off('component-register', componentRegisterListener)
  componentRegisterListener = null
  window.removeEventListener('resize', threeEditor?.resizeSceneRender)
  threeEditor?.destroySceneRender()
  threeEditor = null
  editorRef.value = null
})
</script>

<style lang="less" scoped>
/* 页面布局：顶部、左侧、画布、右侧 */
.editor-layout {
  position: relative;
  display: grid;
  grid-template:
    "header header header" 56px
    "assets viewport inspector" minmax(0, 1fr) / minmax(200px, 300px) minmax(0, 1fr) minmax(200px, 300px);
  min-width: 0;
  height: 100dvh;
  background: var(--input-background);
}

/* 两侧面板通用样式 */
.editor-assets,
.editor-inspector {
  min-height: 0;
  background: var(--panel-background);
}

.editor-viewport {
  grid-area: viewport;
  position: relative;
  min-width: 0;
  min-height: 0;
  overflow: hidden;

  :deep(canvas) {
    display: block;
  }
}

.editor-layout > :deep(.viewport-bar),
.editor-layout > :deep(.status-bar) {
  grid-area: viewport;
}

@media (max-width: 1100px) {
  .editor-layout {
    grid-template-columns: minmax(160px, 220px) minmax(160px, 1fr) minmax(180px, 240px);
  }
}

.mobile-panels { display: none; }

@media (max-width: 720px), (pointer: coarse) {
  .editor-layout {
    grid-template: "header" 48px "viewport" minmax(0, 1fr) / 100%;
    @supports not (height: 100dvh) { height: calc(100% - 28px); } // 旧浏览器为页脚留位
  }

  .mobile-panels {
    display: flex;
    grid-area: viewport;
    place-self: end start;
    margin: 12px 16px;
    z-index: 3;
  }
  :deep(.ai-dock-trigger) { right: 16px !important; bottom: 8px !important; }
  :deep(.ai-dock-window) { max-width: calc(100vw - 16px); }

  .editor-assets, .editor-inspector {
    grid-area: viewport;
    width: min(300px, 90vw);
    margin-bottom: 64px;
    z-index: 3;

    &:not(.is-open) { display: none; }
  }
  .editor-inspector { justify-self: end; }

  .editor-header {
    padding: 0 6px;
    overflow-x: auto;
    white-space: nowrap;
  }
  .editor-header :deep(button) { padding: 0 7px; }
  .editor-header :deep(:is(.header-brand, .header-rule, .scene-name, .el-icon)),
  .editor-layout:has(> .is-open) .viewport-bar,
  :deep(.visitor-badge),
  :deep(.bar-tool .bar-icon),
  :deep(.status-bar),
  :global(body:has(.editor-layout) .footer-links) { display: none; }
}

@media (max-width: 319px) {
  .editor-header :deep(button),
  :deep(.bar-tool) { padding: 0 4px; }
}
</style>
