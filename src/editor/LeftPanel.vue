<template>
  <aside class="editor-assets" aria-label="资源库">
    <nav class="asset-tabs" aria-label="资源分类">
      <button v-for="category in CATEGORIES" :key="category.key" type="button" class="asset-tab"
        :class="{ 'is-active': activeKey === category.key }" :aria-pressed="activeKey === category.key"
        @click="activeKey = category.key">
        <el-icon :size="20">
          <component :is="category.icon" />
        </el-icon>
        <span>{{ category.title }}</span>
      </button>
    </nav>
    <div class="asset-content">
      <h2 class="panel-title">
        {{ activeCategory.title }}
        <label v-if="activeCategory.accept" class="asset-upload" title="上传到本地">
          <el-icon><Upload /></el-icon>上传
          <input type="file" :accept="activeCategory.accept" multiple hidden @change="uploadItems" />
        </label>
        <span class="asset-count">{{ items.length }}</span>
      </h2>
      <p class="asset-hint">{{ activeCategory.hint || '拖入画布创建' }}</p>
      <div class="asset-grid">
        <p v-if="!items.length" class="empty-state">暂无{{ activeCategory.title }}</p>
        <button v-for="item in items" :key="item.key" type="button" class="asset-card"
          :title="getTitle(item)" :draggable="canDrag"
          @dragstart="dragItem($event, item)" @dragend="emit('drag-item', null)" @click="clickItem(item)"
          @contextmenu.prevent="removeItem(item)">
          <div class="asset-preview">
            <img v-if="item.cover" :src="item.cover" alt="" draggable="false" />
            <video v-else-if="item.type === 'video'" :src="`${item.url}#t=0.1`" muted preload="metadata"></video>
            <el-icon v-else>
              <component :is="item.icon || activeCategory.icon" />
            </el-icon>
          </div>
          <el-icon v-if="['scenes', 'components', 'effects', 'scripts'].includes(activeKey)" class="edit-mark" title="编辑源码" @click.stop="openCode({ kind: activeKey, item })">
            <EditPen />
          </el-icon>
          <el-icon v-if="'online' in item" class="scene-mark" :title="item.online ? '线上' : '本地'">
            <component :is="item.online ? 'Cloudy' : 'User'" />
          </el-icon>
          <el-icon v-if="canSubmit(item)" class="upload-mark" title="分享" @click.stop="submitItem(item)">
            <Share />
          </el-icon>
          <el-icon v-if="canDownload(item)" class="download-mark" title="下载" @click.stop="downloadItem(item)">
            <Download />
          </el-icon>
          <span class="asset-name">{{ item.name }}</span>
        </button>
      </div>
    </div>
  </aside>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import * as api from '../api'
import { openCode } from '../code.vue'
import { removeAsset, uploadAsset } from './assets'

const { assets } = defineProps({ assets: Object })

const emit = defineEmits(['open-scene', 'remove-scene', 'drag-item'])

const CATEGORIES = [
  { key: 'scenes', title: '列表', icon: 'SetUp', hint: '选择场景，开始编辑', accept: '.json' },
  { key: 'components', title: '组件', icon: 'Connection', accept: '.js' },
  { key: 'models', title: '模型', icon: 'Files', accept: '.glb,.fbx,.obj' },
  { key: 'lights', title: '灯光', icon: 'Sunny' },
  { key: 'geometries', title: '几何', icon: 'Box' },
  { key: 'effects', title: '效果', icon: 'MagicStick', accept: '.js' },
  { key: 'scripts', title: '脚本', icon: 'Edit', accept: '.js' },
  { key: 'files', title: '素材', icon: 'Picture', hint: '点击复制地址', accept: 'image/*,video/*,audio/*,.json' }
]

const storedKey = localStorage.getItem('EDITOR_ASSET_TAB')
const activeKey = ref(CATEGORIES.some(category => category.key === storedKey) ? storedKey : 'scenes')
watch(activeKey, key => localStorage.setItem('EDITOR_ASSET_TAB', key))

const activeCategory = computed(() => CATEGORIES.find(category => category.key === activeKey.value))
const items = computed(() => {
  const list = assets[activeKey.value]
  if (!['components', 'effects', 'scripts'].includes(activeKey.value)) return list
  const rank = item => item.created_at || (item.inScene ? '\uffff' : '') // 场景里加进来的没有创建时间，排最前
  return [...list].sort((a, b) => rank(b).localeCompare(rank(a)))
})
const canDrag = computed(() => !['scenes', 'files'].includes(activeKey.value)) // 场景点击切换，素材点击复制，其他资源拖入画布
const MODULE_TYPES = { scenes: 'scene', components: 'component', effects: 'effect', scripts: 'script' }
const canSubmit = item => MODULE_TYPES[activeKey.value] && item.online === false && (activeKey.value === 'scenes' || item.code || item.url)

/* 可删除：本地场景与上传的本地文件，场景自带组件除外 */
const canRemove = item => item.online === false && !item.inScene

/* 卡片提示：素材显示地址 */
function getTitle(item) {
  if (activeKey.value === 'files') return item.url
  const remove = canRemove(item) ? '，右键删除' : ''
  return canDrag.value ? `${item.name} · 拖入画布创建${remove}` : `${item.name} · 点击切换${remove}`
}

/* 点击：场景切换，素材复制地址 */
function clickItem(item) {
  if (activeKey.value === 'files') return (navigator.clipboard?.writeText(item.url) || Promise.reject()).then(() => ElMessage.success('已复制地址'), () => ElMessage.error('复制失败'))
  if (!canDrag.value) emit('open-scene', item)
}

/* 下载内容：场景导出 JSON，场景自带组件导出代码，其余为线上文件 */
const canDownload = item => activeKey.value === 'scenes' || item.code || item.url || item.modelUrl
function getFileName(item) {
  if (activeKey.value === 'scenes') return `${item.name}.json`
  if (item.code) return `${item.id}.js`
  const url = item.url || item.modelUrl
  return item.online ? url.split('/').pop() : item.name + (url.match(/\.\w+$/)?.[0] || '') // 本地文件地址末段是生成的 id
}

async function getDownloadBlob(item) {
  if (activeKey.value === 'scenes') return new Blob([JSON.stringify((await api.getScene(item.id)).data, null, 2)], { type: 'application/json' })
  if (item.code) return new Blob([item.code], { type: 'text/javascript' })
  const response = await fetch(item.url || item.modelUrl)
  if (!response.ok) throw new Error('下载失败')
  return response.blob() // 跨域地址需先取成 blob，download 属性才生效
}

async function downloadItem(item) {
  const fileName = getFileName(item)
  const confirmed = await ElMessageBox.confirm(`下载「${item.name}」（${fileName}）？`, '下载资源', { confirmButtonText: '下载', cancelButtonText: '取消' }).catch(() => false)
  if (!confirmed) return
  ElMessage(`正在下载「${item.name}」`)
  const blob = await getDownloadBlob(item).catch(() => null)
  if (!blob) return ElMessage.error('下载失败')
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = fileName
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href))
}

/* 上传：可多选，逐个存入本地 */
async function uploadItems(event) {
  const files = [...event.target.files]
  event.target.value = ''
  for (const file of files) await uploadAsset(assets, activeKey.value, file).then(() => ElMessage.success(`已上传「${file.name}」`), () => ElMessage.error(`上传失败「${file.name}」`))
}

/* 个人场景、组件、效果、脚本：确认后分享 */
async function submitItem(item) {
  const confirmed = await ElMessageBox.confirm(`分享「${item.name}」？`, '分享', { confirmButtonText: '分享', cancelButtonText: '取消' }).catch(() => false)
  if (!confirmed) return
  const scene = activeKey.value === 'scenes'
  const blob = scene ? getDownloadBlob(item) : item.code ? Promise.resolve(new Blob([item.code])) : fetch(item.url).then(response => response.ok ? response.blob() : Promise.reject())
  blob.then(data => api.uploadModule(new File([data], item.name.slice(0, 80) + (scene ? '.json' : '.js'), { type: scene ? 'application/json' : 'text/javascript' }), MODULE_TYPES[activeKey.value])).then(() => ElMessage.success(`已分享「${item.name}」`), error => ElMessage.error(error.message || '分享失败'))
}

/* 右键删除：场景交给页面处理，本地文件确认后删除 */
function removeItem(item) {
  if (!canRemove(item)) return
  if (activeKey.value === 'scenes') return emit('remove-scene', item)
  ElMessageBox.confirm(`删除本地文件「${item.name}」？使用它的场景将无法加载该文件。`, '删除文件', { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' })
    .then(() => removeAsset(assets, activeKey.value, item), () => { })
}

/* 拖动资源：页面记录拖动项，放下时创建 */
function dragItem(event, item) {
  if (!canDrag.value) return event.preventDefault()
  event.dataTransfer.effectAllowed = 'copy'
  event.dataTransfer.setData('application/x-editor-component', String(item.key))
  emit('drag-item', { item, type: activeKey.value })
}
</script>

<style lang="less" scoped>
/* 左侧资源：分类导航 */
.editor-assets {
  grid-area: assets;
  display: flex;
  min-width: 0;
  border-right: 1px solid var(--panel-border);
}

.asset-tabs {
  flex: 0 0 66px;
  padding: 4px 3px 0;
  overflow-y: auto;
  scrollbar-width: none;
  border-right: 1px solid var(--panel-border);
  background: transparent;
}

.asset-tab {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  width: 100%;
  min-height: 64px;
  padding: 8px 2px;
  border: 0;
  border-radius: 1px;
  background: transparent;
  color: var(--text-muted);
  font-size: 11px;
  letter-spacing: 0.5px;
  cursor: pointer;
  transition: background 150ms, color 150ms;

  &:hover {
    background: var(--surface-hover);
    color: var(--text-primary);
  }

  &.is-active {
    box-shadow: inset 2px 0 var(--accent-color);
    background: var(--accent-subtle);
    color: color-mix(in srgb, var(--accent-color) 48%, var(--text-primary));
  }
}

/* 左侧资源：资源列表 */
.asset-content {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}

.asset-count {
  margin-left: auto;
  color: var(--text-muted);
  font: 11px Consolas, monospace;
}

.asset-upload {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  margin-left: auto;
  padding: 0 9px;
  border: 1px solid transparent;
  border-radius: 12px;
  background: var(--accent-subtle);
  color: color-mix(in srgb, var(--accent-color) 60%, var(--text-primary));
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: border-color 150ms, color 150ms;

  &:hover {
    border-color: var(--accent-color);
    color: var(--accent-color);
  }

  + .asset-count {
    margin-left: 10px;
  }
}

.asset-hint {
  margin: 0;
  padding: 12px 14px 0;
  color: var(--text-muted);
  font-size: 11px;
}

.asset-grid {
  display: grid;
  flex: 1;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  grid-auto-rows: 104px;
  align-content: start;
  gap: 10px;
  min-height: 0;
  padding: 12px;
  overflow: auto;

  .empty-state {
    grid-column: 1 / -1;
  }
}

.asset-card {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  min-width: 0;
  padding: 0;
  overflow: hidden;
  border: 1px solid var(--panel-border);
  border-radius: 8px;
  background: var(--surface-background);
  color: inherit;
  font-size: 12px;
  line-height: 1.4;
  cursor: pointer;
  transition: border-color 150ms, background 150ms;

  &[draggable="true"] {
    cursor: grab;

    &:active {
      cursor: grabbing;
    }
  }

  &:hover {
    border-color: var(--accent-border);
    background: var(--surface-hover);

    .asset-preview img,
    .asset-preview video {
      transform: scale(1.05);
    }

    .download-mark,
    .upload-mark,
    .edit-mark {
      opacity: 1;
    }
  }
}

.asset-preview {
  display: grid;
  place-items: center;
  height: 72px;
  flex-shrink: 0;
  overflow: hidden;
  background: var(--input-background);
  color: var(--text-muted);

  /* 封面通栏铺满，与无图卡片同样干净 */
  img,
  video {
    width: 100%;
    height: 100%;
    object-fit: cover;
    transition: transform 200ms ease;
  }

  /* 无封面时的图标占位：柔和徽标，不再裸放一个 icon */
  .el-icon {
    width: 38px;
    height: 38px;
    border: 1px solid var(--panel-border);
    border-radius: 9px;
    background: var(--surface-hover);
    font-size: 18px;
  }
}

.scene-mark,
.download-mark,
.upload-mark {
  position: absolute;
  top: 6px;
  right: 6px;
  color: var(--accent-color);
  font-size: 16px;
  filter: drop-shadow(0 1px 2px rgb(0 0 0 / 60%));

  :deep(path) {
    stroke: currentColor;
    stroke-width: 36;
  }
}

/* 下载在名称栏右侧，分享在左侧，悬停卡片时出现 */
.download-mark,
.upload-mark {
  top: auto;
  bottom: 8px;
  color: var(--text-secondary);
  opacity: 0;
  transition: opacity 150ms, color 150ms;

  &:hover {
    color: var(--accent-color);
  }
}

.asset-name {
  padding: 7px 6px;
  overflow: hidden;
  border-top: 1px solid var(--panel-border);
  color: var(--text-secondary);
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  text-align: center;
  transition: color 150ms;
}

.upload-mark {
  right: auto;
  left: 6px;
}

.edit-mark {
  position: absolute;
  top: 6px;
  left: 6px;
  z-index: 1;
  color: var(--text-secondary);
  font-size: 15px;
  opacity: 0;
  filter: drop-shadow(0 1px 2px rgb(0 0 0 / 60%));
  transition: opacity 150ms, color 150ms;

  &:hover {
    color: var(--accent-color);
  }
}

.download-mark ~ .asset-name,
.upload-mark ~ .asset-name {
  padding-inline: 24px;
}
</style>
