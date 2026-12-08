<template>
  <section class="inspector-section">
    <h3 class="section-title"><el-icon>
        <VideoPlay />
      </el-icon>模型动画
      <button type="button" class="panel-refresh" title="刷新列表" @click="syncModels">↻</button>
    </h3>
    <p v-if="!models.length" class="empty-state">场景中暂无带动画的模型</p>
    <article v-for="model in models" :key="model.uuid" class="model-block">
      <header class="model-head">
        <span class="model-name" :title="model.name">{{ model.name || '未命名模型' }}</span>
        <button type="button" class="model-select" @click="selectModel(model)">选中</button>
      </header>
      <label v-for="(clip, index) in model.animations" :key="`${model.uuid}-${index}`" class="option-row">
        <el-checkbox :model-value="model.animationPlayParams.actionIndexs[index]"
          @change="setClip(model, index, $event)" />
        <span>{{ clip.name || `动作 ${index + 1}` }}</span>
        <span class="clip-duration">{{ clip.duration.toFixed(2) }}s</span>
      </label>
      <div class="model-controls">
        <label class="control-field">
          <span>速度</span>
          <el-input-number :model-value="model.animationPlayParams.speed" :min="-10" :max="10" :step="0.1"
            size="small" controls-position="right" @change="setParam(model, 'speed', $event)" />
        </label>
        <label class="control-field">
          <span>起始</span>
          <el-input-number :model-value="model.animationPlayParams.startTime" :min="0" :step="0.1" size="small"
            controls-position="right" @change="setParam(model, 'startTime', $event)" />
        </label>
      </div>
      <label class="option-row">
        <el-checkbox :model-value="model.animationPlayParams.loop" @change="setParam(model, 'loop', $event)" />
        <span>循环播放</span>
      </label>
      <label class="option-row">
        <el-checkbox :model-value="model.animationPlayParams.initPlay" @change="setParam(model, 'initPlay', $event)" />
        <span>加载后自动播放</span>
      </label>
      <el-button type="primary" size="small" class="play-button" @click="playModel(model)">播放所选动作</el-button>
    </article>
  </section>
</template>

<script setup>
import { onUnmounted, shallowRef } from 'vue'

const { threeEditor } = defineProps({ threeEditor: Object })

const models = shallowRef([])
let sceneWatcher = null

const syncModels = () => {
  const scene = threeEditor?.scene
  if (!scene) {
    models.value = []
    return
  }
  const list = []
  scene.traverse(object => {
    if (object.animations?.length && object.animationPlayParams) list.push(object)
  })
  models.value = list
}

const touchModels = () => {
  models.value = models.value.slice()
}

const selectModel = model => threeEditor?.handler?.toSelect(model)

const setClip = (model, index, checked) => {
  model.animationPlayParams.actionIndexs[index] = checked
  touchModels()
}

const setParam = (model, key, value) => {
  model.animationPlayParams[key] = value
  touchModels()
}

const playModel = model => threeEditor?.cores?.model?.modelAnimationPlay(model, model.animationPlayParams)

const createSceneWatcher = (editor, onChange) => {
  const { scene } = editor
  const observed = new Set()
  let queued = false
  let disposed = false
  const queueRefresh = () => {
    if (queued) return
    queued = true
    queueMicrotask(() => {
      queued = false
      if (!disposed) onChange()
    })
  }
  const observe = object => {
    if (observed.has(object)) return
    observed.add(object)
    object.addEventListener('childadded', queueRefresh)
    object.addEventListener('childremoved', queueRefresh)
    object.children.forEach(observe)
  }
  const dispose = () => {
    disposed = true
    observed.forEach(object => {
      object.removeEventListener('childadded', queueRefresh)
      object.removeEventListener('childremoved', queueRefresh)
    })
    observed.clear()
  }
  observe(scene)
  return { dispose }
}

const attach = editor => {
  sceneWatcher?.dispose()
  sceneWatcher = createSceneWatcher(editor, syncModels)
  syncModels()
}

defineExpose({ syncModels, attach })

onUnmounted(() => sceneWatcher?.dispose())
</script>

<style lang="less" scoped>
.panel-refresh {
  margin-left: auto;
  padding: 0 6px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--text-muted);
  font-size: 14px;
  line-height: 1;
  cursor: pointer;

  &:hover {
    color: var(--accent-color);
  }
}

.model-block {
  padding-top: 4px;

  &+& {
    margin-top: 14px;
    padding-top: 14px;
    border-top: 1px solid var(--panel-border);
  }
}

.model-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}

.model-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  font-size: 12px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.model-select {
  flex-shrink: 0;
  padding: 2px 8px;
  border: 1px solid var(--panel-border);
  border-radius: 4px;
  background: transparent;
  color: var(--text-secondary);
  font-size: 11px;
  cursor: pointer;

  &:hover {
    border-color: var(--accent-color);
    color: var(--accent-color);
  }
}

.clip-duration {
  flex-shrink: 0;
  color: var(--text-muted);
  font-size: 11px;
}

.model-controls {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin: 8px 0 4px;
}

.control-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 11px;
  color: var(--text-muted);

  :deep(.el-input-number) {
    width: 100%;
  }
}

.play-button {
  width: 100%;
  margin-top: 8px;
}

.option-row {
  display: flex;
  align-items: center;
  gap: 9px;
  margin-top: 6px;
  padding: 4px 0;
  font-size: 12px;
  cursor: pointer;

  >span:first-of-type {
    flex: 1;
    min-width: 0;
  }

  .el-checkbox {
    height: auto;
    margin-right: -3px;
  }
}
</style>
