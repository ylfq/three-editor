import { Raycaster, Vector2 } from 'three'

/* 图片压缩：640px 宽度、60KB 目标，先降质量再缩小尺寸 */
export async function compressImage(dataUrl) {

    const image = new Image()
    image.src = dataUrl

    await image.decode().catch(() => { throw new Error('图片加载失败') })
    const canvas = document.createElement('canvas')

    let scale = Math.min(1, 640 / image.width)
    let quality = 0.72

    while (true) {
        canvas.width = Math.max(1, Math.round(image.width * scale))
        canvas.height = Math.max(1, Math.round(image.height * scale))
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height)
        const blob = await toBlob(canvas, quality)
        if (blob.size <= 60 * 1024 || scale <= 0.15) return blob
        if (quality > 0.36) quality -= 0.12
        else scale *= 0.8
    }

}

/* 画布导出 jpeg */
function toBlob(canvas, quality) {

    return new Promise((resolve, reject) => canvas.toBlob(blob => {
        if (blob) resolve(blob)
        else reject(new Error('图片压缩失败'))
    }, 'image/jpeg', quality))
}

/* 返回落点下第一个可见模型的交点，未命中时返回 null */
export function getDropPosition(threeEditor, event) {

    const { scene, camera, DOM } = threeEditor

    const raycaster = new Raycaster()
    raycaster.layers.enableAll() // 不受相机图层限制

    camera.updateMatrixWorld()
    scene.updateMatrixWorld(true)
    raycaster.setFromCamera(getPointer(DOM, event), camera)

    const meshes = []

    scene.traverseVisible(object => (object.isMesh && !object.isTransformControls) && meshes.push(object))
    const hit = raycaster.intersectObjects(meshes, false).find(isVisibleHit)

    return hit?.point || null
}

/* 屏幕坐标转为 -1 ~ 1 */
function getPointer(DOM, event) {

    const bounds = DOM.getBoundingClientRect()
    const x = (event.clientX - bounds.left) / bounds.width * 2 - 1
    const y = -(event.clientY - bounds.top) / bounds.height * 2 + 1

    return new Vector2(x, y)
}

/* 命中面所用材质可见 */
const isVisibleHit = ({ object, face }) => (Array.isArray(object.material) ? object.material[face.materialIndex] : object.material)?.visible
