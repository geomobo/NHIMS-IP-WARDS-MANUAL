import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const proxy = {
    '/api': env.IPWARDS_API_URL || 'http://127.0.0.1:8000',
  }

  return { build: { cssMinify: false }, server: { proxy }, preview: { proxy } }
})
