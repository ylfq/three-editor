<template>
  <section class="inspector-section" @dragover.prevent @drop="$emit('drop', $event)">
    <h3 class="section-title"><el-icon>
        <Edit />
      </el-icon>脚本</h3>
    <p v-if="!scripts.length" class="empty-state">从左侧拖入脚本</p>
    <div v-for="(item, index) in scripts" :key="item.id" class="script-item" draggable="true"
      @dragstart="dragIndex = index" @dragend="dragIndex = null" @dragover.prevent @drop.prevent="moveScript(index)">
      <span>{{ scriptName(item.id, item.code) }}</span>
      <button type="button" title="编辑源码" @click.stop="openCode({ kind: 'scripts', item, sceneScript: true })">
        <el-icon :size="13"><EditPen /></el-icon>
      </button>
      <button type="button" @click.stop="run(item.code)">执行</button>
      <button type="button" class="script-remove" title="删除" @click.stop="sourceCode.splice(sourceCode.indexOf(item), 1)">×</button>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { loadESModule } from '../editor-sdk'
import { openCode } from '../code.vue'

const { sourceCode, threeEditor } = defineProps({ sourceCode: Array, threeEditor: Object })
defineEmits(['drop'])

let dragIndex = null

const scripts = computed(() => sourceCode.filter(item => item.type === 'script'))
const scriptName = (id, code) => code.match(/name:\s*['"]([^'"]+)/)?.[1] || id
const run = code => loadESModule(code, 'code').then(module => module.execute?.(threeEditor))

const moveScript = index => {
  if (dragIndex === null || dragIndex === index) return
  const slots = []
  sourceCode.forEach((item, at) => item.type === 'script' && slots.push(at))
  const order = slots.map(at => sourceCode[at])
  order.splice(index, 0, ...order.splice(dragIndex, 1))
  slots.forEach((at, i) => sourceCode[at] = order[i])
  dragIndex = index
}
</script>

<style lang="less" scoped>
.script-item {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
  padding: 8px 10px;
  border: 1px solid var(--panel-border);
  border-radius: 6px;
  background: var(--input-background);
  font-size: 12px;
  cursor: grab;

  >span {
    flex: 1;
    min-width: 0;
  }

  button {
    flex-shrink: 0;
    padding: 2px 8px;
    border: 1px solid var(--panel-border);
    border-radius: 4px;
    background: transparent;
    color: var(--text-secondary);
    cursor: pointer;
  }
}

.script-remove:hover {
  background: var(--danger-subtle);
  color: var(--danger-color);
}
</style>
