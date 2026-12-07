import { useEffect, useState } from 'react'
import {
  Activity,
  BriefcaseBusiness,
  ClipboardList,
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  LoaderCircle,
  MessageSquareText,
  Search,
  Settings,
  X,
} from 'lucide-react'
import { useSession } from '../context/useSession.js'
import { adminRequest } from '../utils/authApi.js'
import { projects } from '../data/projects.js'
import { AccountSettings } from './AccountSettings.jsx'
import { AdminSupportInbox } from './AdminSupportInbox.jsx'
import './AdminEnquiries.css'

const statusLabels = {
  pending_verification: 'Pending verification',
  new: 'New',
  contacted: 'Contacted',
  in_progress: 'In progress',
  completed: 'Completed',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
}
const managedStatuses = ['new', 'contacted', 'in_progress', 'completed', 'rejected']
const filterStatuses = [
  'pending_verification',
  ...managedStatuses,
  'cancelled',
]
const pageSize = 20

function formatSubmissionDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? '—'
    : new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date)
}

function statusLabel(status) {
  return statusLabels[status] || status
}

function StatusBadge({ status }) {
  return (
    <span className={`admin-enquiry-status status-${status}`}>
      {statusLabel(status)}
    </span>
  )
}

function AdminDashboardSidebar({ activeView, onChange }) {
  const sections = [
    { id: 'overview', label: 'Overview', Icon: LayoutDashboard },
    { id: 'enquiries', label: 'Enquiries', Icon: ClipboardList },
    { id: 'support', label: 'Support inbox', Icon: MessageSquareText },
    { id: 'settings', label: 'Settings', Icon: Settings },
  ]

  return (
    <aside className="admin-dashboard-sidebar">
      <div className="admin-dashboard-brand">
        <span className="admin-dashboard-brand-mark">P</span>
        <div>
          <strong>Pawan Digital Studio</strong>
          <span>Administration</span>
        </div>
      </div>
      <nav aria-label="Admin dashboard sections" className="admin-dashboard-tabs">
        <p className="admin-dashboard-nav-label">Workspace</p>
        {sections.map(({ id, label, Icon }) => (
          <button
            aria-current={activeView === id ? 'page' : undefined}
            className={activeView === id ? 'is-active' : ''}
            key={id}
            onClick={() => onChange(id)}
            type="button"
          >
            <Icon size={17} aria-hidden="true" />
            {label}
          </button>
        ))}
      </nav>
    </aside>
  )
}

function DashboardOverview({
  activities,
  activityError,
  activityLoading,
  dashboardError,
  dashboardLoading,
  recentEnquiries,
  recentError,
  recentLoading,
  summary,
  onOpenEnquiries,
}) {
  const cards = [
    { label: 'Total enquiries', value: summary?.totalEnquiries, Icon: ClipboardList },
    { label: 'Pending enquiries', value: summary?.pendingEnquiries, Icon: Activity },
    { label: 'Customers', value: summary?.customers, Icon: MessageSquareText },
    { label: 'Portfolio projects', value: projects.length, Icon: BriefcaseBusiness },
  ]

  function displayValue(value) {
    if (value !== undefined) return value.toLocaleString()
    return dashboardLoading ? '…' : 'Unavailable'
  }

  return (
    <div className="admin-dashboard-overview">
      <header className="admin-enquiries-heading">
        <div>
          <p className="admin-enquiries-kicker">Studio administration</p>
          <h1>Dashboard overview</h1>
          <p>A current view of enquiries, customers, projects, and recorded activity.</p>
        </div>
      </header>

      {dashboardError && (
        <p className="admin-overview-error" role="alert">
          Dashboard metrics could not be loaded: {dashboardError}
        </p>
      )}

      <section aria-label="Business overview" className="admin-overview-cards">
        {cards.map(({ label, value, Icon }) => (
          <article className="admin-overview-card" key={label}>
            <div className="admin-overview-card-icon"><Icon size={18} aria-hidden="true" /></div>
            <p>{label}</p>
            <strong>{label === 'Portfolio projects' ? value : displayValue(value)}</strong>
          </article>
        ))}
      </section>

      <div className="admin-overview-lower">
        <section className="admin-overview-panel">
          <div className="admin-overview-panel-heading">
            <div>
              <p className="admin-enquiries-kicker">Latest requests</p>
              <h2>Recent enquiries</h2>
            </div>
            <button onClick={onOpenEnquiries} type="button">View all</button>
          </div>
          {recentError ? (
            <p className="admin-overview-empty" role="alert">
              Recent enquiries could not be loaded: {recentError}
            </p>
          ) : recentLoading ? (
            <p className="admin-overview-empty" role="status">Loading recent enquiries…</p>
          ) : recentEnquiries.length ? (
            <ul className="admin-overview-list">
              {recentEnquiries.map((enquiry) => (
                <li key={enquiry._id}>
                  <div>
                    <strong>{enquiry.name}</strong>
                    <span>{enquiry.projectType} · {formatSubmissionDate(enquiry.createdAt)}</span>
                  </div>
                  <StatusBadge status={enquiry.status} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="admin-overview-empty">No enquiries have been submitted yet.</p>
          )}
        </section>

        <section className="admin-overview-panel">
          <div className="admin-overview-panel-heading">
            <div>
              <p className="admin-enquiries-kicker">Recorded updates</p>
              <h2>Activity history</h2>
            </div>
            <Activity size={18} aria-hidden="true" />
          </div>
          {activityError ? (
            <p className="admin-overview-empty" role="alert">
              Activity history could not be loaded: {activityError}
            </p>
          ) : activityLoading ? (
            <p className="admin-overview-empty" role="status">Loading recorded activity…</p>
          ) : activities.length ? (
            <ul className="admin-overview-list admin-activity-list">
              {activities.map((activity) => (
                <li key={activity.id}>
                  <div>
                    <strong>{activity.title}</strong>
                    <span>{activity.message}</span>
                    <time dateTime={activity.createdAt}>
                      {formatSubmissionDate(activity.createdAt)}
                    </time>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="admin-overview-empty">
              No activity notifications are recorded for this account yet.
            </p>
          )}
        </section>
      </div>
    </div>
  )
}
function SignInPrompt({ message, title }) {
  return (
    <section className="admin-enquiries-page section-pad">
      <div className="shell admin-enquiries-shell">
        <div className="admin-enquiries-message">
          <p className="admin-enquiries-kicker">Studio administration</p>
          <h1>{title}</h1>
          <p>{message}</p>
          <a className="admin-enquiries-link" href="/account">Go to account sign in</a>
        </div>
      </div>
    </section>
  )
}

export function AdminEnquiries({ initialView = 'enquiries' }) {
  const { loading: sessionLoading, user } = useSession()
  const [activeView, setActiveView] = useState(initialView)
  const [dashboardSummary, setDashboardSummary] = useState(null)
  const [dashboardActivities, setDashboardActivities] = useState([])
  const [dashboardLoading, setDashboardLoading] = useState(true)
  const [dashboardError, setDashboardError] = useState('')
  const [activityLoading, setActivityLoading] = useState(true)
  const [activityError, setActivityError] = useState('')
  const [recentEnquiries, setRecentEnquiries] = useState([])
  const [recentLoading, setRecentLoading] = useState(true)
  const [recentError, setRecentError] = useState('')
  const [enquiries, setEnquiries] = useState([])
  const [pagination, setPagination] = useState({ page: 1, limit: pageSize, total: 0, pages: 0 })
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(1)
  const [loadedListRequest, setLoadedListRequest] = useState('')
  const [listError, setListError] = useState('')
  const [refreshVersion, setRefreshVersion] = useState(0)
  const [selectedEnquiry, setSelectedEnquiry] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState('')
  const [nextStatus, setNextStatus] = useState('')
  const [statusSaving, setStatusSaving] = useState(false)
  const [statusMessage, setStatusMessage] = useState('')

  useEffect(() => {
    function syncViewFromLocation() {
      const path = window.location.pathname.replace(/\/+$/, '')
      if (path === '/admin/support' || path === '/admin/chat') setActiveView('support')
      else if (path === '/admin/settings') setActiveView('settings')
      else if (path === '/admin' || path === '/admin/dashboard') setActiveView('overview')
      else setActiveView('enquiries')
    }

    window.addEventListener('popstate', syncViewFromLocation)
    return () => window.removeEventListener('popstate', syncViewFromLocation)
  }, [])

  function changeView(view) {
    setActiveView(view)
    const paths = {
      overview: '/admin/dashboard',
      enquiries: '/admin/enquiries',
      support: '/admin/support',
      settings: '/admin/settings',
    }
    const path = paths[view] || paths.enquiries
    if (window.location.pathname !== path) {
      window.history.pushState({ adminView: view }, '', path)
    }
  }

  useEffect(() => {
    if (
      sessionLoading ||
      !['admin', 'owner'].includes(user?.role) ||
      activeView !== 'overview'
    ) {
      return undefined
    }

    let active = true
    adminRequest('/dashboard')
      .then((result) => {
        if (!active) return
        if (!result.summary || !Array.isArray(result.activities)) {
          throw new Error('The dashboard service returned an unexpected response.')
        }
        setDashboardSummary(result.summary)
        setDashboardActivities(result.activities)
        setDashboardError('')
        setActivityError('')
      })
      .catch((error) => {
        if (!active) return
        setDashboardError(error.message)
        setActivityError(error.message)
      })
      .finally(() => {
        if (!active) return
        setDashboardLoading(false)
        setActivityLoading(false)
      })

    adminRequest('/enquiries?page=1&limit=5')
      .then((result) => {
        if (!active) return
        if (!Array.isArray(result.enquiries)) {
          throw new Error('The enquiry service returned an unexpected response.')
        }
        setRecentEnquiries(result.enquiries)
      })
      .catch((error) => {
        if (active) setRecentError(error.message)
      })
      .finally(() => {
        if (active) setRecentLoading(false)
      })

    return () => { active = false }
  }, [activeView, refreshVersion, sessionLoading, user?.role])

  useEffect(() => {
    if (
      sessionLoading ||
      !['admin', 'owner'].includes(user?.role) ||
      activeView !== 'enquiries'
    ) {
      return undefined
    }

    let active = true
    const query = new URLSearchParams({
      page: String(page),
      limit: String(pageSize),
    })
    const requestKey = JSON.stringify([page, search, statusFilter, refreshVersion])
    if (search) query.set('search', search)
    if (statusFilter) query.set('status', statusFilter)

    adminRequest(`/enquiries?${query.toString()}`)
      .then((result) => {
        if (!active) return
        if (!Array.isArray(result.enquiries) || !result.pagination) {
          throw new Error('The enquiry service returned an unexpected response.')
        }
        setEnquiries(result.enquiries)
        setPagination(result.pagination)
        setListError('')
        setLoadedListRequest(requestKey)
      })
      .catch((error) => {
        if (!active) return
        setListError(error.message)
        setLoadedListRequest(requestKey)
      })

    return () => { active = false }
  }, [activeView, page, refreshVersion, search, sessionLoading, statusFilter, user?.role])

  async function openEnquiry(enquiryId) {
    setSelectedEnquiry(null)
    setStatusMessage('')
    setDetailError('')
    setDetailLoading(true)
    try {
      const result = await adminRequest(`/enquiries/${enquiryId}`)
      setSelectedEnquiry(result.enquiry)
      setNextStatus(result.enquiry.status)
    } catch (error) {
      setDetailError(error.message)
    } finally {
      setDetailLoading(false)
    }
  }

  async function saveStatus(event) {
    event.preventDefault()
    if (!selectedEnquiry || !selectedEnquiry.emailVerified || statusSaving) return

    setStatusSaving(true)
    setStatusMessage('')
    setDetailError('')
    try {
      const result = await adminRequest(
        `/enquiries/${selectedEnquiry._id}/status`,
        { method: 'PATCH', body: { status: nextStatus } },
      )
      setSelectedEnquiry(result.enquiry)
      setNextStatus(result.enquiry.status)
      setStatusMessage('Enquiry status updated.')
      setRefreshVersion((version) => version + 1)
    } catch (error) {
      setDetailError(error.message)
    } finally {
      setStatusSaving(false)
    }
  }

  function submitSearch(event) {
    event.preventDefault()
    setPage(1)
    setSearch(searchInput.trim())
  }

  if (sessionLoading) {
    return (
      <section className="admin-enquiries-page section-pad">
        <div className="shell admin-enquiries-shell">
          <p className="admin-enquiries-loading" role="status">Checking administrator access…</p>
        </div>
      </section>
    )
  }
  if (!user) {
    return (
      <SignInPrompt
        message="Sign in with an administrator account to open the studio dashboard."
        title="Administrator sign in required"
      />
    )
  }
  if (!['admin', 'owner'].includes(user.role)) {
    return (
      <SignInPrompt
        message="This account does not have permission to open the administrator workspace."
        title="Administrator access only"
      />
    )
  }

  const pages = Math.max(1, pagination.pages)
  const listLoading = loadedListRequest !== JSON.stringify([
    page,
    search,
    statusFilter,
    refreshVersion,
  ])

  return (
    <section className="admin-enquiries-page section-pad">
      <div className="shell admin-enquiries-shell">
        <div className="admin-dashboard-layout">
          <AdminDashboardSidebar activeView={activeView} onChange={changeView} />
          <div className="admin-dashboard-main">
        {activeView === 'overview' && (
          <DashboardOverview
            activities={dashboardActivities}
            activityError={activityError}
            activityLoading={activityLoading}
            dashboardError={dashboardError}
            dashboardLoading={dashboardLoading}
            recentEnquiries={recentEnquiries}
            recentError={recentError}
            recentLoading={recentLoading}
            summary={dashboardSummary}
            onOpenEnquiries={() => changeView('enquiries')}
          />
        )}
        {activeView === 'support' && <AdminSupportInbox />}
        {activeView === 'settings' && <AccountSettings adminMode />}
        {activeView === 'enquiries' && (
          <>
        <header className="admin-enquiries-heading">
          <div>
            <p className="admin-enquiries-kicker">Studio administration</p>
            <h1>Customer enquiries</h1>
            <p>Review project requests and keep each enquiry’s status up to date.</p>
          </div>
          <span className="admin-enquiries-total">
            {pagination.total} {pagination.total === 1 ? 'enquiry' : 'enquiries'}
          </span>
        </header>

        <div className="admin-enquiries-toolbar">
          <form className="admin-enquiries-search" onSubmit={submitSearch} role="search">
            <label htmlFor="admin-enquiry-search">Search enquiries</label>
            <div className="admin-enquiries-search-control">
              <Search size={17} aria-hidden="true" />
              <input
                autoComplete="off"
                id="admin-enquiry-search"
                maxLength={120}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Name, email, or phone"
                value={searchInput}
              />
              <button type="submit">Search</button>
            </div>
          </form>
          <label className="admin-enquiries-filter" htmlFor="admin-enquiry-status">
            Filter by status
            <select
              id="admin-enquiry-status"
              onChange={(event) => {
                setStatusFilter(event.target.value)
                setPage(1)
              }}
              value={statusFilter}
            >
              <option value="">All statuses</option>
              {filterStatuses.map((status) => (
                <option key={status} value={status}>{statusLabel(status)}</option>
              ))}
            </select>
          </label>
        </div>

        {listError && <p className="admin-enquiries-error" role="alert">{listError}</p>}

        <div className={`admin-enquiries-content${selectedEnquiry ? ' has-detail' : ''}`}>
          <section className="admin-enquiries-list" aria-label="Enquiry list">
            <div className="admin-enquiries-table-wrap">
              <table className="admin-enquiries-table">
                <thead>
                  <tr>
                    <th scope="col">Customer</th>
                    <th scope="col">Phone</th>
                    <th scope="col">Website type</th>
                    <th scope="col">Budget</th>
                    <th scope="col">Submitted</th>
                    <th scope="col">Status</th>
                    <th scope="col"><span className="visually-hidden">Details</span></th>
                  </tr>
                </thead>
                <tbody>
                  {listLoading ? (
                    <tr><td className="admin-enquiries-empty" colSpan="7">
                      <LoaderCircle className="admin-enquiries-spinner" size={18} />
                      Loading enquiries…
                    </td></tr>
                  ) : enquiries.length ? enquiries.map((enquiry) => (
                    <tr key={enquiry._id}>
                      <td>
                        <strong>{enquiry.name}</strong>
                        <a href={`mailto:${enquiry.email}`}>{enquiry.email}</a>
                      </td>
                      <td>{enquiry.phone || '—'}</td>
                      <td>{enquiry.projectType}</td>
                      <td>{enquiry.budget}</td>
                      <td>{formatSubmissionDate(enquiry.createdAt)}</td>
                      <td><StatusBadge status={enquiry.status} /></td>
                      <td>
                        <button
                          className="admin-enquiries-view"
                          onClick={() => openEnquiry(enquiry._id)}
                          type="button"
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  )) : (
                    <tr><td className="admin-enquiries-empty" colSpan="7">
                      No enquiries match these filters.
                    </td></tr>
                  )}
                </tbody>
              </table>
            </div>
            <footer className="admin-enquiries-pagination">
              <span>
                Showing {pagination.total ? (page - 1) * pageSize + 1 : 0}
                –{Math.min(page * pageSize, pagination.total)} of {pagination.total}
              </span>
              <div>
                <button
                  aria-label="Previous page"
                  disabled={page <= 1 || listLoading}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                  type="button"
                >
                  <ChevronLeft size={16} /> Previous
                </button>
                <span>Page {page} of {pages}</span>
                <button
                  aria-label="Next page"
                  disabled={page >= pages || listLoading}
                  onClick={() => setPage((current) => current + 1)}
                  type="button"
                >
                  Next <ChevronRight size={16} />
                </button>
              </div>
            </footer>
          </section>

          {(detailLoading || selectedEnquiry || detailError) && (
            <aside className="admin-enquiry-detail" aria-label="Enquiry details">
              <div className="admin-enquiry-detail-heading">
                <div>
                  <p className="admin-enquiries-kicker">Enquiry details</p>
                  <h2>{selectedEnquiry?.name || (detailLoading ? 'Loading…' : 'Details')}</h2>
                </div>
                <button
                  aria-label="Close enquiry details"
                  className="admin-enquiry-detail-close"
                  onClick={() => {
                    setSelectedEnquiry(null)
                    setDetailError('')
                  }}
                  type="button"
                >
                  <X size={18} />
                </button>
              </div>
              {detailLoading ? (
                <p className="admin-enquiries-loading" role="status">Loading enquiry…</p>
              ) : detailError ? (
                <p className="admin-enquiries-error" role="alert">{detailError}</p>
              ) : selectedEnquiry && (
                <>
                  <dl className="admin-enquiry-detail-fields">
                    <div><dt>Email</dt><dd><a href={`mailto:${selectedEnquiry.email}`}>{selectedEnquiry.email}</a></dd></div>
                    <div><dt>Phone</dt><dd>{selectedEnquiry.phone || '—'}</dd></div>
                    <div><dt>Business</dt><dd>{selectedEnquiry.businessName}</dd></div>
                    <div><dt>Website type</dt><dd>{selectedEnquiry.projectType}</dd></div>
                    <div><dt>Budget</dt><dd>{selectedEnquiry.budget}</dd></div>
                    <div><dt>Submitted</dt><dd>{formatSubmissionDate(selectedEnquiry.createdAt)}</dd></div>
                    <div><dt>Email verified</dt><dd>{selectedEnquiry.emailVerified ? 'Yes' : 'No'}</dd></div>
                    <div className="admin-enquiry-project">
                      <dt>Project details</dt>
                      <dd>{selectedEnquiry.projectDescription}</dd>
                    </div>
                  </dl>
                  <div className="admin-enquiry-current-status">
                    <span>Current status</span><StatusBadge status={selectedEnquiry.status} />
                  </div>
                  {selectedEnquiry.emailVerified ? (
                    <form className="admin-enquiry-status-form" onSubmit={saveStatus}>
                      <label htmlFor="admin-enquiry-update-status">Update status</label>
                      <select
                        id="admin-enquiry-update-status"
                        onChange={(event) => setNextStatus(event.target.value)}
                        value={nextStatus}
                      >
                        {managedStatuses.map((status) => (
                          <option key={status} value={status}>{statusLabel(status)}</option>
                        ))}
                      </select>
                      <button disabled={statusSaving || nextStatus === selectedEnquiry.status} type="submit">
                        {statusSaving ? 'Saving…' : 'Save status'}
                      </button>
                    </form>
                  ) : (
                    <p className="admin-enquiry-pending-note">
                      Status changes are available after the customer verifies their email.
                    </p>
                  )}
                  {statusMessage && <p className="admin-enquiries-success" role="status">{statusMessage}</p>}
                </>
              )}
            </aside>
          )}
        </div>
          </>
        )}
          </div>
        </div>
      </div>
    </section>
  )
}
