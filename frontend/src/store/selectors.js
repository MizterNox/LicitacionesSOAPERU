// Selectores: filtrado + ordenamiento sobre los datos reales en state.convocatorias.

import { useMemo } from 'react'
import { useApp } from './AppState.jsx'

export function selectVisible(state) { return state.convocatorias||[] }

export function useVisibleConvocatorias() {
  const { state } = useApp()
  return useMemo(
    () => selectVisible(state),
    [state.convocatorias, state.query, state.filters, state.sort]
  )
}

export function useSelectedConvocatoria() {
  const { state } = useApp()
  return useMemo(() => {
    if (!state.selectedId) return null
    return state.convocatorias?.find((c) => c.id === state.selectedId) ?? null
  }, [state.convocatorias, state.selectedId])
}
