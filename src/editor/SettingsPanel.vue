<template>
  <!-- 场景环境：天空与环境贴图 -->
  <section class="inspector-section">
    <h3 class="section-title"><el-icon>
        <Picture />
      </el-icon>场景环境</h3>
    <el-select v-model="environmentId" placeholder="暂无环境素材" aria-label="环境素材" class="environment-select">
      <el-option v-for="option in environmentOptions" :key="option.id" :label="option.name" :value="option.id">
        <div class="environment-option">
          <img :src="option.urls[0]" alt="" />
          <span>{{ option.name }}</span>
        </div>
      </el-option>
    </el-select>

    <div v-if="selectedEnvironment" class="cube-preview">
      <img v-for="(face, index) in CUBE_FACES" :key="face" :src="selectedEnvironment.urls[index]"
        :alt="`${selectedEnvironment.name} ${face}`" :title="face" @error="$event.target.hidden = true" />
    </div>
    <p v-else class="empty-state">素材上传后可在这里选择</p>

    <section v-for="map in environmentMaps" :key="map.title" class="environment-map">
      <span class="map-title">{{ map.title }}</span>
      <span class="map-source" :title="getSourceName(map.urls)">{{ getSourceName(map.urls) }}</span>
      <el-button class="map-button" :title="map.setLabel" :disabled="!selectedEnvironment"
        @click="map.event === 'set-sky' ? setSky(selectedEnvironment.urls) : setEnvironment(selectedEnvironment.urls)"><el-icon>
          <Check />
        </el-icon></el-button>
      <el-button class="map-button" :title="map.clearLabel" :disabled="!map.urls.length"
        @click="map.event === 'set-sky' ? setSky([]) : setEnvironment([])"><el-icon>
          <Close />
        </el-icon></el-button>
    </section>

    <label class="option-row">
      <el-checkbox :model-value="settings.environmentEnabled" @change="setView('environmentEnabled', $event)" />
      <el-icon>
        <Connection />
      </el-icon>
      <span>全局环境贴图</span>
    </label>
    <div class="option-line">
      <label v-for="option in VIEW_OPTIONS" :key="option.key" class="option-row">
        <el-checkbox :model-value="settings[option.key]" @change="setView(option.key, $event)" />
        <el-icon>
          <component :is="option.icon" />
        </el-icon>
        <span>{{ option.label }}</span>
      </label>
    </div>
    <div class="option-line">
      <label v-for="option in HANDLER_OPTIONS" :key="option.key" class="option-row">
        <el-checkbox :model-value="settings[option.key]" @change="setView(option.key, $event)" />
        <el-icon>
          <component :is="option.icon" />
        </el-icon>
        <span>{{ option.label }}</span>
      </label>
    </div>
  </section>

  <!-- 场景效果：拖动排序，点击移除 -->
  <section class="inspector-section">
    <h3 class="section-title"><el-icon>
        <MagicStick />
      </el-icon>场景效果</h3>
    <p v-if="!settings.effects.length" class="empty-state">暂无场景效果</p>
    <div v-for="(effect, index) in settings.effects" :key="effect.id" class="effect-item"
      :class="{ 'is-disabled': !effect.enabled, 'is-selected': effect.id === selectedId }" draggable="true"
      @dragstart="dragIndex = index" @dragend="dragIndex = null" @dragover.prevent @drop.prevent="moveEffect(index)"
      @click="showEffect(effect.id)">
      <el-icon class="effect-handle">
        <Rank />
      </el-icon>
      <span>{{ effect.name }}</span>
      <button type="button" class="effect-eye" :aria-label="effect.enabled ? `关闭${effect.name}` : `启用${effect.name}`"
        :title="effect.enabled ? '关闭' : '启用'" @click.stop="setEffectEnabled(effect.id)" @mousedown.stop>
        <el-icon>
          <component :is="effect.enabled ? 'View' : 'Hide'" />
        </el-icon>
      </button>
      <button type="button" class="effect-remove" :aria-label="`移除${effect.name}`" title="移除效果"
        @click.stop="removeEffect(effect.id)" @mousedown.stop>×</button>
    </div>
    <div ref="propertiesDom" class="properties-panel"></div>
    <p v-if="settings.effects.length" class="empty-state properties-empty">
      {{ selectedId ? '该效果暂无可编辑参数' : '点击效果查看可编辑参数' }}
    </p>
  </section>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, shallowReactive, watch } from 'vue'
import { createPropertiesPane } from './properties'

const { environments, threeEditor } = defineProps({ environments: Array, threeEditor: Object })

/* 面板状态：场景环境、视图辅助与场景效果 */
const settings = shallowReactive({ effects: [], skyUrls: [], environmentUrls: [], grid: true, axes: true, environmentEnabled: false, rightClickMenusEnable: false, openKeyEnable: false })

const CUBE_FACES = ['右 +X', '左 −X', '上 +Y', '下 −Y', '前 +Z', '后 −Z']
const VIEW_OPTIONS = [
  { key: 'grid', label: '显示网格', icon: 'Grid' },
  { key: 'axes', label: '显示坐标轴', icon: 'Coordinate' }
]
const HANDLER_OPTIONS = [
  { key: 'rightClickMenusEnable', label: '右键菜单', icon: 'Menu' },
  { key: 'openKeyEnable', label: '开启按键', icon: 'Key' }
]

const environmentId = ref('')
const findOption = (options, urls) => options.find(option => option.urls.length === urls.length && option.urls.every((url, index) => url === urls[index]))

/* 环境素材：保留已保存但不在目录中的六面贴图 */
const environmentOptions = computed(() => {

  const options = [...environments]
  const currents = [
    { id: 'current-sky', name: '当前天空素材', urls: settings.skyUrls },
    { id: 'current-environment', name: '当前环境素材', urls: settings.environmentUrls }
  ]

  currents.forEach(current => {
    if (current.urls.length === 6 && !findOption(options, current.urls)) options.push(current)
  })

  return options
})

const selectedEnvironment = computed(() => environmentOptions.value.find(option => option.id === environmentId.value))

/* 天空背景与环境贴图：设置与清除 */
const environmentMaps = computed(() => [
  { title: '天空背景', event: 'set-sky', urls: settings.skyUrls, setLabel: '设为天空', clearLabel: '清除天空' },
  { title: '环境贴图', event: 'set-environment', urls: settings.environmentUrls, setLabel: '设为环境贴图', clearLabel: '清除环境贴图' }
])

/* 素材变化时保留当前选择，否则选中正在使用的贴图 */
watch(environmentOptions, options => {

  if (options.some(option => option.id === environmentId.value)) return
  const urls = settings.skyUrls.length ? settings.skyUrls : settings.environmentUrls
  environmentId.value = (findOption(options, urls) || options[0])?.id || ''

}, { immediate: true })

/* 贴图来源名称 */
const getSourceName = urls => findOption(environmentOptions.value, urls)?.name || '未设置'

let dragIndex = null // 正在拖动的效果

/* 效果排序：只处理列表内部的拖放 */
function moveEffect(index) {

  if (dragIndex !== null && dragIndex !== index && settings.effects[dragIndex] && settings.effects[index]) {
    const effects = [...settings.effects]
    effects.splice(index, 0, effects.splice(dragIndex, 1)[0])
    threeEditor?.effectComposer?.setPassOrder?.(effects.map(effect => effect.id))
    settings.effects = effects
  }
  dragIndex = null
}

function syncEffects() {
  const passes = threeEditor?.effectComposer?.passes || []
  settings.effects = passes.filter(pass => pass.originInfo).map(pass => ({ id: pass.originInfo.id, name: pass.originInfo.name, enabled: pass.enabled }))
  if (selectedId.value && !settings.effects.some(effect => effect.id === selectedId.value)) showEffect('')
}

const selectedId = ref('')
const propertiesDom = ref(null)
let propertiesPane = null

/* 点击效果时按 meta.props 建面板 */
function showEffect(id) {
  selectedId.value = id || ''
  propertiesPane?.dispose()
  propertiesPane = null
  const pass = (threeEditor?.effectComposer?.passes || []).find(item => item.originInfo?.id === id)
  propertiesPane = createPropertiesPane(propertiesDom.value, pass, pass?.originInfo?.meta?.props, pass?.originInfo?.name)
}

function syncSettings() {
  if (!threeEditor?.scene || !threeEditor.handler) return
  const { scene, handler } = threeEditor
  syncEffects()
  settings.skyUrls = scene.background ? [...(scene.backgroundUrls || [])] : []
  settings.environmentUrls = scene.envBackground ? [...(scene.envBackgroundUrls || [])] : []
  settings.grid = handler.helpers.grid.showGrid
  settings.axes = handler.helpers.axes.showAxes
  settings.rightClickMenusEnable = handler.rightClickMenusEnable
  settings.openKeyEnable = handler.openKeyEnable
  settings.environmentEnabled = scene.environmentEnabled
  const urls = settings.skyUrls.length ? settings.skyUrls : settings.environmentUrls
  environmentId.value = (findOption(environmentOptions.value, urls) || environmentOptions.value[0])?.id || ''
}

function setEffectEnabled(id) {
  const pass = (threeEditor?.effectComposer?.passes || []).find(item => item.originInfo?.id === id)
  if (!pass) return
  pass.enabled = !pass.enabled
  settings.effects = settings.effects.map(effect => effect.id === id ? { ...effect, enabled: pass.enabled } : effect)
}

function removeEffect(id) {
  threeEditor.unRegister('effect', id)
  syncEffects()
}

function setSky(urls) {
  const { scene } = threeEditor
  if (urls.length) scene.setSceneBackground([...urls])
  else {
    const texture = scene.background
    scene.background = null
    scene.backgroundUrls = null
    texture?.dispose?.()
  }
  settings.skyUrls = [...urls]
}

function setEnvironment(urls) {
  const { scene } = threeEditor
  if (urls.length) scene.setEnvBackground([...urls])
  else {
    const texture = scene.envBackground
    scene.envBackground = null
    scene.envBackgroundUrls = null
    texture?.dispose?.()
  }
  settings.environmentUrls = [...urls]
}

function setView(key, value) {
  if (key === 'environmentEnabled') threeEditor.scene.environmentEnabled = value
  else threeEditor.setHandlerConfig(key, value)
  settings[key] = value
}

defineExpose({ syncSettings, showEffect })
onMounted(syncSettings)
onUnmounted(() => propertiesPane?.dispose())
</script>

<style lang="less" scoped>
/* 环境素材与六面预览 */
.environment-select {
  width: 100%;
}

.environment-option {
  display: flex;
  align-items: center;
  gap: 10px;

  img {
    width: 26px;
    height: 22px;
    border-radius: 2px;
    object-fit: cover;
  }
}

.cube-preview {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 4px;
  margin: 8px 0 10px;

  img {
    display: block;
    width: 100%;
    aspect-ratio: 1;
    border: 1px solid var(--panel-border);
    border-radius: 2px;
    background: var(--input-background);
    object-fit: cover;
  }
}

/* 天空与环境贴图操作 */
.environment-map {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 5px 0;

  &+& {
    border-top: 1px solid var(--panel-border);
  }
}

.map-title {
  flex-shrink: 0;
  font-size: 12px;
}

.map-source {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  color: var(--text-muted);
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.map-button {
  width: 24px;
  height: 24px;
  margin: 0;
  padding: 0;
  font-size: 13px;
}

/* 视图选项 */
.option-row {
  display: flex;
  align-items: center;
  gap: 9px;
  margin-top: 6px;
  padding: 4px 0;
  font-size: 12px;
  cursor: pointer;

  >span {
    flex: 1;
    min-width: 0;
  }

  .el-checkbox {
    height: auto;
    margin-right: -3px;
  }

  .el-icon {
    color: var(--text-muted);
    font-size: 14px;
  }
}

.option-line {
  display: flex;
  gap: 8px;

  .option-row {
    flex: 1;
    min-width: 0;
  }
}

/* 效果列表 */
.effect-item {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 8px;
  padding: 8px 10px;
  border: 1px solid var(--panel-border);
  border-radius: 1px;
  background: var(--input-background);
  font-size: 12px;
  cursor: grab;

  >span {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  &.is-disabled {
    opacity: 0.45;
  }

  &.is-selected {
    background: var(--accent-subtle);
    box-shadow: inset 2px 0 var(--accent-color);
    color: color-mix(in srgb, var(--accent-color) 48%, var(--text-primary));
  }
}

.properties-panel {
  :deep(.tp-dfwv) {
    position: relative;
    top: 0;
    right: 0;
    width: 100%;
  }

  &:not(:empty)+.properties-empty {
    display: none;
  }
}

.effect-handle {
  color: var(--text-muted);
}

.effect-eye,
.effect-remove {
  flex-shrink: 0;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
}

.effect-eye {
  font-size: 14px;

  &:hover {
    background: var(--accent-subtle);
    color: var(--accent-color);
  }
}

.effect-remove {
  font-size: 18px;

  &:hover {
    background: var(--danger-subtle);
    color: var(--danger-color);
  }
}
</style>
