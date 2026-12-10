import { onBeforeUnmount, shallowRef, watch } from 'vue'
import { lastAssistantMessageIsCompleteWithToolCalls } from 'ai'
import { useChat } from '@ai-sdk/vue'
import { BrowserChatTransport, SYSTEM_PROMPT, executeToolCall, renderMarkdown, createEditorRuntime, createWorkspaceAdapter } from 'three-editor-ai-agent'
import { useEditorStore } from '../store'

/* 会话 */

const SESSION_KEY = 'THREE_EDITOR_AI_SESSIONS'
const scriptNames = new Map()
const scriptEnabled = new Map()
let ownScriptWrite = false

function createId() {
    return `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

function clearAiScripts() {
    scriptNames.clear()
    scriptEnabled.clear()
}

export function createAiSession() {
    return { id: createId(), title: '新会话', updatedAt: Date.now(), messages: [] }
}

function normalizeSession(item) {
    if (!item?.id) return null

    return {
        id: String(item.id),
        title: String(item.title || '新会话'),
        updatedAt: Number(item.updatedAt) || Date.now(),
        messages: Array.isArray(item.messages) ? item.messages : []
    }
}

export function loadAiSessions() {
    const created = createAiSession()

    try {
        const data = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null')
        const sessions = (data?.sessions || []).map(normalizeSession).filter(Boolean)

        if (!sessions.length) return { activeId: created.id, sessions: [created] }

        const activeId = sessions.some(session => session.id === data.activeId) ? data.activeId : sessions[0].id

        return { activeId, sessions }
    }

    catch {
        return { activeId: created.id, sessions: [created] }
    }
}

export function saveAiSessions(activeId, sessions) {
    const write = list => localStorage.setItem(SESSION_KEY, JSON.stringify({ activeId, sessions: list }))

    try {
        write(sessions)
    }

    catch {
        try {
            write(sessions.slice(0, 8))
        }

        catch { /* 配额不足时放弃本次写入 */ }
    }
}

export function cloneMessages(messages) {
    try {
        return JSON.parse(JSON.stringify(messages || []))
    }

    catch {
        return []
    }
}

export function titleFromMessages(messages, current) {
    if (current && current !== '新会话') return current

    const text = messages.find(item => item.role === 'user')?.parts?.find(part => part.type === 'text')?.text?.replace(/\s+/g, ' ').trim()

    if (!text) return '新会话'

    return text.length > 18 ? `${text.slice(0, 18)}…` : text
}

/* 图片 */

const MAX_EDGE = 1280
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']

export function imageFiles(data) {
    const fromItems = [...(data?.items || [])]
        .filter(item => item.kind === 'file' && item.type.startsWith('image/'))
        .map(item => item.getAsFile())
        .filter(Boolean)

    if (fromItems.length) return fromItems

    return [...(data?.files || [])].filter(file => file.type?.startsWith('image/'))
}

function readFile(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader()

        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () => reject(new Error('图片读取失败'))
        reader.readAsDataURL(file)
    })
}

function loadImage(url) {
    return new Promise((resolve, reject) => {
        const image = new Image()

        image.onload = () => resolve(image)
        image.onerror = () => reject(new Error('图片解析失败'))
        image.src = url
    })
}

export async function prepareImage(file) {
    if (!IMAGE_TYPES.includes(file.type)) throw new Error('只支持 PNG、JPEG、WebP、GIF')

    const original = await readFile(file)
    const image = await loadImage(original)
    const scale = Math.min(1, MAX_EDGE / image.width, MAX_EDGE / image.height)
    const name = file.name || '粘贴图片'

    if (scale === 1 && file.size <= 1500000) return { mediaType: file.type, url: original, name }

    const canvas = document.createElement('canvas')

    canvas.width = Math.max(1, Math.round(image.width * scale))
    canvas.height = Math.max(1, Math.round(image.height * scale))
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height)

    return { mediaType: 'image/jpeg', url: canvas.toDataURL('image/jpeg', 0.82), name }
}

function rewriteImages(input, init, messages) {
    const url = typeof input === 'string' ? input : input?.url || ''

    if (!init?.body || typeof init.body !== 'string' || !url.includes('/chat/completions')) return init

    try {
        const payload = JSON.parse(init.body)
        const users = (messages || []).filter(message => message.role === 'user')
        let userIndex = 0

        payload.messages = (payload.messages || []).map(message => {
            if (message.role !== 'user') return message

            const files = (users[userIndex++]?.parts || []).filter(part => part.type === 'file' && typeof part.url === 'string' && part.url.startsWith('data:image/'))

            if (!files.length) return message

            const content = []

            if (message.content) content.push({ type: 'text', text: message.content })

            files.forEach(file => content.push({ type: 'image_url', image_url: { url: file.url } }))

            return { ...message, content }
        })

        return { ...init, body: JSON.stringify(payload) }
    }

    catch {
        return init
    }
}

function createImageTransport(options) {
    const inner = new BrowserChatTransport(options)

    return {
        async sendMessages(args) {
            const native = globalThis.fetch

            globalThis.fetch = async (input, init) => {
                globalThis.fetch = native

                return native(input, rewriteImages(input, init, args.messages))
            }

            try {
                return await inner.sendMessages(args)
            }

            finally {
                if (globalThis.fetch !== native) globalThis.fetch = native
            }
        },

        reconnectToStream() {
            return inner.reconnectToStream()
        }
    }
}

/* 流式绘制 */

const TOOL_STATUS = {
    'input-streaming': '准备参数',
    'input-available': '等待执行',
    'output-available': '已完成',
    'output-error': '执行失败'
}

function markdown(text) {
    try {
        return renderMarkdown(text)
    }

    catch {
        return ''
    }
}

function signOf(message) {
    return (message?.parts || []).map(part => `${part.type}:${part.text?.length || 0}:${part.url?.length || 0}:${part.state || ''}`).join('|')
}

function toolPart(part, index, prev) {
    const status = TOOL_STATUS[part.state] || part.state || '处理中'
    const key = String(index)
    const cached = prev?.parts.find(item => item.key === key && item.type === part.type && item.status === status)

    if ((part.state === 'output-available' || part.state === 'output-error') && cached) return cached

    return {
        key,
        type: part.type,
        text: '',
        html: '',
        toolName: String(part.type).replace(/^tool-/, ''),
        status,
        input: part.input == null ? '' : JSON.stringify(part.input, null, 2),
        output: part.output == null ? '' : JSON.stringify(part.output, null, 2)
    }
}

function buildPainted(message, live, sign, prev) {
    const parts = []

    ;(message.parts || []).forEach((part, index) => {
        if (part.type === 'text' || part.type === 'reasoning') {
            if (!part.text) return

            parts.push({ key: String(index), type: part.type, text: part.text, html: live ? '' : markdown(part.text), toolName: '', status: '', input: '', output: '' })

            return
        }

        if (part.type === 'file' && part.url) {
            parts.push({ key: String(index), type: 'file', text: '', html: '', url: part.url, toolName: '', status: '', input: '', output: '' })

            return
        }

        if (typeof part.type === 'string' && part.type.startsWith('tool-')) parts.push(toolPart(part, index, prev))
    })

    return { id: message.id, role: message.role, sign, done: !live, parts }
}

export function usePaintedMessages(messages, busy) {
    const painted = shallowRef([])
    let cache = []
    let frame = 0

    function paint(final) {
        const list = messages.value || []
        const streaming = busy.value && !final
        const next = []

        list.forEach((message, index) => {
            const live = streaming && index === list.length - 1 && message.role === 'assistant'
            const prev = cache[index]
            const sign = signOf(message)

            if (!live && prev?.done && prev.id === message.id && prev.sign === sign) next.push(prev)
            else next.push(buildPainted(message, live, sign, prev))
        })

        cache = next
        painted.value = next
    }

    function schedule() {
        if (frame) return

        frame = requestAnimationFrame(() => {
            frame = 0
            paint(false)
        })
    }

    watch(messages, schedule)
    watch(busy, value => {
        if (value) {
            schedule()
            return
        }

        cancelAnimationFrame(frame)
        frame = 0
        paint(true)
    })
    onBeforeUnmount(() => cancelAnimationFrame(frame))
    paint(true)

    return painted
}

/* 聊天 */

function shouldContinueAfterToolOutput(messages) {
    if (!lastAssistantMessageIsCompleteWithToolCalls({ messages })) return false

    const message = messages[messages.length - 1]

    if (!message || message.role !== 'assistant') return false

    const lastStepStartIndex = message.parts.reduce((lastIndex, part, index) => part.type === 'step-start' ? index : lastIndex, -1)
    const lastStepParts = message.parts.slice(lastStepStartIndex + 1)
    const lastToolIndex = lastStepParts.reduce((lastIndex, part, index) => part.type.startsWith('tool-') ? index : lastIndex, -1)

    return lastToolIndex === lastStepParts.length - 1
}

export function useEditorChat(runtime, options = {}) {
    const { api, apiKey, baseUrl, model, systemPrompt, transport, onToolCall: onUserToolCall, sendAutomaticallyWhen, ...chatOptions } = options

    void api

    let chat

    const onToolCall = async ({ toolCall }) => {
        let output

        try {
            output = await executeToolCall(toolCall, runtime, { signal: runtime.signal })
        }

        catch (error) {
            output = {
                toolCallId: toolCall.toolCallId,
                toolName: toolCall.toolName,
                output: { ok: false, error: error instanceof Error ? error.message : String(error) }
            }
        }

        void chat.addToolOutput({ tool: toolCall.toolName, toolCallId: toolCall.toolCallId, output: output.output })
        await onUserToolCall?.({ toolCall })
    }

    chat = useChat({
        throttle: 32,
        ...chatOptions,
        transport: transport ?? createImageTransport({ apiKey, baseUrl, model, systemPrompt: systemPrompt ?? SYSTEM_PROMPT }),
        onToolCall,
        sendAutomaticallyWhen: sendAutomaticallyWhen ?? (({ messages }) => shouldContinueAfterToolOutput(messages))
    })

    return chat
}

/* 接到编辑器，源码走 store 里的同一份数组 */

function sourceRevision(value) {
    let hash = 2166136261

    for (let index = 0; index < value.length; index++) {
        hash ^= value.charCodeAt(index)
        hash = Math.imul(hash, 16777619)
    }

    return `${value.length}:${(hash >>> 0).toString(16)}`
}

function scriptStore(sourceCode) {
    return {
        getScripts() {
            return sourceCode.filter(item => item.type === 'script').map(item => {
                const source = typeof item.code === 'string' ? item.code : ''

                return {
                    id: item.id,
                    name: scriptNames.get(item.id) || source.match(/name:\s*['"]([^'"]+)/)?.[1] || item.id,
                    source,
                    enabled: scriptEnabled.get(item.id) ?? true
                }
            })
        },
        setScripts(scripts) {
            const entries = scripts.map(script => {
                scriptNames.set(script.id, script.name)
                scriptEnabled.set(script.id, script.enabled)

                return { type: 'script', id: script.id, code: script.source }
            })

            ownScriptWrite = true
            sourceCode.splice(0, sourceCode.length, ...sourceCode.filter(item => item.type !== 'script'), ...entries)
        }
    }
}

function scriptAdapter(sourceCode) {
    return {
        async read(ref) {
            const item = sourceCode.find(entry => entry.type === ref.kind && entry.id === ref.id)

            if (!item || typeof item.code !== 'string') throw new Error(`文本文件 ${ref.id} 没有可读取的内容。`)

            return { ref, content: item.code, baseRevision: sourceRevision(item.code), mimeType: 'text/javascript' }
        },
        async apply(change) {
            const index = sourceCode.findIndex(entry => entry.type === change.ref.kind && entry.id === change.ref.id)
            const current = index >= 0 ? sourceCode[index].code : ''

            if (change.baseRevision && sourceRevision(current) !== change.baseRevision) {
                return { fileId: change.fileId, ok: false, error: { code: 'FRONTEND_CONFLICT', message: '文本文件已在编辑器中发生变化。' } }
            }

            if (change.action === 'delete') {
                if (change.ref.kind === 'script') ownScriptWrite = true

                if (index >= 0) sourceCode.splice(index, 1)

                return { fileId: change.fileId, ok: true, frontendRevision: '' }
            }

            if (typeof change.content !== 'string') {
                return { fileId: change.fileId, ok: false, error: { code: 'INVALID_SOURCE', message: '文本文件内容不能为空。' } }
            }

            const entry = { type: change.ref.kind, id: change.ref.id, code: change.content }

            if (change.ref.kind === 'script') ownScriptWrite = true

            if (index >= 0) sourceCode.splice(index, 1, entry)
            else sourceCode.push(entry)

            return { fileId: change.fileId, ok: true, frontendRevision: sourceRevision(change.content) }
        }
    }
}

function syncComponentAsset(component, sourceCode, assets) {
    const id = component?.id

    if (!id || ['light', 'model', 'inner'].includes(id)) return

    const matches = item => item.key === id || item.id === id || item.module?.id === id
    const previous = assets.components.find(matches)
    const next = {
        ...previous,
        key: previous?.key || id,
        id,
        module: component,
        inScene: true,
        name: component.name || id,
        ...(typeof component.CODE === 'string' ? { code: component.CODE } : {})
    }

    assets.components = [...assets.components.filter(item => !matches(item)), next]

    const source = typeof component.CODE === 'string' ? component.CODE : null

    if (!source) return

    const index = sourceCode.findIndex(item => item.type === 'component' && item.id === id)
    const entry = { type: 'component', id, code: source }

    if (index >= 0) sourceCode.splice(index, 1, entry)
    else sourceCode.push(entry)
}

function sourceReader(sourceCode) {
    return async component => {
        const id = component?.id
        const item = sourceCode.find(entry => entry.type === 'component' && entry.id === id)
        const content = item?.code || component?.CODE

        if (!id || typeof content !== 'string') throw new Error(`组件 ${id || 'unknown'} 没有可读取的源码`)

        return { entry: `${id}.js`, files: [{ path: `${id}.js`, code: content }] }
    }
}

function sourceWriter(sourceCode, assets) {
    return async (component, source, signal) => {
        signal?.throwIfAborted()

        const id = component?.id
        const file = source.files.find(item => item.path === source.entry) || source.files[0]

        if (!id || !file || typeof file.code !== 'string') throw new Error('组件源码写入内容无效')

        component.CODE = file.code

        const index = sourceCode.findIndex(item => item.type === 'component' && item.id === id)
        const entry = { type: 'component', id, code: file.code }

        if (index >= 0) sourceCode.splice(index, 1, entry)
        else sourceCode.push(entry)

        syncComponentAsset(component, sourceCode, assets)
    }
}

export function createAiRuntime(editor, onChange) {
    const store = useEditorStore()
    const list = store.sourceCode

    /* 换场景时丢掉脚本名；AI 自己写回的不丢 */
    watch(() => list.filter(item => item.type === 'script').map(item => `${item.id}\0${item.code}`).join('\n'), () => {
        if (ownScriptWrite) {
            ownScriptWrite = false
            return
        }

        clearAiScripts()
    })
    editor.workspace = createWorkspaceAdapter(editor, { script: scriptAdapter(list) })

    return createEditorRuntime({
        editor,
        scriptStore: scriptStore(list),
        getComponentSource: sourceReader(list),
        sourceReader: sourceReader(list),
        sourceWriter: sourceWriter(list, store.assets),
        onChange
    })
}
