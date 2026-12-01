import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

export function useProfileMedia(paths: Array<string | null | undefined>) {
  const key = JSON.stringify([...new Set(paths.filter(Boolean))].sort())
  const [signed, setSigned] = useState<{ key: string; urls: Map<string, string> }>()
  useEffect(() => {
    const requested: string[] = JSON.parse(key)
    if (!requested.length) return
    let active = true
    async function refresh() {
      try {
        const { data } = await supabase.storage.from('profile-media').createSignedUrls(requested, 120)
        if (!active) return
        const urls = new Map<string, string>()
        for (const item of data ?? []) {
          if (item.path && item.signedUrl) urls.set(item.path, item.signedUrl)
        }
        setSigned({ key, urls })
      } catch {
        if (active) setSigned(undefined)
      }
    }
    void refresh()
    const timer = window.setInterval(() => { void refresh() }, 90_000)
    return () => { active = false; window.clearInterval(timer) }
  }, [key])
  return (path: string | null | undefined) => path && signed?.key === key ? signed.urls.get(path) : undefined
}
