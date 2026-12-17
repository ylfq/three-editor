import { ref } from 'vue'

/* 本地技能：上传的 Markdown，自动匹配或指定多份 */

const KEY = 'THREE_EDITOR_AI_SKILLS'
const ID_KEY = 'THREE_EDITOR_AI_SKILL'
const MARK = '\n---\n【用户】\n'
const PICKED_LEAD = '本次只按下面这些技能执行。'
const AUTO_LEAD = '任务与技能描述匹配时，按对应技能正文执行。'

function firstLine(text) {
    return String(text || '').split('\n').map(line => line.trim()).find(line => line && !line.startsWith('#'))?.slice(0, 80) || ''
}

function readDescription(meta) {
    const lines = meta.split(/\r?\n/)
    const index = lines.findIndex(line => /^description:/.test(line))

    if (index < 0) return ''

    const inline = lines[index].slice(lines[index].indexOf(':') + 1).trim()

    if (inline && !/^[>|][+-]?$/.test(inline)) return inline.replace(/^['"]|['"]$/g, '')

    const parts = []

    for (let i = index + 1; i < lines.length; i++) {
        if (lines[i] && !/^\s/.test(lines[i])) break

        if (lines[i].trim()) parts.push(lines[i].trim())
    }

    return parts.join(' ')
}

function tidySkill(skill) {
    if (skill.description && !/^[>|][+-]?$/.test(skill.description.trim())) return skill

    return { ...skill, description: firstLine(skill.content) }
}

function readSkills() {
    try {
        const list = JSON.parse(localStorage.getItem(KEY) || '[]')

        if (!Array.isArray(list)) return []

        const next = list.map(tidySkill)

        if (next.some((skill, index) => skill !== list[index])) {
            try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* 写入失败不影响读取 */ }
        }

        return next
    }

    catch {
        return []
    }
}

export const skills = ref(readSkills())

function saveSkills() {
    try { localStorage.setItem(KEY, JSON.stringify(skills.value)) } catch { /* 配额不足时放弃本次写入 */ }
}

let skillSeed = 0

export function registerSkill(name, description, content) {
    const prev = skills.value.find(skill => skill.name === name)
    const skill = { id: prev?.id || `k${(Date.now() + skillSeed).toString(36)}`, name, description, content }

    skillSeed += 1
    skills.value = prev ? skills.value.map(item => item.name === name ? skill : item) : [...skills.value, skill]
    saveSkills()

    return skill
}

export function removeSkill(id) {
    skills.value = skills.value.filter(skill => skill.id !== id)
    saveSkills()
}

function parseSkill(fileName, text) {
    const source = String(text || '').replace(/^\uFEFF/, '')
    const meta = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/)
    let name = fileName.replace(/\.md$/i, '')
    let description = ''
    let content = source.trim()

    if (meta) {
        name = meta[1].match(/^name:\s*(.+)$/m)?.[1]?.trim().replace(/^['"]|['"]$/g, '') || name
        description = readDescription(meta[1])
        content = source.slice(meta[0].length).trim()
    }

    if (!description) description = firstLine(content)

    return { name, description, content }
}

function folderName(file) {
    const parts = String(file.relativePath || file.webkitRelativePath || '').split('/').filter(Boolean)

    return parts.length > 1 ? parts.at(-2) : ''
}

export async function addSkillFile(file) {
    const skill = parseSkill(file.name, await file.text())
    const name = /^skills?$/i.test(skill.name) ? folderName(file) || skill.name : skill.name

    return registerSkill(name, skill.description, skill.content)
}

function skillFiles(files) {
    const list = [...files].filter(file => /\.md$/i.test(file.name))
    const named = list.filter(file => /^skill\.md$/i.test(file.name))

    return named.length ? named : list
}

export async function addSkillFiles(files) {
    const added = []

    for (const file of skillFiles(files)) {
        try { added.push(await addSkillFile(file)) } catch { /* 单个文件读失败就跳过 */ }
    }

    return added
}

export function readSkillIds() {
    let raw = ''

    try { raw = localStorage.getItem(ID_KEY) || '' } catch { return [] }

    if (!raw) return []

    try {
        const parsed = JSON.parse(raw)

        if (Array.isArray(parsed)) return parsed.filter(id => typeof id === 'string')
    }

    catch { /* 旧数据是单个 id */ }

    return [raw]
}

export function saveSkillIds(ids) {
    try { localStorage.setItem(ID_KEY, JSON.stringify(ids)) } catch { /* 配额不足时放弃本次写入 */ }
}

export function skillPrompt(ids) {
    const picked = skills.value.filter(skill => (ids || []).includes(skill.id))
    const list = picked.length ? picked : (ids || []).length ? [] : skills.value

    if (!list.length) return ''

    const lead = picked.length ? PICKED_LEAD : AUTO_LEAD

    return [lead, ...list.map(skill => `## ${skill.name}\n${skill.description}\n${skill.content}`)].join('\n\n')
}

function withSkill(text, ids) {
    const extra = skillPrompt(ids)

    if (!extra || !text) return text

    return `${extra}${MARK}${text}`
}

export function visibleUserText(text) {
    const source = String(text || '')

    if (!source.startsWith(PICKED_LEAD) && !source.startsWith(AUTO_LEAD)) return source

    const at = source.indexOf(MARK)

    return at >= 0 ? source.slice(at + MARK.length) : source
}

function plainOrSkill(text, ids) {
    const plain = visibleUserText(text)

    return ids ? withSkill(plain, ids) : plain
}

function mapContent(content, ids) {
    if (typeof content === 'string') return plainOrSkill(content, ids)

    if (!Array.isArray(content)) return content

    let used = false

    return content.map(part => {
        if (part?.type !== 'text' || typeof part.text !== 'string') return part

        const text = plainOrSkill(part.text, !used ? ids : null)

        if (ids && visibleUserText(part.text)) used = true

        return text === part.text ? part : { ...part, text }
    })
}

function contentHasMark(content) {
    if (typeof content === 'string') return content.includes(MARK)

    if (!Array.isArray(content)) return false

    return content.some(part => part?.type === 'text' && typeof part.text === 'string' && part.text.includes(MARK))
}

/* 历史里的用户正文去掉技能前言，当前技能只拼在最后一条用户消息上。没有技能也不改原文 */
export function prepareSkillMessages(messages) {
    if (!Array.isArray(messages)) return messages

    const ids = readSkillIds()

    if (!skillPrompt(ids) && !messages.some(message => message?.role === 'user' && contentHasMark(message.content))) return messages

    let last = -1

    messages.forEach((message, index) => {
        if (message?.role === 'user') last = index
    })

    return messages.map((message, index) => {
        if (message?.role !== 'user') return message

        return { ...message, content: mapContent(message.content, index === last ? ids : null) }
    })
}

window.registerEditorSkill = registerSkill
