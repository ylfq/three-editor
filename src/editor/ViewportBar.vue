<template>
  <div class="viewport-bar">
    <label class="bar-child">
      <el-checkbox :model-value="childEnabled" size="small" @change="setChild" />
      <span>子级</span>
    </label>
    <div class="bar-modes">
      <button v-for="item in TOOLS" :key="item.key" type="button" class="bar-tool"
        :class="{ 'is-active': tool === item.key }" @click="setTool(item.key)">
        <span class="bar-icon" v-html="item.icon" />
        <span>{{ item.label }}</span>
      </button>
    </div>
    <i class="bar-split" />
    <button v-for="item in HISTORY" :key="item.key" type="button" class="bar-history" :title="item.label"
      :aria-label="item.label" @click="restore(item.key)">
      <span class="bar-icon" v-html="item.icon" />
    </button>
  </div>
</template>

<script setup>
import { ref } from 'vue'

const TOOLS = [
  { key: 'select', label: '选择', icon: '<svg viewBox="0 0 16 16"><path fill="currentColor" d="M2.7 1.3 3.4 12.8 6.5 9.8 9.2 14.6 11 13.7 8.3 8.9 13 8.4Z"/></svg>' },
  { key: 'translate', label: '平移', icon: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 13 13 3"/><path d="M7.2 3H13v5.8"/></svg>' },
  { key: 'rotate', label: '旋转', icon: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="5.2" y="6.4" width="6.2" height="6.2" rx="0.6"/><path d="M8.4 2.4a4.8 4.8 0 0 1 4.4 3.2"/><path d="m11.2 1.7 1.7 2.4-2.6.5"/></svg>' },
  { key: 'scale', label: '缩放', icon: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="7" cy="7" r="4"/><path d="m10.2 10.2 3.1 3.1"/></svg>' }
]
const HISTORY = [
  { key: 'z', label: '撤销', icon: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6.2 5.6h5a2.6 2.6 0 0 1 0 5.2H7.4"/><path d="M7.6 3.2 5 5.6l2.6 2.4"/></svg>' },
  { key: 'y', label: '反撤销', icon: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9.8 5.6h-5a2.6 2.6 0 0 0 0 5.2h3.8"/><path d="M8.4 3.2 11 5.6 8.4 8"/></svg>' }
]

const props = defineProps({ threeEditor: Object })

const childEnabled = ref(false)
const tool = ref('translate')

function sync() {
  const editor = props.threeEditor
  if (!editor) return
  childEnabled.value = !!editor.handler.selectChildEnabled
  const mode = editor.handler.mode
  tool.value = mode === 'transform' ? editor.transformControls.mode : mode === 'select' ? 'select' : ''
}

function restore(type) {
  props.threeEditor?.restoreHistory(type)
}

function setChild(value) {
  childEnabled.value = value
  props.threeEditor?.setHandlerConfig('selectChildEnabled', value)
}

function setTool(key) {
  const editor = props.threeEditor
  if (!editor) return
  const current = editor.handler.getSelect()
  tool.value = key
  if (key === 'select') editor.handler.mode = 'select'
  else {
    editor.handler.mode = 'transform'
    editor.transformControls.mode = key
  }
  if (current) editor.handler.toSelect(current)
}

defineExpose({ sync })
</script>

<style lang="less" scoped>
.viewport-bar {
  position: absolute;
  top: 14px;
  left: 50%;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: 2px;
  height: 40px;
  padding: 3px 4px;
  white-space: nowrap;
  border: 1px solid var(--panel-border);
  border-radius: 6px;
  background: var(--panel-background);
  box-shadow: 0 8px 24px rgb(0 0 0 / 36%);
  transform: translateX(-50%);
  user-select: none;
}

.bar-child {
  display: flex;
  align-items: center;
  flex: none;
  gap: 4px;
  height: 28px;
  margin: 0;
  padding: 0 2px 0 4px;
  color: var(--text-secondary);
  font-size: 12px;
  cursor: pointer;

  :deep(.el-checkbox) {
    height: 14px;
  }
}

.bar-modes {
  display: flex;
  align-items: stretch;
  overflow: hidden;
  border: 1px solid var(--panel-border);
  border-radius: 3px;
  background: var(--surface-background);
}

.bar-split {
  width: 1px;
  height: 18px;
  background: rgb(255 255 255 / 12%);
}

.bar-icon {
  display: flex;
  width: 14px;
  height: 14px;

  :deep(svg) {
    width: 14px;
    height: 14px;
    display: block;
  }
}

.bar-tool,
.bar-history {
  display: flex;
  flex: none;
  align-items: center;
  color: #d0d0d0;
  cursor: pointer;
}

.bar-tool {
  gap: 4px;
  height: 28px;
  padding: 0 8px;
  border: 0;
  border-radius: 0;
  background: transparent;
  font-size: 12px;

  & + & {
    box-shadow: inset 1px 0 var(--panel-border);
  }

  &:hover:not(.is-active) {
    background: rgb(255 255 255 / 6%);
    color: #fff;
  }

  &.is-active,
  &.is-active:hover {
    background: var(--accent-color);
    color: #fff;
    box-shadow: none;
  }

  &.is-active + & {
    box-shadow: inset 1px 0 var(--accent-color);
  }
}

.bar-history {
  justify-content: center;
  width: 40px;
  height: 30px;
  padding: 0;
  border: 1px solid var(--panel-border);
  border-radius: 3px;
  background: var(--surface-background);

  &:hover {
    background: rgb(255 255 255 / 10%);
    color: #fff;
  }
}
</style>
