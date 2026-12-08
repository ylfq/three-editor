<template>
  <!-- 场景树：双击重命名 -->
  <section class="inspector-section">
    <h3 class="section-title">
      <el-icon>
        <Operation />
      </el-icon>场景树
      <span class="section-hint">双击重命名</span>
    </h3>
    <el-tree class="scene-tree" :data="sceneNodes" :current-node-key="selectedId || null" node-key="id"
      highlight-current :expand-on-click-node="false" empty-text="暂无场景物体" @node-click="selectObject">
      <template #default="{ data }">
        <span class="tree-node" :class="{ 'is-hidden': !data.visible }">
          <el-icon class="tree-icon">
            <component :is="getTreeIcon(data)" />
          </el-icon>
          <span class="tree-label" :title="`${data.label}（双击修改名称）`" @dblclick.stop="renameObject(data)">{{
            data.label }}</span>
          <button type="button" class="tree-eye" :title="data.visible ? '隐藏' : '显示'"
            :aria-label="data.visible ? `隐藏${data.label}` : `显示${data.label}`" @click.stop="toggleVisible(data)">
            <el-icon>
              <component :is="data.visible ? 'View' : 'Hide'" />
            </el-icon>
          </button>
        </span>
      </template>
    </el-tree>
  </section>

  <!-- 物体属性：Tweakpane 面板 -->
  <section class="inspector-section">
    <h3 class="section-title"><el-icon>
        <SetUp />
      </el-icon>物体属性</h3>
    <div ref="propertiesDom" class="properties-panel"></div>
    <p class="empty-state properties-empty">
      {{ selectedId ? '该物体暂无可编辑属性' : '选择物体后查看可编辑属性' }}
    </p>
  </section>
</template>

<script setup>
import { onUnmounted, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { createPropertiesPane } from './properties'

const { threeEditor } = defineProps({ threeEditor: Object })

const sceneNodes = ref([])
const selectedId = ref('')
let sceneTree = null

/* 节点图标：灯光、分组与物体 */
const getTreeIcon = node => node.type?.endsWith('Light') ? 'Sunny' : node.children.length ? 'FolderOpened' : 'Box'

const selectObject = node => {
  const object = threeEditor?.scene.getObjectByProperty('uuid', node.id)
  if (!object) return
  threeEditor.handler.toSelect(object)
  showProperties(object)
}

const toggleVisible = node => {
  const object = threeEditor?.scene.getObjectByProperty('uuid', node.id)
  if (!object) return
  object.visible = !object.visible
  node.visible = object.visible
}

const renameObject = node => {
  const object = threeEditor?.scene.getObjectByProperty('uuid', node.id)
  if (!object) return
  return ElMessageBox.prompt('物体名称', '重命名物体', {
    inputValue: object.name || node.label,
    inputPattern: /\S/,
    inputErrorMessage: '名称不能为空'
  }).then(({ value }) => {
    object.name = value.trim()
    sceneTree?.refresh()
    if (selectedId.value === object.uuid) showProperties(object)
  }).catch(error => {
    if (error !== 'cancel' && error !== 'close') ElMessage.error(error?.message || String(error))
  })
}

const propertiesDom = ref(null)
let propertiesPane = null

function createSceneTree(threeEditor, onChange) {

  const { scene, camera } = threeEditor
  const observed = new Set() // 已监听的物体
  let queued = false
  let disposed = false

  /* 重新生成节点并监听全部物体 */
  function refresh() {
    unobserve()
    observe(scene)
    onChange(createNodes(scene.children))
  }

  /* 同一次操作中的增删合并为一次刷新，包括异步加载的模型 */
  function queueRefresh() {
    if (queued) return
    queued = true
    queueMicrotask(() => {
      queued = false
      if (!disposed) refresh()
    })
  }

  /* 生成节点：跳过相机、变换控制器和辅助线 */
  function createNodes(objects) {
    return objects.filter(isSceneObject).map(object => {
      observe(object)
      return {
        id: object.uuid,
        type: object.type,
        visible: object.visible,
        label: object.name || threeEditor.getRegisterSheet('component')[object.editorType]?.name || object.type,
        children: createNodes(object.children)
      }
    })
  }

  const isSceneObject = object => object !== camera && !object.isTransformControls && !object.type.endsWith('Helper')

  function observe(object) {
    observed.add(object)
    object.addEventListener('childadded', queueRefresh)
    object.addEventListener('childremoved', queueRefresh)
  }

  function unobserve() {
    observed.forEach(object => {
      object.removeEventListener('childadded', queueRefresh)
      object.removeEventListener('childremoved', queueRefresh)
    })
    observed.clear()
  }

  const dispose = () => { disposed = true; unobserve() }
  refresh()

  return { refresh, dispose }
}

/* 挂载编辑器：创建场景树，随物体增删刷新 */
const attach = (editor) => sceneTree = createSceneTree(editor, updateSceneNodes)

/* 场景树变化：选中的物体被删除时取消选中 */
function updateSceneNodes(nodes) {
  sceneNodes.value = nodes
  if (!selectedId.value || getObject(selectedId.value)) return
  threeEditor.handler.noSelect()
  showProperties(null)
}

const getObject = uuid => threeEditor.scene.getObjectByProperty('uuid', uuid)

/* 切换物体时重建属性面板 */
function showProperties(object) {

  selectedId.value = object?.uuid || ''
  propertiesPane?.dispose()
  propertiesPane = null // 创建失败时不保留已销毁的面板

  const component = threeEditor?.getRegisterSheet('component')[object?.editorType]
  propertiesPane = createPropertiesPane(propertiesDom.value, object, component?.meta?.props, object?.name || component?.name)
}

defineExpose({ attach, showProperties })

onUnmounted(() => {
  sceneTree?.dispose()
  sceneTree = null
  propertiesPane?.dispose()
})
</script>

<style lang="less" scoped>
/* 场景树 */
.scene-tree {
  --el-tree-node-hover-bg-color: var(--surface-hover);
  --el-color-primary-light-9: var(--accent-subtle);
  max-height: 36vh;
  min-height: 108px;
  overflow: auto;
  background: transparent;

  :deep(.el-tree-node__content) {
    height: 32px;
    padding-right: 8px;
    border-radius: 1px;
    font-size: 12px;
    transition: background 150ms;
  }

  :deep(.is-current > .el-tree-node__content) {
    box-shadow: inset 2px 0 var(--accent-color);
    color: color-mix(in srgb, var(--accent-color) 48%, var(--text-primary));
  }

  :deep(.is-current .tree-icon) {
    color: inherit;
  }
}

.tree-node {
  display: flex;
  flex: 1;
  align-items: center;
  min-width: 0;

  &.is-hidden {
    .tree-icon,
    .tree-label {
      opacity: 0.4;
    }
  }
}

.tree-icon {
  flex-shrink: 0;
  margin-right: 7px;
  color: var(--text-muted);
  font-size: 14px;
}

.tree-eye {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  margin-left: 4px;
  padding: 0;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--text-muted);
  font-size: 14px;
  cursor: pointer;

  &:hover {
    background: var(--accent-subtle);
    color: var(--accent-color);
  }
}

.tree-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 物体属性 */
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
</style>
