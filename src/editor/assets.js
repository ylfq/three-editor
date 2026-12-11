import * as api from '../api'

const LIGHT_TYPES = { 环境光: 'AmbientLight', 平行光: 'DirectionalLight', 点光源: 'PointLight', 聚光灯: 'SpotLight', 半球光: 'HemisphereLight', 平面光: 'RectAreaLight' }

/* 几何：名称 → 几何类型 */
const GEOMETRY_TYPES = {
    立方体: 'BoxGeometry', 球体: 'SphereGeometry', 平面: 'PlaneGeometry', 胶囊: 'CapsuleGeometry',
    圆锥: 'ConeGeometry', 圆面: 'CircleGeometry', 圆柱: 'CylinderGeometry', 圆环: 'TorusGeometry',
    环面: 'RingGeometry', 环面结: 'TorusKnotGeometry', 十二面体: 'DodecahedronGeometry',
    二十面体: 'IcosahedronGeometry', 八面体: 'OctahedronGeometry', 四面体: 'TetrahedronGeometry'
}

/* 素材：类型 → 无封面时的图标 */
const FILE_ICONS = { image: 'Picture', texture: 'Picture', video: 'VideoCamera', mp3: 'Headset', json: 'Document', file: 'Document' }

/* 上传：栏目 → 资源类型 */
const UPLOAD_TYPES = { components: 'component', effects: 'effect', scripts: 'script', models: 'model' }

/* 素材上传：扩展名 → 类型 */
const FILE_TYPES = { image: /\.(png|jpe?g|webp|gif|bmp|svg)$/i, video: /\.(mp4|webm|mov)$/i, mp3: /\.(mp3|wav|ogg|m4a|aac)$/i, json: /\.json$/i }

/* 灯光卡片：由 light 组件按类型创建 */
export const lights = Object.entries(LIGHT_TYPES).map(([name, type]) => ({ key: type, id: 'light', name }))

/* 几何卡片：由 inner 组件按几何类型创建 */
export const geometries = Object.entries(GEOMETRY_TYPES).map(([name, geometryType]) => ({ key: geometryType, id: 'inner', name }))

/* 场景卡片 */
export const createSceneItem = scene => ({ key: scene.id, id: scene.id, name: scene.name, cover: api.absoluteUrl(scene.cover), online: !!scene.online })

/* 模型卡片：由 model 组件加载模型文件 */
function createModelItem(asset) {
    const modelUrl = api.absoluteUrl(findUrl(asset, /\.(glb|gltf|fbx|obj)$/i))
    return { key: asset.id, id: 'model', name: getFileName(asset.name), cover: api.absoluteUrl(asset.cover), modelUrl, online: !!asset.online }
}

/* SDK 内置组件卡片 */
const createComponentItem = component => ({ key: component.id, id: component.id, name: component.name || component.id })

/* 环境素材：六面贴图 */
const createEnvironmentItem = asset => ({ id: String(asset.id), name: getFileName(asset.name), urls: getUrls(asset).map(api.absoluteUrl) })

/* 远程模块卡片：只记地址，拖入时再加载 */
const createModuleItem = asset => {
    const path = findUrl(asset, /\.js$/i)
    if (!path) return
    return { key: asset.id, name: getFileName(asset.name), cover: api.absoluteUrl(asset.cover), url: api.absoluteUrl(path), online: !!asset.online, created_at: asset.created_at }
}

/* 素材卡片：点击复制地址 */
const createFileItem = asset => ({ key: asset.id, name: getFileName(asset.name), cover: api.absoluteUrl(asset.cover), url: api.absoluteUrl(findUrl(asset, /./)), type: asset.type, icon: FILE_ICONS[asset.type], online: !!asset.online })

/* 去掉扩展名作为显示名称 */
const getFileName = name => String(name || '').replace(/\.[^.]+$/, '')

/* 资产地址：url 支持字符串或数组 */
const getUrls = asset => asset?.url ? [].concat(asset.url) : []

/* 按扩展名选择地址，未匹配时取第一个 */
function findUrl(asset, extension) {
    const urls = getUrls(asset)
    return urls.find(url => extension.test(url)) || urls[0] || ''
}

/* 上传类型：栏目对应类型，素材栏按扩展名判断 */
const getUploadType = (key, name) => UPLOAD_TYPES[key] || Object.keys(FILE_TYPES).find(type => FILE_TYPES[type].test(name)) || 'file'

const append = (assets, key, items) => assets[key] = [...assets[key], ...items] // assets 为浅响应，需整体替换数组

/* 线上与本地资源按类型归入各栏目 */
function appendAssets(assets, list) {
    const getAssets = type => list.filter(asset => asset.type === type)
    append(assets, 'components', getAssets('component').map(createModuleItem).filter(Boolean))
    append(assets, 'effects', getAssets('effect').map(createModuleItem).filter(Boolean))
    append(assets, 'scripts', getAssets('script').map(createModuleItem).filter(Boolean))
    append(assets, 'models', getAssets('model').map(createModelItem))
    append(assets, 'environments', getAssets('sky').map(createEnvironmentItem).filter(environment => environment.urls.length === 6))
    append(assets, 'files', list.filter(asset => !['component', 'effect', 'script', 'model', 'sky'].includes(asset.type)).map(createFileItem).filter(item => item.url))
}

/* 本地先展示，线上资源与场景各自到达后追加，互不阻塞 */
export async function loadAssets(threeEditor, assets) {

    Object.assign(assets, { effects: [], scripts: [], models: [], environments: [], files: [] }) // 编辑页重新挂载时不重复追加
    assets.components = Object.values(threeEditor.getRegisterSheet('component')).filter(component => !['light', 'model', 'inner'].includes(component.id)).map(createComponentItem)
    assets.scenes = (await api.getSceneList()).map(createSceneItem)
    appendAssets(assets, await api.getFileList())

    api.getOnlineSceneList().then(scenes => append(assets, 'scenes', scenes.map(createSceneItem)))

    api.getAssetList().then(list => appendAssets(assets, list))

}

/* 上传：场景 JSON 存为本地场景，其余存为本地文件 */
export async function uploadAsset(assets, key, file) {

    if (key !== 'scenes') return appendAssets(assets, [await api.createFile(file, getUploadType(key, file.name))])

    const data = JSON.parse(await file.text())

    if (data?.constructor !== Object) throw new Error('不是场景数据')

    const scene = await api.createScene({ name: getFileName(file.name), data })

    assets.scenes = [createSceneItem(scene), ...assets.scenes]

}

/* 删除本地文件 */
export async function removeAsset(assets, key, item) {

    await api.deleteFile(item.key)

    assets[key] = assets[key].filter(asset => asset.key !== item.key)

}
