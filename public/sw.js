/* 本地文件：拦截 local-files/ 请求，从 IndexedDB 的 files 表读取 */
self.addEventListener('install', () => self.skipWaiting())

self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))

self.addEventListener('fetch', event => {

    const { origin, pathname } = new URL(event.request.url)

    const index = pathname.indexOf('/local-files/')

    if (origin !== location.origin || index < 0) return

    event.respondWith(getFile(decodeURIComponent(pathname.slice(index + '/local-files/'.length))).then(file => file ? new Response(file.blob, { headers: { 'Content-Type': file.blob.type } }) : new Response('', { status: 404 })))

})

/* 每次读完即关闭连接，避免阻塞页面升级数据库 */
function getFile(id) {

    return new Promise(resolve => {

        const request = indexedDB.open('three-ai-editor-db')

        request.onerror = () => resolve()

        request.onsuccess = () => {

            const db = request.result

            if (!db.objectStoreNames.contains('files')) return db.close(), resolve()

            const read = db.transaction('files').objectStore('files').get(id)

            read.onsuccess = read.onerror = () => (db.close(), resolve(read.result))

        }

    })

}
