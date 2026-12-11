const API = 'https://z2586300277.github.io/file-server' // 文件资源服务

/* 相对路径补全为线上地址 */
export const absoluteUrl = path => !path || /^(https?|data):/.test(path) ? path : API + path

/* 读取线上 JSON */
async function getJson(path) {

    const response = await fetch(absoluteUrl(path))

    if (!response.ok) throw new Error('请求失败')

    return response.json()

}

/* 本地库：scenes 场景，files 上传文件（由 public/sw.js 按 local-files/ 地址提供） */
const database = new Promise((resolve, reject) => {

    const request = indexedDB.open('three-ai-editor-db', 2) // 版本需大于 1：sw.js 可能先以版本 1 建出空库

    request.onupgradeneeded = () => ['scenes', 'files'].forEach(name => request.result.objectStoreNames.contains(name) || request.result.createObjectStore(name, { keyPath: 'id' }))

    request.onsuccess = () => {

        request.result.onversionchange = () => request.result.close() // 其他页面清除缓存时让出连接

        resolve(request.result)

    }

    request.onerror = () => reject(request.error)

})

/* 执行一次本地表操作：get / getAll / put / delete */
async function store(method, value, table = 'scenes') {

    const request = (await database).transaction(table, 'readwrite').objectStore(table)[method](value)

    return new Promise((resolve, reject) => {

        request.onsuccess = () => resolve(request.result)

        request.onerror = () => reject(request.error)

    })

}

const now = () => new Date().toLocaleString('sv')

const toPlain = value => JSON.parse(JSON.stringify(value)) // 场景数据含函数，IndexedDB 无法直接存

/* 封面转 base64 存进场景记录 */
export const uploadFile = file => new Promise((resolve, reject) => {

    const reader = new FileReader()

    reader.onload = () => resolve({ url: reader.result })

    reader.onerror = () => reject(reader.error)

    reader.readAsDataURL(file)

})

export const getAssetList = () => getJson('/editor-assets.json').then(list => list.map(asset => ({ ...asset, online: true }))).catch(() => [])

/* 本地文件地址保留扩展名，SDK 按扩展名选择加载器 */
const LOCAL_FILES = new URL('local-files/', location.href).href

const getLocalAsset = ({ id, name, type, created_at }) => ({ id, name, type, created_at, url: LOCAL_FILES + id, cover: ['image', 'texture'].includes(type) ? LOCAL_FILES + id : '' })

export const getFileList = () => store('getAll', undefined, 'files').then(files => files.map(getLocalAsset))

export async function createFile(file, type) {

    const blob = /\.js$/i.test(file.name) ? new Blob([file], { type: 'text/javascript' }) : file // 模块脚本必须是 JS 类型才能 import

    const record = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6) + (file.name.match(/\.\w+$/)?.[0] || ''), name: file.name, type, blob, created_at: now() }

    await store('put', record, 'files')

    return getLocalAsset(record)

}

export const deleteFile = id => store('delete', id, 'files')

export async function updateFile(id, text) {

    const record = await store('get', id, 'files')

    if (!record) return null

    record.blob = new Blob([text], { type: /\.js$/i.test(record.id) ? 'text/javascript' : record.blob.type })

    await store('put', record, 'files')

    return record

}

/* 本地场景，最近更新在前 */
export async function getSceneList() {

    const scenes = await store('getAll')

    return scenes.sort((a, b) => b.updated_at.localeCompare(a.updated_at))

}

export const getOnlineSceneList = () => getJson('/editor-scenes.json').then(scenes => scenes.map(scene => ({ ...scene, online: true }))).catch(() => [])

/* 先查本地，没有再取线上市场 */
export async function getScene(id) {

    const local = await store('get', id)

    if (local) return local

    const scene = (await getJson('/editor-scenes.json')).find(item => item.id === id)

    if (!scene) throw new Error('场景不存在')

    return { ...scene, online: true, data: await getJson(scene.url) }

}

export async function createScene(body) {

    const scene = toPlain({ id: String(Date.now()), ...body, created_at: now(), updated_at: now() })

    await store('put', scene)

    return scene

}

/* 只改本地场景，线上市场只读；记录已不存在时返回 null */
export async function updateScene(id, body) {

    const local = await store('get', id)

    if (!local) return null

    const scene = toPlain({ ...local, ...body, updated_at: now() })

    await store('put', scene)

    return scene

}

export const deleteScene = id => store('delete', id)

/* 分享服务 */
const SUPABASE = 'http://supabase.threehub.cn'

const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyAgCiAgICAicm9sZSI6ICJhbm9uIiwKICAgICJpc3MiOiAic3VwYWJhc2UtZGVtbyIsCiAgICAiaWF0IjogMTY0MTc2OTIwMCwKICAgICJleHAiOiAxNzk5NTM1NjAwCn0.dc_X5iR_VP_qT0zsiyj_I_OZ2T9FtRU2BBNWN8Bu4GE'

const supabaseHeaders = { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY }

/* 先存脚本，再写记录 */
export async function uploadModule(file, type) {

    const ext = type === 'scene' ? 'json' : 'js'

    if (!new RegExp('\\.' + ext + '$', 'i').test(file.name) || file.size > 1024 * 1024) throw new Error(`只能分享 1MB 以内的 .${ext} 文件`)

    const id = crypto.randomUUID()

    const uploaded = await fetch(`${SUPABASE}/storage/v1/object/modules/${id}.${ext}`, { method: 'POST', headers: { ...supabaseHeaders, 'Content-Type': ext === 'json' ? 'application/json; charset=utf-8' : 'text/javascript; charset=utf-8' }, body: file })

    if (!uploaded.ok) throw new Error('分享失败')

    const response = await fetch(SUPABASE + '/rest/v1/modules', { method: 'POST', headers: { ...supabaseHeaders, 'Content-Type': 'application/json', Prefer: 'return=representation' }, body: JSON.stringify({ id, name: file.name.replace(/\.(js|json)$/i, ''), type, url: `${SUPABASE}/storage/v1/object/public/modules/${id}.${ext}`, cover: null }) })

    const data = await response.json().catch(() => ({}))

    if (!response.ok) throw new Error(data.message || data.error || '分享失败')

    return data

}

/* 清除 localStorage 与本地库 */
export async function clearLocalData() {

    const db = await database

    db.close()

    localStorage.clear()

    return new Promise((resolve, reject) => {

        const request = indexedDB.deleteDatabase(db.name)

        request.onsuccess = resolve

        request.onerror = () => reject(request.error)

    })

}
