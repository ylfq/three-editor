<template>
  <footer class="status-bar">
    <div class="status-stats">
      <span v-for="item in STATS" :key="item.key">
        <i>{{ item.label }}</i>
        <b>{{ format(stats[item.key]) }}</b>
      </span>
    </div>
    <p class="status-copy">©2026 北京优悦幻光科技有限公司 All Rights Reserved</p>
    <div class="status-keys">
      <span v-for="item in KEYS" :key="item.label"><b>{{ item.key }}</b>{{ item.label }}</span>
    </div>
  </footer>
</template>

<script setup>
import { onUnmounted, reactive, watch } from 'vue'

const STATS = [
  { key: 'objects', label: '物体' },
  { key: 'vertices', label: '顶点' },
  { key: 'triangles', label: '三角面' }
]
const KEYS = [
  { key: 'G / R / T', label: '控制' },
  { key: 'Tab', label: '切换' },
  { key: 'Ctrl Z / Y', label: '撤销' },
  { key: 'Del', label: '删除' }
]

const props = defineProps({ threeEditor: Object })
const stats = reactive({ objects: 0, vertices: 0, triangles: 0 })
const format = value => Math.round(value).toLocaleString('zh-CN')

/* 统计场景里的网格、顶点和三角面，跳过相机与辅助物 */
function measure(editor) {
  const next = { objects: 0, vertices: 0, triangles: 0 }
  const walk = object => {
    if (object === editor.camera || object.isTransformControls || object.type?.endsWith('Helper')) return
    const position = object.geometry?.attributes?.position
    if (position && (object.isMesh || object.isLine || object.isPoints)) {
      const copies = object.isInstancedMesh ? object.count : 1
      next.objects += 1
      next.vertices += position.count * copies
      if (object.isMesh) {
        const faces = object.geometry.index ? object.geometry.index.count / 3 : position.count / 3
        next.triangles += faces * copies
      }
    }
    object.children.forEach(walk)
  }
  editor.scene.children.forEach(walk)
  return next
}

let detach = null

function attach(editor) {
  const observed = new Set()
  let queued = false
  let disposed = false

  const refresh = () => {
    unobserve()
    observe(editor.scene)
    Object.assign(stats, measure(editor))
  }

  const queue = () => {
    if (queued || disposed) return
    queued = true
    queueMicrotask(() => {
      queued = false
      if (!disposed) refresh()
    })
  }

  const observe = object => {
    if (observed.has(object)) return
    observed.add(object)
    object.addEventListener('childadded', queue)
    object.addEventListener('childremoved', queue)
    object.children.forEach(observe)
  }

  const unobserve = () => {
    observed.forEach(object => {
      object.removeEventListener('childadded', queue)
      object.removeEventListener('childremoved', queue)
    })
    observed.clear()
  }

  refresh()
  return () => { disposed = true; unobserve() }
}

watch(() => props.threeEditor, editor => {
  detach?.()
  detach = editor ? attach(editor) : null
}, { immediate: true })

onUnmounted(() => detach?.())
</script>

<style lang="less" scoped>
.status-bar {
  position: absolute;
  right: 8px;
  bottom: 4px;
  left: 8px;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: rgb(255 255 255 / 62%);
  font-size: 10px;
  white-space: nowrap;
  text-shadow: 0 1px 2px rgb(0 0 0 / 80%);
  pointer-events: none;
}

.status-stats,
.status-keys {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.status-stats {

  span {
    display: flex;
    align-items: baseline;
    gap: 6px;
  }

  i {
    font-style: normal;
  }

  b {
    color: rgb(255 255 255 / 92%);
    font-weight: 500;
    font-variant-numeric: tabular-nums;
  }
}

.status-copy {
  position: absolute;
  left: 50%;
  margin: 0;
  color: rgb(255 255 255 / 80%);
  font-size: 11px;
  letter-spacing: 0.2px;
  transform: translateX(-50%);
}

.status-keys {
  min-width: max-content;
  gap: 8px;
  font-size: 10px;

  b {
    margin-right: 3px;
    color: rgb(255 255 255 / 90%);
    font-weight: 500;
  }
}
</style>
