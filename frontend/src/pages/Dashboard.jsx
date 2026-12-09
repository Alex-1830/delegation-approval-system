
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../services/api'
import { useAuth } from '../context/useAuth'

function formatDate(value) {
  if (!value) return '—'
  return new Date(value).toLocaleString()
}

function delegationStatus(delegation) {
  const now = new Date()
  const start = new Date(delegation.startDate)
  const end = new Date(delegation.endDate)

  if (!delegation.isActive) return 'INACTIVE'
  if (now < start) return 'SCHEDULED'
  if (now > end) return 'EXPIRED'
  return 'ACTIVE'
}

function StatCard({ label, value, description }) {
  return (
    <article className="metric-card">
      <p>{label}</p>
      <strong>{value}</strong>
      <span>{description}</span>
    </article>
  )
}

function StatusBadge({ status }) {
  return (
    <span className={`status-pill status-${status?.toLowerCase()}`}>
      {status || 'UNKNOWN'}
    </span>
  )
}

function EmptyState({ message }) {
  return (
    <div className="empty-state">
      <span>Nothing to display yet</span>
      <p>{message}</p>
    </div>
  )
}

function Dashboard() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const role = user?.role

  const [activeTab, setActiveTab] = useState('Overview')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [requests, setRequests] = useState([])
  const [managers, setManagers] = useState([])
  const [delegates, setDelegates] = useState([])
  const [delegations, setDelegations] = useState([])

  const [requestForm, setRequestForm] = useState({
    title: '',
    description: '',
    managerId: '',
  })

  const [delegateForm, setDelegateForm] = useState({
    name: '',
    email: '',
    password: '',
  })

  const [delegationForm, setDelegationForm] = useState({
    delegateId: '',
    startDate: '',
    endDate: '',
  })

  const [decisionComments, setDecisionComments] = useState({})
  const [processing, setProcessing] = useState(false)

  
  const fetchDashboard = useCallback(async () => {
    const emptyData = {
      requests: [],
      managers: [],
      delegates: [],
      delegations: [],
    }

    if (!role) return emptyData

    if (role === 'REQUESTER') {
      const [managerResponse, requestResponse] = await Promise.all([
        api.get('/approvals/managers'),
        api.get('/approvals/my-requests'),
      ])

      return {
        ...emptyData,
        managers: managerResponse.data.managers || [],
        requests: requestResponse.data.requests || [],
      }
    }

    if (role === 'MANAGER') {
      const [requestResponse, delegateResponse, delegationResponse] =
        await Promise.all([
          api.get('/approvals/manager'),
          api.get('/delegations/delegates'),
          api.get('/delegations/manager'),
        ])

      return {
        ...emptyData,
        requests: requestResponse.data.requests || [],
        delegates: delegateResponse.data.delegates || [],
        delegations: delegationResponse.data.delegations || [],
      }
    }

    if (role === 'DELEGATE') {
      const [requestResponse, delegationResponse] = await Promise.all([
        api.get('/delegate/requests'),
        api.get('/delegations/my-delegations'),
      ])

      return {
        ...emptyData,
        requests: requestResponse.data.requests || [],
        delegations: delegationResponse.data.delegations || [],
      }
    }

    return emptyData
  }, [role])

  const refreshDashboard = async () => {
    setLoading(true)
    setError('')

    try {
      const data = await fetchDashboard()

      setRequests(data.requests)
      setManagers(data.managers)
      setDelegates(data.delegates)
      setDelegations(data.delegations)
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Unable to load dashboard information. Please refresh.'
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let cancelled = false

    async function loadInitialDashboard() {
      try {
        const data = await fetchDashboard()

        if (cancelled) return

        setRequests(data.requests)
        setManagers(data.managers)
        setDelegates(data.delegates)
        setDelegations(data.delegations)
      } catch (err) {
        if (!cancelled) {
          setError(
            err.response?.data?.message ||
            'Unable to load dashboard information.'
          )
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    loadInitialDashboard()

    return () => {
      cancelled = true
    }
  }, [fetchDashboard])


  const clearMessages = () => {
    setError('')
    setSuccess('')
  }

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  const handleCreateRequest = async (e) => {
    e.preventDefault()
    clearMessages()
    setProcessing(true)

    try {
      await api.post('/approvals', requestForm)

      setSuccess('Approval request submitted successfully.')
      setRequestForm({
        title: '',
        description: '',
        managerId: '',
      })

      setActiveTab('My Requests')
      await refreshDashboard()
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Failed to create approval request.'
      )
    } finally {
      setProcessing(false)
    }
  }

  const handleCreateDelegate = async (e) => {
    e.preventDefault()
    clearMessages()
    setProcessing(true)

    try {
      await api.post('/auth/create-delegate', delegateForm)

      setSuccess('Delegate account created successfully.')
      setDelegateForm({
        name: '',
        email: '',
        password: '',
      })

      await refreshDashboard()
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Failed to create delegate account.'
      )
    } finally {
      setProcessing(false)
    }
  }

  const handleCreateDelegation = async (e) => {
    e.preventDefault()
    clearMessages()
    setProcessing(true)

    try {
      await api.post('/delegations', delegationForm)

      setSuccess('Delegation assigned successfully.')
      setDelegationForm({
        delegateId: '',
        startDate: '',
        endDate: '',
      })

      await refreshDashboard()
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Failed to assign delegation.'
      )
    } finally {
      setProcessing(false)
    }
  }

  const handleDecision = async (requestId, status) => {
    clearMessages()
    setProcessing(true)

    try {
      const comments = decisionComments[requestId] || ''

      if (role === 'MANAGER') {
        await api.patch(`/approvals/${requestId}/decision`, {
          status,
          comments,
        })
      } else if (role === 'DELEGATE') {
        await api.patch(`/delegate/requests/${requestId}/decision`, {
          status,
          comments,
        })
      }

      setSuccess(`Request ${status.toLowerCase()} successfully.`)
      await refreshDashboard()
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Unable to process this approval.'
      )
    } finally {
      setProcessing(false)
    }
  }

  const handleDeactivate = async (delegationId) => {
    clearMessages()
    setProcessing(true)

    try {
      await api.patch(`/delegations/${delegationId}/deactivate`)

      setSuccess('Delegation deactivated successfully.')
      await refreshDashboard()
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Failed to deactivate delegation.'
      )
    } finally {
      setProcessing(false)
    }
  }

  const navigation = {
    REQUESTER: ['Overview', 'New Request', 'My Requests'],
    MANAGER: ['Overview', 'Approvals', 'Delegations', 'Team'],
    DELEGATE: ['Overview', 'Assigned Requests', 'My Delegations'],
  }

  const pendingRequests = requests.filter(
    (request) => request.status === 'PENDING'
  )

  const approvedRequests = requests.filter(
    (request) => request.status === 'APPROVED'
  )

  const activeDelegations = delegations.filter(
    (item) => delegationStatus(item) === 'ACTIVE'
  )

  const renderRequestCards = (items, allowDecision = false) => {
    if (items.length === 0) {
      return (
        <EmptyState message="There are no approval requests to display." />
      )
    }

    return (
      <div className="request-list">
        {items.map((request) => (
          <article className="request-card" key={request._id}>
            <div className="request-card-header">
              <div>
                <h3>{request.title}</h3>
                <p className="request-id">
                  Request ID: {request._id.slice(-8).toUpperCase()}
                </p>
              </div>
              <StatusBadge status={request.status} />
            </div>

            <p className="request-description">
              {request.description}
            </p>

            <div className="request-meta">
              {request.requester && (
                <span>
                  <strong>Requester:</strong> {request.requester.name}
                </span>
              )}

              {request.manager && (
                <span>
                  <strong>Manager:</strong> {request.manager.name}
                </span>
              )}

              <span>
                <strong>Submitted:</strong> {formatDate(request.createdAt)}
              </span>
            </div>

            {request.status !== 'PENDING' && (
              <div className="decision-information">
                <strong>Decision:</strong> {request.status}
                {request.decisionAt && (
                  <p>Decision date: {formatDate(request.decisionAt)}</p>
                )}
                {request.comments && <p>Remarks: {request.comments}</p>}
              </div>
            )}

            {allowDecision && request.status === 'PENDING' && (
              <div className="decision-area">
                <label htmlFor={`comments-${request._id}`}>
                  Decision remarks (optional)
                </label>

                <textarea
                  id={`comments-${request._id}`}
                  rows="2"
                  placeholder="Enter your remarks..."
                  value={decisionComments[request._id] || ''}
                  onChange={(e) =>
                    setDecisionComments((previous) => ({
                      ...previous,
                      [request._id]: e.target.value,
                    }))
                  }
                />

                <div className="decision-actions">
                  <button
                    className="approve-button"
                    disabled={processing}
                    onClick={() =>
                      handleDecision(request._id, 'APPROVED')
                    }
                  >
                    Approve
                  </button>

                  <button
                    className="reject-button"
                    disabled={processing}
                    onClick={() =>
                      handleDecision(request._id, 'REJECTED')
                    }
                  >
                    Reject
                  </button>
                </div>
              </div>
            )}
          </article>
        ))}
      </div>
    )
  }

  const renderDelegationCards = (items, managerView = false) => {
    if (items.length === 0) {
      return (
        <EmptyState message="No delegations have been recorded yet." />
      )
    }

    return (
      <div className="request-list">
        {items.map((item) => {
          const status = delegationStatus(item)

          return (
            <article className="request-card" key={item._id}>
              <div className="request-card-header">
                <h3>
                  {managerView
                    ? item.delegate?.name || 'Delegate'
                    : item.manager?.name || 'Manager'}
                </h3>

                <StatusBadge status={status} />
              </div>

              <div className="request-meta">
                <span>
                  <strong>Start:</strong> {formatDate(item.startDate)}
                </span>
                <span>
                  <strong>End:</strong> {formatDate(item.endDate)}
                </span>
                {managerView && item.delegate?.email && (
                  <span>
                    <strong>Email:</strong> {item.delegate.email}
                  </span>
                )}
              </div>

              {managerView && item.isActive && (
                <button
                  className="reject-button deactivate-button"
                  disabled={processing}
                  onClick={() => handleDeactivate(item._id)}
                >
                  Deactivate delegation
                </button>
              )}
            </article>
          )
        })}
      </div>
    )
  }

  const renderRequesterContent = () => {
    if (activeTab === 'New Request') {
      return (
        <section className="panel">
          <div className="section-heading">
            <div>
              <p className="eyebrow">REQUEST MANAGEMENT</p>
              <h2>Create approval request</h2>
              <p>Submit your request to the responsible manager.</p>
            </div>
          </div>

          <form className="dashboard-form" onSubmit={handleCreateRequest}>
            <label>Request title</label>
            <input
              value={requestForm.title}
              onChange={(e) =>
                setRequestForm({
                  ...requestForm,
                  title: e.target.value,
                })
              }
              placeholder="Enter request title"
              required
            />

            <label>Request description</label>
            <textarea
              rows="5"
              value={requestForm.description}
              onChange={(e) =>
                setRequestForm({
                  ...requestForm,
                  description: e.target.value,
                })
              }
              placeholder="Explain your request..."
              required
            />

            <label>Select manager</label>
            <select
              value={requestForm.managerId}
              onChange={(e) =>
                setRequestForm({
                  ...requestForm,
                  managerId: e.target.value,
                })
              }
              required
            >
              <option value="">Choose a manager</option>
              {managers.map((manager) => (
                <option key={manager._id} value={manager._id}>
                  {manager.name} — {manager.email}
                </option>
              ))}
            </select>

            {managers.length === 0 && (
              <p className="form-note">
                No manager accounts are currently available.
              </p>
            )}

            <button
              className="primary-button"
              type="submit"
              disabled={processing || managers.length === 0}
            >
              {processing ? 'Submitting...' : 'Submit request'}
            </button>
          </form>
        </section>
      )
    }

    if (activeTab === 'My Requests') {
      return (
        <section className="panel">
          <div className="section-heading">
            <div>
              <p className="eyebrow">REQUEST HISTORY</p>
              <h2>My approval requests</h2>
            </div>
            <button
              className="secondary-button"
              onClick={refreshDashboard}
              disabled={loading}
            >
              Refresh
            </button>
          </div>

          {renderRequestCards(requests)}
        </section>
      )
    }

    return (
      <>
        <div className="metric-grid">
          <StatCard
            label="Total requests"
            value={requests.length}
            description="Requests submitted"
          />
          <StatCard
            label="Pending"
            value={pendingRequests.length}
            description="Awaiting a decision"
          />
          <StatCard
            label="Approved"
            value={approvedRequests.length}
            description="Successfully approved"
          />
        </div>

        <section className="panel">
          <div className="section-heading">
            <div>
              <p className="eyebrow">RECENT ACTIVITY</p>
              <h2>Your recent requests</h2>
            </div>
            <button
              className="secondary-button"
              onClick={() => setActiveTab('New Request')}
            >
              New request
            </button>
          </div>

          {renderRequestCards(requests.slice(0, 4))}
        </section>
      </>
    )
  }

  const renderManagerContent = () => {
    if (activeTab === 'Approvals') {
      return (
        <section className="panel">
          <div className="section-heading">
            <div>
              <p className="eyebrow">APPROVAL WORKFLOW</p>
              <h2>Incoming approval requests</h2>
              <p>Review requests assigned to you.</p>
            </div>
            <button
              className="secondary-button"
              onClick={refreshDashboard}
              disabled={loading}
            >
              Refresh
            </button>
          </div>

          {renderRequestCards(requests, true)}
        </section>
      )
    }

    if (activeTab === 'Team') {
      return (
        <section className="panel">
          <div className="section-heading">
            <div>
              <p className="eyebrow">TEAM MANAGEMENT</p>
              <h2>Create delegate account</h2>
              <p>Register a user who can receive delegated authority.</p>
            </div>
          </div>

          <form className="dashboard-form" onSubmit={handleCreateDelegate}>
            <label>Delegate name</label>
            <input
              value={delegateForm.name}
              onChange={(e) =>
                setDelegateForm({
                  ...delegateForm,
                  name: e.target.value,
                })
              }
              placeholder="Enter delegate name"
              required
            />

            <label>Email address</label>
            <input
              type="email"
              value={delegateForm.email}
              onChange={(e) =>
                setDelegateForm({
                  ...delegateForm,
                  email: e.target.value,
                })
              }
              placeholder="Enter delegate email"
              required
            />

            <label>Temporary password</label>
            <input
              type="password"
              minLength="8"
              value={delegateForm.password}
              onChange={(e) =>
                setDelegateForm({
                  ...delegateForm,
                  password: e.target.value,
                })
              }
              placeholder="Minimum 8 characters"
              required
            />

            <button
              className="primary-button"
              type="submit"
              disabled={processing}
            >
              {processing ? 'Creating...' : 'Create delegate'}
            </button>
          </form>

          <div className="subsection">
            <h3>Registered delegates</h3>
            {delegates.length === 0 ? (
              <EmptyState message="No delegate accounts have been created." />
            ) : (
              <div className="team-list">
                {delegates.map((delegate) => (
                  <div className="team-member" key={delegate._id}>
                    <div className="avatar">
                      {delegate.name?.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <strong>{delegate.name}</strong>
                      <p>{delegate.email}</p>
                    </div>
                    <StatusBadge status="DELEGATE" />
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )
    }

    if (activeTab === 'Delegations') {
      return (
        <section className="panel">
          <div className="section-heading">
            <div>
              <p className="eyebrow">AUTHORITY MANAGEMENT</p>
              <h2>Assign delegation</h2>
              <p>Give approval authority to a registered delegate.</p>
            </div>
          </div>

          <form
            className="dashboard-form"
            onSubmit={handleCreateDelegation}
          >
            <label>Select delegate</label>
            <select
              value={delegationForm.delegateId}
              onChange={(e) =>
                setDelegationForm({
                  ...delegationForm,
                  delegateId: e.target.value,
                })
              }
              required
            >
              <option value="">Choose a delegate</option>
              {delegates.map((delegate) => (
                <option key={delegate._id} value={delegate._id}>
                  {delegate.name} — {delegate.email}
                </option>
              ))}
            </select>

            <label>Delegation start date and time</label>
            <input
              type="datetime-local"
              value={delegationForm.startDate}
              onChange={(e) =>
                setDelegationForm({
                  ...delegationForm,
                  startDate: e.target.value,
                })
              }
              required
            />

            <label>Delegation end date and time</label>
            <input
              type="datetime-local"
              value={delegationForm.endDate}
              onChange={(e) =>
                setDelegationForm({
                  ...delegationForm,
                  endDate: e.target.value,
                })
              }
              required
            />

            <button
              className="primary-button"
              type="submit"
              disabled={processing || delegates.length === 0}
            >
              {processing ? 'Assigning...' : 'Assign delegation'}
            </button>
          </form>

          <div className="subsection">
            <h3>Delegation records</h3>
            {renderDelegationCards(delegations, true)}
          </div>
        </section>
      )
    }

    return (
      <>
        <div className="metric-grid">
          <StatCard
            label="Incoming requests"
            value={requests.length}
            description="Total assigned requests"
          />
          <StatCard
            label="Awaiting decision"
            value={pendingRequests.length}
            description="Pending approvals"
          />
          <StatCard
            label="Active delegations"
            value={activeDelegations.length}
            description="Currently valid delegations"
          />
          <StatCard
            label="Team delegates"
            value={delegates.length}
            description="Registered delegate accounts"
          />
        </div>

        <section className="panel">
          <div className="section-heading">
            <div>
              <p className="eyebrow">ACTION REQUIRED</p>
              <h2>Pending approval requests</h2>
            </div>
            <button
              className="secondary-button"
              onClick={() => setActiveTab('Approvals')}
            >
              View all
            </button>
          </div>

          {renderRequestCards(pendingRequests.slice(0, 4), true)}
        </section>
      </>
    )
  }

  const renderDelegateContent = () => {
    if (activeTab === 'My Delegations') {
      return (
        <section className="panel">
          <div className="section-heading">
            <div>
              <p className="eyebrow">DELEGATION INFORMATION</p>
              <h2>My delegations</h2>
              <p>Approval authority assigned to you by managers.</p>
            </div>
          </div>

          {renderDelegationCards(delegations)}
        </section>
      )
    }

    if (activeTab === 'Assigned Requests') {
      return (
        <section className="panel">
          <div className="section-heading">
            <div>
              <p className="eyebrow">DELEGATED APPROVALS</p>
              <h2>Assigned approval requests</h2>
              <p>Only requests under currently active delegations appear here.</p>
            </div>
            <button
              className="secondary-button"
              onClick={refreshDashboard}
              disabled={loading}
            >
              Refresh
            </button>
          </div>

          {renderRequestCards(requests, true)}
        </section>
      )
    }

    return (
      <>
        <div className="metric-grid">
          <StatCard
            label="Assigned requests"
            value={requests.length}
            description="Currently available requests"
          />
          <StatCard
            label="Pending"
            value={pendingRequests.length}
            description="Awaiting your decision"
          />
          <StatCard
            label="Active delegations"
            value={activeDelegations.length}
            description="Authority currently available"
          />
        </div>

        <section className="panel">
          <div className="section-heading">
            <div>
              <p className="eyebrow">YOUR WORK QUEUE</p>
              <h2>Approval requests</h2>
            </div>
            <button
              className="secondary-button"
              onClick={() => setActiveTab('Assigned Requests')}
            >
              View all
            </button>
          </div>

          {renderRequestCards(requests.slice(0, 4), true)}
        </section>
      </>
    )
  }

  if (!role) {
    return <div className="loading-screen">Loading user account...</div>
  }

  const roleNavigation = navigation[role] || []

  return (
    <div className="dashboard-shell">
      <aside className="dashboard-sidebar">
        <div className="sidebar-brand">
          <div className="brand-mark small">DA</div>
          <div>
            <strong>Approval Portal</strong>
            <span>Management System</span>
          </div>
        </div>

        <div className="sidebar-user">
          <div className="avatar">
            {user.name?.charAt(0).toUpperCase()}
          </div>
          <div>
            <strong>{user.name}</strong>
            <span>{role}</span>
          </div>
        </div>

        <p className="sidebar-label">WORKSPACE</p>

        <nav className="sidebar-navigation">
          {roleNavigation.map((item) => (
            <button
              key={item}
              className={`navigation-button ${
                activeTab === item ? 'navigation-active' : ''
              }`}
              onClick={() => {
                setActiveTab(item)
                clearMessages()
              }}
            >
              {item === 'Overview' && '▦'}
              {item === 'New Request' && '+'}
              {item === 'My Requests' && '☷'}
              {item === 'Approvals' && '✓'}
              {item === 'Delegations' && '⇄'}
              {item === 'Team' && '♙'}
              {item === 'Assigned Requests' && '☑'}
              {item === 'My Delegations' && '⇆'}
              <span>{item}</span>
            </button>
          ))}
        </nav>

        <button className="sidebar-logout" onClick={handleLogout}>
          ↪ <span>Sign out</span>
        </button>
      </aside>

      <main className="dashboard-main">
        <header className="dashboard-topbar">
          <div>
            <p className="eyebrow">DELEGATION APPROVAL SYSTEM</p>
            <h1>{activeTab}</h1>
          </div>

          <div className="topbar-user">
            <span>{user.name}</span>
            <StatusBadge status={role} />
          </div>
        </header>

        <div className="dashboard-content">
          <div className="welcome-heading">
            <div>
              <h2>Hello, {user.name}!</h2>
              <p>Welcome to your {role.toLowerCase()} workspace.</p>
            </div>

            <button
              className="secondary-button"
              onClick={refreshDashboard}
              disabled={loading}
            >
              {loading ? 'Loading...' : '↻ Refresh'}
            </button>
          </div>

          {error && <div className="alert alert-error">{error}</div>}
          {success && <div className="alert alert-success">{success}</div>}

          {loading ? (
            <div className="loading-screen">Loading dashboard...</div>
          ) : role === 'REQUESTER' ? (
            renderRequesterContent()
          ) : role === 'MANAGER' ? (
            renderManagerContent()
          ) : role === 'DELEGATE' ? (
            renderDelegateContent()
          ) : (
            <EmptyState message="Your account role is not recognized." />
          )}
        </div>
      </main>
    </div>
  )
}

export default Dashboard
