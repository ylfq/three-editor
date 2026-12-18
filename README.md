# 🍃Three.js - Ai - 3D可视化 - 编辑器🍁

- 国内首款开源 - Ai数字孪生3D编辑器 - 全面拥抱Ai

- 永久免费、无任何限制、无需商用授权！

- 体验地址 https://ylfq.github.io/three-editor/#/editor

- 企业合作 北京优悦幻光科技有限公司 官网：https://ciyuan3d.com | https://threehub.cn

<table>
  <tr>
    <th>微信群</th>
    <th>联系</th>
  </tr>
  <tr>
    <td rowspan="2" align="center" valign="middle"><img src="https://z2586300277.github.io/3d-file-server/images/yy.jpg" height="140px" /></td>
    <td>👋微信： z2586300277</td>
  </tr>
  <tr>
    <td>🐧QQ：2586300277</td>
  </tr>
</table>

- 开源案例 https://github.com/z2586300277/three-cesium-examples 2000 Star 

- 编辑器文档 https://z2586300277.github.io/editor-docs/

## 功能

用自然语言驱动整个编辑器。对话在浏览器里多轮调用工具，直接读写当前场景，改完即可保存、预览。

**AI 驱动场景**

- 描述要什么场景，AI 读取当前选中物体、场景树和配置后直接搭建或修改
- 生成、更新、摆放组件，并改属性；可移动物体
- 安装、生成后处理效果并调参数；编写、更新、删除场景脚本
- 调整场景与编辑器基础配置（环境、视图等）
- 支持图片输入、多会话；内置免登录免费模型，也可接 DeepSeek、OpenAI、硅基流动、Gemini

**手动编辑（AI 改完可继续调）**

- 资源库拖入组件、模型（glb / fbx / obj）、灯光、几何体、效果和脚本；场景可切换、上传、下载、分享
- 视口选择、平移、旋转、缩放，支持撤销重做
- 场景树改显隐和名称，属性、天空、环境贴图、动画、脚本都可在检查器里细调
- 新建、重置、保存（自动截封面），并在独立预览页打开

## 快速开始

需要 Node.js 环境。安装依赖并启动开发服务器：

```bash
npm install
npm run dev
```

打开终端里的本地地址。默认进入 `/editor`，右侧 AI 面板直接对话改场景；`/preview` 预览当前场景。模型可在面板里选免登录免费接口，或填 DeepSeek、OpenAI、硅基流动、Gemini。

构建生产版本：

```bash
npm run build
```

## 项目结构

```text
src/
├── main.js                 # 入口与路由：/editor、/preview
├── editor.vue              # 编辑页，挂载 AI 面板和场景
├── preview.vue             # 场景预览
├── editor-sdk.js           # 注入 Three.js 等依赖，导出 AI Agent
├── ai/
│   ├── AiPanel.vue         # 对话、模型配置、多会话、图片
│   └── chat.js             # 会话存储，把编辑器接成 Agent 运行时
├── editor/                 # 资源库、视口、场景树、环境、动画、脚本
├── code.vue                # 组件、效果、脚本源码编辑
├── api.js                  # 场景与文件接口
├── store.js                # 编辑器实例
├── utils.js                # 通用工具
└── sceneInit.json          # 初始场景
ai-sdk-front/               # three-editor-ai-agent：工具、提示词、多轮对话
```
