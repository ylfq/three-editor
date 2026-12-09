<template>
  <div v-if="loads.length" class="model-loads">
    <article v-for="item in loads" :key="item.id" class="model-load">
      <header>
        <span>{{ item.name }}</span>
        <em>{{ item.percent == null ? '加载中' : item.percent >= 100 ? '解析中' : item.percent + '%' }}</em>
      </header>
      <div class="model-load-track">
        <i :class="{ 'is-busy': item.percent == null }" :style="item.percent == null ? null : { width: item.percent + '%' }" />
      </div>
    </article>
  </div>
</template>

<script setup>
import { onUnmounted, reactive, ref } from 'vue'

const loads = ref([])
const stops = new Set()
let loadId = 0

/* 包住模型创建：先挂上监听再创建，否则内部 fetch 已经发出 */
function track(item, create) {

  const row = reactive({ id: ++loadId, name: item.name, percent: null })
  const stopWatch = watchModelFetch(item.modelUrl, percent => { row.percent = percent })
  let stopped = false
  const stop = () => {
    if (stopped) return
    stopped = true
    stopWatch()
    stops.delete(stop)
    loads.value = loads.value.filter(load => load.id !== row.id)
  }

  loads.value.push(row)
  stops.add(stop)

  try {
    return Promise.resolve(create()).finally(stop)
  } catch (error) {
    stop()
    return Promise.reject(error)
  }
}

defineExpose({ track })
onUnmounted(() => [...stops].forEach(stop => stop()))

/* 模型下载进度：只统计该模型目录下的文件，结束后还原 fetch */
let nativeFetch = null
const modelFetchTasks = new Set()

function watchModelFetch(modelUrl, onProgress) {

  const file = String(modelUrl || '').split(/[?#]/)[0]
  const task = {
    file,
    base: file.replace(/[^/]+$/, ''),
    stem: decodeURIComponent(file.split('/').pop() || '').replace(/\.[^.]+$/, ''),
    files: [],
    frame: 0,
    onProgress
  }

  modelFetchTasks.add(task)
  if (!nativeFetch) {
    nativeFetch = window.fetch.bind(window)
    window.fetch = trackModelFetch
  }

  let closed = false

  return () => {
    if (closed) return
    closed = true
    modelFetchTasks.delete(task)
    if (task.frame) cancelAnimationFrame(task.frame)
    if (modelFetchTasks.size || !nativeFetch) return
    window.fetch = nativeFetch
    nativeFetch = null
  }
}

async function trackModelFetch(input, init) {

  const response = await nativeFetch(input, init)
  const url = response.url || (typeof input === 'string' ? input : input?.url) || ''
  const task = matchModelFetch(url)

  if (!task || !response.body || response.bodyUsed || (response.status !== 200 && response.status !== 0)) return response

  const total = Number(response.headers.get('X-File-Size') || response.headers.get('Content-Length')) || 0
  const file = { loaded: 0, total, done: false }
  const [stream, watch] = response.body.tee()
  const reader = watch.getReader()

  task.files.push(file)
  const pump = () => reader.read().then(({ done, value }) => {
    if (done) {
      file.done = true
      if (!file.total) file.total = file.loaded
      reportModelFetch(task)
      return
    }
    file.loaded += value.byteLength
    reportModelFetch(task)
    return pump()
  }).catch(() => {})

  pump()
  const next = { headers: response.headers }

  if (response.status >= 200) {
    next.status = response.status
    next.statusText = response.statusText
  }

  return new Response(stream, next)
}

function matchModelFetch(url) {

  if (!url || url.includes('/draco/')) return

  const clean = url.split(/[?#]/)[0]
  const matched = [...modelFetchTasks].filter(task => task.base && (clean === task.file || clean.startsWith(task.base)))

  if (matched.length < 2) return matched[0]

  return matched.find(task => task.stem && decodeURIComponent(clean).includes(task.stem)) || matched.at(-1)
}

function reportModelFetch(task) {

  if (task.frame) return

  task.frame = requestAnimationFrame(() => {
    task.frame = 0
    if (!modelFetchTasks.has(task)) return
    const done = task.files.length > 0 && task.files.every(file => file.done)
    const unknown = task.files.some(file => !file.done && !file.total)
    const loaded = task.files.reduce((sum, file) => sum + file.loaded, 0)
    const total = task.files.reduce((sum, file) => sum + (file.total || 0), 0)
    if (done) task.onProgress(100)
    else if (unknown || !total) task.onProgress(null)
    else task.onProgress(Math.min(99, Math.round(loaded / total * 100)))
  })
}
</script>

<style lang="less" scoped>
.model-loads {
  position: absolute;
  bottom: 48px;
  left: 50%;
  z-index: 3;
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: min(280px, calc(100% - 24px));
  transform: translateX(-50%);
  pointer-events: none;
}

.model-load {
  padding: 8px 10px 9px;
  border: 1px solid var(--panel-border);
  border-radius: 6px;
  background: color-mix(in srgb, var(--panel-background) 92%, transparent);
  box-shadow: 0 8px 24px rgb(0 0 0 / 36%);
  backdrop-filter: blur(8px);

  header {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 7px;
    color: var(--text-primary);
    font-size: 12px;
    line-height: 1;
  }

  span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  em {
    flex: none;
    color: var(--accent-color);
    font-style: normal;
    font-variant-numeric: tabular-nums;
  }
}

.model-load-track {
  overflow: hidden;
  height: 3px;
  border-radius: 1px;
  background: rgb(255 255 255 / 10%);

  i {
    display: block;
    width: 0;
    height: 100%;
    background: var(--accent-color);
    transition: width 0.15s linear;
  }

  i.is-busy {
    width: 36%;
    animation: model-load-slide 1.05s ease-in-out infinite;
  }
}

@keyframes model-load-slide {
  from { transform: translateX(-130%); }
  to { transform: translateX(320%); }
}
</style>
