<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { cloneMessages, createAiRuntime, createAiSession, imageFiles, loadAiSessions, prepareImage, reasoningChoices, saveAiSessions, titleFromMessages, useEditorChat, usePaintedMessages } from './chat'
import { addSkillFiles, readSkillIds, removeSkill, saveSkillIds, skills, visibleUserText } from './skills'
import { getBrowserChatConfig } from '../editor-sdk'
import { useEditorStore } from '../store'

const props = defineProps({
    apiKey: String,
    baseUrl: String,
    model: String,
    systemPrompt: String,
    title: { type: String, default: 'AI 助手' },
    defaultOpen: Boolean
})

const emit = defineEmits(['change'])
const editor = useEditorStore().editor
const runtime = createAiRuntime(editor, () => emit('change'))

const chat = useEditorChat(runtime, {
    apiKey: props.apiKey,
    baseUrl: props.baseUrl,
    model: props.model,
    systemPrompt: props.systemPrompt
})
const open = ref(props.defaultOpen)
const draft = ref('')
const list = ref(null)
const chatError = computed(() => chat.error.value)
const isBusy = computed(() => chat.status.value === 'submitted' || chat.status.value === 'streaming')
const painted = usePaintedMessages(chat.messages, isBusy)
const INSPECTOR_WIDTH = 300
const savedDock = readDock()
const size = ref({
    width: savedDock.width && savedDock.width !== 380 && savedDock.width !== 440 ? savedDock.width : 400,
    height: savedDock.height && savedDock.height !== 540 && savedDock.height !== 660 ? savedDock.height : 560
})
const hasSavedPlace = Number.isFinite(savedDock.x) && Number.isFinite(savedDock.y)
const place = ref(hasSavedPlace ? { x: savedDock.x, y: savedDock.y } : { x: 0, y: 0 })
const resizing = ref(false)
const dragging = ref(false)
const followTail = ref(true)
const expandedReasoning = ref(new Set())
const openTools = ref(new Set())
const showSettings = ref(false)
const showPrompts = ref(false)
const showSessions = ref(false)
const showSkills = ref(false)
const skillOver = ref(false)
const sessions = ref([])
const activeId = ref('')
const pendingDeleteId = ref('')
const renamingId = ref('')
const renameDraft = ref('')
const copiedId = ref('')
const images = ref([])
const imageError = ref('')
const fileInput = ref(null)
const skillInput = ref(null)
const skillIds = ref(readSkillIds())
const pickedSkills = computed(() => skills.value.filter(skill => skillIds.value.includes(skill.id)))
watch(skillIds, saveSkillIds)
watch(skills, list => {
    const next = skillIds.value.filter(id => list.some(skill => skill.id === id))

    if (next.length !== skillIds.value.length) skillIds.value = next
}, { immediate: true })
const configForm = reactive({ model: '', apiKey: '', baseUrl: '', effort: '' })
const AI_PROVIDERS = [
    { name: '免登录免费', baseUrl: 'https://api.apiaifree.com/v1', models: ['free-ai'], apiKey: 'free' }, // 公开接口不校验 Key，占位符只为通过 SDK 的非空检查
    { name: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', models: ['deepseek-flash', 'deepseek-v4-flash', 'deepseek-chat', 'deepseek-reasoner'], keyUrl: 'https://platform.deepseek.com/api_keys' },
    { name: 'OpenAI', baseUrl: 'https://api.openai.com/v1', models: ['gpt-6.2-sol', 'gpt-6-luna', 'gpt-6.2-astra'], keyUrl: 'https://platform.openai.com/api-keys' },
    { name: '硅基流动', baseUrl: 'https://api.siliconflow.cn/v1', models: ['deepseek-ai/DeepSeek-V4.1-Flash', 'deepseek-ai/DeepSeek-V4-Flash', 'deepseek-ai/DeepSeek-V4-Pro', 'Qwen/Qwen3.8-27B'], keyUrl: 'https://cloud.siliconflow.cn/me/account/ak', apiKey: import.meta.env.VITE_SILICONFLOW_API_KEY?.trim() }, // 内置 Key 打包进前端，任何人都能看到
    { name: 'Gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', models: ['gemini-3.8-flash'], keyUrl: 'https://aistudio.google.com/apikey' }
]
const PROMPTS = [
    '生成一个漂亮的鹈鹕骑车场景',
    '生成一个漂亮的会议室场景',
    '生成一个漂亮的客厅场景',
    '生成一个漂亮的厂区厂房和烟囱场景',
    '生成一个漂亮的园区路网和路灯夜景',
    '生成一个漂亮的仓库货架和叉车场景',
    '生成一个漂亮的变电站设备区场景',
    '生成一个漂亮的机房机柜和冷通道场景',
    '生成一个漂亮的港口集装箱堆场场景',
    '生成一个厂区总览，包含厂房、主干道和门岗',
    '生成一个厂房内部，包含产线和行车',
    '生成一个园区路网和路灯夜景',
    '生成一个立体仓库，包含货架、堆垛机和叉车',
    '生成一个变电站，包含主变、开关柜和围栏',
    '生成一个数据中心机房，包含机柜和冷通道',
    '生成一个港口集装箱堆场和岸桥',
    '生成一条装配生产线，包含工位和传送带',
    '生成一个化工罐区和管廊',
    '生成一个锅炉房，包含汽包和蒸汽管道',
    '生成一个污水处理厂，包含沉淀池和泵房',
    '生成一个光伏电站，包含组件阵列和逆变器',
    '生成一个风电场，包含风机和集电线路',
    '生成一个矿区，包含皮带廊和料仓',
    '生成一个炼钢车间，包含转炉和行车',
    '生成一个汽车总装车间和工位',
    '生成一个冷链仓库，包含月台和冷库门',
    '生成一个水厂泵房和进出水管',
    '生成一个燃气门站和调压设备',
    '生成一个数字孪生园区鸟瞰',
    '生成一条设备巡检路线，标出关键设备',
    '生成一个车间能耗监测场景',
    '生成一个码头，包含船舶、岸桥和堆场',
    '生成一个机场货运站和停机位',
    '生成一个轨道交通车辆段',
    '生成一组园区智慧灯杆和监控点位',
    '生成一个油气管线阀室',
    '生成一个水泥厂，包含回转窑和熟料库',
    '生成一个配电室，包含低压柜和电缆桥架',
    '生成一个空压站，包含空压机和储气罐',
    '生成一个冷却塔和循环水系统'
]
const PROMPT_PAGE_SIZE = 10
const promptPage = ref(0)
const promptList = computed(() => PROMPTS.slice(promptPage.value * PROMPT_PAGE_SIZE, promptPage.value * PROMPT_PAGE_SIZE + PROMPT_PAGE_SIZE))
const RESIZE_EDGES = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']
const CONFIG_STORAGE_KEY = 'THREE_EDITOR_AI_CONFIG'
const DOCK_STORAGE_KEY = 'THREE_EDITOR_AI_DOCK'
const LEGACY_API_KEY = 'THREE_EDITOR_DEEPSEEK_API_KEY'
const LEGACY_MODEL_KEY = 'THREE_EDITOR_DEEPSEEK_MODEL'
const LEGACY_BASE_URL_KEY = 'THREE_EDITOR_DEEPSEEK_BASE_URL'
const DEFAULT_MODEL = import.meta.env.VITE_DEEPSEEK_MODEL?.trim() || 'deepseek-flash'
const DEFAULT_BASE_URL = import.meta.env.VITE_DEEPSEEK_BASE_URL?.trim() || 'https://api.deepseek.com/v1'
const provider = computed(() => AI_PROVIDERS.find(item => item.baseUrl === configForm.baseUrl.trim().replace(/\/$/, '')))
const effortChoices = computed(() => reasoningChoices(configForm.baseUrl, configForm.model))
const modelOptions = computed(() => provider.value?.models || [...new Set(AI_PROVIDERS.flatMap(item => item.models))])
const sessionList = computed(() => [...sessions.value].sort((a, b) => b.updatedAt - a.updatedAt))
const liveReasoningKey = computed(() => {
    if (!isBusy.value) return ''

    const message = painted.value[painted.value.length - 1]

    if (!message || message.role === 'user') return ''

    const part = [...message.parts].reverse().find(item => item.type === 'reasoning' && item.text)

    return part ? `${message.id}-${part.key}` : ''
})
let imageSeed = 0
let resizeState
let dragState
let composing = false
let hold = false
let locating = false
let lastScrollTop = 0
const triggerRight = ref(350)
let preferredSize = { width: size.value.width, height: size.value.height }
let rightGap = Number.isFinite(savedDock.rightGap) ? savedDock.rightGap : 20
let fitFrame = 0
const resizeListener = () => {
    cancelAnimationFrame(fitFrame)
    fitFrame = requestAnimationFrame(() => fitViewport())
}

function readDock() {
    try {
        return JSON.parse(localStorage.getItem('THREE_EDITOR_AI_DOCK') || '') || {}
    }

    catch {
        return {}
    }
}

function clampPlace(x, y, width = size.value.width, height = size.value.height) {
    return {
        x: Math.min(Math.max(8, x), Math.max(8, window.innerWidth - width - 8)),
        y: Math.min(Math.max(8, y), Math.max(8, window.innerHeight - height - 8))
    }
}

function syncTrigger() {
    const inspector = document.querySelector('.editor-inspector')?.getBoundingClientRect()
    const button = 48
    let right = 16

    if (inspector && inspector.width > 0 && inspector.left < window.innerWidth - 8) right = window.innerWidth - inspector.left + 20

    triggerRight.value = Math.min(Math.max(8, right), Math.max(8, window.innerWidth - button - 8))
}

function rememberGap() {
    const gap = inspectorLeft() - (place.value.x + size.value.width)

    if (Number.isFinite(gap)) rightGap = gap
}

function fitViewport() {
    const width = Math.min(preferredSize.width, Math.max(280, window.innerWidth - 16))
    const height = Math.min(preferredSize.height, Math.max(280, window.innerHeight - 16))

    size.value = { width, height }
    place.value = clampPlace(inspectorLeft() - rightGap - width, place.value.y, width, height)
    syncTrigger()
}

function inspectorLeft() {
    const left = document.querySelector('.editor-inspector')?.getBoundingClientRect().left

    return Number.isFinite(left) ? left : window.innerWidth - INSPECTOR_WIDTH
}

function defaultPlace(width, height) {
    return clampPlace(inspectorLeft() - 20 - width, window.innerHeight - 36 - height, width, height)
}

if (!hasSavedPlace) place.value = defaultPlace(size.value.width, size.value.height)

function saveDock() {
    localStorage.setItem(DOCK_STORAGE_KEY, JSON.stringify({ ...size.value, x: place.value.x, y: place.value.y, rightGap }))
}

function startResize(event, edge) {
    if (event.button !== 0 || resizeState) return

    event.preventDefault()
    resizeState = { pointerId: event.pointerId, edge, x: event.clientX, y: event.clientY, width: size.value.width, height: size.value.height, placeX: place.value.x, placeY: place.value.y }
    resizing.value = true
    event.currentTarget.setPointerCapture(event.pointerId)
}

function moveResize(event) {
    if (!resizeState || event.pointerId !== resizeState.pointerId) return

    const dx = event.clientX - resizeState.x
    const dy = event.clientY - resizeState.y
    const edge = resizeState.edge
    let width = resizeState.width
    let height = resizeState.height

    if (edge.includes('e')) width += dx
    if (edge.includes('w')) width -= dx
    if (edge.includes('s')) height += dy
    if (edge.includes('n')) height -= dy

    width = Math.min(Math.max(360, width), Math.max(360, window.innerWidth - 24))
    height = Math.min(Math.max(420, height), Math.max(420, window.innerHeight - 24))
    size.value = { width, height }
    preferredSize = { width, height }
    place.value = {
        x: edge.includes('w') ? resizeState.placeX + resizeState.width - width : resizeState.placeX,
        y: edge.includes('n') ? resizeState.placeY + resizeState.height - height : resizeState.placeY
    }
}

function stopResize(event) {
    if (!resizeState || (event && event.pointerId !== resizeState.pointerId)) return

    resizeState = undefined
    resizing.value = false
    rememberGap()
    saveDock()
}

function startDrag(event) {
    if (event.button !== 0 || dragState || event.target.closest('button')) return

    event.preventDefault()
    dragState = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, placeX: place.value.x, placeY: place.value.y }
    dragging.value = true
    event.currentTarget.setPointerCapture(event.pointerId)
}

function moveDrag(event) {
    if (!dragState || event.pointerId !== dragState.pointerId) return

    place.value = clampPlace(dragState.placeX + event.clientX - dragState.x, dragState.placeY + event.clientY - dragState.y)
}

function stopDrag(event) {
    if (!dragState || (event && event.pointerId !== dragState.pointerId)) return

    dragState = undefined
    dragging.value = false
    rememberGap()
    saveDock()
}

function onScroll() {
    const element = list.value

    if (!element || locating) return

    const gap = element.scrollHeight - element.scrollTop - element.clientHeight

    if (element.scrollTop + 2 < lastScrollTop) followTail.value = false
    else if (gap < 36) followTail.value = true

    lastScrollTop = element.scrollTop
}

function scrollToBottom() {
    followTail.value = true
    locateLatest()
}

function usePrompt(text) {
    draft.value = text
    showPrompts.value = false
}

function showNextPrompts() {
    const pages = Math.ceil(PROMPTS.length / PROMPT_PAGE_SIZE)

    if (showPrompts.value) promptPage.value = (promptPage.value + 1) % pages

    showPrompts.value = true
}

/* 跟着最新一行，和点「回到最新」一样 */
function locateLatest() {
    const element = list.value

    if (!element || !followTail.value) return

    locating = true

    try {
        const body = element.querySelector('.ai-reasoning.is-live .ai-reasoning-body')

        if (body) body.scrollTop = body.scrollHeight

        element.scrollTop = element.scrollHeight
        lastScrollTop = element.scrollTop
    }

    finally {
        locating = false
    }
}

watch(painted, async () => {
    await nextTick()
    locateLatest()
})

watch(open, async value => {
    if (!value) return

    followTail.value = true
    await nextTick()
    locateLatest()
})

watch(liveReasoningKey, key => {
    if (!key || expandedReasoning.value.has(key)) return

    const next = new Set(expandedReasoning.value)

    next.add(key)
    expandedReasoning.value = next
})

function remember() {
    if (window.__editorClearing) return

    const session = sessions.value.find(item => item.id === activeId.value)

    if (!session) return

    session.title = titleFromMessages(chat.messages.value, session.title)
    session.messages = cloneMessages(chat.messages.value)
    session.updatedAt = Date.now()
    saveAiSessions(activeId.value, sessions.value)
}

function exportSessions() {
    const list = sessions.value.map(session => {
        const source = session.id === activeId.value ? chat.messages.value : session.messages

        return {
            id: session.id,
            title: session.title,
            updatedAt: session.updatedAt,
            messages: (source || []).map(message => ({
                role: message.role,
                parts: (message.parts || []).map(part => {
                    if (part.type === 'file') return { type: 'text', text: '[图片]' }

                    if (message.role === 'user' && part.type === 'text') return { ...part, text: visibleUserText(part.text) }

                    return part
                })
            }))
        }
    }).filter(session => session.messages.some(message => message.parts?.length))

    const link = document.createElement('a')

    link.href = URL.createObjectURL(new Blob([JSON.stringify({ sessions: list }, null, 2)], { type: 'application/json' }))
    link.download = 'ai-sessions.json'
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

function showSession(session) {
    session.title = titleFromMessages(session.messages, session.title)
    chat.messages.value = cloneMessages(session.messages)
    expandedReasoning.value = new Set()
    openTools.value = new Set()
    chat.clearError()
    followTail.value = true
}

async function guard(keep, apply) {
    if (hold) return

    hold = true

    try {
        if (isBusy.value) await chat.stop()
        if (keep) remember()
        apply()
        saveAiSessions(activeId.value, sessions.value)
    }

    finally {
        hold = false
    }
}

function openSession(id) {
    if (id === activeId.value) return

    pendingDeleteId.value = ''

    const session = sessions.value.find(item => item.id === id)

    if (!session) return

    void guard(true, () => {
        activeId.value = id
        showSession(session)
    })
}

function createSession() {
    pendingDeleteId.value = ''
    void guard(true, () => {
        const session = createAiSession()

        sessions.value = [session, ...sessions.value]
        activeId.value = session.id
        showSession(session)
    })
}

function deleteSession(id) {
    if (pendingDeleteId.value !== id) {
        pendingDeleteId.value = id
        return
    }

    pendingDeleteId.value = ''

    if (id !== activeId.value) {
        sessions.value = sessions.value.filter(item => item.id !== id)
        saveAiSessions(activeId.value, sessions.value)
        return
    }

    void guard(false, () => {
        const next = sessions.value.filter(item => item.id !== id)
        const session = next[0] || createAiSession()

        sessions.value = next.length ? next : [session]
        activeId.value = session.id
        showSession(session)
    })
}

function startRename(session) {
    renamingId.value = session.id
    renameDraft.value = session.title
}

function commitRename() {
    const session = sessions.value.find(item => item.id === renamingId.value)

    renamingId.value = ''

    if (!session) return

    const title = renameDraft.value.trim()

    if (title) session.title = title

    saveAiSessions(activeId.value, sessions.value)
}

function sessionTime(value) {
    const date = new Date(value)
    const now = new Date()

    if (date.toDateString() === now.toDateString()) return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })

    return `${date.getMonth() + 1}/${date.getDate()}`
}

function toggleSessions() {
    showSettings.value = false
    showSkills.value = false
    showSessions.value = !showSessions.value
}

function toggleSkills() {
    showSettings.value = false
    showSessions.value = false
    showSkills.value = !showSkills.value
}

function pickSkill(id) {
    if (!id) {
        skillIds.value = []

        return
    }

    skillIds.value = skillIds.value.includes(id) ? skillIds.value.filter(item => item !== id) : [...skillIds.value, id]
}

function readDropEntry(entry) {
    if (!entry || entry.name === 'node_modules' || entry.name === '.git') return Promise.resolve([])

    if (entry.isFile) return new Promise(resolve => entry.file(file => {
        file.relativePath = String(entry.fullPath || file.name).replace(/^\//, '')
        resolve([file])
    }, () => resolve([])))

    return new Promise(resolve => {
        const reader = entry.createReader()
        const batch = []
        const finish = () => Promise.all(batch.map(readDropEntry)).then(groups => resolve(groups.flat()), () => resolve([]))
        const pull = () => reader.readEntries(entries => {
            if (!entries.length) {
                finish()

                return
            }

            batch.push(...entries)
            pull()
        }, finish)

        pull()
    })
}

async function filesFromDrop(event) {
    const entries = [...event.dataTransfer?.items || []].map(item => item.webkitGetAsEntry?.()).filter(Boolean)

    if (!entries.length) return [...event.dataTransfer?.files || []]

    const groups = await Promise.all(entries.map(readDropEntry))

    return groups.flat()
}

function skillDrag(event) {
    return [...event.dataTransfer?.types || []].includes('Files')
}

function onSkillDrag(event) {
    if (!skillDrag(event)) return

    event.preventDefault()
    skillOver.value = true
}

function onSkillLeave(event) {
    if (event.currentTarget.contains(event.relatedTarget)) return

    skillOver.value = false
}

async function onSkillDrop(event) {
    skillOver.value = false

    if (!skillDrag(event)) return

    event.preventDefault()

    const added = await addSkillFiles(await filesFromDrop(event))

    if (added.length) {
        showSettings.value = false
        showSessions.value = false
        showSkills.value = true
    }
}

async function addImages(files) {
    const list = [...files].filter(file => file?.type?.startsWith('image/'))
    const room = 3 - images.value.length

    imageError.value = ''

    if (!list.length) return

    if (room <= 0) {
        imageError.value = '最多 3 张图片'
        return
    }

    if (list.length > room) imageError.value = '最多 3 张图片'

    for (const file of list.slice(0, room)) {
        try {
            const image = await prepareImage(file)

            if (images.value.length >= 3) break

            images.value.push({ id: ++imageSeed, ...image })
        }

        catch (error) {
            imageError.value = error.message || '图片读取失败'
        }
    }
}

function onPaste(event) {
    const files = imageFiles(event.clipboardData)

    if (!files.length) return

    event.preventDefault()
    void addImages(files)
}

function onPick(event) {
    void addImages(event.target.files || [])
    event.target.value = ''
}

function removeImage(id) {
    images.value = images.value.filter(image => image.id !== id)
}

async function send() {
    const text = draft.value.trim()
    const files = images.value.map(image => ({
        type: 'file',
        mediaType: image.mediaType,
        filename: image.name,
        url: image.url
    }))

    if ((!text && !files.length) || isBusy.value || composing) return

    draft.value = ''
    images.value = []
    imageError.value = ''
    showPrompts.value = false
    followTail.value = true
    await chat.sendMessage(files.length ? (text ? { text, files } : { files }) : { text })
}

function onSkill(event) {
    const files = [...event.target.files || []]

    event.target.value = ''

    if (files.length) addSkillFiles(files)
}

function deleteSkill(id) {
    removeSkill(id)
    skillIds.value = skillIds.value.filter(item => item !== id)
}

async function stop() {
    await chat.stop()
}

function clear() {
    if (isBusy.value || !chat.messages.value.length) return

    chat.messages.value = []
    expandedReasoning.value = new Set()
    openTools.value = new Set()
    chat.clearError()
    remember()
}

function copyKey(message, part) {
    return `${message.id}:${part.key}`
}

function copySource(part) {
    if (String(part.type).startsWith('tool-')) return part.input || part.output

    return part.text
}

async function copyPart(key, text) {
    if (!text) return

    try {
        await navigator.clipboard.writeText(text)
    }

    catch {
        return
    }

    copiedId.value = key
    window.setTimeout(() => {
        if (copiedId.value === key) copiedId.value = ''
    }, 1200)
}

function loadConfig() {
    const config = getBrowserChatConfig({ apiKey: props.apiKey, baseUrl: props.baseUrl, model: props.model })

    configForm.model = config.model || DEFAULT_MODEL
    configForm.apiKey = config.apiKey || ''
    configForm.baseUrl = config.baseUrl || DEFAULT_BASE_URL

    try {
        const effort = JSON.parse(localStorage.getItem(CONFIG_STORAGE_KEY) || '')?.effort

        configForm.effort = reasoningChoices(configForm.baseUrl, configForm.model).includes(effort) ? effort : ''
    }

    catch {
        configForm.effort = ''
    }
}

function saveConfig() {
    configForm.model = configForm.model.trim() || DEFAULT_MODEL
    configForm.baseUrl = configForm.baseUrl.trim().replace(/\/$/, '') || DEFAULT_BASE_URL

    const apiKey = configForm.apiKey.trim()
    const effort = reasoningChoices(configForm.baseUrl, configForm.model).includes(configForm.effort) ? configForm.effort : ''

    configForm.effort = effort

    localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify({
        model: configForm.model,
        apiKey,
        baseUrl: configForm.baseUrl,
        effort,
        keys: { ...readProviderKeys(), [configForm.baseUrl]: apiKey } // 每个服务地址各存一份 Key，切换服务时取回
    }))

    if (apiKey) localStorage.setItem(LEGACY_API_KEY, apiKey)
    else localStorage.removeItem(LEGACY_API_KEY)

    localStorage.setItem(LEGACY_MODEL_KEY, configForm.model)
    localStorage.setItem(LEGACY_BASE_URL_KEY, configForm.baseUrl)
}

function readProviderKeys() {
    try {
        return JSON.parse(localStorage.getItem(CONFIG_STORAGE_KEY) || '')?.keys || {}
    }

    catch {
        return {}
    }
}

function setProvider(baseUrl) {
    const next = AI_PROVIDERS.find(item => item.baseUrl === baseUrl)

    if (!next) return

    saveConfig()

    configForm.baseUrl = next.baseUrl
    configForm.model = next.models[0]
    configForm.apiKey = readProviderKeys()[next.baseUrl] || next.apiKey || ''

    saveConfig()
}

/* 用户还没填过 Key 时，默认用内置 Key 的免费服务 */
function setDefaultProvider() {
    const free = AI_PROVIDERS.find(item => item.apiKey)

    loadConfig()

    if (!configForm.apiKey && free) setProvider(free.baseUrl)
}

function toggleSettings() {
    showSettings.value = !showSettings.value

    if (showSettings.value) {
        showSessions.value = false
        showSkills.value = false
        loadConfig()
    }
}

function onKeydown(event) {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing || composing || event.keyCode === 229) return

    event.preventDefault()
    void send()
}

function reasoningKey(messageId, partKey) {
    return `${messageId}-${partKey}`
}

function reasoningOpen(key) {
    return expandedReasoning.value.has(key) || key === liveReasoningKey.value
}

function toolOpen(key) {
    return openTools.value.has(key)
}

function onToolToggle(key, event) {
    const next = new Set(openTools.value)

    if (event.currentTarget.open) next.add(key)
    else next.delete(key)

    openTools.value = next
}

function toggleReasoning(key) {
    if (key === liveReasoningKey.value) return

    const next = new Set(expandedReasoning.value)

    if (next.has(key)) next.delete(key)
    else next.add(key)

    expandedReasoning.value = next
}

function onHide() {
    if (document.visibilityState === 'hidden' && !hold) remember()
}

watch(isBusy, (busy, previous) => {
    if (hold || previous === undefined) return
    if (previous !== busy) remember()
})

onMounted(() => {
    setDefaultProvider()

    const stored = loadAiSessions()

    sessions.value = stored.sessions
    activeId.value = stored.activeId

    const session = sessions.value.find(item => item.id === stored.activeId)

    if (session?.messages.length) showSession(session)

    if (!hasSavedPlace) place.value = defaultPlace(preferredSize.width, preferredSize.height)

    fitViewport()
    window.addEventListener('resize', resizeListener)
    window.visualViewport?.addEventListener('resize', resizeListener)
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('beforeunload', remember)
    loadConfig()
})

onBeforeUnmount(() => {
    if (!hold) remember()

    window.removeEventListener('resize', resizeListener)
    window.visualViewport?.removeEventListener('resize', resizeListener)
    document.removeEventListener('visibilitychange', onHide)
    window.removeEventListener('beforeunload', remember)
    stopResize()
    stopDrag()
})
</script>

<template>
  <div class="ai-dock">
    <button v-if="!open" type="button" class="ai-dock-trigger" :style="{ right: `${triggerRight}px`, bottom: `50px` }" :aria-label="`打开${props.title}`" @click="open = true">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M5 6.6A2.4 2.4 0 0 1 7.4 4.2h9.2A2.4 2.4 0 0 1 19 6.6v6a2.4 2.4 0 0 1-2.4 2.4H9.1L5.4 18a.55.55 0 0 1-.9-.4V6.6Zm3.2 4.2a1 1 0 1 0 0-2 1 1 0 0 0 0 2Zm3.2 0a1 1 0 1 0 0-2 1 1 0 0 0 0 2Zm3.2 0a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z" /></svg>
    </button>

    <div
      v-else
      class="ai-dock-window"
      :class="{ 'is-resizing': resizing, 'is-dragging': dragging }"
      :style="{ left: `${place.x}px`, top: `${place.y}px`, width: `${size.width}px`, height: `${size.height}px` }"
    >
      <button
        v-for="edge in RESIZE_EDGES"
        :key="edge"
        type="button"
        class="ai-dock-resize"
        :class="`is-${edge}`"
        aria-label="调整 AI 助手窗口大小"
        @pointerdown="startResize($event, edge)"
        @pointermove="moveResize"
        @pointerup="stopResize"
        @pointercancel="stopResize"
        @lostpointercapture="stopResize"
      ></button>

      <section class="ai-chat" :aria-label="props.title" @dragover="onSkillDrag" @dragleave="onSkillLeave" @drop="onSkillDrop">
        <header
          class="ai-chat-header"
          @pointerdown="startDrag"
          @pointermove="moveDrag"
          @pointerup="stopDrag"
          @pointercancel="stopDrag"
          @lostpointercapture="stopDrag"
        >
          <strong>AI 助手</strong>
          <img class="visitor-badge" src="https://visitor-badge.laobi.icu/badge?page_id=ai_three_editor" alt="visitor badge" />
          <div class="ai-header-actions">
            <button type="button" class="ai-icon" :class="{ 'is-on': showSkills || pickedSkills.length }" title="技能" aria-label="技能" @click="toggleSkills">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5.5h10a1 1 0 0 1 1 1V19l-6-3.2L6 19V6.5a1 1 0 0 1 1-1Z" /></svg>
            </button>
            <button type="button" class="ai-icon" :class="{ 'is-on': showSessions }" title="会话" aria-label="会话" @click="toggleSessions">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" /><path d="M12 8v4l2.5 1.5" /></svg>
            </button>
            <button type="button" class="ai-icon" title="新会话" aria-label="新会话" @click="createSession">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6v12M6 12h12" /></svg>
            </button>
            <button type="button" class="ai-icon" :class="{ 'is-on': showSettings }" title="设置" aria-label="设置" @click="toggleSettings">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="M19.4 13.5a7.7 7.7 0 0 0 .1-1.5 7.7 7.7 0 0 0-.1-1.5l2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-2.6-1.5l-.4-2.6h-4l-.4 2.6a7.6 7.6 0 0 0-2.6 1.5l-2.4-1-2 3.4 2 1.6a7.7 7.7 0 0 0-.1 1.5 7.7 7.7 0 0 0 .1 1.5l-2 1.6 2 3.4 2.4-1a7.6 7.6 0 0 0 2.6 1.5l.4 2.6h4l.4-2.6a7.6 7.6 0 0 0 2.6-1.5l2.4 1 2-3.4-2-1.6Z" /></svg>
            </button>
            <button type="button" class="ai-icon" aria-label="收起 AI 助手" @click="open = false">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17" /></svg>
            </button>
          </div>
        </header>

        <div class="ai-chat-main">
          <template v-if="showSkills">
            <button type="button" class="ai-session-mask" aria-label="关闭技能" @click="showSkills = false"></button>
            <aside class="ai-skills" :class="{ 'is-over': skillOver }" aria-label="技能列表">
              <div class="ai-skills-bar">
                <strong>技能</strong>
                <span>拖拽上传</span>
                <button type="button" @click="skillInput?.click()">上传</button>
              </div>
              <div class="ai-skill-list">
                <button type="button" class="ai-skill" :class="{ 'is-active': !skillIds.length }" @click="pickSkill('')">
                  <span class="ai-skill-main">
                    <strong>自动调用</strong>
                    <small>不选则自动匹配，点选可多选</small>
                  </span>
                </button>
                <div v-for="skill in skills" :key="skill.id" class="ai-skill" :class="{ 'is-active': skillIds.includes(skill.id) }">
                  <button type="button" class="ai-skill-main" @click="pickSkill(skill.id)">
                    <strong>{{ skill.name }}</strong>
                    <small>{{ skill.description || '无描述' }}</small>
                  </button>
                  <button type="button" class="ai-session-delete" @click="deleteSkill(skill.id)">删除</button>
                </div>
              </div>
              <input ref="skillInput" type="file" accept=".md,text/markdown" multiple hidden @change="onSkill" />
            </aside>
          </template>

          <template v-if="showSessions">
            <button type="button" class="ai-session-mask" aria-label="关闭会话" @click="showSessions = false"></button>
            <aside class="ai-sessions" aria-label="会话列表">
              <div class="ai-sessions-bar">
                <button type="button" @click="createSession">新会话</button>
                <button type="button" @click="exportSessions">导出</button>
                <button type="button" :disabled="isBusy || !painted.length" @click="clear">清空</button>
              </div>
              <div class="ai-session-list">
                <div v-for="session in sessionList" :key="session.id" class="ai-session" :class="{ 'is-active': session.id === activeId }">
                  <div class="ai-session-main" role="button" tabindex="0" @click="openSession(session.id)" @dblclick.stop="startRename(session)" @keydown.enter.prevent="openSession(session.id)">
                    <input
                      v-if="renamingId === session.id"
                      v-model="renameDraft"
                      class="ai-session-rename"
                      @click.stop
                      @keydown.enter.prevent="commitRename"
                      @keydown.esc.prevent="renamingId = ''"
                      @blur="commitRename"
                      autofocus
                    />
                    <span v-else class="ai-session-title">{{ session.title }}</span>
                    <small>{{ sessionTime(session.updatedAt) }}</small>
                  </div>
                  <button type="button" class="ai-session-delete" :class="{ 'is-confirm': pendingDeleteId === session.id }" @click.stop="deleteSession(session.id)">{{ pendingDeleteId === session.id ? '确认' : '删除' }}</button>
                </div>
              </div>
            </aside>
          </template>

          <div class="ai-config-slot" :class="{ 'is-open': showSettings }" :inert="!showSettings">
            <div class="ai-config" aria-label="AI 配置">
              <div class="ai-config-provider">
                <select :value="provider?.baseUrl || ''" aria-label="AI 服务" :tabindex="showSettings ? 0 : -1" @change="setProvider($event.target.value)">
                  <option v-for="item in AI_PROVIDERS" :key="item.baseUrl" :value="item.baseUrl">{{ item.name }}</option>
                  <option value="">自定义</option>
                </select>
                <a v-if="provider?.keyUrl" :href="provider.keyUrl" target="_blank" rel="noopener" :tabindex="showSettings ? 0 : -1">获取 Key</a>
              </div>
              <input v-model="configForm.baseUrl" type="url" placeholder="https://api.deepseek.com/v1" autocomplete="url" :tabindex="showSettings ? 0 : -1" @change="saveConfig" />
              <input v-model="configForm.apiKey" type="password" placeholder="API Key" autocomplete="off" :tabindex="showSettings ? 0 : -1" @change="saveConfig" />
              <el-select v-model="configForm.model" class="ai-model-select" filterable allow-create default-first-option placeholder="模型名称" aria-label="模型名称" popper-class="ai-model-popper" :tabindex="showSettings ? 0 : -1" @change="saveConfig">
                <el-option v-for="modelName in modelOptions" :key="modelName" :label="modelName" :value="modelName" />
              </el-select>
              <select v-if="effortChoices.length" v-model="configForm.effort" aria-label="推理强度" :tabindex="showSettings ? 0 : -1" @change="saveConfig">
                <option value="">默认</option>
                <option v-for="effort in effortChoices" :key="effort" :value="effort">{{ effort }}</option>
              </select>
            </div>
          </div>

          <div class="ai-chat-content">
              <div ref="list" class="ai-chat-list" role="log" aria-label="对话记录" aria-live="off" :aria-busy="isBusy" @scroll="onScroll">
                <div v-if="!painted.length" class="ai-empty">
                  <span class="ai-empty-mark" aria-hidden="true">
                    <svg viewBox="0 0 24 24"><path d="M6 16.5V7.8A2.8 2.8 0 0 1 8.8 5h6.4A2.8 2.8 0 0 1 18 7.8v5.2a2.8 2.8 0 0 1-2.8 2.8H9.2L6 18.4Z" /></svg>
                  </span>
                  <strong>想做什么场景？</strong>
                  <p>建议这样说：「先分析当前场景，再给两套方案并执行其一」「只改选中球体材质，不新增对象」</p>
                </div>

                <article v-for="(message, messageIndex) in painted" :key="message.id" class="ai-turn" :class="message.role">
                  <div v-if="message.role === 'user'" class="ai-bubble user">
                    <template v-for="part in message.parts" :key="`${message.id}-${part.key}`">
                      <img v-if="part.type === 'file' && part.url" class="ai-shot" :src="part.url" alt="" />
                      <span v-else-if="part.type === 'text'">{{ part.text }}</span>
                    </template>
                  </div>
                  <div v-else class="ai-assistant">
                    <template v-for="(part, index) in message.parts" :key="`${message.id}-${part.key}`">
                      <div
                        v-if="part.type === 'reasoning' && part.text"
                        class="ai-reasoning"
                        :class="{ 'is-live': reasoningKey(message.id, part.key) === liveReasoningKey, 'is-tail': messageIndex === painted.length - 1 && index === message.parts.length - 1 }"
                      >
                        <div class="ai-reasoning-summary">
                          <button type="button" class="ai-reasoning-toggle" @click="toggleReasoning(reasoningKey(message.id, part.key))">
                            <i aria-hidden="true"></i>
                            <span>思考</span>
                          </button>
                          <em v-if="reasoningKey(message.id, part.key) === liveReasoningKey">进行中</em>
                          <button v-if="reasoningOpen(reasoningKey(message.id, part.key))" type="button" class="ai-copy" :class="{ 'is-copied': copiedId === copyKey(message, part) }" :aria-label="copiedId === copyKey(message, part) ? '已复制' : '复制思考'" :title="copiedId === copyKey(message, part) ? '已复制' : '复制思考'" @click="copyPart(copyKey(message, part), part.text)"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="11" height="11" rx="2" /><path d="M6 15.5V6.5A1.5 1.5 0 0 1 7.5 5H16" /></svg></button>
                        </div>
                        <div v-if="reasoningOpen(reasoningKey(message.id, part.key))" class="ai-reasoning-body">
                          <div v-if="part.html" class="ai-markdown" v-html="part.html"></div>
                          <div v-else class="ai-plain">{{ part.text }}</div>
                        </div>
                      </div>
                      <div v-else-if="part.type === 'text' && part.text" class="ai-answer" :class="{ 'is-plain': !part.html }">
                        <div v-if="part.html" class="ai-markdown" v-html="part.html"></div>
                        <div v-else class="ai-plain">{{ part.text }}<i v-if="isBusy && messageIndex === painted.length - 1 && index === message.parts.length - 1" class="ai-caret"></i></div>
                      </div>
                      <details v-else-if="part.type.startsWith('tool-')" class="ai-tool" @toggle="onToolToggle(copyKey(message, part), $event)">
                        <summary>
                          <i aria-hidden="true"></i>
                          <strong>{{ part.toolName }}</strong>
                          <span>{{ part.status }}</span>
                          <button v-if="toolOpen(copyKey(message, part)) && copySource(part)" type="button" class="ai-copy" :class="{ 'is-copied': copiedId === copyKey(message, part) }" :aria-label="copiedId === copyKey(message, part) ? '已复制' : '复制参数'" :title="copiedId === copyKey(message, part) ? '已复制' : '复制参数'" @click.stop.prevent="copyPart(copyKey(message, part), copySource(part))"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="11" height="11" rx="2" /><path d="M6 15.5V6.5A1.5 1.5 0 0 1 7.5 5H16" /></svg></button>
                        </summary>
                        <pre v-if="part.input">{{ part.input }}</pre>
                        <pre v-if="part.output">{{ part.output }}</pre>
                      </details>
                    </template>
                  </div>
                </article>
                <p v-if="chatError" class="ai-submit-error" role="alert">{{ chatError.message }}</p>
              </div>
              <button v-if="!followTail && painted.length" type="button" class="ai-latest" @click="scrollToBottom">回到最新</button>
            </div>

            <form class="ai-composer" aria-label="发送消息" @submit.prevent="send" @paste="onPaste">
              <div v-if="pickedSkills.length" class="ai-skill-use">
                <button type="button" @click="toggleSkills">{{ pickedSkills.map(skill => skill.name).join('、') }}</button>
                <button type="button" aria-label="改为自动调用" @click="skillIds = []">×</button>
              </div>
              <div v-if="images.length" class="ai-image-drafts">
                <figure v-for="image in images" :key="image.id" class="ai-image-draft">
                  <img :src="image.url" alt="" />
                  <button type="button" aria-label="移除图片" @click="removeImage(image.id)">×</button>
                </figure>
              </div>
              <p v-if="imageError" class="ai-submit-error">{{ imageError }}</p>
              <div v-if="showPrompts" class="ai-prompts">
                <button v-for="item in promptList" :key="item" type="button" @click="usePrompt(item)">{{ item }}</button>
              </div>
              <div class="ai-composer-row">
                <textarea
                  v-model="draft"
                  rows="1"
                  placeholder="说说你想要的效果，我会像 Three.js 大师…"
                  spellcheck="false"
                  @keydown="onKeydown"
                  @compositionstart="composing = true"
                  @compositionend="composing = false"
                ></textarea>
                <button type="button" class="ai-icon" :class="{ 'is-on': showPrompts }" :title="showPrompts ? '下十条' : '常用提示'" :aria-label="showPrompts ? '下十条' : '常用提示'" @click="showNextPrompts">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4.5 13.2 8 17 9.2 13.2 10.4 12 14l-1.2-3.6L7 9.2 10.8 8Z" /><path d="M17.5 13.5 18.2 15.4 20 16.1 18.2 16.8 17.5 18.7 16.8 16.8 15 16.1 16.8 15.4Z" /></svg>
                </button>
                <button type="button" class="ai-icon" title="粘贴或选择图片" aria-label="选择图片" @click="fileInput?.click()">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="14" rx="2" /><circle cx="9" cy="10" r="1.4" /><path d="m8 16 2.4-2.4a1 1 0 0 1 1.4 0L16 17" /></svg>
                </button>
                <input ref="fileInput" type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden @change="onPick" />
                <button v-if="isBusy" type="button" class="ai-send" aria-label="停止" @click="stop">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="8" height="8" rx="1" /></svg>
                </button>
                <button v-else type="submit" class="ai-send" aria-label="发送" :disabled="!draft.trim() && !images.length">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 17V7M7.5 11.5 12 7l4.5 4.5" /></svg>
                </button>
              </div>
            </form>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.ai-dock {
  font-family: "Segoe UI", "Microsoft YaHei", sans-serif;
}

.ai-dock-trigger {
  position: fixed;
  bottom: 16px;
  z-index: 4000;
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  border: 0;
  border-radius: 50%;
  background: var(--accent-color);
  box-shadow: 0 8px 20px rgb(64 158 255 / 42%);
  color: #fff;
  cursor: pointer;
}

.ai-dock-trigger svg { width: 22px; height: 22px; }
.ai-dock-trigger:hover { filter: brightness(1.08); }

.ai-dock-window {
  position: fixed;
  z-index: 4000;
  overflow: hidden;
  border: 1px solid #2b2b2b;
  border-radius: 10px;
  background: #1c1c1c;
  box-shadow: 0 18px 48px rgb(0 0 0 / 48%);
  color: var(--text-primary);
  user-select: text;
}

.ai-dock-window.is-dragging,
.ai-dock-window.is-resizing { user-select: none; }

.ai-dock-resize {
  position: absolute;
  z-index: 5;
  padding: 0;
  border: 0;
  background: transparent;
}

.ai-dock-resize:focus,
.ai-dock-resize:focus-visible { outline: none; }

.ai-dock-resize.is-n,
.ai-dock-resize.is-s { right: 10px; left: 10px; height: 6px; cursor: ns-resize; }
.ai-dock-resize.is-n { top: 0; }
.ai-dock-resize.is-s { bottom: 0; }
.ai-dock-resize.is-e,
.ai-dock-resize.is-w { top: 10px; bottom: 10px; width: 6px; cursor: ew-resize; }
.ai-dock-resize.is-e { right: 0; }
.ai-dock-resize.is-w { left: 0; }
.ai-dock-resize.is-nw,
.ai-dock-resize.is-ne,
.ai-dock-resize.is-sw,
.ai-dock-resize.is-se { width: 12px; height: 12px; }
.ai-dock-resize.is-nw { top: 0; left: 0; cursor: nwse-resize; }
.ai-dock-resize.is-se { right: 0; bottom: 0; cursor: nwse-resize; }
.ai-dock-resize.is-ne { top: 0; right: 0; cursor: nesw-resize; }
.ai-dock-resize.is-sw { bottom: 0; left: 0; cursor: nesw-resize; }

.ai-chat {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: #1c1c1c;
  font-size: 13px;
  line-height: 1.65;
}

.ai-chat-header {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: space-between;
  height: 46px;
  padding: 0 8px 0 16px;
  cursor: grab;
  user-select: none;
  touch-action: none;
}

.ai-dock-window.is-dragging .ai-chat-header { cursor: grabbing; }

.ai-chat-header strong {
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 0.2px;
}

.ai-chat-header .visitor-badge {
  height: 18px;
  margin-right: auto;
  margin-left: 8px;
  border-radius: 3px;
  pointer-events: none;
  user-select: none;
}

.ai-header-actions { display: flex; align-items: center; }

.ai-icon,
.ai-send,
.ai-copy,
.ai-latest,
.ai-sessions button,
.ai-skills button,
.ai-skill-use button,
.ai-reasoning-toggle,
.ai-image-draft button {
  border: 0;
  background: transparent;
  color: #9aa0a8;
  font: inherit;
  cursor: pointer;
}

.ai-icon {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border-radius: 8px;
}

.ai-icon svg,
.ai-send svg {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.7;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.ai-icon:hover { background: #262626; color: #e8e8e8; }
.ai-icon.is-on,
.ai-icon.is-on:hover { color: var(--accent-color); }
button:disabled { cursor: default; opacity: 0.35; }
button:focus-visible { outline: 2px solid var(--accent-color); outline-offset: -2px; }
textarea:focus,
textarea:focus-visible,
input:focus,
input:focus-visible { outline: none; }

.ai-chat-main {
  position: relative;
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}

.ai-config-slot {
  position: absolute;
  top: 0;
  right: 0;
  left: 0;
  z-index: 4;
  max-height: 0;
  overflow: hidden;
  background: #1c1c1c;
}

.ai-config-slot.is-open {
  max-height: none;
  border-bottom: 1px solid #2b2b2b;
  box-shadow: 0 14px 28px rgb(0 0 0 / 32%);
}

.ai-config {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 2px 14px 12px;
}

.ai-config-provider {
  display: flex;
  align-items: center;
  gap: 10px;
}

.ai-config-provider a {
  flex: none;
  color: #6aa8ff;
  font-size: 13px;
  text-decoration: none;
}

.ai-model-select {
  width: 100%;
}

.ai-model-select :deep(.el-select__wrapper) {
  min-height: 36px;
  background: #141414;
  box-shadow: 0 0 0 1px #333 inset;
}

:global(.ai-model-popper) {
  z-index: 4200 !important;
}

.ai-config select,
.ai-config input,
.ai-session-rename {
  width: 100%;
  height: 36px;
  padding: 0 12px;
  border: 1px solid #333;
  border-radius: 6px;
  background: #141414;
  color: #d5d8de;
  font: inherit;
  font-size: 13px;
}

.ai-config input::placeholder,
textarea::placeholder { color: #6f747c; }

.ai-session-mask {
  position: absolute;
  inset: 0;
  z-index: 2;
  border: 0;
  background: rgb(0 0 0 / 36%);
  cursor: pointer;
}

.ai-sessions {
  position: absolute;
  top: 8px;
  bottom: 8px;
  left: 8px;
  z-index: 3;
  display: flex;
  flex-direction: column;
  width: 220px;
  overflow: hidden;
  border: 1px solid #2e2e2e;
  border-radius: 12px;
  background: #171717;
  box-shadow: 12px 0 32px rgb(0 0 0 / 28%);
}

.ai-sessions-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 40px;
  padding: 0 8px;
  border-bottom: 1px solid #2e2e2e;
}

.ai-sessions-bar button { height: 26px; padding: 0 8px; border-radius: 6px; font-size: 12px; }
.ai-sessions-bar button:first-child { color: var(--accent-color); }
.ai-sessions-bar button:hover:not(:disabled) { background: #262626; }

.ai-session-list { flex: 1; min-height: 0; overflow: auto; padding: 6px; }

.ai-session {
  display: flex;
  align-items: center;
  margin-bottom: 4px;
  border-radius: 8px;
}

.ai-session.is-active { background: #242424; box-shadow: inset 2px 0 0 var(--accent-color); }

.ai-session-main {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: flex-start;
  min-width: 0;
  padding: 7px 8px;
  text-align: left;
  cursor: pointer;
}

.ai-session-title {
  width: 100%;
  overflow: hidden;
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ai-session small { color: #6f747c; font-size: 10px; }
.ai-session-rename { height: 24px; padding: 0 6px; font-size: 12px; }

.ai-session-delete {
  flex-shrink: 0;
  height: 22px;
  margin-right: 6px;
  padding: 0 6px;
  border-radius: 4px;
  color: var(--danger-color);
  font-size: 11px;
}

.ai-session-delete.is-confirm,
.ai-session-delete:hover { background: var(--danger-subtle); }

.ai-chat-content { position: relative; flex: 1; min-height: 0; }

.ai-chat-list {
  height: 100%;
  overflow: auto;
  overscroll-behavior: contain;
  padding: 8px 16px 2px;
}

.ai-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  padding: 12px 18px;
  text-align: center;
}

.ai-empty-mark {
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  margin-bottom: 16px;
  border: 1px solid #2c2c2c;
  border-radius: 10px;
  background: #161616;
  color: var(--accent-color);
}

.ai-empty-mark svg { width: 22px; height: 22px; fill: currentColor; }

.ai-empty strong { font-size: 16px; font-weight: 650; }
.ai-empty p { max-width: 280px; margin: 10px 0 0; color: #8b9098; font-size: 12px; line-height: 1.7; }

.ai-turn { margin-bottom: 16px; }
.ai-turn:last-of-type { margin-bottom: 2px; }
.ai-turn.user { display: flex; justify-content: flex-end; }

.ai-bubble.user {
  max-width: 86%;
  padding: 8px 12px;
  border: 1px solid color-mix(in srgb, var(--accent-color) 35%, #2e2e2e);
  border-radius: 12px 12px 4px 12px;
  background: color-mix(in srgb, var(--accent-color) 14%, #1c1c1c);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.ai-assistant { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; }
.ai-answer { align-self: stretch; max-width: 100%; overflow-wrap: anywhere; }
.ai-plain { white-space: pre-wrap; }

.ai-caret {
  display: inline-block;
  width: 7px;
  height: 1em;
  margin-left: 2px;
  vertical-align: text-bottom;
  background: var(--accent-color);
  animation: ai-caret 1s steps(1) infinite;
}

@keyframes ai-caret { 50% { opacity: 0; } }

.ai-reasoning {
  align-self: stretch;
  overflow: hidden;
  border: 1px solid #2e2e2e;
  border-radius: 10px;
  background: #171717;
}

.ai-reasoning.is-live { border-color: color-mix(in srgb, var(--accent-color) 50%, #2e2e2e); }

.ai-reasoning-summary {
  display: flex;
  align-items: center;
  gap: 7px;
  width: 100%;
  height: 32px;
  padding: 0 10px;
  font-size: 12px;
}

.ai-reasoning-toggle {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 7px;
  min-width: 0;
  height: 32px;
  padding: 0;
  text-align: left;
}

.ai-reasoning-summary i,
.ai-tool summary i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--accent-color);
}

.ai-reasoning.is-live .ai-reasoning-summary i { animation: ai-caret 1s steps(1) infinite; }
.ai-reasoning-summary em,
.ai-reasoning-summary .ai-copy { margin-left: auto; }
.ai-reasoning-summary em { color: var(--accent-color); font-style: normal; font-size: 11px; }
.ai-reasoning-summary em + .ai-copy { margin-left: 6px; }

.ai-reasoning-body {
  max-height: 220px;
  margin: 0 10px 10px;
  overflow: auto;
  color: #b7bcc4;
  font-size: 12px;
  line-height: 1.7;
}

.ai-markdown :deep(p) { margin: 0 0 8px; }
.ai-markdown :deep(p:last-child) { margin-bottom: 0; }
.ai-markdown :deep(ul),
.ai-markdown :deep(ol) { margin: 0 0 8px; padding-left: 18px; }
.ai-markdown :deep(pre) { max-width: 100%; margin: 8px 0 0; padding: 8px; overflow: auto; border-radius: 6px; background: #111; }
.ai-markdown :deep(code) { padding: 1px 4px; border-radius: 4px; background: #111; font: 0.92em/1.5 ui-monospace, Consolas, monospace; }
.ai-markdown :deep(pre code) { padding: 0; background: transparent; }
.ai-markdown :deep(a) { color: var(--accent-color); }

.ai-tool {
  align-self: stretch;
  padding: 6px 10px;
  border-radius: 10px;
  background: #171717;
  font-size: 12px;
}

.ai-tool summary { display: flex; align-items: center; gap: 7px; cursor: pointer; list-style: none; }
.ai-tool summary::-webkit-details-marker { display: none; }
.ai-tool summary span { margin-left: auto; color: #8b9098; font-size: 11px; }
.ai-tool summary .ai-copy { flex-shrink: 0; margin-left: 6px; }
.ai-tool pre { max-height: 140px; margin: 8px 0 0; overflow: auto; color: #b7bcc4; font: 11px/1.5 ui-monospace, Consolas, monospace; white-space: pre-wrap; }

.ai-copy {
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  padding: 0;
  color: #8b9098;
}

.ai-copy svg { width: 13px; height: 13px; fill: none; stroke: currentColor; stroke-width: 1.7; }
.ai-copy:hover,
.ai-copy.is-copied { color: var(--accent-color); }

.ai-latest {
  position: absolute;
  bottom: 10px;
  left: 50%;
  padding: 4px 12px;
  border: 1px solid #2e2e2e;
  border-radius: 99px;
  background: #1c1c1c;
  box-shadow: 0 6px 16px rgb(0 0 0 / 35%);
  font-size: 11px;
  transform: translateX(-50%);
}

.ai-skills {
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 3;
  display: flex;
  flex-direction: column;
  width: 248px;
  max-height: min(360px, calc(100% - 16px));
  overflow: hidden;
  border: 1px solid #2e2e2e;
  border-radius: 12px;
  background: #171717;
  box-shadow: 0 16px 32px rgb(0 0 0 / 36%);
}

.ai-skills-bar {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: space-between;
  height: 40px;
  padding: 0 8px 0 12px;
  border-bottom: 1px solid #2e2e2e;
}

.ai-skills.is-over { border-color: var(--accent-color); }
.ai-skills-bar strong { font-size: 12px; font-weight: 600; }
.ai-skills-bar span { margin-left: auto; color: #6f747c; font-size: 11px; }
.ai-skills.is-over .ai-skills-bar span { color: var(--accent-color); }
.ai-skills-bar button { height: 26px; margin-left: 6px; padding: 0 8px; border-radius: 6px; color: var(--accent-color); font-size: 12px; }
.ai-skills-bar button:hover { background: #262626; }

.ai-skill-list { min-height: 0; overflow: auto; padding: 6px; }

.ai-skill {
  display: flex;
  align-items: center;
  width: 100%;
  margin-bottom: 4px;
  border-radius: 8px;
  text-align: left;
}

.ai-skill:hover { background: #222; }
.ai-skill.is-active,
.ai-skill.is-active:hover { background: #242424; box-shadow: inset 2px 0 0 var(--accent-color); }
.ai-skills .ai-session-delete { color: var(--danger-color); }

.ai-skill-main {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: flex-start;
  min-width: 0;
  padding: 7px 8px;
  color: #e6e8eb;
  text-align: left;
}

.ai-skill-main strong {
  width: 100%;
  overflow: hidden;
  font-size: 12px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ai-skill-main small {
  width: 100%;
  overflow: hidden;
  color: #6f747c;
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ai-skill-use {
  display: flex;
  align-items: center;
  gap: 2px;
  width: fit-content;
  max-width: 100%;
  margin: 0 0 8px 2px;
  padding: 2px 4px 2px 10px;
  border: 1px solid color-mix(in srgb, var(--accent-color) 40%, #2e2e2e);
  border-radius: 99px;
  background: color-mix(in srgb, var(--accent-color) 12%, #1c1c1c);
  color: var(--accent-color);
  font-size: 12px;
}

.ai-skill-use button:first-child {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ai-skill-use button:last-child { width: 22px; height: 22px; border-radius: 50%; font-size: 14px; }
.ai-skill-use button:last-child:hover { background: #262626; }

.ai-composer {
  position: relative;
  flex-shrink: 0;
  margin: 0 12px 12px;
}

.ai-prompts {
  position: absolute;
  right: 0;
  bottom: calc(100% + 8px);
  left: 0;
  z-index: 2;
  display: flex;
  flex-direction: column;
  gap: 2px;
  max-height: 360px;
  overflow: auto;
  padding: 6px;
  border: 1px solid #333;
  border-radius: 10px;
  background: #1c1c1c;
  box-shadow: 0 12px 28px rgb(0 0 0 / 36%);
}

.ai-prompts button {
  width: 100%;
  padding: 7px 8px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: #d5d8de;
  font: inherit;
  font-size: 12px;
  line-height: 1.45;
  text-align: left;
  cursor: pointer;
}

.ai-prompts button:hover { background: #262626; color: #fff; }

.ai-composer-row {
  display: flex;
  align-items: flex-end;
  gap: 2px;
  min-height: 48px;
  padding: 6px 6px 6px 14px;
  border: 1px solid #3a3a3a;
  border-radius: 10px;
  background: #141414;
}

textarea {
  display: block;
  flex: 1;
  width: 100%;
  min-height: 24px;
  max-height: 96px;
  padding: 8px 0;
  border: 0;
  resize: none;
  background: transparent;
  color: #e6e8eb;
  font: inherit;
}

.ai-send {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 32px;
  height: 32px;
  margin-bottom: 1px;
  border: 1px solid #3a3a3a;
  border-radius: 50%;
  color: #d5d8de;
}

.ai-send:not(:disabled):hover { border-color: var(--accent-color); color: var(--accent-color); }
.ai-submit-error { margin: 0 0 8px; color: var(--danger-color); font-size: 12px; }

.ai-image-drafts { display: flex; gap: 8px; margin-bottom: 8px; }
.ai-image-draft { position: relative; width: 64px; margin: 0; }

.ai-image-draft img,
.ai-shot {
  display: block;
  max-width: 100%;
  border: 1px solid #333;
  border-radius: 8px;
}

.ai-image-draft img { width: 64px; height: 48px; object-fit: cover; }
.ai-shot { max-height: 160px; margin-bottom: 6px; object-fit: contain; background: rgb(0 0 0 / 25%); }

.ai-image-draft button {
  position: absolute;
  top: -6px;
  right: -6px;
  width: 16px;
  height: 16px;
  padding: 0;
  border-radius: 50%;
  background: #1c1c1c;
  color: #e8e8e8;
  font-size: 12px;
  line-height: 16px;
}

@media (max-width: 720px) {
  .ai-sessions { width: min(220px, calc(100% - 24px)); }
}
</style>
