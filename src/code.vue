<template>
  <section class="code-dialog" role="dialog" :aria-label="title" :class="{ 'is-dragging': dragging, 'is-resizing': resizing }"
    :style="{ left: place.x + 'px', top: place.y + 'px', width: size.width + 'px', height: size.height + 'px' }">
    <button v-for="edge in RESIZE_EDGES" :key="edge" type="button" class="code-resize" :class="'is-' + edge" aria-label="调整窗口大小"
      @pointerdown="startResize($event, edge)" @pointermove="moveResize" @pointerup="stopResize" @pointercancel="stopResize"></button>
    <header class="code-bar" @pointerdown="startDrag" @pointermove="moveDrag" @pointerup="stopDrag" @pointercancel="stopDrag">
      <div class="code-title">
        <strong>{{ title }}</strong>
        <span>{{ kindName }}</span>
        <em v-if="readonly">只读</em>
      </div>
      <button v-if="canRun" type="button" class="run-button" :disabled="loading" @click="run">执行</button>
      <button type="button" class="save-button" :disabled="readonly || loading || text === saved" @click="save">保存</button>
      <button type="button" class="close-button" title="关闭" @click="close">×</button>
    </header>
    <div class="code-frame">
      <pre ref="gutterEl" class="code-gutter">{{ gutter }}</pre>
      <div class="code-editor">
        <pre ref="highlightEl" class="code-highlight" v-html="highlighted"></pre>
        <textarea v-model="text" spellcheck="false" wrap="off" :readonly="readonly || loading"
          @scroll="syncScroll" @keydown="onKeydown"></textarea>
      </div>
    </div>
  </section>
</template>

<script>
import { shallowRef } from 'vue'

export const codeTarget = shallowRef(null)

export const openCode = target => codeTarget.value = target

export const closeCode = () => codeTarget.value = null
</script>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useEditorStore } from './store'
import { loadESModule } from './editor-sdk'
import * as api from './api'

const KIND_NAMES = { scenes: '场景', components: '组件', effects: '效果', scripts: '脚本' }
const SOURCE_TYPES = { components: 'component', effects: 'effect', scripts: 'script' }
const RESIZE_EDGES = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']
const KEYWORDS = new Set('const let var function return if else for while do switch case break continue new class extends import export from default async await try catch finally throw typeof instanceof in of this void delete yield static true false null undefined'.split(' '))

const store = useEditorStore()
const gutterEl = ref(null)
const highlightEl = ref(null)
const text = ref('')
const saved = ref('')
const loading = ref(true)
const readonly = ref(false)
const dragging = ref(false)
const resizing = ref(false)
const place = ref({ x: 80, y: 72 })
const size = ref({ width: 800, height: 720 })
let dragState
let resizeState

const title = computed(() => {
  const item = codeTarget.value?.item
  return item?.name || item?.code?.match(/name:\s*['"]([^'"]+)/)?.[1] || item?.id || ''
})
const kindName = computed(() => KIND_NAMES[codeTarget.value?.kind] || '')
const canRun = computed(() => !!codeTarget.value?.sceneScript)
const gutter = computed(() => text.value.split('\n').map((_, index) => index + 1).join('\n'))
const highlighted = ref('')
let highlightFrame = 0

function escapeHtml(value) {
  return value.replace(/[&<>]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[char]))
}

function highlightCode(code) {
  if (code.length > 100000) return escapeHtml(code)
  const parts = []
  let plain = ''
  const flush = () => {
    if (!plain) return
    parts.push(escapeHtml(plain))
    plain = ''
  }
  const token = (cls, text) => {
    flush()
    parts.push(`<span class="${cls}">${escapeHtml(text)}</span>`)
  }
  let i = 0
  while (i < code.length) {
    const char = code[i]
    if (char === '/' && code[i + 1] === '/') {
      const end = code.indexOf('\n', i)
      const stop = end < 0 ? code.length : end
      token('tok-comment', code.slice(i, stop))
      i = stop
      continue
    }
    if (char === '/' && code[i + 1] === '*') {
      const end = code.indexOf('*/', i + 2)
      const stop = end < 0 ? code.length : end + 2
      token('tok-comment', code.slice(i, stop))
      i = stop
      continue
    }
    if (char === '"' || char === "'" || char === '`') {
      let end = i + 1
      while (end < code.length) {
        if (code[end] === '\\') { end += 2; continue }
        if (code[end] === char) { end++; break }
        end++
      }
      let look = end
      while (code[look] === ' ' || code[look] === '\t') look++
      token(char !== '`' && code[look] === ':' ? 'tok-key' : 'tok-string', code.slice(i, end))
      i = end
      continue
    }
    if ((char >= '0' && char <= '9') || (char === '.' && code[i + 1] >= '0' && code[i + 1] <= '9')) {
      let end = i + 1
      while (end < code.length && (/[\w$]/.test(code[end]) || code[end] === '.')) end++
      token('tok-number', code.slice(i, end))
      i = end
      continue
    }
    if (/[A-Za-z_$]/.test(char)) {
      let end = i + 1
      while (end < code.length && /[\w$]/.test(code[end])) end++
      const word = code.slice(i, end)
      let look = end
      while (code[look] === ' ' || code[look] === '\t') look++
      const kind = KEYWORDS.has(word) ? 'tok-keyword' : code[look] === '(' ? 'tok-fn' : ''
      if (kind) token(kind, word)
      else plain += word
      i = end
      continue
    }
    plain += char
    i++
  }
  flush()
  return parts.join('')
}

watch(text, value => {
  cancelAnimationFrame(highlightFrame)
  highlightFrame = requestAnimationFrame(() => { highlighted.value = highlightCode(value) })
})

async function load() {
  const target = codeTarget.value
  if (!target) return
  const { kind, item, sceneScript } = target
  loading.value = true
  try {
    let next = ''
    let nextReadonly = false
    if (sceneScript || item.code != null) next = item.code || ''
    else if (kind === 'scenes') {
      const scene = await api.getScene(item.id)
      if (codeTarget.value !== target) return
      next = JSON.stringify(scene.data, null, 2)
      nextReadonly = !!scene.online
    } else if (item.url) {
      const response = await fetch(item.url, { cache: 'no-store' })
      if (codeTarget.value !== target) return
      if (!response.ok) throw new Error('读取失败')
      next = await response.text()
      if (codeTarget.value !== target) return
      nextReadonly = !String(item.url).includes('local-files/')
    } else throw new Error('没有源代码')
    text.value = next
    readonly.value = nextReadonly
    saved.value = next
  } catch (error) {
    if (codeTarget.value !== target) return
    readonly.value = true
    ElMessage.error(error.message || '读取失败')
  }
  if (codeTarget.value === target) loading.value = false
}

watch(codeTarget, () => load())

function writeMemory(item, kind) {
  const type = SOURCE_TYPES[kind]
  item.code = text.value
  store.sourceCode.filter(row => row.type === type && row.id === item.id).forEach(row => row.code = text.value)
  store.assets[kind]?.filter(row => row.inScene && row.id === item.id).forEach(row => row.code = text.value)
}

async function save() {
  if (!codeTarget.value) return
  const { kind, item, sceneScript } = codeTarget.value
  try {
    if (sceneScript || item.inScene) writeMemory(item, kind)
    else if (kind === 'scenes') {
      const data = JSON.parse(text.value)
      if (data?.constructor !== Object) throw new Error('不是场景数据')
      const scene = await api.updateScene(item.id, { data })
      if (!scene) throw new Error('线上场景不能保存')
    } else {
      const file = await api.updateFile(item.key, text.value)
      if (!file) throw new Error('保存失败')
    }
    saved.value = text.value
    const current = JSON.parse(localStorage.getItem('EDITOR_CONFIG') || 'null')
    ElMessage.success(kind === 'scenes' && current?.id === item.id ? '已保存，重置后生效' : '已保存')
  } catch (error) {
    ElMessage.error(error instanceof SyntaxError ? '不是合法的 JSON' : (error.message || '保存失败'))
  }
}

let closing = false

async function close() {
  if (closing) return
  if (text.value !== saved.value) {
    closing = true
    const confirmed = await ElMessageBox.confirm('放弃未保存的修改？', '返回', { confirmButtonText: '放弃', cancelButtonText: '继续编辑' }).catch(() => false)
    closing = false
    if (!confirmed) return
  }
  closeCode()
}

function clampPlace(x, y) {
  return {
    x: Math.min(Math.max(8, x), Math.max(8, window.innerWidth - size.value.width - 8)),
    y: Math.min(Math.max(8, y), Math.max(8, window.innerHeight - size.value.height - 8))
  }
}

function startDrag(event) {
  if (event.button !== 0 || dragState || event.target.closest('button')) return
  dragState = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, placeX: place.value.x, placeY: place.value.y }
  dragging.value = true
  event.currentTarget.setPointerCapture(event.pointerId)
}

function moveDrag(event) {
  if (!dragState || event.pointerId !== dragState.pointerId) return
  place.value = clampPlace(dragState.placeX + event.clientX - dragState.x, dragState.placeY + event.clientY - dragState.y)
}

function stopDrag(event) {
  if (!dragState || event.pointerId !== dragState.pointerId) return
  dragState = undefined
  dragging.value = false
}

function startResize(event, edge) {
  if (event.button !== 0 || resizeState) return
  event.preventDefault()
  resizeState = { pointerId: event.pointerId, edge, x: event.clientX, y: event.clientY, width: size.value.width, height: size.value.height, placeX: place.value.x, placeY: place.value.y }
  resizing.value = true
  event.currentTarget.setPointerCapture(event.pointerId)
}

function moveResize(event) {
  if (!resizeState || event.pointerId !== resizeState.pointerId) return
  const dx = event.clientX - resizeState.x
  const dy = event.clientY - resizeState.y
  const edge = resizeState.edge
  let width = resizeState.width
  let height = resizeState.height
  if (edge.includes('e')) width += dx
  if (edge.includes('w')) width -= dx
  if (edge.includes('s')) height += dy
  if (edge.includes('n')) height -= dy
  width = Math.min(Math.max(420, width), Math.max(420, window.innerWidth - 16))
  height = Math.min(Math.max(280, height), Math.max(280, window.innerHeight - 16))
  size.value = { width, height }
  place.value = {
    x: edge.includes('w') ? resizeState.placeX + resizeState.width - width : resizeState.placeX,
    y: edge.includes('n') ? resizeState.placeY + resizeState.height - height : resizeState.placeY
  }
}

function stopResize(event) {
  if (!resizeState || event.pointerId !== resizeState.pointerId) return
  resizeState = undefined
  resizing.value = false
}

async function run() {
  if (!store.editor) return ElMessage.error('编辑器还没准备好')
  try {
    const module = await loadESModule(text.value, 'code')
    await module.execute?.(store.editor)
  } catch (error) {
    ElMessage.error(error.message || '执行失败')
  }
}

function syncScroll(event) {
  if (gutterEl.value) gutterEl.value.scrollTop = event.target.scrollTop
  if (!highlightEl.value) return
  highlightEl.value.scrollTop = event.target.scrollTop
  highlightEl.value.scrollLeft = event.target.scrollLeft
}

function onKeydown(event) {
  if ((event.ctrlKey || event.metaKey) && event.key === 's') {
    event.preventDefault()
    if (!readonly.value && !loading.value && text.value !== saved.value) save()
    return
  }
  if (event.key !== 'Tab' || readonly.value) return
  event.preventDefault()
  const el = event.target
  const start = el.selectionStart
  text.value = text.value.slice(0, start) + '  ' + text.value.slice(el.selectionEnd)
  requestAnimationFrame(() => el.setSelectionRange(start + 2, start + 2))
}

function onWindowKey(event) {
  if (event.key === 'Escape') close()
}

onMounted(() => {
  size.value = {
    width: Math.min(800, window.innerWidth - 32),
    height: Math.min(720, window.innerHeight - 32)
  }
  place.value = clampPlace((window.innerWidth - size.value.width) / 2, (window.innerHeight - size.value.height) / 2)
  load()
  window.addEventListener('keydown', onWindowKey)
})
onUnmounted(() => {
  cancelAnimationFrame(highlightFrame)
  window.removeEventListener('keydown', onWindowKey)
})
</script>

<style lang="less" scoped>
.code-dialog {
  position: fixed;
  z-index: 4100;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid #2b2b2b;
  border-radius: 4px;
  background: #1c1c1c;
  box-shadow: 0 18px 48px rgb(0 0 0 / 48%);
  color: var(--text-primary);
  user-select: text;
}

.code-dialog.is-dragging,
.code-dialog.is-resizing {
  user-select: none;
}

.code-resize {
  position: absolute;
  z-index: 5;
  padding: 0;
  border: 0;
  background: transparent;

  &:focus,
  &:focus-visible {
    outline: none;
  }

  &.is-n,
  &.is-s {
    right: 8px;
    left: 8px;
    height: 6px;
    cursor: ns-resize;
  }

  &.is-n { top: 0; }
  &.is-s { bottom: 0; }

  &.is-e,
  &.is-w {
    top: 8px;
    bottom: 8px;
    width: 6px;
    cursor: ew-resize;
  }

  &.is-e { right: 0; }
  &.is-w { left: 0; }

  &.is-nw,
  &.is-ne,
  &.is-sw,
  &.is-se {
    width: 12px;
    height: 12px;
  }

  &.is-nw { top: 0; left: 0; cursor: nwse-resize; }
  &.is-se { right: 0; bottom: 0; cursor: nwse-resize; }
  &.is-ne { top: 0; right: 0; cursor: nesw-resize; }
  &.is-sw { bottom: 0; left: 0; cursor: nesw-resize; }
}

.code-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 46px;
  padding: 0 8px 0 16px;
  border-bottom: 1px solid var(--panel-border);
  cursor: grab;
  user-select: none;
  touch-action: none;
}

.code-dialog.is-dragging .code-bar {
  cursor: grabbing;
}

.code-title {
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;

  strong {
    overflow: hidden;
    font-size: 15px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  span,
  em {
    flex-shrink: 0;
    color: var(--text-muted);
    font-size: 12px;
    font-style: normal;
  }

  em {
    color: var(--accent-color);
  }
}

.save-button,
.run-button,
.close-button {
  height: 30px;
  border: 0;
  border-radius: 6px;
  font: inherit;
  cursor: pointer;
}

.run-button,
.save-button {
  padding: 0 14px;
  font-size: 13px;
}

.run-button {
  margin-left: auto;
  border: 1px solid var(--panel-border);
  background: transparent;
  color: var(--text-primary);

  &:disabled {
    opacity: 0.45;
    cursor: default;
  }

  &:not(:disabled):hover {
    border-color: var(--accent-color);
    color: var(--accent-color);
  }
}

.save-button {
  margin-left: auto;
  background: var(--accent-color);
  color: #f4f8ff;

  &:disabled {
    opacity: 0.45;
    cursor: default;
  }

  &:not(:disabled):hover {
    background: color-mix(in srgb, var(--accent-color) 86%, #fff);
  }
}

.run-button + .save-button {
  margin-left: 0;
}

.close-button {
  width: 30px;
  background: transparent;
  color: var(--text-secondary);
  font-size: 18px;
  line-height: 1;

  &:hover {
    background: rgb(255 255 255 / 6%);
    color: var(--text-primary);
  }
}

.code-frame {
  display: grid;
  grid-template-columns: 52px minmax(0, 1fr);
  flex: 1;
  min-height: 0;
  margin: 6px;
  overflow: hidden;
  border: 1px solid var(--panel-border);
  border-radius: 4px;
  background: #0e0e0e;
}

.code-editor {
  position: relative;
  height: 100%;
  min-width: 0;
  min-height: 0;
}

.code-gutter,
.code-highlight,
textarea {
  margin: 0;
  padding: 16px 0;
  overflow: auto;
  font-family: Consolas, "Cascadia Code", monospace;
  font-size: 13px;
  line-height: 1.65;
  tab-size: 2;
}

.code-highlight {
  position: absolute;
  top: 0;
  right: 10px;
  bottom: 0;
  left: 0;
  overflow: hidden;
  padding: 16px 8px 16px 18px;
  color: #d4d4d4;
  white-space: pre;
  pointer-events: none;

  :deep(.tok-keyword) { color: #569cd6; }
  :deep(.tok-string) { color: #ce9178; }
  :deep(.tok-key) { color: #9cdcfe; }
  :deep(.tok-number) { color: #b5cea8; }
  :deep(.tok-fn) { color: #dcdcaa; }
  :deep(.tok-comment) { color: #6a9955; }
}

.code-gutter {
  padding-right: 10px;
  overflow: hidden;
  background: #141414;
  color: #66707c;
  text-align: right;
  user-select: none;
}

textarea {
  position: relative;
  z-index: 1;
  width: 100%;
  height: 100%;
  padding: 16px 8px 16px 18px;
  overflow-x: auto;
  overflow-y: scroll;
  border: 0;
  resize: none;
  outline: none;
  background: transparent;
  color: transparent;
  white-space: pre;
  caret-color: #aeafad;
  -webkit-text-fill-color: transparent;
  scrollbar-width: thin;
  scrollbar-color: #4a5562 transparent;

  &::-webkit-scrollbar {
    width: 10px;
    height: 10px;
  }

  &::-webkit-scrollbar-thumb {
    border-radius: 5px;
    background: #4a5562;
  }

  &::-webkit-scrollbar-track {
    background: transparent;
  }

  &::selection {
    background: color-mix(in srgb, var(--accent-color) 35%, transparent);
  }
}
</style>
