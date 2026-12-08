# Three Editor

基于 Vue 3、Vite 和 Three.js 的三维场景编辑器，提供场景搭建、资源管理、属性编辑、脚本查看与独立预览功能。

## 功能

- 通过拖拽添加模型、灯光、几何体和效果
- 管理场景树并编辑选中对象的属性
- 配置环境材质、天空和视图效果
- 查看并执行场景脚本
- 保存场景并在独立预览页面中加载
- 通过 `editor-sdk.js` 复用编辑器的场景能力

## 快速开始

需要 Node.js 环境。安装依赖并启动开发服务器：

```bash
npm install
npm run dev
```

启动后打开终端提示的本地地址，默认编辑页面为 `/editor`，预览页面为 `/preview`。

构建生产版本：

```bash
npm run build
```

## 项目结构

```text
src/
├── main.js             # 应用入口与路由
├── editor.vue          # 编辑器页面
├── preview.vue         # 场景预览页面
├── editor-sdk.js       # 编辑器 SDK 接口
├── api.js              # 接口请求
├── utils.js            # 通用工具
├── sceneInit.json      # 初始场景配置
└── editor/             # 编辑器面板与样式
```

## 开发说明

编辑器页面负责面板交互和场景状态管理，SDK 负责场景加载、对象操作、组件注册和预览数据处理。新增面板或场景能力时，应优先复用现有 SDK 接口与公共工具。
