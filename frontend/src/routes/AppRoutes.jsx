// Definición declarativa de rutas con React Router v7 (4 vistas unificadas + detalle).

import { Routes, Route, Navigate } from 'react-router-dom'
import AppLayout from '../components/layout/AppLayout.jsx'
import DashboardView from '../views/DashboardView.jsx'
import TenderDetailView from '../views/TenderDetailView.jsx'
import { AnalyticsView } from '../components/analytics/AnalyticsView.jsx'
import AlertsView from '../components/alerts/AlertsView.jsx'
import ConfigView from '../components/config/ConfigView.jsx'
import AdminView from '../views/AdminView.jsx'
import NotFoundView from '../views/NotFoundView.jsx'
import ProtectedRoute from '../components/auth/ProtectedRoute.jsx'

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<AppLayout />}>
        <Route index element={<Navigate to="/dashboard" replace />} />

        {/* Vista principal unificada de Oportunidades (Contrataciones Menores + TI) */}
        <Route path="dashboard" element={<DashboardView />} />
        {/* Redirecciones de compatibilidad para rutas unificadas */}
        <Route path="menores" element={<Navigate to="/dashboard" replace />} />
        <Route path="buscador" element={<Navigate to="/dashboard" replace />} />

        {/* Detalle completo compartible y Analítica */}
        <Route path="licitaciones/:ocid" element={<TenderDetailView />} />
        <Route path="analitica" element={<AnalyticsView />} />

        {/* Rutas privadas de usuario (requieren sesión activa) */}
        <Route element={<ProtectedRoute />}>
          <Route path="alertas" element={<AlertsView />} />
          <Route path="config" element={<ConfigView />} />
        </Route>

        {/* Rutas exclusivas de administración (requieren rol admin) */}
        <Route element={<ProtectedRoute requiredRole="admin" />}>
          <Route path="admin" element={<AdminView />} />
        </Route>

        {/* Fallback 404 */}
        <Route path="*" element={<NotFoundView />} />
      </Route>
    </Routes>
  )
}
