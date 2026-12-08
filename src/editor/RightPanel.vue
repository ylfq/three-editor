<template>
  <aside class="editor-inspector" aria-label="场景与属性">
    <el-tabs v-model="inspectorTab" class="inspector-tabs" stretch @tab-change="onInspectorTab">
      <el-tab-pane label="场景" name="scene">
        <ScenePanel ref="scenePanel" :three-editor="threeEditor" />
      </el-tab-pane>
      <el-tab-pane label="设置" name="settings">
        <SettingsPanel ref="settingsPanel" :environments="environments" :three-editor="threeEditor" />
      </el-tab-pane>
      <el-tab-pane label="动画" name="animation">
        <AnimationPanel ref="animationPanel" :three-editor="threeEditor" />
      </el-tab-pane>
      <!-- <el-tab-pane label="事件" name="events" /> -->
      <el-tab-pane label="脚本" name="scripts">
        <ScriptPanel :source-code="sourceCode" :three-editor="threeEditor" @drop="$emit('drop', $event)" />
      </el-tab-pane>
    </el-tabs>
  </aside>
</template>

<script setup>
import { ref, watch } from 'vue'
import ScenePanel from './ScenePanel.vue'
import SettingsPanel from './SettingsPanel.vue'
import ScriptPanel from './ScriptPanel.vue'
import AnimationPanel from './AnimationPanel.vue'

const TABS = ['scene', 'settings', 'animation', 'events', 'scripts']

const { environments, threeEditor, sourceCode } = defineProps({ environments: Array, threeEditor: Object, sourceCode: Array })
defineEmits(['drop'])

const scenePanel = ref(null)
const settingsPanel = ref(null)
const animationPanel = ref(null)

function onInspectorTab(tab) {
  if (tab === 'animation') animationPanel.value?.syncModels()
}
const storedTab = localStorage.getItem('EDITOR_INSPECTOR_TAB')
const inspectorTab = ref(TABS.includes(storedTab) ? storedTab : 'scene')
watch(inspectorTab, tab => localStorage.setItem('EDITOR_INSPECTOR_TAB', tab))

defineExpose({
  showProperties: object => scenePanel.value?.showProperties(object),
  attach: editor => {
    scenePanel.value?.attach(editor)
    animationPanel.value?.attach(editor)
  },
  syncSettings: () => settingsPanel.value?.syncSettings(),
  showEffect: id => settingsPanel.value?.showEffect(id),
  syncAnimation: () => animationPanel.value?.syncModels()
})
</script>

<style lang="less" scoped>
/* 右侧标签与面板 */
.editor-inspector {
  grid-area: inspector;
  min-width: 0;
  display: flex;
  flex-direction: column;
  border-left: 1px solid var(--panel-border);
}

.inspector-tabs {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;

  :deep(.el-tabs__header) {
    margin: 0;
    padding: 0 12px;
    border-bottom: 1px solid var(--panel-border);
  }

  :deep(.el-tabs__nav-wrap::after) {
    display: none;
  }

  :deep(.el-tabs__item) {
    height: 52px;
    padding: 0 10px;
    color: var(--text-muted);
    font-size: 12px;
    font-weight: 500;
    letter-spacing: 0.5px;

    &.is-active,
    &:hover {
      color: var(--accent-color);
    }
  }

  :deep(.el-tabs__active-bar) {
    height: 2px;
    border-radius: 2px 2px 0 0;
  }

  :deep(.el-tabs__content) {
    flex: 1;
    min-height: 0;
    overflow: auto;
  }

  :deep(.el-tab-pane) {
    padding: 12px;
  }
}
</style>
