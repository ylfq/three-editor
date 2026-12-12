<template>
  <header class="editor-header" title="北京优悦幻光科技有限公司正重承诺：永久开源免费、无任何限制、无需商用授权！">
    <div class="header-brand">
      <img class="brand-logo" src="/logo.png" alt="">
      <h1>AI - 3D编辑器</h1>
    </div>
    <span class="header-rule" aria-hidden="true" />
    <p class="scene-name">{{ name }}</p>
    <div class="header-group">
      <button type="button" class="text-button" @click="emit('new-scene')">
        <el-icon :size="15">
          <Plus />
        </el-icon>
        <span>新建</span>
      </button>
      <button type="button" class="text-button" @click="emit('reset-scene')">
        <el-icon :size="15">
          <RefreshLeft />
        </el-icon>
        <span>重置</span>
      </button>
    </div>
    <div class="header-actions">
      <button type="button" class="text-button" @click="emit('clear-cache')">
        <el-icon :size="15">
          <Delete />
        </el-icon>
        <span>清除缓存</span>
      </button>
      <button type="button" class="text-button" @click="emit('preview-scene')">
        <el-icon :size="15">
          <View />
        </el-icon>
        <span>预览</span>
      </button>
      <button type="button" class="text-button" @click="emit('open-panel')">
        <el-icon :size="15">
          <Setting />
        </el-icon>
        <span>设置</span>
      </button>
      <span class="header-rule" aria-hidden="true" />
      <button type="button" class="save-button" @click="emit('save-scene')">
        <el-icon :size="15">
          <FolderChecked />
        </el-icon>
        <span>保存</span>
      </button>
    </div>
  </header>
</template>

<script setup>
defineProps({ name: String })

const emit = defineEmits(['new-scene', 'reset-scene', 'preview-scene', 'open-panel', 'save-scene', 'clear-cache'])
</script>

<style lang="less" scoped>
/* 顶部工具栏 */
.editor-header {
  grid-area: header;
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 12px 0 14px;
  border-bottom: 1px solid var(--panel-border);
  background: var(--panel-background);
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 4%);
  z-index: 1;
}

.header-brand,
.header-group,
.header-actions {
  display: flex;
  align-items: center;
}

.header-brand {
  gap: 10px;
  white-space: nowrap;

  h1 {
    margin: 0;
    color: var(--text-primary);
    font-size: 14px;
    font-weight: 600;
    letter-spacing: 0.02em;
  }
}

.brand-logo {
  display: block;
  width: auto;
  height: 40px;
}

.header-rule {
  flex: none;
  width: 1px;
  height: 16px;
  background: rgb(255 255 255 / 10%);
}

.header-group,
.header-actions {
  gap: 2px;
}

.header-actions {
  margin-left: auto;
}

.scene-name {
  position: absolute;
  left: 50%;
  max-width: 28%;
  margin: 0;
  overflow: hidden;
  color: var(--text-primary);
  font-size: 16px;
  line-height: 1;
  text-overflow: ellipsis;
  white-space: nowrap;
  pointer-events: none;
  transform: translateX(-50%);
}

/* 次要操作与保存 */
.text-button,
.save-button {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 32px;
  padding: 0 10px;
  border: 0;
  border-radius: 6px;
  font: inherit;
  font-size: 13px;
  line-height: 1;
  cursor: pointer;
  transition: background-color 160ms ease, color 160ms ease;
}

.text-button {
  background: transparent;
  color: var(--text-secondary);

  &:hover {
    background: rgb(255 255 255 / 6%);
    color: var(--text-primary);
  }

  &:active {
    background: rgb(255 255 255 / 10%);
  }
}

.save-button {
  height: 30px;
  margin-left: 4px;
  padding: 0 10px;
  background: var(--accent-color);
  color: #f4f8ff;
  font-weight: 500;

  &:hover {
    background: color-mix(in srgb, var(--accent-color) 86%, #fff);
  }

  &:active {
    background: color-mix(in srgb, var(--accent-color) 82%, #000);
  }
}
</style>
