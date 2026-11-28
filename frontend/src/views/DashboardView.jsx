// Vista principal: Dashboard de inteligencia y centro de mando de convocatorias.

import { useApp } from '../store/AppState.jsx'
import { useSelectedConvocatoria, useVisibleConvocatorias } from '../store/selectors.js'
import { Icon } from '../components/ui/Icon.jsx'
import KpiRow from '../components/dashboard/KpiRow.jsx'
import FilterBar from '../components/dashboard/FilterBar.jsx'
import BiddingTable from '../components/dashboard/BiddingTable.jsx'
import DetailPanel from '../components/dashboard/DetailPanel.jsx'

export default function DashboardView() {
  const { state, dispatch } = useApp()
  const rows = useVisibleConvocatorias()
  const selected = useSelectedConvocatoria()

  return (
    <div className="flex h-full min-h-0">
      <div className="mx-auto max-w-[1560px] min-w-0 flex-1 space-y-4 p-4 md:space-y-5 md:p-6">
        {state.error && (
          <div
            role="alert"
            className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50/90 px-4 py-3.5 text-amber-950 shadow-sm sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
                <Icon name="alert-triangle" className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-amber-950">
                  Conexión con el servidor API interrumpida
                </p>
                <p className="mt-0.5 text-[12px] text-amber-800">{state.error}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => dispatch({ type: 'RETRY_FETCH' })}
              className="btn-secondary shrink-0 border-amber-300 bg-white text-amber-900 hover:bg-amber-100/70"
            >
              <Icon name="refresh" className="h-3.5 w-3.5" />
              Reintentar conexión
            </button>
          </div>
        )}
        <KpiRow />
        <FilterBar />
        <BiddingTable rows={rows} />
      </div>

      {selected && (
        <>
          <div
            className="fixed inset-0 z-40 bg-slate-950/40 backdrop-blur-[2px] xl:hidden"
            onClick={() => dispatch({ type: 'CLOSE_DETAIL' })}
          />
          <DetailPanel bid={selected} />
        </>
      )}
    </div>
  )
}
