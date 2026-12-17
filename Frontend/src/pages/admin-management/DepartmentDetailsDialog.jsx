import { FiGitBranch, FiLayers, FiUser, FiUsers } from 'react-icons/fi'
import AsyncState from '../../components/AsyncState'
import InfoCard from '../../components/InfoCard'
import { CompletionSummary } from '../../components/RecordCompletion'
import StatusBadge from '../../components/StatusBadge'
import ViewDialog from '../../components/ViewDialog'
import './DepartmentDetailsDialog.css'

export default function DepartmentDetailsDialog({
  department, typeLabel, unitLabel, branches, members, membersLoaded, loading, error, onRetry, onEdit, onClose,
}) {
  const memberTitle = branches === undefined ? 'Assigned Members' : 'Associated Faculty'
  const head = department.hodName
  const information = [
    ['College', department.collegeName || department.collegeId],
    ...(unitLabel ? [['Unit Type', unitLabel]] : []),
    ['Start Date', department.startDate],
    ['End Date', department.endDate],
    ['Description', department.description],
  ]
  const leadership = [
    ['Head / In-Charge Name', head],
    ['Faculty ID', department.hodUserId],
  ]
  const branchNames = branches?.map(branch => branch.branchName ?? branch.name).filter(Boolean)
  const memberRows = members.map(member => [member.fullName, member.designation || member.employeeId || 'Faculty'])
  const recordSections = [
    { title: 'Department Information', rows: [
      ['Department Name', department.name], ['Department Code', department.code],
      ['Department Type', typeLabel], ['Status', department.status], ...information,
    ] },
    { title: 'Leadership & Faculty In-Charge', rows: leadership },
    { title: 'Linked Branches', rows: [['Branches', branchNames?.join(', ')]] },
    { title: memberTitle, rows: memberRows },
  ]

  return <ViewDialog title="Department Details" icon={FiLayers} className="department-detail-dialog" maxWidth="860px"
    onClose={onClose} showExport={!loading && !error} recordSections={recordSections} exportFilename={`department_${department.id}`}>
    <header className="department-detail-identity">
      <div>
        <h3>{department.name}</h3>
        <div className="department-detail-identity__meta">
          {department.code && <span className="department-detail-code">{department.code}</span>}
          <span>{typeLabel}</span>
        </div>
      </div>
      <StatusBadge status={department.status} />
    </header>
    {loading ? <AsyncState status="loading" title="Loading department details…" /> : error ? <AsyncState status="error" message={error} onRetry={onRetry} /> : <>
      <CompletionSummary completion={department.completion} name={department.name} onClick={onEdit}
        completeMessage="All required department details are complete." />
      <div className="department-detail-grid">
        <InfoCard title="Department Information" icon={FiLayers} rows={information} />
        <InfoCard title="Leadership & Faculty In-Charge" icon={FiUser} rows={leadership}>
          {!head && !department.hodUserId && <p className="department-detail-empty">No head or faculty in-charge is assigned.</p>}
        </InfoCard>
        {branches !== undefined && <InfoCard title="Linked Branches" icon={FiGitBranch}>
          {branchNames?.length ? <ul className="department-detail-branches">{branchNames.map((name, index) => <li key={`${name}-${index}`}>{name}</li>)}</ul>
            : <p className="department-detail-empty">{branchNames ? 'No linked branches.' : 'Linked branches are unavailable.'}</p>}
        </InfoCard>}
        <InfoCard title={memberTitle} icon={FiUsers} rows={memberRows}>
          {!memberRows.length && <p className="department-detail-empty">{membersLoaded ? 'No members are assigned.' : 'Member information is unavailable.'}</p>}
        </InfoCard>
      </div>
    </>}
  </ViewDialog>
}
