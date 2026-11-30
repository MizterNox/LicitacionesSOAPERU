import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useLocation } from 'react-router-dom'
import { useAuth } from '../store/AuthContext.jsx'
import { tendersApi } from '../lib/api.js'
import {
  basesDocuments,
  documentFormat,
  officialDocumentUrl,
  SEACE_SEARCH,
  deadlinePresentation,
} from '../lib/tenderPresentation.js'
import { fmtPEN } from '../utils/format.js'
import { Icon } from '../components/ui/Icon.jsx'
import { DetailSkeleton } from '../components/ui/Skeleton.jsx'
import SectionTabs from '../components/ui/SectionTabs.jsx'
import {
  AssessmentDetails,
  ClassificationBadge,
} from '../components/dashboard/Assessment.jsx'
import {
  TypeBadge,
  StatusBadge,
  ScoreRing,
} from '../components/dashboard/badges.jsx'
import {
  ProcessFreshness,
  ParticipationGuide,
} from '../components/dashboard/ProcessContext.jsx'
import { TenderDeadlines } from '../components/dashboard/TenderAccess.jsx'
import Timeline from '../components/dashboard/Timeline.jsx'

function Items({ items = [] }) {
  if (!items.length)
    return (
      <p className="empty-message">
        No hay ítems individuales en los datos guardados. Consulta el
        requerimiento en las bases oficiales.
      </p>
    )
  return (
    <>
      <div className="detail-items-cards space-y-3">
        {items.map((item, index) => (
          <article
            key={item.id || index}
            className="rounded-xl border border-slate-200 p-4"
          >
            <h3 className="text-sm font-semibold text-slate-900">
              Ítem {index + 1}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-700">
              {item.descripcion || 'Descripción no informada'}
            </p>
            <dl className="item-facts mt-3">
              <div>
                <dt>CUBSO</dt>
                <dd>{item.codigo_cubso || 'No informado'}</dd>
              </div>
              <div>
                <dt>Cantidad</dt>
                <dd>{item.cantidad ?? 'No informada'}</dd>
              </div>
              <div>
                <dt>Unidad</dt>
                <dd>{item.unidad || 'No informada'}</dd>
              </div>
              <div>
                <dt>Estado del ítem</dt>
                <dd>{item.estado || 'Sin confirmar'}</dd>
              </div>
            </dl>
          </article>
        ))}
      </div>
      <div className="detail-items-table">
        <table className="w-full table-fixed text-left text-xs">
          <caption className="sr-only">Ítems del requerimiento</caption>
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <th className="w-12 p-3">Ítem</th>
              <th className="w-32 p-3">CUBSO</th>
              <th className="p-3">Descripción</th>
              <th className="w-20 p-3">Cantidad</th>
              <th className="w-20 p-3">Unidad</th>
              <th className="w-28 p-3">Estado</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, index) => (
              <tr
                key={item.id || index}
                className="border-b border-slate-100 align-top"
              >
                <td className="p-3">{index + 1}</td>
                <td className="p-3 font-mono">
                  {item.codigo_cubso || 'No informado'}
                </td>
                <td className="p-3 leading-relaxed">
                  {item.descripcion || 'Descripción no informada'}
                </td>
                <td className="p-3 tabular-nums">{item.cantidad ?? '—'}</td>
                <td className="p-3">{item.unidad || 'No informada'}</td>
                <td className="p-3">{item.estado || 'Sin confirmar'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
function Documents({ documents = [] }) {
  if (!documents.length)
    return (
      <div className="empty-message">
        <p>No hay documentos directos en los datos guardados.</p>
        <a
          className="mt-3 inline-flex font-semibold text-brand-700 underline"
          href={SEACE_SEARCH}
          target="_blank"
          rel="noopener noreferrer"
        >
          Buscar en el portal oficial SEACE
        </a>
      </div>
    )
  return (
    <div className="document-grid">
      {documents.map((doc, index) => {
        const url = officialDocumentUrl(doc.url)
        return (
          <article key={doc.id || index} className="document-card">
            <div className="flex min-w-0 items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
                <Icon name="file-text" className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <h3 className="break-words text-sm font-semibold leading-relaxed text-slate-900">
                  {doc.nombre || 'Documento oficial'}
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  {documentFormat(doc)}
                </p>
                {doc.actualizado && (
                  <p className="mt-1 break-words text-xs text-slate-500">
                    Actualización informada:{' '}
                    {deadlinePresentation(doc.actualizado).label}
                  </p>
                )}
              </div>
            </div>
            {url ? (
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary mt-4 self-start text-xs"
                aria-label={`Abrir documento: ${doc.nombre || 'Documento oficial'}`}
              >
                <Icon name="external-link" className="h-4 w-4" />
                Abrir documento oficial
              </a>
            ) : (
              <p className="mt-4 text-xs text-slate-500">
                Enlace directo sin confirmar. Revisa el portal oficial.
              </p>
            )}
          </article>
        )
      })}
    </div>
  )
}

export default function TenderDetailView() {
  const { ocid } = useParams()
  const { hash } = useLocation()
  const { isAdmin } = useAuth()
  const [bid, setBid] = useState(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(null)
  const [activeTab, setActiveTab] = useState('resumen'),
    [expandedTitle, setExpandedTitle] = useState(false)
  const [copyStatus, setCopyStatus] = useState(''),
    [retry, setRetry] = useState(0)
  const navigation = useRef(null),
    copyTimer = useRef(null)
  useEffect(() => () => clearTimeout(copyTimer.current), [])
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError(null)
    setBid(null)
    setActiveTab('resumen')
    setExpandedTitle(false)
    setCopyStatus('')
    tendersApi
      .getLicitacionDetail(ocid, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setBid(data)
          setLoading(false)
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(err.message || 'No se pudo cargar la ficha.')
          setLoading(false)
        }
      })
    return () => controller.abort()
  }, [ocid, retry])
  useEffect(() => {
    if (hash === '#participacion') setActiveTab('participacion')
  }, [hash, ocid])
  const copy = async (text, message) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopyStatus(message)
    } catch {
      setCopyStatus(
        'No se pudo copiar. Puedes seleccionar y copiar el texto manualmente.',
      )
    }
    clearTimeout(copyTimer.current)
    copyTimer.current = setTimeout(() => setCopyStatus(''), 4000)
  }
  const showParticipation = () => {
    setActiveTab('participacion')
    navigation.current?.scrollIntoView({ block: 'start' })
    const target = navigation.current?.querySelector('select')
    if (target?.getClientRects().length) target.focus({ preventScroll: true })
  }
  if (loading)
    return (
      <div className="page-shell">
        <DetailSkeleton />
      </div>
    )
  if (error || !bid)
    return (
      <div className="page-shell">
        <section
          className="card mx-auto max-w-lg space-y-4 p-6 text-center"
          role="alert"
        >
          <Icon
            name="alert-triangle"
            className="mx-auto h-9 w-9 text-amber-600"
          />
          <h1 className="text-lg font-bold">No pudimos abrir esta ficha</h1>
          <p className="break-words text-sm text-slate-600">
            {error || 'El proceso no está disponible.'}
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              className="btn-primary"
              onClick={() => setRetry((value) => value + 1)}
            >
              Reintentar
            </button>
            <Link className="btn-secondary" to="/dashboard">
              Volver a oportunidades
            </Link>
          </div>
        </section>
      </div>
    )
  const bases = basesDocuments(bid)
  const tabs = [
    { id: 'resumen', label: 'Resumen', icon: 'file-text' },
    {
      id: 'items',
      label: `Requerimientos (${bid.items?.length || 0})`,
      icon: 'box',
    },
    { id: 'cronograma', label: 'Cronograma y plazos', icon: 'clock' },
    {
      id: 'documentos',
      label: `Documentos (${bid.documentos?.length || 0})`,
      icon: 'file-text',
    },
    { id: 'participacion', label: 'Cómo participar', icon: 'gavel' },
    ...(isAdmin
      ? [{ id: 'tecnico', label: 'Datos técnicos', icon: 'code' }]
      : []),
  ]
  return (
    <div className="page-shell tender-detail">
      <nav
        aria-label="Ruta de la ficha"
        className="flex min-w-0 items-center gap-2 text-xs text-slate-500"
      >
        <Link
          to="/dashboard"
          className="shrink-0 font-semibold text-brand-700 hover:underline"
        >
          Oportunidades
        </Link>
        <Icon name="chevron-right" className="h-3 w-3 shrink-0" />
        <span className="truncate font-mono">{bid.codigo_seace || ocid}</span>
      </nav>
      <header className="card space-y-4 p-4 sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge estado={bid.estado} />
          <TypeBadge tipo={bid.tipo_proceso} />
          <ClassificationBadge value={bid.classification_ti} />
        </div>
        <p className="break-words font-mono text-xs font-semibold text-brand-700">
          {bid.codigo_seace || ocid}
        </p>
        <div>
          <h1
            className={`break-words text-lg font-bold leading-snug tracking-tight text-slate-900 sm:text-2xl ${expandedTitle ? '' : 'line-clamp-4'}`}
          >
            {bid.objeto}
          </h1>
          {bid.objeto?.length > 170 && (
            <button
              type="button"
              aria-expanded={expandedTitle}
              onClick={() => setExpandedTitle((value) => !value)}
              className="mt-2 min-h-9 text-xs font-semibold text-brand-700 underline"
            >
              {expandedTitle ? 'Mostrar título breve' : 'Ver título completo'}
            </button>
          )}
        </div>
        <div className="space-y-1 text-sm text-slate-600">
          <p className="font-semibold text-slate-800">{bid.entidad}</p>
          <p>
            {bid.region || 'Región no informada'}
            {bid.entidad_ruc ? ` · RUC ${bid.entidad_ruc}` : ''}
          </p>
        </div>
        <div className="tender-actions flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
          <a
            href={bases[0]?.url || SEACE_SEARCH}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-primary text-xs"
          >
            <Icon name="external-link" className="h-4 w-4" />
            {bases.length
              ? `Ver bases · ${documentFormat(bases[0])}`
              : 'Buscar bases en SEACE'}
          </a>
          <button
            type="button"
            className="btn-secondary text-xs"
            onClick={showParticipation}
          >
            Cómo participar
          </button>
          <button
            type="button"
            className="btn-ghost text-xs"
            onClick={() => copy(window.location.href, 'Enlace copiado')}
          >
            <Icon name="copy" className="h-4 w-4" />
            Compartir
          </button>
        </div>
        <p className="hidden text-xs text-slate-500 sm:block">
          Las bases y la participación se consultan en los canales oficiales.
        </p>
        {copyStatus && (
          <p role="status" className="text-xs font-semibold text-brand-700">
            {copyStatus}
          </p>
        )}
      </header>
      <div className="tender-detail-grid">
        <aside
          className="tender-facts card p-4 sm:p-5"
          aria-label="Datos clave del proceso"
        >
          <h2 className="text-sm font-bold text-slate-900">Datos clave</h2>
          <dl className="item-facts mt-4">
            <div>
              <dt>Monto estimado</dt>
              <dd className="text-base font-bold">
                {bid.valor_estimado != null
                  ? fmtPEN(bid.valor_estimado)
                  : 'Sin informar'}
              </dd>
            </div>
            <div>
              <dt>Objeto contractual</dt>
              <dd>{bid.tipo_objeto || 'Sin informar'}</dd>
            </div>
            {bid.cui && (
              <div>
                <dt>CUI</dt>
                <dd>{bid.cui}</dd>
              </div>
            )}
          </dl>
          <div className="mt-4 border-t border-slate-100 pt-4">
            <TenderDeadlines bid={bid} />
            <p className="mt-3 text-xs leading-relaxed text-slate-500">
              Hora de Perú. El cierre de consultas no confirma el plazo para
              presentar ofertas.
            </p>
          </div>
          <details className="mt-4 border-t border-slate-100 pt-4">
            <summary className="cursor-pointer text-xs font-semibold text-slate-700">
              Fechas y procedencia de los datos
            </summary>
            <div className="mt-3">
              <ProcessFreshness bid={bid} />
            </div>
          </details>
        </aside>
        <div className="min-w-0" ref={navigation}>
          <SectionTabs
            items={tabs}
            value={activeTab}
            onChange={setActiveTab}
            label="Sección de la ficha"
          >
            {activeTab === 'resumen' && (
              <div className="space-y-4">
                <section className="card space-y-4 p-4 sm:p-5">
                  <h2 className="section-heading">
                    Descripción del requerimiento
                  </h2>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                    {bid.descripcion_limpia || bid.objeto}
                  </p>
                  {bid.palabras_clave?.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {bid.palabras_clave.map((word) => (
                        <span
                          key={word}
                          className="chip bg-slate-100 text-slate-700"
                        >
                          {word}
                        </span>
                      ))}
                    </div>
                  )}
                  <p className="text-xs leading-relaxed text-slate-500">
                    Descripción registrada en la fuente. Los requisitos
                    completos y sus acreditaciones se revisan en las bases
                    oficiales.
                  </p>
                </section>
                <section className="card space-y-4 p-4 sm:p-5">
                  <div className="flex flex-wrap items-center gap-3">
                    <ScoreRing
                      p={bid.relevance_score ?? bid.match_score ?? 0}
                      primaryTag={bid.primary_tag}
                      className="h-10 w-10"
                    />
                    <div>
                      <h2 className="section-heading">
                        Clasificación y afinidad TI
                      </h2>
                      <p className="mt-1 text-xs text-slate-500">
                        Evaluación por reglas sobre los datos disponibles.
                      </p>
                    </div>
                  </div>
                  <AssessmentDetails bid={bid} />
                </section>
                {isAdmin && bid.descripcion_original && (
                  <details className="card p-4">
                    <summary className="cursor-pointer text-xs font-semibold text-slate-700">
                      Auditar descripción original de la fuente
                    </summary>
                    <p className="mt-3 whitespace-pre-wrap text-xs leading-relaxed text-slate-600">
                      {bid.descripcion_original}
                    </p>
                  </details>
                )}
              </div>
            )}
            {activeTab === 'items' && (
              <section className="card space-y-4 p-4 sm:p-5">
                <h2 className="section-heading">Requerimientos e ítems</h2>
                <p className="text-xs leading-relaxed text-slate-500">
                  Ítems informados por la fuente; consulta las bases para
                  revisar exigencias y acreditaciones.
                </p>
                <Items items={bid.items} />
              </section>
            )}
            {activeTab === 'cronograma' && (
              <section className="card space-y-4 p-4 sm:p-5">
                <h2 className="section-heading">Cronograma y plazos</h2>
                <Timeline bid={bid} />
              </section>
            )}
            {activeTab === 'documentos' && (
              <section className="card space-y-4 p-4 sm:p-5">
                <h2 className="section-heading">Documentos oficiales</h2>
                <p className="text-xs leading-relaxed text-slate-500">
                  Revisa las versiones y modificaciones publicadas. Los
                  documentos se abren en el portal oficial.
                </p>
                <Documents documents={bid.documentos} />
              </section>
            )}
            {activeTab === 'participacion' && <ParticipationGuide bid={bid} />}
            {isAdmin && activeTab === 'tecnico' && (
              <section className="card space-y-4 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="section-heading">Datos técnicos OCDS</h2>
                  <button
                    type="button"
                    className="btn-secondary text-xs"
                    onClick={() =>
                      copy(
                        JSON.stringify(bid.raw_payload || bid, null, 2),
                        'JSON copiado',
                      )
                    }
                  >
                    Copiar JSON
                  </button>
                </div>
                <pre
                  tabIndex={0}
                  aria-label="Datos JSON del proceso"
                  className="max-h-[60dvh] overflow-auto rounded-xl bg-slate-900 p-4 text-[11px] leading-relaxed text-emerald-300"
                >
                  {JSON.stringify(bid.raw_payload || bid, null, 2)}
                </pre>
              </section>
            )}
          </SectionTabs>
        </div>
      </div>
      <Link to="/dashboard" className="btn-secondary text-xs">
        <Icon name="arrow-left" className="h-4 w-4" />
        Volver a oportunidades
      </Link>
    </div>
  )
}
