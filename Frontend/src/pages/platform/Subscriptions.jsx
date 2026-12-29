import { useEffect, useMemo, useRef, useState } from 'react'
import { FiCheckCircle, FiCreditCard, FiFilter, FiPlus, FiRefreshCw, FiSearch, FiUsers, FiX } from 'react-icons/fi'
import { Pencil, Trash2 } from 'lucide-react'
import SubscriptionDates from './SubscriptionDates.jsx'
import { subscriptionToday, pastDateMessage } from './subscriptionCalendar.js'
import SubscriptionPriceField from './SubscriptionPriceField.jsx'
import PlanNameField from './PlanNameField.jsx'
import MaximumUsersField from './MaximumUsersField.jsx'
import ViewDialog from '../../components/ViewDialog.jsx'
import DashboardLayout from '../../layouts/DashboardLayout.jsx'
import PageHeader from '../../components/PageHeader.jsx'
import TablePagination, { PAGE_SIZE } from '../../components/TablePagination.jsx'
import { useScreenAccess } from '../../auth/ScreenAccess.jsx'
import { subscriptionsApi } from '../../api/apiEndpoints.js'
import { getColleges, unwrapCollegeRecord } from '../../auth/collegeApi.js'
import './PlatformManagement.css'

const emptyForm = () => ({ organizationId: '', planName: '', billingCycle: 'Monthly', price: '', maximumUsers: '', status: 'Active', startDate: '', endDate: '' })
const listFrom = response => {
  let current = response
  for (let depth = 0; depth < 6 && current; depth += 1) {
    if (Array.isArray(current)) return current
    if (typeof current !== 'object') return []
    const collection = current.organizations ?? current.colleges ?? current.items ?? current.records ?? current.rows
    if (Array.isArray(collection)) return collection
    current = current.data ?? current.result ?? current.payload
  }
  return []
}
const dateValue = value => {
  if (!value) return null
  const raw = String(value).slice(0, 10)
  const [year, month, day] = raw.split('-').map(Number)
  if (year && month && day) return new Date(year, month - 1, day)
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}
const dateLabel = value => {
  if (!value) return 'Not set'
  const date = dateValue(value)
  return date ? date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : String(value)
}
const money = value => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(Number(value) || 0)
const statusKey = value => String(value || 'unknown').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')
const remainingDays = value => {
  const date = dateValue(value)
  if (!date) return null
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return Math.ceil((date.getTime() - today.getTime()) / 86400000)
}

const requiredFields = {
  organizationId: 'Organization', planName: 'Plan name', billingCycle: 'Billing cycle',
  price: 'Price', maximumUsers: 'Maximum users', status: 'Status',
  startDate: 'Start date', endDate: 'End date',
}

function SubscriptionFields({ form, onChange, creating = false, errors = {} }) {
  return <>
    <PlanNameField requiredError={errors.planName} value={form.planName} onChange={onChange} />
    <label><span>Billing cycle <b>*</b></span><select name="billingCycle" value={form.billingCycle} onChange={onChange} required>
      <option>Monthly</option><option>Quarterly</option><option>Half-yearly</option><option>Yearly</option>
    </select></label>
    <SubscriptionPriceField requiredError={errors.price} value={form.price} onChange={value => onChange({ target: { name: 'price', value } })} />
    <MaximumUsersField requiredError={errors.maximumUsers} value={form.maximumUsers} onChange={value => onChange({ target: { name: 'maximumUsers', value } })} />
    <label><span>Status <b>*</b></span><select name="status" value={form.status} onChange={onChange} required>
      <option>Active</option><option>Trial</option>
      {!creating && <><option>Suspended</option><option>Cancelled</option></>}
    </select></label>
    <SubscriptionDates errors={errors} form={form} onChange={onChange} creating={creating} />
  </>
}

export default function Subscriptions() {
  const { access, canView, canAction, loading: accessLoading } = useScreenAccess()
  const isSuperAdmin = access?.isSuperAdmin === true
  const permitted = isSuperAdmin && canView('/subscriptions')
  const canCreate = permitted && canAction('/subscriptions', 'create')
  const canEdit = permitted && canAction('/subscriptions', 'edit')
  const canDelete = permitted && canAction('/subscriptions', 'delete')
  const [action, setAction] = useState(null)
  const [editForm, setEditForm] = useState(emptyForm)
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const [actionError, setActionError] = useState('')
  const [mutating, setMutating] = useState(false)
  const mutation = useRef(false)
  const [organizations, setOrganizations] = useState([])
  const [subscriptions, setSubscriptions] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [attempted, setAttempted] = useState(false)
  const missing = Object.keys(requiredFields).filter(name => !String(form[name] ?? '').trim())
  const errors = attempted ? Object.fromEntries(missing.map(name => [name, requiredFields[name] + ' is required.'])) : {}
  const [formOpen, setFormOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All statuses')
  const [cycleFilter, setCycleFilter] = useState('All billing cycles')
  const [page, setPage] = useState(1)

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(''), 3000)
    return () => window.clearTimeout(timer)
  }, [notice])

  const refresh = async () => {
    setRefreshing(true)
    try {
      const rows = await subscriptionsApi.list()
      setSubscriptions(rows)
      return rows
    } finally {
      setRefreshing(false)
    }
  }

  useEffect(() => {
    if (!permitted) return
    let active = true
    setLoading(true)
    setError('')
    Promise.allSettled([getColleges(), subscriptionsApi.list()]).then(([organizationResult, subscriptionResult]) => {
      if (!active) return
      if (organizationResult.status === 'fulfilled') {
        setOrganizations(listFrom(organizationResult.value).map(item => unwrapCollegeRecord(item)).map(item => ({
          id: item.collegeId ?? item.CollegeId ?? item.id ?? item.organizationId,
          name: item.collegeName ?? item.CollegeName ?? item.name ?? item.organizationName,
        })).filter(item => item.id != null && item.name))
      } else {
        setError(organizationResult.reason?.message || 'Organizations could not be loaded.')
      }
      if (subscriptionResult.status === 'fulfilled') setSubscriptions(subscriptionResult.value)
      else setError(subscriptionResult.reason?.message || 'Subscriptions could not be loaded.')
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [permitted])

  const organizationOptions = useMemo(() => [...organizations].sort((a, b) => a.name.localeCompare(b.name)), [organizations])
  const activeCount = subscriptions.filter(item => String(item.status).toLowerCase() === 'active').length
  const trialCount = subscriptions.filter(item => String(item.status).toLowerCase() === 'trial').length
  const expiringCount = subscriptions.filter(item => {
    const days = remainingDays(item.endDate)
    return String(item.status).toLowerCase() === 'active' && days != null && days >= 0 && days <= 30
  }).length
  const visibleSubscriptions = useMemo(() => {
    const term = search.trim().toLowerCase()
    return subscriptions.filter(item => {
      const matchesSearch = !term || [item.organizationName, item.planName, item.billingCycle, item.status]
        .some(value => String(value ?? '').toLowerCase().includes(term))
      const matchesStatus = statusFilter === 'All statuses' || String(item.status || '').toLowerCase() === statusFilter.toLowerCase()
      const matchesCycle = cycleFilter === 'All billing cycles' || String(item.billingCycle || '').toLowerCase() === cycleFilter.toLowerCase()
      return matchesSearch && matchesStatus && matchesCycle
    })
  }, [subscriptions, search, statusFilter, cycleFilter])
  const totalPages = Math.max(1, Math.ceil(visibleSubscriptions.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const pageRows = visibleSubscriptions.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  useEffect(() => {
    if (page > totalPages) setPage(totalPages)
  }, [page, totalPages])

  const hasFilters = search !== '' || statusFilter !== 'All statuses' || cycleFilter !== 'All billing cycles'
  const clearFilters = () => {
    setSearch('')
    setStatusFilter('All statuses')
    setCycleFilter('All billing cycles')
    setPage(1)
  }

  const updateFilter = (setFilter, value) => {
    setFilter(value)
    setPage(1)
  }

  const updateField = event => {
    const { name, value } = event.target
    setForm(current => ({
      ...current,
      [name]: value,
      ...(name === 'startDate' && current.endDate && current.endDate < value ? { endDate: '' } : {}),
    }))
  }

  const submit = async event => {
    event.preventDefault()
    setAttempted(true)
    if (missing.length || !event.currentTarget.checkValidity()) return
    const today = subscriptionToday()
    if (form.startDate < today || form.endDate < today) {
      setError(pastDateMessage)
      return
    }
    setError('')
    setNotice('')
    setSaving(true)
    try {
      const created = await subscriptionsApi.create({
        ...form,
        organizationId: Number(form.organizationId),
        price: Number(form.price),
        maximumUsers: Number(form.maximumUsers),
      })
      if (created?.subscriptionId) setSubscriptions(current => [created, ...current])
      setForm(emptyForm())
      setAttempted(false)
      setFormOpen(false)
      setNotice('Subscription created successfully.')
      if (!created?.subscriptionId) {
        try {
          await refresh()
        } catch (reason) {
          setError(reason.message || 'Subscription was created, but the directory could not be refreshed.')
        }
      }
    } catch (reason) {
      setError(reason.message || 'The subscription could not be saved.')
    } finally {
      setSaving(false)
    }
  }

  const openAction = (type, row) => {
    const initial = type === 'edit' ? {
      organizationId: row.organizationId,
      planName: row.planName,
      billingCycle: row.billingCycle,
      price: row.price,
      maximumUsers: row.maximumUsers,
      status: row.status,
      startDate: row.startDate?.slice(0, 10) ?? '',
      endDate: row.endDate?.slice(0, 10) ?? '',
    } : null
    if (initial) setEditForm(initial)
    setActionError('')
    setAction({ type, row, initial })
  }

  const closeAction = () => {
    if (mutation.current) return
    if (action.initial && Object.keys(action.initial).some(key => String(editForm[key]) !== String(action.initial[key]))) {
      setConfirmDiscard(true)
      return
    }
    setAction(null)
  }

  const submitAction = async event => {
    event.preventDefault()
    if (!action || mutation.current) return
    const { type, row } = action
    if (type === 'edit' && editForm.endDate <= editForm.startDate) {
      setActionError('End date must be later than the start date.')
      return
    }

    mutation.current = true
    setMutating(true)
    setActionError('')
    setError('')
    setNotice('')
    try {
      if (type === 'edit') {
        const updated = await subscriptionsApi.update(row.subscriptionId, {
          ...editForm,
          price: Number(editForm.price),
          maximumUsers: Number(editForm.maximumUsers),
        })
        if (updated?.subscriptionId) {
          setSubscriptions(current => current.map(item => item.subscriptionId === row.subscriptionId ? updated : item))
        }
        setNotice('Subscription updated successfully.')
      } else {
        await subscriptionsApi.remove(row.subscriptionId)
        setSubscriptions(current => current.filter(item => item.subscriptionId !== row.subscriptionId))
        setNotice('Subscription deleted successfully.')
      }
      try {
        await refresh()
      } catch {
        setError('The change was saved, but the directory could not be refreshed.')
      }
      setAction(null)
    } catch (reason) {
      setActionError((reason.status < 500 && reason.backendMessage) || reason.message || 'The subscription could not be changed.')
    } finally {
      mutation.current = false
      setMutating(false)
    }
  }

  return <DashboardLayout>
    <main className="platform-management platform-subscriptions">
      <PageHeader title="Subscriptions" subtitle="Manage organization plans, billing terms, and user capacity."
        breadcrumb={['Home', 'Platform', 'Subscriptions']}
        compactSummary={[
          { label: 'Total', value: subscriptions.length },
          { label: 'Active', value: activeCount, tone: 'active' },
          { label: 'Trial', value: trialCount, tone: 'warning' },
          { label: 'Expiring soon', value: expiringCount, tone: 'warning' },
        ]} />

      {!accessLoading && !permitted && <section className="platform-management__notice" role="alert">This workspace is available to Super Admins.</section>}
      {error && <section className="platform-management__notice platform-management__notice--error" role="alert">{error}<button type="button" onClick={() => setError('')} aria-label="Dismiss error"><FiX /></button></section>}
      {notice && <section className="platform-management__notice platform-management__notice--success" role="status"><FiCheckCircle />{notice}<button type="button" onClick={() => setNotice('')} aria-label="Dismiss message"><FiX /></button></section>}

      {permitted && <>
        {canCreate && <section className="platform-management__card" aria-label="Create subscription">
          <div className="platform-management__toolbar platform-subscriptions__toolbar">
            <div className="platform-subscriptions__section-title">
              <span className="platform-subscriptions__icon"><FiCreditCard /></span>
              <div><span className="platform-subscriptions__eyebrow">PLAN SETUP</span><h2>Create subscription</h2><p>Assign a plan, billing term, and user limit to an organization.</p></div>
            </div>
            <button type="button" className="platform-subscriptions__toggle" onClick={() => { setAttempted(false); setFormOpen(value => !value) }} aria-expanded={formOpen}>
              {formOpen ? <FiX /> : <FiPlus />}{formOpen ? 'Hide form' : 'New subscription'}
            </button>
          </div>
          {formOpen && <div className="platform-subscriptions__form-layout">
            <form className="platform-management__form platform-subscriptions__form" data-validation="custom" noValidate onSubmit={submit}>
              <label><span>Organization <b>*</b></span><select name="organizationId" aria-invalid={Boolean(errors.organizationId)} aria-describedby={errors.organizationId ? 'organization-required' : undefined} value={form.organizationId} onChange={updateField} required disabled={loading || organizationOptions.length === 0}>
                <option value="">Select organization</option>{organizationOptions.map(organization => <option key={organization.id} value={organization.id}>{organization.name}</option>)}
              </select>
                {errors.organizationId && <small id="organization-required" className="platform-subscriptions__field-error">{errors.organizationId}</small>}
              </label>
              <SubscriptionFields creating errors={errors} form={form} onChange={updateField} />
              <div className="platform-management__form-actions platform-subscriptions__form-actions">
                {attempted && missing.length > 0
                  ? <div role="alert" className="platform-subscriptions__field-error">Please complete the following fields: {missing.map(name => requiredFields[name]).join(', ')}.</div>
                  : <span>All fields are required.</span>}
                <button type="submit" disabled={saving || loading || refreshing || mutating || organizationOptions.length === 0}>{saving ? 'Saving…' : <><FiCheckCircle />Create subscription</>}</button>
              </div>
              {!loading && organizationOptions.length === 0 && <p className="platform-management__hint platform-subscriptions__empty-org">No organizations are available. Add an organization before creating a subscription.</p>}
            </form>
          </div>}
        </section>}

        <section className="platform-management__card" aria-label="Subscription directory">
          <div className="platform-management__toolbar platform-subscriptions__toolbar platform-subscriptions__directory-heading">
            <div className="platform-subscriptions__section-title">
              <span className="platform-subscriptions__icon"><FiUsers /></span>
              <div><span className="platform-subscriptions__eyebrow">ORGANIZATION PLANS</span><h2>Subscription directory</h2><p>Review billing, capacity, and renewal dates across organizations.</p></div>
            </div>
            <span className="platform-management__count">{visibleSubscriptions.length} of {subscriptions.length} records</span>
          </div>
          <div className="platform-subscriptions__filters">
            <label className="platform-subscriptions__search">
              <span className="platform-management__sr-only">Search subscriptions</span><FiSearch />
              <input type="search" value={search} onChange={event => updateFilter(setSearch, event.target.value)} placeholder="Search organization or plan" />
            </label>
            <label><FiFilter /><span className="platform-management__sr-only">Filter by status</span><select value={statusFilter} onChange={event => updateFilter(setStatusFilter, event.target.value)}>
              <option>All statuses</option><option>Active</option><option>Trial</option><option>Suspended</option><option>Cancelled</option>
            </select></label>
            <label><FiCreditCard /><span className="platform-management__sr-only">Filter by billing cycle</span><select value={cycleFilter} onChange={event => updateFilter(setCycleFilter, event.target.value)}>
              <option>All billing cycles</option><option>Monthly</option><option>Quarterly</option><option>Half-yearly</option><option>Yearly</option>
            </select></label>
            <button type="button" className="platform-subscriptions__clear" onClick={clearFilters} disabled={!hasFilters}>
              <FiX aria-hidden="true" /> Clear Filters
            </button>
            <button type="button" className="platform-subscriptions__refresh" onClick={() => refresh().catch(reason => setError(reason.message || 'Subscriptions could not be refreshed.'))} disabled={refreshing || loading || mutating || saving} aria-label="Refresh subscriptions" title="Refresh subscriptions">
              <FiRefreshCw className={refreshing ? 'is-spinning' : ''} />{refreshing ? 'Refreshing' : 'Refresh'}
            </button>
          </div>
          {loading ? <p className="platform-management__state" role="status">Loading subscriptions…</p> :
            <div className="platform-management__table-wrap" tabIndex={0} role="region" aria-label="Subscription directory records"><table className="platform-management__table platform-subscriptions__table">
              <thead><tr><th>Organization / plan</th><th>Billing</th><th>Price</th><th>Maximum users</th><th>Accessed users</th><th>Status</th><th>Subscription term</th><th>Actions</th></tr></thead>
              <tbody>{pageRows.map((row, index) => {
                const days = remainingDays(row.endDate)
                const status = statusKey(row.status)
                const rowId = row.subscriptionId ?? row.id ?? `${row.organizationId}-${row.planName}-${index}`
                return <tr key={rowId}>
                  <td><strong>{row.organizationName || 'Unnamed organization'}</strong><small>{row.planName || 'Plan not named'}</small></td>
                  <td><span className="platform-subscriptions__cycle">{row.billingCycle || '—'}</span></td>
                  <td className="platform-subscriptions__price-cell"><strong>{money(row.price)}</strong></td>
                  <td><span className="platform-subscriptions__capacity"><FiUsers />{row.maximumUsers ?? '—'}<small>users</small></span></td>
                  <td><span className="platform-subscriptions__capacity"><FiUsers aria-hidden="true" /><span>{row.accessedUsersCount ?? '—'} / {row.maximumUsers ?? '—'}</span><small>users</small></span></td>
                  <td><span className={`platform-management__status platform-management__status--${status}`}>{row.status || 'Unknown'}</span></td>
                  <td><strong>{dateLabel(row.startDate)} – {dateLabel(row.endDate)}</strong><small>{days == null ? 'Term not set' : days < 0 ? 'Expired' : days === 0 ? 'Ends today' : `Ends in ${days} day${days === 1 ? '' : 's'}`}</small></td>
                  <td><div className="platform-subscriptions__row-actions">
                    {canEdit && <button type="button" title="Edit Subscription" aria-label="Edit Subscription" disabled={!row.subscriptionId || mutating || refreshing || saving} onClick={() => openAction('edit', row)}><Pencil size={16} aria-hidden="true" /></button>}
                    {canDelete && <button type="button" title="Delete Subscription" aria-label="Delete Subscription" disabled={!row.subscriptionId || mutating || refreshing || saving} onClick={() => openAction('delete', row)}><Trash2 size={16} aria-hidden="true" /></button>}
                  </div></td>
                </tr>
              })}</tbody>
            </table>{!visibleSubscriptions.length && <div className="platform-subscriptions__empty-state">
              <span className="platform-subscriptions__empty-icon"><FiCreditCard /></span>
              <strong>{subscriptions.length ? 'No subscriptions match these filters' : 'No subscriptions yet'}</strong>
              <p>{subscriptions.length ? 'Clear a filter or try a different search.' : 'Create the first subscription to start tracking plans and renewals.'}</p>
              {!subscriptions.length && canCreate && !formOpen && <button type="button" className="platform-subscriptions__clear" onClick={() => setFormOpen(true)}>Create subscription</button>}
            </div>}</div>}
          {!loading && visibleSubscriptions.length > 0 && <div className="erp-table-pagination-wrap">
            <TablePagination page={currentPage} totalPages={totalPages} onPageChange={setPage} />
          </div>}
        </section>
        {action && <ViewDialog
          title={action.type === 'edit' ? 'Edit Subscription' : 'Delete Subscription'}
          icon={action.type === 'edit' ? Pencil : Trash2}
          onClose={closeAction}
          busy={mutating}
          showExport={false}
          maxWidth={action.type === 'edit' ? '640px' : '440px'}
          footerContent={<>
            <button type="button" className="erp-btn erp-btn--secondary" onClick={closeAction} disabled={mutating}>Cancel</button>
            <button type="submit" form="subscription-action-form" className={action.type === 'edit' ? 'erp-btn erp-btn--primary' : 'erp-btn erp-btn--danger'} disabled={mutating}>
              {action.type === 'edit' ? (mutating ? 'Saving…' : 'Save changes') : (mutating ? 'Deleting…' : 'Delete Subscription')}
            </button>
          </>}
        >
          <form id="subscription-action-form" onSubmit={submitAction}>
            {action.type === 'edit' ?
              <fieldset className="platform-management__form platform-subscriptions__form platform-subscriptions__edit-fields" disabled={mutating}>
                <label><span>Organization</span><input value={action.row.organizationName} readOnly /></label>
                <SubscriptionFields form={editForm} onChange={event => {
                  const { name, value } = event.target
                  setEditForm(current => ({ ...current, [name]: value }))
                }} />
              </fieldset> :
              <p>Remove the <strong>{action.row.planName}</strong> subscription for <strong>{action.row.organizationName}</strong> from the directory?</p>}
            {actionError && <p className="platform-management__notice platform-management__notice--error" role="alert">{actionError}</p>}
          </form>
        </ViewDialog>}
        {confirmDiscard && <ViewDialog
          title="Discard changes?"
          role="alertdialog"
          descriptionId="subscription-discard-message"
          maxWidth="440px"
          showExport={false}
          closeOnBackdrop={false}
          onClose={() => setConfirmDiscard(false)}
          footerContent={<>
            <button type="button" className="erp-btn erp-btn--secondary" onClick={() => setConfirmDiscard(false)}>Stay</button>
            <button type="button" className="erp-btn erp-btn--danger" onClick={() => {
              setConfirmDiscard(false)
              setAction(null)
            }}>Discard Changes</button>
          </>}
        >
          <p id="subscription-discard-message">You have unsaved changes. Are you sure you want to discard them?</p>
        </ViewDialog>}
      </>}
    </main>
  </DashboardLayout>
}
