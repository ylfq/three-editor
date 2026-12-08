import { h } from 'vue'
import { ElMessageBox } from 'element-plus'
import { Pane } from 'tweakpane'
import { MathUtils } from 'three'

const AXES = ['x', 'y', 'z', 'w']
const VECTOR_FLAGS = { vec2: 'isVector2', vec3: 'isVector3', vec4: 'isVector4', euler: 'isEuler' }
const VALUE_TYPES = ['number', 'boolean', 'string', 'select']

/* 创建属性面板；绑定失败时销毁半成品 */
export function createPropertiesPane(container, object, fields, title) {

    if (!object || !fields?.length) return

    const pane = new Pane({ container, title: title || '属性' })
    fields.forEach(field => bindField(pane, object, field))

    return pane
}

/* 按字段类型绑定控件，属性不存在或类型不符时跳过 */
function bindField(pane, object, field) {

    const { target, key, value } = getProperty(object, field.key, true)

    if (!target) return

    if (field.type === 'function') {
        if (typeof value === 'function') bindButton(pane, target, value, field)
        return
    }

    if (field.type === 'color' && value?.isColor) return bindColor(pane, value, field)

    if (VECTOR_FLAGS[field.type]) {
        if (value?.[VECTOR_FLAGS[field.type]]) bindVector(pane, value, field)
        return
    }

    if (VALUE_TYPES.includes(field.type)) bindValue(pane, target, key, field)

}

/* 按钮：调用物体上的方法 */
const bindButton = (pane, target, method, field) => pane.addButton({ title: field.label }).on('click', () => method.call(target))

/* 颜色：通过十六进制字符串编辑 Color */
function bindColor(pane, color, field) {
    const state = { value: '#' + color.getHexString() }
    pane.addBinding(state, 'value', { label: field.label, view: 'color' }).on('change', event => color.set(event.value))
}

/* 向量与欧拉角：每个分量一个控件，欧拉角可按角度编辑 */
function bindVector(pane, vector, field) {

    const folder = pane.addFolder({ title: field.label, expanded: true })
    const options = getNumberOptions(field)
    const degree = field.type === 'euler' && field.unit === 'deg'

    for (const axis of AXES) {
        if (!(axis in vector)) continue
        if (degree) bindDegree(folder, vector, axis, options)
        else folder.addBinding(vector, axis, { ...options, label: axis })
    }

}

/* 角度控件：显示角度，写回弧度 */
function bindDegree(folder, euler, axis, options) {
    const state = { value: MathUtils.radToDeg(euler[axis]) }
    folder.addBinding(state, 'value', { ...options, label: axis }).on('change', event => { euler[axis] = MathUtils.degToRad(event.value) })
}

/* 数值、开关、文本与下拉；材质修改后需要重新编译 */
function bindValue(pane, target, key, field) {
    const options = field.type === 'select' ? getSelectOptions(field) : getNumberOptions(field)
    pane.addBinding(target, key, { label: field.label, ...options }).on('change', () => { if (target.isMaterial) target.needsUpdate = true })
}

/* 数值范围：只传入已配置的项 */
function getNumberOptions(field) {

    const options = {}

    if (field.min != null) options.min = field.min
    if (field.max != null) options.max = field.max
    if (field.step != null) options.step = field.step

    return options
}

/* 下拉选项 */
const getSelectOptions = field => ({ options: (field.options || []).map(option => ({ text: option.label, value: option.value })) })

/* 按 a.b.c 读取属性；searchChildren 为 true 时，缺少的属性继续在子物体中查找 */
function getProperty(object, path, searchChildren = false) {

    const keys = path.split('.')
    let target = null
    let value = object

    for (const key of keys) {

        target = searchChildren ? findOwner(value, key) : value
        value = target?.[key]
    }

    return { target, key: keys.at(-1), value }
}

/* 查找拥有该属性的物体：自身优先，其次子物体 */
function findOwner(object, key) {

    if (object?.[key] != null) return object
    let owner = null

    object?.traverse?.(child => {
        if (!owner && child[key] != null) owner = child
    })

    return owner
}

/*  创建前编辑 meta.init 参数，创建后恢复组件默认值 */
export async function createWithInitParameters(component, create) {

    const fields = component?.meta?.init?.filter(field => field.type !== 'function')
    if (!fields?.length) return create()

    const restores = fields.map(field => prepareField(component.initParams, field)).filter(Boolean)
    return confirmInitParameters(component, fields).then(() => create()).finally(() => restores.reverse().forEach(restore => restore()))
}

/* 准备单个参数：空值使用 default，返回恢复函数 */
function prepareField(component, field) {

    const { target, key, value } = getProperty(component, field.key)
    if (!target) return

    if (value?.clone && value?.copy) {

        const saved = value.clone()
        return () => value.copy(saved) // 原位恢复，保留 create 闭包持有的引用
    }

    const initial = value ?? field.default
    if (initial == null) return
    target[key] = copyValue(initial) // 编辑副本，避免改动 default

    return () => { target[key] = value }
}

/* 深拷贝参数值 */
function copyValue(value) {

    if (value?.clone) return value.clone()
    if (Array.isArray(value)) return value.map(copyValue)
    if (value && typeof value === 'object') {
        return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, copyValue(item)]))
    }

    return value
}

/* 参数确认框：弹窗挂载时创建面板，关闭时销毁 */
async function confirmInitParameters(component, fields) {

    let pane = null

    const content = h('div', {
        onVnodeMounted: ({ el }) => { pane = createPropertiesPane(el, component.initParams, fields, '初始化参数') },
        onVnodeUnmounted: () => pane?.dispose()
    })

    await ElMessageBox.confirm(content, `${component.name || component.id} · 创建参数`, {
        confirmButtonText: '确认创建',
        cancelButtonText: '取消',
        closeOnClickModal: false,
        customClass: 'component-init-dialog'
    })
}
