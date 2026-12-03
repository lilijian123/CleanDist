import { create } from 'zustand'

export type Theme = 'dark' | 'light'

export const usePreferences = create<{theme: Theme; setTheme: (theme: Theme) => void}>(
  (set) => ({theme: 'dark', setTheme: (theme) => set({theme})}),
)
