import { useState } from 'react'

/** Borrador guardado en el dispositivo hasta que se envía. */
export function useDraft<T extends object>(key: string, empty: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      return { ...empty, ...JSON.parse(localStorage.getItem(key) ?? '{}') }
    } catch {
      return empty
    }
  })
  const update = (v: T) => {
    setValue(v)
    localStorage.setItem(key, JSON.stringify(v))
  }
  return [value, update, () => localStorage.removeItem(key)] as const
}
