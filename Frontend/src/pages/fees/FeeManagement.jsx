import { studentFeeAccounts, semesterFeeGroups, sumFeeRows, feeNumber, feePrincipalBalance } from '../../utils/studentFeeAccounts'
import { calculateCourseBatch } from '../../utils/courseDuration'
import { calculateCompletion, completionSchemas } from '../../utils/recordCompletion'
import { CompletionIndicator, CompletionSummary, ResumeSetupAction } from '../../components/RecordCompletion'
import { updateAcademicFeeDraft } from '../../services/academicFeeDraftUpdate'
import { collectVerifiedPayment, hasOfficialFeeReceipt, feeAmountReported, canPrintFeeReceipt } from '../../services/verifiedFeeCollection'
import { useScreenAccess } from '../../auth/ScreenAccess'
import { assignPublishedStudentFees, matchesPublishedFeeScope } from '../../services/studentFeeAssignmentWorkflow'
import SharedFeeDialog from '../../components/ViewDialog'
import SharedFeeHeader from '../../components/PageHeader'
import FeeTypesConfiguration from './FeeTypesConfiguration'
import FeeTypeCreateDialog from './FeeTypeCreateDialog'
import FeeWorkspaceTabs from './FeeWorkspaceTabs'
import FeeReimbursementUpload from './FeeReimbursementUpload'
import ManagementQuotaDashboard from './ManagementQuotaDashboard'
import '../admin-management/AdminManagement.css'
import './fees.css'
import './fees-advanced.css'
import { ProjectSelect } from '../../components/SearchableSelect'
import { ADMISSION_QUOTAS } from '../../utils/admissionQuotaOptions'
import { TableActionButton } from '../../components/TableActionButton';
// Comprehensive Fee Management Module: Overview, Fee Plans, Student Fees, Payments, Reports
import * as external0 from "react";
import * as external1 from "react-router-dom";
import * as external2 from "react-dom";
import * as external3 from "react-icons/fi";
import * as PageHeaderModule from '../../components/PageHeader';
import * as FilterPanelModule from '../../components/FilterPanel';
import * as SearchableSelectModule from '../../components/SearchableSelect';
import * as TablePaginationModule from '../../components/TablePagination';
import * as EmptyStateModule from '../../components/EmptyState';
import * as DirectoryEmptyStateModule from '../../components/DirectoryEmptyState';
import * as ExportMenuModule from '../../components/ExportMenu';
import * as DashboardLayoutModule from '../../layouts/DashboardLayout';
import * as AcademicContextModule from '../../context/AcademicContext';
import * as feeStructureServiceModule from '../../services/feeStructureService';
import * as recordDetailSectionsModule from '../../utils/recordDetailSections';
import * as toastModule from '../../utils/toast';
import * as exportColumnsModule from '../../utils/exportColumns';
import * as academicYearUtilsModule from '../../utils/academicYearUtils';
import * as exportUtilsModule from '../../utils/exportUtils';
import * as apiEndpointsModule from '../../api/apiEndpoints';
import * as collegeApiModule from '../../auth/collegeApi';
import * as authModule from '../../auth/auth';
import * as collegeScopeModule from '../../utils/collegeScope';

function academicFeeSaveError(error) {
  const fallback = {
    400: "Check the fee plan details and try again.",
    401: "Your session has expired. Please sign in again.",
    403: "You do not have permission to save this fee plan.",
    404: "The fee plan or a referenced academic record could not be found.",
    409: "This fee configuration conflicts with a saved plan.",
  }[error.status] || "Unable to save the fee plan.";
  const message = error.message && error.message !== "Something went wrong. Please try again." ? error.message : fallback;
  const reference = typeof error.correlationId === "string" && /^[a-zA-Z0-9:_-]{1,100}$/.test(error.correlationId)
    ? ` Reference: ${error.correlationId}.` : "";
  return (error.status >= 500 ? "The fee plan service could not complete the request. Please try again." : message) + reference;
}

async function loadAcademicPlans(collegeId) {
  const plans = new Map();
  for (let page = 1; ; page += 1) {
    const rows = await apiEndpointsModule.academicFeePlanApi.list(collegeId, { page, pageSize: 100 });
    const previousCount = plans.size;
    for (const row of rows) if (row.feeStructureId) plans.set(String(row.feeStructureId), row);
    if (rows.length < 100) return [...plans.values()];
    if (plans.size === previousCount) throw new Error('Fee plan pagination returned a repeated page.');
  }
}

const liveFeePlanRow=plan=>({
                      ...feeStructureServiceModule.newFeeStructure(String(plan.academicYearId)),
                      id: String(plan.feeStructureId), name: plan.name, code: plan.code,
                      completion: calculateCompletion(completionSchemas.academicFeePlan, plan),
                      status: ({DRAFT:"Draft",SUBMITTED:"Pending Approval",APPROVED:"Approved",PUBLISHED:"Published",ARCHIVED:"Archived"})[String(plan.status).toUpperCase()] || "Not reported",
                      collegeId: String(plan.collegeId), academicYearId: String(plan.academicYearId), courseId: String(plan.courseId), branchId: String(plan.branchId), semesterId: String(plan.semesterId), batch: plan.batch,
                      quota: plan.quota || "", studentCategory: plan.studentCategory || "", category: plan.quota || "", applicableTo: "Selected Category",
                      cycle: plan.cycle === "SEMESTER" ? "Semester-wise" : "Yearly", plan: plan.paymentMode === "INSTALLMENTS" ? "Installment Plan" : "Full Payment",
                      feeCategoryId: plan.feeCategoryId, effectiveFrom: String(plan.effectiveFrom || "").slice(0, 10), effectiveTo: String(plan.effectiveTo || "").slice(0, 10), dueDate: String(plan.dueDate || "").slice(0, 10), discount: 0,
                      components: (plan.components || []).map(component => ({ masterId: component.code, code: component.code, name: component.name, amount: Number(component.amount), category: "Academic", mandatory: true, refundable: false, recurring: true, frequency: plan.cycle })),
                      installments: (plan.installments || []).map(row => ({ id: `API-${row.number}`, name: `Payment ${row.number}`, amount: Number(row.amount), dueDate: String(row.dueDate || "").slice(0, 10) })),
                      workflowStructure: true, previousFeeStructureId: plan.previousFeeStructureId, backendRevision: plan.revision, backendVersion: plan.version, version: plan.version,
                    });

const reportedMoney = value => feeAmountReported(value) ? feeStructureServiceModule.feeMoney(value) : 'Unavailable';
const reportedTotal = (rows, field) => rows.every(row => feeAmountReported(row[field]))
  ? rows.reduce((sum, row) => sum + Number(row[field]), 0)
  : null;

function FeeRequestState({ loading, error, children }) {
  if (loading) return <div className="fm-request-state" role="status">Loading fee records...</div>;
  if (error) return <div className="fm-error-banner" role="alert">{error}</div>;
  return children;
}

const date = (val) => (val ? String(val).slice(0, 10) : "—");
const isDemoFeeRecord = row => [row?.receiptNumber, row?.transactionReference]
  .some(value => /^DEMO(?:_|$)/i.test(String(value || "").trim()));

// Configuration forms require active years; upcoming years are not a fallback.
const activeFeeYearOptions = (years) => academicYearUtilsModule
  .getSelectableAcademicYears(years)
  .filter((year) => year.status === "ACTIVE");

function calculatedFeeBatch(year, course) {
  if (!year || !course) return "";
  return calculateCourseBatch(year.startDate || year.academicYearName || year.name, course);
}

function FeePageHeading({ title, description, icon: Icon = external3.FiCreditCard, compactSummary, children }) {
  return <SharedFeeHeader title={title} subtitle={description} compactSummary={compactSummary} secondaryActions={children} />;
}

function FeeMetric({ label, value, meta, tone = "blue", icon: Icon = external3.FiBarChart2 }) {
  return <div className={`fm-metric fm-tone--${tone}`}>
    <div className="fm-metric-heading"><span>{label}</span><span className="fm-metric-icon" aria-hidden="true"><Icon /></span></div>
    <strong className="fm-metric-value">{value}</strong>
    {meta && <span className="fm-metric-meta">{meta}</span>}
  </div>;
}

function FeeSectionHeading({ number, title, description }) {
  return <div className="fm-section-header">
    <span className="fm-section-number" aria-hidden="true">{number}</span>
    <div><h2>{title}</h2>{description && <p>{description}</p>}</div>
  </div>;
}

function FeeIdentity({ name, detail }) {
  return <div className="fm-person"><span className="fm-avatar" aria-hidden="true">{String(name || "?").trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("")}</span><div><strong>{name || "—"}</strong>{detail && <small className="fm-cell-sub">{detail}</small>}</div></div>;
}

function FeePaymentMethod({ value }) {
  const Icon = value === "CASH" ? external3.FiDollarSign : value === "BANK_TRANSFER" ? external3.FiBriefcase : external3.FiCreditCard;
  return <span className="fm-payment-method"><Icon aria-hidden="true" />{String(value || "—").replaceAll("_", " ")}</span>;
}

// Shared editors keep category forms consistent without changing their persistence contracts.
const feeHeadName = value => String(value || "").trim().replace(/\s+/g, " ");
const validFeeHeadAmount = value => Number.isFinite(Number(value)) && Number(value) > 0 && Number(value) <= 100000000 && Math.abs(Number(value) * 100 - feeStructureServiceModule.cents(value)) < 0.00001;
function feeHeadsError(rows) {
  const names = rows.map(row => feeHeadName(row.name).toLowerCase());
  if (names.some(name => !name)) return "Enter a name for every fee head.";
  if (new Set(names).size !== names.length) return "Fee head names must be unique.";
  if (rows.some(row => !validFeeHeadAmount(row.amount))) return "Fee heads require positive amounts with at most two decimal places.";
  return "";
}
function FeeBreakdownEditor({ category, rows, onChange, total, frequency = "Yearly", suggestions = [], academicSuggestionsOnly = false }) {
  const listId = external0.useId();
  const [customRows, setCustomRows] = external0.useState([]);
  const academic = category === 'Academic';
  const academicHeads = [...new Set([...(academicSuggestionsOnly ? [] : ['Tuition Fee', 'Admission Fee', 'Examination Fee', 'Library Fee', 'Laboratory Fee', 'Development Fee', 'Registration Fee', 'Sports Fee', 'Student Activity Fee', 'Caution Deposit']), ...rows.map(head => head.name), ...suggestions.map(head => head.name)].filter(Boolean))];
  const hostel = category === 'Hostel';
  const hostelHeads = [...new Set(['Hostel Accommodation Fee', 'Hostel Admission Fee', 'Security Deposit', 'Laundry Fee', 'Electricity Charges', 'Water Charges', ...rows.map(head => head.name).filter(Boolean), ...suggestions.map(head => head.name).filter(Boolean)])];
  const feeHeadOptions = hostel ? hostelHeads : academicHeads;
  const transport = category === 'Transport';
  const itemLabel = transport ? 'Transport charge' : hostel ? 'Hostel charge' : 'Fee head';
  const addLabel = transport ? 'Add Transport Charge' : hostel ? 'Add Component' : 'Add Fee Head';
  const update = (index, change) => onChange(rows.map((row, rowIndex) => rowIndex === index ? { ...row, ...change } : row));
  return <div className="fm-breakdown-container">
    <datalist id={listId}>{suggestions.map(head => <option key={head.id} value={head.name} />)}</datalist>
    {!rows.length ? <div className="fm-breakdown-empty">{transport ? 'No transport charges yet. Select Add Transport Charge to get started.' : hostel ? 'No hostel charges yet. Select Add Hostel Charge to get started.' : 'No fee heads yet. Select Add Fee Head to build the breakdown.'}</div> : <div className="fm-breakdown-list">
      <div className="fm-breakdown-head"><span>{transport ? 'Transport Charge' : hostel ? 'Fee Component' : 'Fee Head Name'}</span><span className="fm-text-right">Amount (&#8377;)</span><span /></div>
      {rows.map((row, index) => <div key={index} className="fm-breakdown-row">
        {hostel ? <div className="fm-fee-head-choice fm-hostel-component-choice">
          <SearchableSelectModule.default label={itemLabel + " " + (index + 1)} value={customRows.includes(index) || (row.name && !feeHeadOptions.includes(row.name)) ? '__other__' : row.name || ''} options={[{ id: '', name: 'Select hostel charge' }, ...feeHeadOptions.filter(name => !rows.some((other, rowIndex) => rowIndex !== index && other.name === name)).map(name => ({ id: name, name })), { id: '__other__', name: 'Other charge' }]} onChange={value => {
            const custom = value === '__other__';
            setCustomRows(current => custom ? [...new Set([...current, index])] : current.filter(item => item !== index));
            const metadata = { 'Hostel Accommodation Fee': [true, false, true], 'Mess Fee': [true, false, true], 'Hostel Admission Fee': [false, false, false], 'Security Deposit': [false, true, false], 'Laundry Fee': [false, false, true], 'Electricity Charges': [false, false, true], 'Water Charges': [false, false, true] }[value] || [false, false, true];
            update(index, { name: custom ? '' : value, masterId: '', category: 'Hostel', frequency, mandatory: metadata[0], refundable: metadata[1], recurring: metadata[2] });
          }} placeholder="Select or search a charge" />
          {(customRows.includes(index) || (row.name && !feeHeadOptions.includes(row.name))) && <input className="fm-fee-head-input" aria-label={itemLabel + " " + (index + 1) + " custom name"} placeholder="Enter charge name" value={row.name} onChange={event => update(index, { name: event.target.value, category: 'Hostel', frequency, mandatory: false, refundable: false, recurring: true })} />}
        </div> : academic ? <div className="fm-fee-head-choice">
          <select className="fm-fee-head-input" aria-label={itemLabel + " " + (index + 1) + " type"} value={customRows.includes(index) || (row.name && !feeHeadOptions.includes(row.name)) ? '__other__' : row.name || ''} onChange={event => {
            const custom = event.target.value === '__other__';
            setCustomRows(current => custom ? [...new Set([...current, index])] : current.filter(item => item !== index));
            update(index, { name: custom ? '' : event.target.value });
          }}><option value="">Select {hostel ? 'hostel charge' : 'fee head'}</option>{feeHeadOptions.map(name => <option key={name} value={name}>{name}</option>)}<option value="__other__">Others</option></select>
          {(customRows.includes(index) || (row.name && !feeHeadOptions.includes(row.name))) && <input className="fm-fee-head-input" aria-label={itemLabel + " " + (index + 1) + " custom name"} placeholder={hostel ? 'Enter hostel charge' : 'Enter fee head name'} value={row.name} onChange={event => update(index, { name: event.target.value })} />}
        </div> : <input className="fm-fee-head-input" aria-label={itemLabel + " " + (index + 1) + " name"} placeholder={transport ? 'e.g. Transport Fee or Bus Pass Fee' : 'Enter fee head name'} value={row.name} list={listId} onChange={event => update(index, { name: event.target.value })} />}
        <div className="fm-amount-input-wrap"><span className="fm-currency-symbol" aria-hidden="true">&#8377;</span><input type="number" min="0.01" max="100000000" step="0.01" placeholder="0.00" aria-label={itemLabel + " " + (index + 1) + " amount"} value={row.amount} onChange={event => update(index, { amount: event.target.value })} /></div>
        <button type="button" className="fm-remove-btn" aria-label={"Remove " + itemLabel.toLowerCase() + " " + (index + 1)} title={hostel && row.mandatory ? "Required component" : "Remove component"} disabled={hostel && row.mandatory} onClick={() => { setCustomRows(current => current.filter(item => item !== index).map(item => item > index ? item - 1 : item)); onChange(rows.filter((_, rowIndex) => rowIndex !== index)); }}><external3.FiTrash2 /></button>
      </div>)}
    </div>}
    <button type="button" className="erp-btn erp-btn--secondary fm-add-charge-btn" onClick={() => onChange([...rows, { masterId: "", name: "", category, frequency, amount: "", mandatory: hostel ? false : true, refundable: false, recurring: true }])}><external3.FiPlus /> {addLabel}</button>
    <div className="fm-total-fee-row"><span className="fm-total-label">Total {category} Fee</span><strong className="fm-total-value">{feeStructureServiceModule.feeMoney(total)}</strong></div>
  </div>;
}
function FeePaymentScheduleEditor({ value, onChange, total, editableNames = true }) {
  const radioName = external0.useId();
  const { cents, rupees, feeMoney, uid } = feeStructureServiceModule;
  const installments = value.installments || [];
  const scheduled = rupees(installments.reduce((sum, row) => sum + cents(row.amount), 0));
  const difference = rupees(cents(total) - cents(scheduled));
  const add = () => ({ id: uid("INST"), name: "Payment " + (installments.length + 1), dueDate: "", amount: installments.length ? "" : String(total) });
  const update = (index, change) => onChange({ installments: installments.map((row, rowIndex) => rowIndex === index ? { ...row, ...change } : row) });
  return <div className="fm-schedule-editor">
    <div className="fm-radio-group">{[["Full Payment", "Pay in Full"], ["Installment Plan", "Pay in Installments"]].map(([plan, label]) => <label key={plan} className={"fm-radio-card " + (value.plan === plan ? "active" : "")}><input type="radio" name={radioName} checked={value.plan === plan} onChange={() => onChange({ plan, ...(plan === "Installment Plan" && !installments.length ? { installments: [add()] } : {}) })} /><strong>{label}</strong></label>)}</div>
    {value.plan === "Full Payment" ? <div className="fm-form-grid"><label className="fs-field"><span>Due Date <b className="required-mark">*</b></span><input type="date" value={value.dueDate || ""} onChange={event => onChange({ dueDate: event.target.value })} /></label><div className="fm-static-field"><span className="fs-field-label">Amount</span><div className="fm-static-value">{feeMoney(total)}</div></div></div> : value.plan === "Installment Plan" ? <div className="fm-installments-container">
      <div className="fm-installments-list"><div className="fm-installments-head"><span>Payment</span><span>Due Date</span><span className="fm-text-right">Amount</span><span /></div>{installments.map((row, index) => <div key={row.id} className="fm-installment-row">
        {editableNames ? <input className="fm-inst-name-input" aria-label={"Payment " + (index + 1) + " name"} value={row.name || ""} onChange={event => update(index, { name: event.target.value })} /> : <strong>Installment {index + 1}</strong>}
        <input type="date" className="fm-inst-date-input" aria-label={"Payment " + (index + 1) + " due date"} value={row.dueDate || ""} onChange={event => update(index, { dueDate: event.target.value })} />
        <div className="fm-amount-input-wrap"><span className="fm-currency-symbol" aria-hidden="true">&#8377;</span><input type="number" min="0.01" max="100000000" step="0.01" aria-label={"Payment " + (index + 1) + " amount"} value={row.amount} onChange={event => update(index, { amount: event.target.value })} /></div>
        <button type="button" className="fm-remove-btn" aria-label={"Remove payment " + (index + 1)} disabled={installments.length <= 1} onClick={() => onChange({ installments: installments.filter((_, rowIndex) => rowIndex !== index) })}><external3.FiTrash2 /></button>
      </div>)}</div>
      <button type="button" className="erp-btn erp-btn--secondary fm-add-inst-btn" onClick={() => onChange({ installments: [...installments, add()] })}><external3.FiPlus /> Add Installment</button>
      <div className="fm-installment-totals"><div className="fm-inst-totals-row"><span>Scheduled / Total</span><strong>{feeMoney(scheduled)} / {feeMoney(total)}</strong></div><div className={difference === 0 && installments.length ? "fm-balanced-notice" : "fm-unbalanced-notice"}>{difference === 0 && installments.length ? "Payment schedule matches the total fee." : "Remaining: " + feeMoney(difference)}</div></div>
    </div> : null}
  </div>;
}
const validFeeDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value || "") && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
function facilityScheduleError(form) {
  if (form.effectiveFrom && !validFeeDate(form.effectiveFrom) || form.effectiveTo && !validFeeDate(form.effectiveTo)) return "Enter valid effective dates.";
  if (form.effectiveFrom && form.effectiveTo && form.effectiveTo < form.effectiveFrom) return "Effective To cannot precede Effective From.";
  if (form.plan === "Full Payment") return validFeeDate(form.dueDate) ? "" : "Enter a valid payment due date.";
  if (form.plan !== "Installment Plan") return "Choose a payment schedule.";
  if (!form.installments?.length || form.installments.some(row => !validFeeDate(row.dueDate) || !validFeeHeadAmount(row.amount))) return "Every installment requires a valid due date and positive amount.";
  if (form.installments.some((row, index) => index > 0 && row.dueDate < form.installments[index - 1].dueDate)) return "Installment due dates must be in chronological order.";
  if (form.installments.reduce((sum, row) => sum + feeStructureServiceModule.cents(row.amount), 0) !== feeStructureServiceModule.cents(form.fee)) return "Installment amounts must equal the total fee exactly.";
  return "";
}

function feeHeadPreviewRows(heads, money) {
  return heads.filter(head => head.name?.trim() || String(head.amount ?? "").trim() !== "").map((head, index) => [head.name?.trim() || "Fee Head " + (index + 1), String(head.amount ?? "").trim() === "" ? "Amount not entered" : money(head.amount)]);
}
const hostelRoomKey = room => [room.roomType, room.occupancy, room.acType].map(feeHeadName).map(value => value.toLowerCase()).join("|");
const hostelRoomTotal = room => feeStructureServiceModule.rupees((room.components || []).reduce((sum, head) => sum + feeStructureServiceModule.cents(head.amount), 0));
function hostelPriceLabel(plan) {
  const amounts = plan.roomPricing?.length ? plan.roomPricing.map(hostelRoomTotal) : [Number(plan.fee || 0)];
  const min = Math.min(...amounts), max = Math.max(...amounts);
  const money = feeStructureServiceModule.feeMoney;
  return min === max ? money(min) : money(min) + " - " + money(max);
}
function hostelPricingError(form, status, checkSchedule = true) {
  if (!form.roomPricing?.length) return "Add at least one room category.";
  const keys = new Set();
  for (const room of form.roomPricing) {
    if (!room.roomType?.trim() || !room.acType || !Number.isInteger(Number(room.occupancy)) || Number(room.occupancy) < 1) return "Each room category needs a name, positive whole-number occupancy and AC category.";
    const key = hostelRoomKey(room);
    if (keys.has(key)) return "Duplicate room category, occupancy and AC configuration.";
    keys.add(key);
    const error = feeHeadsError(room.components || []);
    if (error || !room.components?.length) return error || "Add fee heads for each room category.";
    if (checkSchedule && (status !== "Draft" || room.dueDate || room.installments?.length)) {
      const scheduleError = facilityScheduleError({ ...room, fee: hostelRoomTotal(room) });
      if (scheduleError) return room.roomType + ": " + scheduleError;
    }
  }
  return "";
}

function normalizeFacilityPlan(value, type) {
  const saved = structuredClone(value);
  const category = type === "hostel" ? "Hostel" : "Transport";
  const components = Array.isArray(saved.components) ? saved.components : Number(saved.fee) > 0 ? [{ name: type === "hostel" ? "Accommodation Fee" : "Transport Fee", amount: saved.fee, category }] : [];
  const roomPricing = type === "hostel" ? Array.isArray(saved.roomPricing) ? saved.roomPricing : saved.id ? [{ roomType: saved.roomType || "", occupancy: saved.occupancy || "", acType: saved.acType || "", components, plan: saved.plan || "Full Payment", dueDate: saved.dueDate || "", installments: saved.installments || [] }] : [] : undefined;
  return { ...saved, ...(type === "hostel" ? { roomPricing } : {}), components, plan: saved.plan === "Installments" ? "Installment Plan" : saved.plan || (saved.id ? "Full Payment" : ""), dueDate: saved.dueDate || "", installments: saved.installments || [] };
}
function validateFacilityPlan(form, type, years, status, step = "schedule") {
  if (!years.some(year => String(year.id) === String(form.academicYearId))) return { tab: "details", message: "Select an active academic year." };
  if (type === "hostel" ? !form.hostelName?.trim() : !form.route?.trim() || !form.pickupPoint?.trim()) return { tab: "details", message: type === "hostel" ? "Enter hostel name and room type." : "Enter route name and boarding stop." };
  if (type === "hostel" && !["Boys Hostel", "Girls Hostel", "Co-ed Residence"].includes(form.hostelType)) return { tab: "details", message: "Select a hostel type." };
  if (!["Annual", "Per Semester", "Monthly"].includes(form.frequency)) return { tab: "details", message: "Select a fee cycle." };
  if (step === "details") return null;
  if (type === "hostel") {
    const message = hostelPricingError(form, status, step === "schedule");
    if (message) return { tab: /payment|installment|due date|chronological/i.test(message) ? "schedule" : "breakdown", message };
    if (step === "breakdown") return null;
    if (form.effectiveFrom && form.effectiveTo && form.effectiveTo < form.effectiveFrom) return { tab: "schedule", message: "Effective To cannot precede Effective From." };
    return null;
  }
  const error = feeHeadsError(form.components);
  if (error || !form.components.length) return { tab: "breakdown", message: error ? error.replace(/fee heads?/gi, "transport charge") : "Add at least one transport charge." };
  if (step === "breakdown") return null;
  if (status !== "Draft" || form.dueDate || form.installments.length || form.effectiveFrom || form.effectiveTo) {
    const total = feeStructureServiceModule.rupees(form.components.reduce((sum, row) => sum + feeStructureServiceModule.cents(row.amount), 0));
    const message = facilityScheduleError({ ...form, fee: total });
    if (message) return { tab: "schedule", message };
  }
  return null;
}
function facilityPlanPayload(form, type, years, status) {
  const error = validateFacilityPlan(form, type, years, status);
  if (error) throw new Error(error.message);
  if (type === "hostel") {
    const roomPricing = form.roomPricing.map(room => ({ ...room, roomType: feeHeadName(room.roomType), occupancy: Number(room.occupancy), components: room.components.map(head => ({ ...head, name: feeHeadName(head.name), amount: Number(head.amount), category: "Hostel" })), fee: hostelRoomTotal(room) }));
    const first = roomPricing[0];
    return { ...form, roomPricing, roomType: first.roomType, occupancy: first.occupancy, acType: first.acType, components: first.components, fee: first.fee, plan: first.plan, dueDate: first.dueDate, installments: first.installments || [], status, academicYearName: years.find(year => String(year.id) === String(form.academicYearId))?.name || form.academicYearName };
  }
  const category = type === "hostel" ? "Hostel" : "Transport";
  const components = form.components.map(row => ({ ...row, name: feeHeadName(row.name), amount: Number(row.amount), category }));
  return { ...form, components, fee: feeStructureServiceModule.rupees(components.reduce((sum, row) => sum + feeStructureServiceModule.cents(row.amount), 0)), status, academicYearName: years.find(year => String(year.id) === String(form.academicYearId))?.name || form.academicYearName };
}

function FeePlanDetailsPage({ row, category = "Academic", masters, close, edit, canEdit }) {
  const { FeeBadge, FeeTable } = FeeStructureWizardModule;
  const { feeMoney, feeTotal, componentTotals } = feeStructureServiceModule;
  const academic = category === "Academic";
  const heads = row.components || row.feeComponents || [];
  const payment = row.paymentPlan || {};
  const fine = row.fineRules || {};
  const installments = row.installments || payment.installments || [];
  const total = academic ? row.components ? feeTotal(row) : componentTotals(heads).total : Number(row.fee || 0);
  const lookup = (items, id, fallback) => fallback || items?.find(item => String(item.id) === String(id))?.name;
  const yesNo = value => value === true || value === "Refundable" ? "Yes" : "No";
  const details = [
    ["Academic Year", lookup(masters.years, row.academicYearId, row.academicYearName)],
    ...(academic ? [["Course", lookup(masters.courses, row.courseId, row.courseName)], ["Branch", lookup(masters.branches, row.branchId, row.branchName)], ["Department", lookup(masters.departments, row.departmentId, row.departmentName)], ["Batch", row.batch], ["Student Category / Quota", row.category || row.studentCategory || row.quota || "All Students"], ["Applicability", row.applicableTo], ["Admission Type", row.admissionType], ["Fee Cycle", row.cycle || row.feePeriod], ["Semester", lookup(masters.semesters, row.semesterId, row.semesterName)], ["Year of Study", row.yearOfStudy]]
      : category === "Hostel" ? [["Hostel", row.hostelName], ["Hostel Type", row.hostelType], ["Room Type", row.roomType], ["AC Category", row.acType], ["Mess Plan", row.messPlan], ["Fee Cycle", row.frequency], ["Fee Inclusions", row.componentsText]]
      : [["Route", row.route], ["Route Code", row.routeCode], ["Boarding Stop", row.pickupPoint], ["Distance (km)", row.distance], ["Fee Cycle", row.frequency]]),
    ["Effective From", row.effectiveFrom], ["Effective To", row.effectiveTo],
  ];
  const paymentRows = [["Payment Mode", row.plan || payment.mode], ["Due Date", row.dueDate || payment.dueDate], ["Allocation Mode", payment.allocationMode], ["Include Refundable Charges", payment.includeRefundable == null ? null : yesNo(payment.includeRefundable)], ["Discount / Concession", row.discount == null ? null : feeMoney(row.discount)]];
  const penaltyType = row.penaltyType || fine.type;
  const penaltyValue = row.penaltyValue ?? fine.value;
  const rules = [["Grace Period (days)", row.grace ?? fine.gracePeriod], ["Penalty Type", penaltyType], ["Penalty Value", penaltyValue === "" || penaltyValue == null ? null : /percent/i.test(penaltyType || "") ? penaltyValue + "%" : feeMoney(penaltyValue)], ["Maximum Penalty", (row.maximumPenalty ?? fine.maximumFine) === "" || (row.maximumPenalty ?? fine.maximumFine) == null ? null : feeMoney(row.maximumPenalty ?? fine.maximumFine)]];
  const visibleRows = rows => rows.filter(([, value]) => value != null && value !== "");
  const fields = rows => {
    const visible = visibleRows(rows);
    return visible.length ? <dl className="fm-detail-fields cm-info-rows">{visible.map(([label, value]) => <div key={label} className="cm-info-row"><dt className="cm-info-label">{label}</dt><dd className="cm-info-val">{value}</dd></div>)}</dl> : null;
  };
  const cardHeader = (heading, Icon, badge) => <div className="cm-info-card-header"><div className="cm-panel-title-wrap"><span className="cm-panel-icon" aria-hidden="true"><Icon /></span><h2>{heading}</h2></div>{badge}</div>;
  const countBadge = count => count > 0 ? <span className="cm-card-count-badge">{count} {count === 1 ? "item" : "items"}</span> : null;
  const breakdownRows = heads.length ? heads : !academic && row.fee != null ? [{ name: category + " Fee", amount: row.fee }] : [];
  const title = row.name || row.hostelName || row.route || category + " Fee Plan";
  return <div className="fm-page-container fm-detail-page cm-profile-view">
    <div className="fm-detail-toolbar cm-profile-top-bar"><button type="button" className="erp-btn erp-btn--secondary cm-secondary-btn" onClick={close}><external3.FiArrowLeft /> Back to Fee Plans</button>{canEdit && <button type="button" className="erp-btn erp-btn--primary cm-primary-btn" onClick={edit}><external3.FiEdit2 /> Edit Fee Plan</button>}</div>
    <CompletionSummary completion={row.completion} name={title} onClick={canEdit && row.status === "Draft" ? edit : undefined} />
    <article className="fm-detail-profile cm-profile-card">
      <header className="fm-detail-banner cm-profile-banner"><div className="cm-profile-avatar-wrap"><span className="fm-heading-icon cm-profile-logo cm-logo-emblem"><external3.FiLayers /></span></div><div className="fm-detail-identity cm-profile-header-info"><div className="fm-detail-badges cm-profile-badges"><span className="fm-count-chip cm-badge">{category} Fees</span><FeeBadge value={row.status} /></div><h1 className="cm-profile-title">{title}</h1><p className="cm-profile-subtitle">Fee plan details, charges and payment terms</p></div><div className="fm-detail-total"><span>Total {category} Fee</span><strong>{category === "Hostel" ? hostelPriceLabel(row) : feeMoney(total)}</strong></div></header>
      <div className="cm-profile-grid">
        <section className="fm-detail-section cm-info-card">{cardHeader(category + " Details", external3.FiFileText, countBadge(visibleRows(details).length))}{fields(details)}</section>
        {category === "Hostel" && row.roomPricing?.length ? row.roomPricing.map((room, index) => <section key={index} className="fm-detail-section cm-info-card">{cardHeader(`${room.roomType} / ${room.occupancy} sharing / ${room.acType}`, external3.FiHome, <div className="fm-total-fee-row"><span>Total Category Fee</span><strong>{feeMoney(hostelRoomTotal(room))}</strong></div>)}{fields([["Payment Mode", room.plan], ["Due Date", room.dueDate]])}<FeeTable rows={room.components} rowKey={item => item.name} columns={[{ label: "Fee Head", key: "name" }, { label: "Amount", align: "right", render: item => feeMoney(item.amount) }]} />{room.installments?.length > 0 && <FeeTable rows={room.installments} columns={[{ label: "Payment", key: "name" }, { label: "Due Date", key: "dueDate" }, { label: "Amount", align: "right", render: item => feeMoney(item.amount) }]} />}</section>) : <>
        <section className="fm-detail-section cm-info-card">{cardHeader(category + " Fee Breakdown", external3.FiCreditCard, countBadge(breakdownRows.length))}<FeeTable rows={breakdownRows} columns={[{ label: "Fee Head", key: "name" }, { label: "Category", render: head => head.category || category }, { label: "Frequency", render: head => head.frequency || row.cycle || row.frequency || "Not specified" }, { label: "Mandatory", render: head => head.mandatory == null && !head.requirement ? "Not specified" : head.mandatory === false || head.requirement === "Optional" ? "No" : "Yes" }, { label: "Refundable", render: head => head.refundable == null ? "Not specified" : yesNo(head.refundable) }, { label: "Amount", align: "right", render: head => feeMoney(head.amount) }]} /></section>
        <section className="fm-detail-section cm-info-card">{cardHeader("Payment Schedule", external3.FiCalendar, countBadge(visibleRows(paymentRows).length + installments.length))}{fields(paymentRows)}{installments.length > 0 && <FeeTable rows={installments.map((item, index) => ({ ...item, viewKey: index }))} rowKey={item => item.viewKey} columns={[{ label: "Payment", render: (item) => item.name || "Installment" }, { label: "Due Date", key: "dueDate" }, { label: "Amount", align: "right", render: item => feeMoney(item.amount) }, ...(payment.allocationMode === "Percentage" ? [{ label: "Percentage", render: item => item.percentage + "%" }] : [])]} />}</section>
        </>}
        {academic && visibleRows(rules).length > 0 && <section className="fm-detail-section cm-info-card">{cardHeader("Late Fee & Penalty Rules", external3.FiClock, countBadge(visibleRows(rules).length))}{fields(rules)}</section>}
      </div>
    </article>
  </div>;
}

// ============================================================================
// MODULE 1: FEE STRUCTURE WIZARD MODULE (NOW 3-SECTION CREATE FEE PLAN FORM)
// ============================================================================
export const FeeStructureWizardModule = (() => {
  const { useEffect, useId, useMemo, useRef, useState } = external0;
  const {
    FiAlertTriangle,
    FiArrowLeft,
    FiCheck,
    FiCopy,
    FiPlus,
    FiTrash2,
    FiX,
    FiChevronDown,
    FiChevronRight,
    FiSearch,
    FiCheckCircle,
    FiMoreHorizontal,
  } = external3;
  const { Link, useNavigate } = external1;
  const { default: SearchableSelect } = SearchableSelectModule;
  const { default: TablePagination } = TablePaginationModule;
  const { default: EmptyState } = EmptyStateModule;
  const {
    academicFeeComponent,
    cents,
    checkDuplicateStructure,
    feeMoney,
    feeTotal,
    rupees,
    uid,
    validateFeeStructure,
  } = feeStructureServiceModule;

  function feeFieldLabel(label) {
    return typeof label === "string" && label.endsWith(" *") ? (
      <>
        {label.slice(0, -2)} <b className="required-mark">*</b>
      </>
    ) : (
      label
    );
  }

  function FeeField({ label, children, className = "" }) {
    return (
      <label className={className || "fs-field"}>
        <span>{feeFieldLabel(label)}</span>
        {children}
      </label>
    );
  }

  function FeeInput({ label, value, onChange, className, ...props }) {
    return (
      <FeeField label={label} className={className}>
        <input
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value)}
          {...props}
        />
      </FeeField>
    );
  }

  function FeeSelect({
    label,
    value,
    options,
    onChange,
    className = "",
    displayLabel = label,
    ...props
  }) {
    const placeholder =
      options.find((option) => typeof option === "object" && option.id === "")
        ?.name || "Select an option";
    return (
      <div className={className || "fs-field"}>
        <span className="fs-field-label">{feeFieldLabel(displayLabel)}</span>
        <SearchableSelect
          label={label}
          value={value}
          options={options}
          placeholder={placeholder}
          onChange={onChange}
          {...props}
        />
      </div>
    );
  }

  function FeeBadge({ value }) {
    const v = String(value || "Draft").toLowerCase().replace(/\s+/g, "-");
    return <span className={`fm-badge fm-badge--${v}`}>{value}</span>;
  }

  function FeeStats({ items }) {
    return (
      <div className="fm-kpis-grid">
        {items.map(([label, value, meta], index) => (
          <FeeMetric key={label} label={label} value={value} meta={meta} tone={["blue", "green", "amber", "teal"][index % 4]} />
        ))}
      </div>
    );
  }

  function FeeTable({
    columns,
    rows,
    empty = "No records found.",
    pageSize = 8,
    rowKey = (row) => row.id ?? row.studentFeeId ?? row.receiptId ?? row.paymentId,
    loading = false,
    error = "",
    caption,
    totalRow,
    className = "",
    wrapClassName = "",
    keepTable = false,
  }) {
    const [page, setPage] = useState(1);
    const signature = rows.map(rowKey).join("|");
    useEffect(() => setPage(1), [signature]);
    const pages = Math.max(1, Math.ceil(rows.length / pageSize)),
      current = Math.min(page, pages);
    return (
      <FeeRequestState loading={loading} error={error}>
        {rows.length || keepTable ? (
          <>
            <div className={`fm-table-wrap ${wrapClassName}`.trim()}>
              <table className={`fm-table ${className}`.trim()}>
                {caption && <caption className="fm-sr-only">{caption}</caption>}
                <thead>
                  <tr>
                    {columns.map((c, i) => (
                      <th
                        key={i}
                        scope="col"
                        style={c.width ? { width: c.width } : undefined}
                        className={c.align === "right" ? "fm-text-right" : undefined}
                      >
                        {c.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {!rows.length && <tr><td colSpan={columns.length}>{empty}</td></tr>}
                  {rows
                    .slice((current - 1) * pageSize, current * pageSize)
                    .map((row, n) => (
                      <tr key={rowKey(row) ?? n}>
                        {columns.map((c, i) => (
                          <td
                            key={i}
                            data-label={typeof c.label === "string" ? c.label : undefined}
                            className={c.align === "right" ? "fm-text-right" : undefined}
                          >
                            {c.render
                              ? c.render(row)
                              : typeof c.value === "function"
                              ? c.value(row)
                              : row[c.key ?? c.value] ?? "—"}
                          </td>
                        ))}
                      </tr>
                    ))}
                </tbody>
                {totalRow && rows.length > 0 && (
                  <tfoot>
                    <tr className="fm-table-total-row">
                      {columns.map((c, i) => {
                        const valKey = typeof c.value === "string" ? c.value : undefined;
                        const cell =
                          (valKey && totalRow[valKey] !== undefined)
                            ? totalRow[valKey]
                            : totalRow[c.key] !== undefined
                            ? totalRow[c.key]
                            : totalRow[c.label] !== undefined
                            ? totalRow[c.label]
                            : totalRow[i] !== undefined
                            ? totalRow[i]
                            : i === 0
                            ? <strong>Total</strong>
                            : "";
                        return (
                          <td
                            key={i}
                            className={c.align === "right" ? "fm-text-right" : undefined}
                          >
                            {cell}
                          </td>
                        );
                      })}
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
            <div className="fm-table-footer">
              <span>{(current - 1) * pageSize + 1}–{Math.min(current * pageSize, rows.length)} of {rows.length} records</span>
              {pages > 1 && <TablePagination
                currentPage={current}
                totalPages={pages}
                onPageChange={setPage}
              />}
            </div>
          </>
        ) : (
          <div className="fm-empty-state">
            <p>{empty}</p>
          </div>
        )}
      </FeeRequestState>
    );
  }

  function FeeDialog({title,close,children,footer,wide=false,busy=false}) { return <SharedFeeDialog title={title} onClose={close} busy={busy} showExport={false} hideFooter={!footer} footerActions={footer} maxWidth={wide ? '1100px' : '640px'}><div className="fm-dialog__body">{children}</div></SharedFeeDialog> }

  function FeeReview({ value: s, section = "all", showTotals = true, showLateRules = true }) {
    return (
      <div className="fm-review-block">
        <dl className="fm-review-grid">
          <div>
            <dt>Fee Plan</dt>
            <dd>{s.name || "Untitled Plan"}</dd>
          </div>
          <div>
            <dt>Academic Year</dt>
            <dd>{s.academicYearName || "—"}</dd>
          </div>
          <div>
            <dt>Program / Course</dt>
            <dd>{s.courseName || "—"}</dd>
          </div>
          <div>
            <dt>Branch</dt>
            <dd>{s.branchName || "—"}</dd>
          </div>
          <div>
            <dt>Batch</dt>
            <dd>{s.batch || "—"}</dd>
          </div>
          <div>
            <dt>Category</dt>
            <dd>{s.applicableTo === "All Students" ? "All Students" : s.category || "All Students"}</dd>
          </div>
          <div>
            <dt>Payment Plan</dt>
            <dd>{s.plan || "Full Payment"}</dd>
          </div>
          <div>
            <dt>Total Fee</dt>
            <dd>{feeMoney(feeTotal(s))}</dd>
          </div>
        </dl>
      </div>
    );
  }



  function FeeRowActions({ children }) {
    const id = useId(), popover = useRef(null), trigger = useRef(null);
    const [position, setPosition] = useState({});
    const [open, setOpen] = useState(false);
    const closeOnEscape = event => {
      if (event.key === "Escape") {
        event.preventDefault();
        popover.current?.hidePopover();
        trigger.current?.focus();
      }
    };
    return (
      <>
        <button
          type="button"
          ref={trigger}
          className="fm-icon-btn"
          aria-label="Fee plan actions"
          title="Fee plan actions"
          aria-expanded={open}
          onKeyDown={closeOnEscape}
          popoverTarget={id}
          onClick={event => {
            const rect = event.currentTarget.getBoundingClientRect();
            const height = external0.Children.toArray(children).length * 34 + 12;
            setPosition({
              left: Math.max(8, Math.min(rect.right - 180, window.innerWidth - 188)),
              maxHeight: Math.max(0, window.innerHeight - 16),
              overflowY: "auto",
              top: rect.bottom + height < window.innerHeight - 8 ? rect.bottom + 4 : Math.max(8, rect.top - height - 4),
            });
          }}
        >
          <FiMoreHorizontal />
        </button>
        <div
          id={id}
          ref={popover}
          popover="auto"
          className="fm-row-action-menu"
          style={position}
          aria-label="Fee plan actions"
          onKeyDown={closeOnEscape}
          onToggle={event => {
            const nextOpen = event.newState === "open";
            setOpen(nextOpen);
            if (nextOpen) popover.current?.querySelector("button:not(:disabled)")?.focus();
          }}
        >
          {external0.Children.map(children, child => external0.isValidElement(child) ? external0.cloneElement(child, {
            className: child.props.className?.includes("danger") ? "fm-row-action--danger" : "",
            onClick: event => { popover.current?.hidePopover(); child.props.onClick?.(event); },
          }, child.props.children, <span>{child.props.title}</span>) : child)}
        </div>
      </>
    );
  }

  function financialLedgerRows(assignment, ledger, concessions) {
    const entries = [
      {
        id: assignment.id,
        date: assignment.at,
        reference: assignment.structure.name,
        description: "Original fee plan assignment",
        debit: ledger.total,
        credit: 0,
        order: 0,
      },
      ...ledger.payments.map((p) => ({
        id: p.id,
        date: p.date,
        reference: p.receipt,
        description: `Payment · ${p.mode}`,
        debit: 0,
        credit: cents(p.amount),
        order: 2,
      })),
      ...concessions
        .filter((c) => c.status === "Approved")
        .map((c) => ({
          id: c.id,
          date: c.updatedAt,
          reference: c.id,
          description: c.reason,
          debit: 0,
          credit: c.amount,
          order: 1,
        })),
      ...ledger.refunds.map((r) => ({
        id: r.id,
        date: r.updatedAt,
        reference: r.id,
        description: `Refund · ${r.reason}`,
        debit: r.amount,
        credit: 0,
        order: 3,
      })),
    ].sort(
      (a, b) =>
        String(a.date).slice(0, 10).localeCompare(String(b.date).slice(0, 10)) ||
        a.order - b.order
    );
    return entries.reduce(
      (rows, r) => [
        ...rows,
        { ...r, balance: (rows.at(-1)?.balance || 0) + r.debit - r.credit },
      ],
      []
    );
  }

  // ==========================================================================
  // COMPLETE REFACTOR: CREATE ACADEMIC FEE PLAN (ONE SURFACE, 3 SECTIONS)
  // ==========================================================================
  function CreateAcademicFeePlan({
    value,
    masters,
    components = [],
    existingStructures = [],
    students = [],
    collegeId,
    close,
    save,
  }) {
    const legacyLocalEdit = Boolean(value.id);
    const academicContext = AcademicContextModule.useAcademic();
    const [nameEdited, setNameEdited] = useState(Boolean(value.name));
    const [s, set] = useState(() => ({ ...structuredClone(value), cycle: value.id ? value.cycle : "Semester-wise", plan: value.plan === "Installments" ? "Installment Plan" : value.plan }));
    const [error, setError] = useState("");
    const [configurations, setConfigurations] = useState(() => [{ id: uid("CFG"), quota: value.quota || value.category || "", studentCategory: value.studentCategory || "", components: structuredClone(value.components || []), overrides: {}, schedule: null }]);
    const [addingFeeType, setAddingFeeType] = useState(false);
    const [selectedFeeType, setSelectedFeeType] = useState("");
    const submissionLock = useRef(false);
    const formBodyRef = useRef(null);
    const { canAction: canFeeAction } = useScreenAccess();
    const [previewConfigId, setPreviewConfigId] = useState("");
    const [scheduleTarget, setScheduleTarget] = useState("common");
    const [feeCategories, setFeeCategories] = useState([]);
    const selectableFeeCategories = feeCategories.filter(row =>
      (row.status === undefined || Number(row.status) === 1 || row.status === 'Active') &&
      academicFeeComponent(row)
    );
    const [serverPlans, setServerPlans] = useState([]);
    const lastBatchBranchRef = useRef("");
    const pendingBatchAutoFillRef = useRef("");
    const [saveResults, setSaveResults] = useState([]);
    const [saving, setSaving] = useState(false);
    const [submissionComplete, setSubmissionComplete] = useState(false);
    const [confirmDiscard, setConfirmDiscard] = useState(false);
    const [pendingStatus, setPendingStatus] = useState("Draft");
    const completedSavesRef = useRef({});
    const planBatchTokenRef = useRef(null);
    if (!planBatchTokenRef.current) planBatchTokenRef.current = uid("BATCH").replace(/[^a-zA-Z0-9]/g, "").slice(-8).toUpperCase();
    const [plansLoaded, setPlansLoaded] = useState(Boolean(value.id));
    const [previewStarted, setPreviewStarted] = useState(Boolean(value.id));
    const [previewFields, setPreviewFields] = useState({});
    const [advancedOpen, setAdvancedOpen] = useState(true);
    const [formTab, setFormTab] = useState("applicability");
    const [validityFocus, setValidityFocus] = useState(null);
    external0.useLayoutEffect(() => {
      if (formBodyRef.current) formBodyRef.current.scrollTop = 0;
    }, [formTab]);
    external0.useLayoutEffect(() => {
      if (validityFocus) formBodyRef.current?.querySelector(`[data-validity-date="${validityFocus.field}"]`)?.focus();
    }, [validityFocus]);
    const [courseBranchLookup, setCourseBranchLookup] = useState({ courseId: "", rows: [], loading: false });
    const [semesterLookup, setSemesterLookup] = useState({ scope: "", rows: [], loading: false });
    const formTabId = useId();
    const formTabs = [["applicability", "Academic Configuration"], ["breakdown", "Quota Fees"], ["schedule", "Payment Schedule"], ["review", "Review & Save"]];

    useEffect(() => {
      if (legacyLocalEdit) { setPlansLoaded(true); return undefined; }
      let active = true;
      setPlansLoaded(false);
      setFeeCategories([]);
      setServerPlans([]);
      Promise.allSettled([
        apiEndpointsModule.feeConfigurationApi.categories(),
        collegeId ? loadAcademicPlans(collegeId) : Promise.resolve([]),
      ]).then(([categories, plans]) => {
        if (!active) return;
        setFeeCategories(categories.status === 'fulfilled' && Array.isArray(categories.value) ? categories.value.filter(academicFeeComponent) : []);
        setServerPlans(plans.status === 'fulfilled' && Array.isArray(plans.value) ? plans.value : []);
        setPlansLoaded(plans.status === 'fulfilled');
        const failures = [categories, plans].filter(result => result.status === 'rejected');
        if (failures.length) setError(failures.map(result => result.reason?.message || 'Fee configuration could not be loaded.').join(' '));
      }).catch(reason => { if (active) setError(reason.message || "Could not load fee category and existing fee plan data."); });
      return () => { active = false; };
    }, [collegeId, legacyLocalEdit]);

    useEffect(() => {
      if (configurations.length && !configurations.some(row => row.id === previewConfigId)) setPreviewConfigId(configurations[0].id);
      if (scheduleTarget !== "common" && !configurations.some(row => row.id === scheduleTarget)) setScheduleTarget("common");
    }, [configurations, previewConfigId, scheduleTarget]);

    // Load branches from the course-scoped endpoint as soon as a course is
    // chosen. The all-branches list can be stale or lack a resolvable college
    // relationship, even though the selected course has valid branches.
    useEffect(() => {
      const courseId = String(s.courseId || "");
      if (!courseId) {
        setCourseBranchLookup({ courseId: "", rows: [], loading: false });
        return undefined;
      }
      let active = true;
      setCourseBranchLookup({ courseId, rows: [], loading: true });
      const unwrapRows = response => {
        let current = response;
        for (let depth = 0; depth < 6; depth += 1) {
          if (Array.isArray(current)) return current;
          if (!current || typeof current !== "object") break;
          const rows = [current.items, current.content, current.records, current.results, current.branches, current.rows]
            .find(Array.isArray);
          if (rows) return rows;
          current = current.data ?? current.result ?? current.payload;
        }
        return [];
      };
      apiEndpointsModule.branchApi.getByCourse(courseId)
        .then(async rows => {
          // Some deployments expose the academic lookup through the college
          // API client instead of the shared v1 client. Retry that same
          // course-scoped contract when the first client returns no rows.
          if (!rows?.length && collegeApiModule.getBranchesByCourse) {
            try { rows = unwrapRows(await collegeApiModule.getBranchesByCourse(courseId)); } catch { /* use the loaded branch master below */ }
          }
          if (!active) return;
          const normalized = (Array.isArray(rows) ? rows : []).map(row => {
            const read = (...keys) => Object.entries(row || {}).find(([field, fieldValue]) =>
              keys.some(key => field.replaceAll("_", "").toLowerCase() === key.replaceAll("_", "").toLowerCase()) && fieldValue != null
            )?.[1];
            const id = collegeScopeModule.collegeField(row, "branch") ?? read("id", "branchId");
            const name = read("branchName", "name", "shortName", "branchCode");
            const relatedCourseId = collegeScopeModule.collegeField(row, "course") ?? read("courseId", "courseID");
            return id != null && name ? { ...row, id, name: String(name).trim(), courseId: relatedCourseId ?? courseId } : null;
          }).filter(Boolean);
          setCourseBranchLookup({ courseId, rows: normalized, loading: false });
        })
        .catch(() => {
          if (active) setCourseBranchLookup({ courseId, rows: [], loading: false });
        });
      return () => { active = false; };
    }, [s.courseId]);

    const semesterRequired = s.cycle === "Semester-wise";
    const semesterScope = collegeId && s.academicYearId && s.courseId && s.branchId
      ? [collegeId, s.academicYearId, s.courseId, s.branchId].join(":") : "";
    const semesterPending = semesterRequired && Boolean(semesterScope)
      && (semesterLookup.scope !== semesterScope || semesterLookup.loading);
    const semesterError = semesterLookup.scope === semesterScope ? semesterLookup.error : "";
    const semesters = semesterRequired && semesterLookup.scope === semesterScope ? semesterLookup.rows : [];
    const selectedSemester = semesters.find(row => String(row.id) === String(s.semesterId));
    const useSemesterValidity = semesterRequired && !legacyLocalEdit;
    const effectiveFrom = useSemesterValidity ? selectedSemester?.startDate || "" : s.effectiveFrom;
    const effectiveTo = useSemesterValidity ? selectedSemester?.endDate || "" : s.effectiveTo;

    useEffect(() => {
      if (!semesterRequired || !semesterScope || academicContext.loading) return undefined;
      const [collegeId, academicYearId, courseId, branchId] = semesterScope.split(":").map(Number);
      if (![collegeId, academicYearId, courseId, branchId].every(id => Number.isSafeInteger(id) && id > 0)) return undefined;
      let active = true;
      setSemesterLookup({ scope: semesterScope, rows: [], loading: true });
      collegeApiModule.getSemesters({ collegeId, academicYearId, courseId, branchId, status: 1 })
        .then(response => {
          if (!active) return;
          // Axios wraps the semester endpoint's { success, data } envelope.
          const rows = Array.isArray(response) ? response : response?.data?.data ?? response?.data;
          if (!Array.isArray(rows)) throw new Error("The semester lookup returned an unexpected response.");
          const scoped = rows.filter(row =>
            Number.isSafeInteger(Number(row.semesterId)) && Number(row.semesterId) > 0 &&
            [1, true, "1", "active"].includes(typeof row.status === "string" ? row.status.toLowerCase() : row.status) &&
            ![1, true, "1", "true"].includes(row.isArchived) &&
            Number(row.collegeId) === collegeId && Number(row.academicYearId) === academicYearId &&
            Number(row.courseId) === courseId && Number(row.branchId) === branchId && row.semesterName?.trim()
          ).map(row => ({
            id: String(row.semesterId), name: row.semesterName.trim(),
            startDate: String(row.startDate ?? "").slice(0, 10),
            endDate: String(row.endDate ?? "").slice(0, 10),
          }));
          setSemesterLookup({ scope: semesterScope, rows: scoped, loading: false });
        })
        .catch(() => {
          if (active) setSemesterLookup({ scope: semesterScope, rows: [], loading: false, error: "Unable to load semesters. Reopen the form or change the academic selection to retry." });
        });
      return () => { active = false; };
    }, [semesterScope, semesterRequired, academicContext.loading]);

    const previewConfig = configurations.find(row => row.id === previewConfigId) || configurations[0];
    const configPatch = (id, change) => {
      setPreviewStarted(true);
      setPreviewConfigId(id);
      setError("");
      setConfigurations(current => current.map(row => row.id === id ? { ...row, ...change } : row));
    };
    const duplicateConfig = config => configurations.some(other => other.id !== config.id && other.quota.trim().toLowerCase() === config.quota.trim().toLowerCase() && other.studentCategory.trim().toLowerCase() === config.studentCategory.trim().toLowerCase());
    const configAmount = (config, component) => Number(config?.overrides?.[component.masterId || component.id || component.name] ?? component.amount) || 0;
    const headsFor = config => config?.components || s.components;
    const totalFor = config => rupees(headsFor(config).reduce((sum, component) => sum + cents(configAmount(config, component)), 0) - cents(s.discount || 0));
    const scopedStudents = students.filter(row => { const owner = collegeScopeModule.collegeField(row, 'college'); return !owner || String(owner) === String(collegeId); });
    const discoveredQuotas = [...new Set([...serverPlans.map(row => row.quota), ...scopedStudents.map(row => row.admissionQuota ?? row.quota ?? row.academic?.quota ?? row.admission?.quota)]
      .filter(value => value && !["other", "others"].includes(String(value).trim().toLowerCase())))];
    const defaultQuotas = [...new Set([...(ADMISSION_QUOTAS || []), "Convener", "Management", "NRI", "NRI Sponsored", "Institutional", "Sports"])]
      .filter(value => value && !["other", "others"].includes(String(value).trim().toLowerCase()));
    const quotaValues = [...new Set([...discoveredQuotas, ...defaultQuotas])];
    const discoveredCategories = [...new Set([...serverPlans.map(row => row.studentCategory), ...scopedStudents.map(row => row.studentCategory ?? row.academic?.studentCategory ?? row.admission?.studentCategory)].filter(Boolean))];
    const defaultCategories = ["General", "SC", "ST", "BC", "EWS"];
    const studentCategoryValues = [...new Set([...discoveredCategories, ...defaultCategories])];
    const editingConfig = configurations.find(row => row.id === previewConfigId) || configurations[0];
    const defaultHeads = headsFor(editingConfig);
    
    const setDefaultHeads = rows => {
      const keys = new Set(rows.map(row => String(row.masterId || row.id || row.name)));
      setConfigurations(current => current.map(config => config.id === editingConfig.id ? { ...config, components: structuredClone(rows), overrides: Object.fromEntries(Object.entries(config.overrides || {}).filter(([key]) => keys.has(key))) } : config));
      const primary = rows[0];
      set(current => ({ ...current, feeCategoryId: primary?.masterId || current.feeCategoryId || "" }));
      setError("");
    };
    const addFeeComponent = () => {
      const type = feeCategories.find(row => String(row.id) === String(selectedFeeType));
      if (!type) return setError("Select a configured fee type.");
      if (type.status !== undefined && Number(type.status) === 0) return setError("Inactive fee types cannot be added to new fee configurations.");
      if (defaultHeads.some(row => String(row.masterId) === String(type.id) || String(row.code || row.name).trim().toLowerCase() === String(type.code || type.name).trim().toLowerCase())) return setError("This fee type is already in the breakdown.");
      setDefaultHeads([...defaultHeads, { masterId: String(type.id), code: type.code || String(type.id), name: type.name, amount: "" }]);
      setSelectedFeeType("");
    };

    const patch = (change) => {
      setPreviewStarted(true);
      setPreviewFields(current => ({ ...current, ...Object.fromEntries(Object.keys(change).map(key => [key, true])) }));
      set((curr) => {
        const next = { ...curr, ...change };
        const hierarchy = ["academicYearId", "courseId", "branchId", "batch", "semesterId"];
        const parent = hierarchy.findIndex(key => Object.hasOwn(change, key));
        if (parent >= 0) hierarchy.slice(parent + 1).forEach(key => { next[key] = ""; });
        if (Object.hasOwn(change, "cycle")) next.semesterId = "";
        return next;
      });
      setError("");
    };

    const course = masters.courses.find(row => String(row.id) === String(s.courseId));
    const localBranches = (masters.allBranches || masters.branches).filter((branch) => {
      const branchCourseId = collegeScopeModule.collegeField(branch, "course") ?? branch.courseId ?? branch.CourseId;
      const branchCourseName = String(branch.courseName || branch.CourseName || branch.course?.courseName || "").trim().toLowerCase();
      const selectedCourseName = String(course?.name || course?.courseName || "").trim().toLowerCase();
      // Some legacy branch-list responses omit CourseId but include CourseName.
      // Match that name when possible; if neither relation is supplied, leave
      // the row usable as a fallback from this already college-scoped list.
      return !s.courseId || (branchCourseId != null
        ? String(branchCourseId) === String(s.courseId)
        : branchCourseName && selectedCourseName ? branchCourseName === selectedCourseName : false);
    });
    const fetchedBranches = courseBranchLookup.courseId === String(s.courseId || "")
      ? courseBranchLookup.rows
      : [];
    const branches = [...new Map([...fetchedBranches, ...localBranches].map(branch => [String(branch.id ?? branch.branchId), branch])).values()];
    // Admissions creates a batch from the selected academic year and course,
    // so a new cohort must be selectable before students or fee plans exist.
    // Keep persisted batches for legacy cohorts, but scope them to this year.
    const selectedYear = masters.years.find(row => String(row.id) === String(s.academicYearId));
    const selectedCourse = course;
    const selectedBranch = branches.find(row => String(row.id ?? row.branchId) === String(s.branchId));
    const derivedBatch = calculatedFeeBatch(selectedYear, selectedCourse);
    const admittedBatches = (students || []).filter(student => {
      const studentCourseId = collegeScopeModule.collegeField(student, "course");
      const studentBranchId = collegeScopeModule.collegeField(student, "branch");
      const studentYearId = collegeScopeModule.collegeField(student, "academicYear");
      return studentCourseId != null && studentBranchId != null && studentYearId != null
        && String(studentCourseId) === String(s.courseId)
        && String(studentBranchId) === String(s.branchId)
        && String(studentYearId) === String(s.academicYearId);
    }).map(student => student.batch ?? student.admissionBatch ?? student.batchName ?? student.admission?.batch).filter(Boolean);
    const batches = [...new Set([
      ...(masters.batchScopes || []),
      ...serverPlans,
      ...admittedBatches.map(batch => ({ academicYearId: s.academicYearId, courseId: s.courseId, branchId: s.branchId, batch })),
      ...(derivedBatch ? [{ academicYearId: s.academicYearId, courseId: s.courseId, branchId: s.branchId, batch: derivedBatch }] : []),
    ]
      .filter(row => s.courseId && s.branchId && String(row.courseId) === String(s.courseId) && String(row.branchId) === String(s.branchId)
        && (!row.academicYearId || String(row.academicYearId) === String(s.academicYearId)))
      .map(row => String(row.batch || "").trim()).filter(Boolean))];
    useEffect(() => {
      if (legacyLocalEdit) return;
      const branchId = String(s.branchId || "");
      if (lastBatchBranchRef.current !== branchId) {
        lastBatchBranchRef.current = branchId;
        pendingBatchAutoFillRef.current = branchId;
      }
      if (!branchId) {
        pendingBatchAutoFillRef.current = "";
        return;
      }
      if (s.batch) {
        pendingBatchAutoFillRef.current = "";
        return;
      }
      if (pendingBatchAutoFillRef.current !== branchId) return;
      const batch = derivedBatch && batches.includes(derivedBatch)
        ? derivedBatch
        : batches.length === 1 ? batches[0] : "";
      if (!batch) return;
      pendingBatchAutoFillRef.current = "";
      set(current => String(current.branchId || "") === branchId && !current.batch ? { ...current, batch } : current);
    }, [legacyLocalEdit, s.branchId, s.batch, derivedBatch, batches]);
    const suggestedName = [masters.courses.find(row => String(row.id) === String(s.courseId))?.name,
      branches.find(row => String(row.id) === String(s.branchId))?.name, s.batch,
      semesters.find(row => String(row.id) === String(s.semesterId))?.name,
      masters.years.find(row => String(row.id) === String(s.academicYearId))?.name].filter(Boolean).join(" · ");
    useEffect(() => {
      if (!nameEdited) set(current => current.name === suggestedName.slice(0, 100) ? current : { ...current, name: suggestedName.slice(0, 100) });
    }, [suggestedName, nameEdited]);
    useEffect(() => {
      if (academicContext.loading || legacyLocalEdit) return;
      set(current => {
        const invalid = !masters.years.some(row => String(row.id) === String(current.academicYearId)) ? "academicYearId"
          : current.courseId && !masters.courses.some(row => String(row.id) === String(current.courseId)) ? "courseId"
          : current.branchId && !branches.some(row => String(row.id) === String(current.branchId)) ? "branchId"
          : plansLoaded && current.batch && !batches.includes(current.batch) ? "batch"
          : "";
        if (!invalid || !current[invalid]) return current;
        const hierarchy = ["academicYearId", "courseId", "branchId", "batch", "semesterId"];
        return { ...current, ...Object.fromEntries(hierarchy.slice(hierarchy.indexOf(invalid)).map(key => [key, ""])) };
      });
    }, [academicContext.loading, collegeId, masters.years, masters.courses, branches, batches, plansLoaded, legacyLocalEdit]);

    const total = legacyLocalEdit ? feeTotal(s) : totalFor(configurations[0]);
    const previewHeads = legacyLocalEdit ? s.components : headsFor(previewConfig);
    const previewSchedule = previewConfig?.schedule || s;
    const previewTotal = previewConfig ? totalFor(previewConfig) : total;
    const scheduleConfig = configurations.find(row => row.id === scheduleTarget) || configurations[0];
    const scheduled = s.installments.reduce(
      (sum, i) => sum + (Number(i.amount) || 0),
      0
    );
    const remaining = total - scheduled;

    const feePlanCode = config => {
      const scopeHash = [...s.batch.trim().toLowerCase()].reduce((hash, character) => ((hash * 31) + character.charCodeAt(0)) >>> 0, 7).toString(36).toUpperCase();
      const slug = text => String(text || "").normalize("NFKD").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toUpperCase();
      const pairHash = [...`${config.quota.trim().toLowerCase()}|${config.studentCategory.trim().toLowerCase()}`].reduce((hash, character) => ((hash * 31) + character.charCodeAt(0)) >>> 0, 7).toString(36).toUpperCase();
      const code = `AFP-${slug(s.academicYearId).slice(-5)}-${slug(s.courseId).slice(0, 5)}-${slug(s.branchId).slice(0, 5)}-${slug(selectedSemester?.id).slice(-4)}-${slug(config.quota).slice(0, 12)}-${slug(config.studentCategory).slice(0, 12)}-${pairHash}-${planBatchTokenRef.current}-${scopeHash}`.slice(0, 80);
      return code;
    };

    const validityIssue = !validFeeDate(effectiveFrom) || effectiveFrom < "1000-01-01"
      ? { field: "from", message: "Enter a valid Effective From date in Plan Validity." }
      : !validFeeDate(effectiveTo) || effectiveTo < "1000-01-01"
        ? { field: "to", message: "Enter a valid Effective To date in Plan Validity." }
        : effectiveTo < effectiveFrom
          ? { field: "to", message: "Effective To cannot precede Effective From." }
          : null;
    const semesterValidityMessage = useSemesterValidity && selectedSemester && validityIssue
      ? "Set valid start and end dates for the selected semester in Semester Management, or choose another semester."
      : "";

    const showValidationError = (message, step) => {
      setError(message);
      setFormTab(step);
      if (!legacyLocalEdit && step === "schedule" && message === validityIssue?.message) setValidityFocus(validityIssue);
    };

    const validate = (targetStatus, step = "schedule") => {
      if (!Number.isSafeInteger(Number(collegeId)) || Number(collegeId) <= 0) return "Select an authorized college.";
      if (!s.academicYearId || !masters.years.some(year => String(year.id) === String(s.academicYearId))) return "Select an active academic year.";
      if (academicContext.loading || academicContext.error) return academicContext.error || "Academic options are loading.";
      if (!s.name?.trim()) return "Enter a fee plan name.";
      if (!masters.courses.some(row => String(row.id) === String(s.courseId))) return "Select a valid course.";
      if (!s.branchId || !branches.some(row => String(row.id) === String(s.branchId))) return "Select a valid branch.";
      if (!s.batch?.trim() || (!legacyLocalEdit && !batches.includes(s.batch))) return "Select a valid admission batch.";
      if (![s.academicYearId, s.courseId, s.branchId].every(id => Number.isSafeInteger(Number(id)) && Number(id) > 0)) return "Select valid academic records.";
      if (semesterRequired && (semesterPending || !selectedSemester)) {
        return semesterPending ? "Wait for semesters to load." : semesterError ||
          (semesters.length ? "Select an applicable semester." : "No active semesters are available for this academic configuration.");
      }
      if (semesterValidityMessage) return semesterValidityMessage;
      if (legacyLocalEdit) {
        if (s.applicableTo === "Selected Category" && !s.category) return "Select a student category / quota.";
        if (step === "applicability") return "";
        const oldBreakdownError = feeHeadsError(s.components);
        if (oldBreakdownError) return oldBreakdownError;
        if (step === "breakdown") return s.components.length ? "" : "Add at least one fee head.";
        if (targetStatus !== "Draft") {
          if (s.plan === "Full Payment" && !s.dueDate) return "Select a payment due date.";
          if (s.plan !== "Full Payment" && (!s.installments.length || s.installments.some(row => !row.dueDate || !Number(row.amount)) || Math.abs(remaining) > 0.01)) return "Payment installments must have dates and equal the total fee.";
        }
        return "";
      }
      
      
      if (!plansLoaded) return "Existing fee plans are still loading. Wait a moment and retry.";

      if (step === "applicability") return "";
      if (!configurations.length) return "Add at least one quota fee.";
      const keys = new Set();
      for (const config of configurations) {
        if (quotaValues.length && !quotaValues.includes(config.quota)) return "Select an existing admission quota for each fee breakdown.";
        if (config.quota.length > 100 || config.studentCategory.length > 100) return "Quota and category must be at most 100 characters.";
        const key = `${config.quota.trim().toLocaleLowerCase()}|${config.studentCategory.trim().toLocaleLowerCase()}`;
        if (keys.has(key)) return `Duplicate quota / category combination: ${config.quota} + ${config.studentCategory}.`;
        keys.add(key);
        const matched = step === "schedule" && [...serverPlans, ...existingStructures].some(plan =>
          String(plan.academicYearId || "") === String(s.academicYearId) &&
          String(plan.courseId || "") === String(s.courseId) &&
          String(plan.branchId || "") === String(s.branchId) &&
          String(plan.semesterId || "") === String(selectedSemester?.id || "") &&
          String(plan.batch || "").trim().toLowerCase() === String(s.batch || "").trim().toLowerCase() &&
          String(plan.quota || "").trim().toLowerCase() === key.split("|")[0] &&
          String(plan.studentCategory || "").trim().toLowerCase() === key.split("|")[1] &&
          plan.code !== feePlanCode(config) && !["ARCHIVED", "Archived"].includes(plan.status) && String(plan.feeStructureId || plan.id || "") !== String(value.id || "")
        );
        if (matched && !completedSavesRef.current[feePlanCode(config)]) return `A fee plan already exists for ${config.quota} + ${config.studentCategory} in this academic scope.`;
      }
      if (Number(s.discount || 0) > 0) return "The current academic fee-plan API does not support concession amounts. Remove the concession before saving.";
      for (const config of configurations) {
        const categoryId = Number(headsFor(config)[0]?.masterId);
        if (!Number.isSafeInteger(categoryId) || categoryId <= 0 || !feeCategories.some(row => Number(row.id) === categoryId)) return "Add a configured fee type for every quota / category combination.";
        const headError = headsFor(config).some(head => head.amount === "" || head.amount == null || !Number.isFinite(Number(head.amount)) || Number(head.amount) < 0 || Number(head.amount) > 100000000 || Math.abs(Number(head.amount) * 100 - cents(head.amount)) > 0.00001) ? "Enter nonnegative fee amounts with at most two decimal places." : "";
        if (headError) return headError;
        const amount = totalFor(config);
        if (!Number.isFinite(amount) || amount <= 0) return `Enter a positive total fee for ${config.quota} + ${config.studentCategory}.`;
      }

      if (step === "breakdown") return "";
      if ((s.grace && Number(s.grace) !== 0) || s.penaltyType !== "None" || (s.maximumPenalty !== "" && s.maximumPenalty != null)) return "Late fee and grace rules cannot be saved by the academic fee-plan API.";
      if (validityIssue) return validityIssue.message;
      for (const config of configurations) {
        const amount = totalFor(config);
        const schedule = config.schedule || s;
        const installments = schedule.plan === "Full Payment" ? [{ amount, dueDate: schedule.dueDate }] : schedule.installments;
        if (schedule.plan === "Installment Plan" && installments.length < 2) return "Add at least two installments.";
        if (installments.some((row, index) => !validFeeDate(row.dueDate) || row.dueDate < effectiveFrom || row.dueDate > effectiveTo || !validFeeHeadAmount(row.amount) || (index > 0 && row.dueDate < installments[index - 1].dueDate))) return "Payment dates must be chronological and within the effective period; amounts must be positive with at most two decimal places.";
        if (headsFor(config).some(component => !Number.isFinite(configAmount(config, component)) || configAmount(config, component) < 0 || Math.abs(configAmount(config, component) * 100 - cents(configAmount(config, component))) > 0.00001)) return "Fee overrides must be non-negative amounts with at most two decimal places.";
        if (schedule.plan === "Full Payment" && !schedule.dueDate) return `Choose a due date for ${config.quota} + ${config.studentCategory}.`;
        if (schedule.plan !== "Full Payment" && (!installments?.length || installments.some(row => !row.dueDate || !Number(row.amount)) || installments.reduce((sum, row) => sum + cents(row.amount), 0) !== cents(amount))) return `Installments for ${config.quota} + ${config.studentCategory} must total ${feeMoney(amount)}.`;
      }
      return "";
    };

    const changeFormTab = (nextTab) => {
      const destination = formTabs.findIndex(([key]) => key === nextTab);
      const current = formTabs.findIndex(([key]) => key === formTab);
      if (destination > current) {
        for (let index = 0; index < destination; index += 1) {
          const message = validate("Active", formTabs[index][0]);
          if (message) { showValidationError(message, formTabs[index][0]); return; }
        }
      }
      setError("");
      setFormTab(nextTab);
    };

    const handleSubmit = async (targetStatus) => {
      if (saving || submissionLock.current || submissionComplete) return;
      const err = validate(targetStatus);
      if (err) {
        showValidationError(err, validate(targetStatus, "applicability") ? "applicability" : validate(targetStatus, "breakdown") ? "breakdown" : "schedule");
        return;
      }
      // Populate names
      const payload = {
        ...s,
        status: targetStatus,
        academicYearName:
          masters.years.find((y) => String(y.id) === String(s.academicYearId))
            ?.name,
        courseName:
          masters.courses.find((c) => String(c.id) === String(s.courseId))
            ?.name,
        branchName:
          masters.branches.find((b) => String(b.id) === String(s.branchId))
            ?.name,
        name:
          s.name?.trim() ||
          `${masters.courses.find((c) => String(c.id) === String(s.courseId))?.name || "Program"} ${masters.branches.find((b) => String(b.id) === String(s.branchId))?.name || "Branch"} ${s.batch || ""}`.trim(),
      };
      submissionLock.current = true;
      setSaving(true);
      setSaveResults([]);
      setSubmissionComplete(false);
      try {
        if (legacyLocalEdit) { await save(payload, targetStatus); return; }
        const planNameBase = payload.name;
        const results = [];
        const livePlans = await loadAcademicPlans(collegeId);
        setServerPlans(Array.isArray(livePlans) ? livePlans : []);
        for (const config of configurations) {
          const code = feePlanCode(config);
          let saved = completedSavesRef.current[code];
          try {
            if (!saved) {
              const sameScope = row => String(row.academicYearId || "") === String(s.academicYearId) && String(row.courseId || "") === String(s.courseId) && String(row.branchId || "") === String(s.branchId) && String(row.semesterId || "") === String(selectedSemester?.id || "") && String(row.batch || "").trim().toLowerCase() === String(s.batch || "").trim().toLowerCase() && String(row.quota || "").trim().toLowerCase() === config.quota.trim().toLowerCase() && String(row.studentCategory || "").trim().toLowerCase() === config.studentCategory.trim().toLowerCase() && !["ARCHIVED", "Archived"].includes(row.status);
              const existingSameCode = livePlans.find(row => row.code === code && sameScope(row));
              if (existingSameCode) {
                saved = existingSameCode;
                completedSavesRef.current[code] = saved;
              } else if (livePlans.some(sameScope)) {
                throw new Error(`A fee plan already exists for ${config.quota} + ${config.studentCategory}; it was not duplicated.`);
              }
              if (saved) {
                // A previous request may have committed even if its response was lost.
              } else {
              const configTotal = totalFor(config);
              const schedule = config.schedule || s;
              const installmentRows = schedule.plan === "Full Payment"
                ? [{ number: 1, dueDate: schedule.dueDate, amount: configTotal }]
                : schedule.installments.map((row, installmentIndex) => ({ number: installmentIndex + 1, dueDate: row.dueDate, amount: Number(row.amount) }));
              const body = {
                collegeId: Number(collegeId), code, name: `${planNameBase} · ${config.quota} · ${config.studentCategory}`.slice(0, 150),
                academicYearId: Number(s.academicYearId), courseId: Number(s.courseId), branchId: Number(s.branchId), semesterId: selectedSemester ? Number(selectedSemester.id) : null,
                feeCategoryId: Number(headsFor(config)[0].masterId), batch: s.batch.trim(), quota: config.quota.trim(), studentCategory: config.studentCategory.trim(),
                cycle: semesterRequired ? "SEMESTER" : "ANNUAL", paymentMode: schedule.plan === "Installment Plan" ? "INSTALLMENTS" : "FULL_PAYMENT", currencyCode: "INR",
                effectiveFrom, effectiveTo, dueDate: schedule.plan === "Full Payment" ? schedule.dueDate : installmentRows.at(-1)?.dueDate,
                totalAmount: configTotal.toFixed(2),
                components: headsFor(config).map((component, componentIndex) => ({
                  code: String(component.code || component.masterId || component.id || component.name || `COMPONENT-${componentIndex + 1}`).normalize("NFKD").replace(/[^a-zA-Z0-9_-]+/g, "_").slice(0, 50),
                  name: String(component.name || `Fee component ${componentIndex + 1}`).trim().slice(0, 150), amount: configAmount(config, component).toFixed(2),
                })),
                installments: installmentRows.map(row => ({ number: row.number, dueDate: row.dueDate, amount: Number(row.amount).toFixed(2) })),
              };
              saved = await apiEndpointsModule.academicFeePlanApi.create(body);
              if (!Number(saved?.feeStructureId) || !saved?.status || !Number(saved?.revision)) throw new Error("The backend did not return a saved fee plan ID, status and revision. Check saved plans before retrying.");
              completedSavesRef.current[code] = saved;
              }
            }
            if (saved?.feeStructureId) {
              const latestVersion = livePlans.find(row => String(row.feeStructureId) === String(saved.feeStructureId));
              if (latestVersion) saved = latestVersion;
            }
            if (targetStatus !== "Draft" && String(saved.status || "").toUpperCase() === "DRAFT") {
              saved = await apiEndpointsModule.academicFeePlanApi.submit(saved.feeStructureId, collegeId, saved.revision);
              completedSavesRef.current[code] = saved;
            }
            results.push({ configuration: `${config.quota} + ${config.studentCategory}`, feeStructureId: saved.feeStructureId, status: saved.status, success: true });
          } catch (reason) {
            results.push({ configuration: `${config.quota} + ${config.studentCategory}`, success: false, message: academicFeeSaveError(reason) });
          }
        }
        setSaveResults(results);
        const failed = results.filter(row => !row.success);
        if (failed.length) { const reason = new Error(`${failed.length} of ${configurations.length} fee configurations failed. Successful records are listed below; retry to continue without recreating them.`); reason.saveResults = results; throw reason; }
        setPendingStatus(targetStatus);
        setSubmissionComplete(true);
        await save({ ...s, ...payloadNames() }, targetStatus, configurations, configurations.map(config => completedSavesRef.current[feePlanCode(config)]).filter(Boolean));
      }
      catch (reason) {
        if (reason.saveResults) setSaveResults(reason.saveResults);
        setError(academicFeeSaveError(reason));
      } finally { submissionLock.current = false; setSaving(false); }
    };

    const finishSubmission = async () => {
      if (!submissionComplete || saving) return;
      setSaving(true);
      try { await save({ ...s, ...payloadNames() }, pendingStatus, configurations, configurations.map(config => completedSavesRef.current[feePlanCode(config)]).filter(Boolean)); }
      catch (reason) { setError(reason.message || "The fee plans were saved, but the local list could not be refreshed."); }
      finally { setSaving(false); }
    };

    const requestClose = () => {
      if (saving) return;
      if (submissionComplete) close();
      else setConfirmDiscard(true);
    };
    const discardAndClose = () => {
      setConfirmDiscard(false);
      close();
    };

    const payloadNames = () => ({
      academicYearName: masters.years.find(y => String(y.id) === String(s.academicYearId))?.name,
      courseName: masters.courses.find(c => String(c.id) === String(s.courseId))?.name,
      branchName: masters.branches.find(b => String(b.id) === String(s.branchId))?.name,
      name: s.name?.trim() || `${masters.courses.find(c => String(c.id) === String(s.courseId))?.name || "Program"} ${masters.branches.find(b => String(b.id) === String(s.branchId))?.name || "Branch"} ${s.batch || ""}`.trim(),
    });

    const savedSomeConfigurations = saveResults.some(row => row.success);
    const currentStepLabel = formTabs.find(([key]) => key === formTab)?.[1] || "Fee plan setup";
    const invalidValidityField = validityIssue && error === validityIssue.message ? validityIssue.field : undefined;
    const validationMessageId = formTabId + "-error";
    const validityFields = <>
      <FeeInput label="Effective From *" type="date" value={effectiveFrom || ""} readOnly={useSemesterValidity}
        required={!legacyLocalEdit && !useSemesterValidity} data-validity-date="from" aria-invalid={!legacyLocalEdit && invalidValidityField === "from"}
        aria-describedby={invalidValidityField === "from" ? validationMessageId : undefined}
        onChange={effectiveFrom => patch({ effectiveFrom })} />
      <FeeInput label="Effective To *" type="date" value={effectiveTo || ""} readOnly={useSemesterValidity}
        required={!legacyLocalEdit && !useSemesterValidity} data-validity-date="to" aria-invalid={!legacyLocalEdit && invalidValidityField === "to"}
        aria-describedby={invalidValidityField === "to" ? validationMessageId : undefined}
        min={!legacyLocalEdit && !useSemesterValidity && validFeeDate(effectiveFrom) ? effectiveFrom : undefined}
        onChange={effectiveTo => patch({ effectiveTo })} />
    </>;

    return (<>
      <SharedFeeDialog
        title={s.id ? "Edit Academic Fee Plan" : "Create Academic Fee Plan"}
        subtitle="Set charges and payment dates for a course, branch and batch."
        onClose={requestClose}
        busy={saving}
        showExport={false}
        hideFooter
        maxWidth="900px"
        className="fm-plan-editor-dialog fm-academic-plan-editor fm-academic-plan-wizard"
      >
        <div className="fm-create-layout" data-without-live-preview="true">
        <div className="fm-create-form-panel">
        {error && (
          <div id={validationMessageId} className="fm-error-banner" role="alert">
            <FiAlertTriangle />
            <span>{error}</span>
          </div>
        )}
        {saveResults.length > 0 && <section className={`fm-save-results ${saveResults.every(row => row.success) ? "is-success" : "has-failures"}`} aria-live="polite"><h3>{saveResults.every(row => row.success) ? "Backend save results" : "Partial save results"}</h3>{saveResults.map((row, index) => <div key={`${row.configuration}-${index}`}><span>{row.configuration}</span><strong>{row.success ? `${row.status} · ID ${row.feeStructureId}` : row.message}</strong></div>)}{submissionComplete && <p>Every fee plan was confirmed by the backend. Review the results above, then return to the Fee Structure List.</p>}</section>}
        <div className="fm-tabs-bar fm-plan-form-tabs" role="tablist" aria-label="Fee plan configuration">
          {formTabs.map(([key, label], index) => <button key={key} type="button" role="tab" id={formTabId + "-tab-" + key} aria-controls={formTabId + "-panel-" + key} aria-selected={formTab === key} tabIndex={formTab === key ? 0 : -1} className={"fm-tab-btn " + (formTab === key ? "active" : "")} onClick={() => changeFormTab(key)} onKeyDown={event => {
            let next;
            if (event.key === "ArrowRight") next = (index + 1) % formTabs.length;
            else if (event.key === "ArrowLeft") next = (index + formTabs.length - 1) % formTabs.length;
            else if (event.key === "Home") next = 0;
            else if (event.key === "End") next = formTabs.length - 1;
            else return;
            event.preventDefault(); changeFormTab(formTabs[next][0]);
            event.currentTarget.parentElement.querySelectorAll('[role="tab"]')[next].focus();
          }}><span className="fm-form-tab-number" aria-hidden="true">{index + 1}</span>{label}</button>)}
        </div>
        <div className="fm-create-form-body" ref={formBodyRef}>
          {/* SECTION 1: Who should pay this fee? */}
          <section className="fm-form-section" hidden={formTab !== "applicability"} role="tabpanel" id={formTabId + "-panel-applicability"} aria-labelledby={formTabId + "-tab-applicability"} tabIndex={0}>
            <FeeSectionHeading number="01" title="Academic Scope" />

            <div className="fm-form-grid fm-applicability-grid">
              <FeeSelect
                label="Academic Year *" disabled={!collegeId || academicContext.loading}
                value={s.academicYearId || ""}
                options={[{ id: "", name: "Select Academic Year" }, ...masters.years]}
                onChange={(academicYearId) => patch({ academicYearId })}
              />

              <FeeSelect
                label="Course *" disabled={!s.academicYearId || academicContext.loading}
                value={s.courseId || ""}
                options={[{ id: "", name: "Select Course / Program" }, ...masters.courses]}
                onChange={(courseId) => patch({ courseId, branchId: "", semesterId: "" })}
              />

              <FeeSelect
                label="Branch *" disabled={!s.courseId || courseBranchLookup.loading || !branches.length}
                value={s.branchId || ""}
                options={[{ id: "", name: "Select Branch" }, ...branches]}
                onChange={(branchId) => patch({ branchId, semesterId: "" })}
              />

              <FeeSelect
                label="Admission Batch *" disabled={!s.branchId || !batches.length}
                value={s.batch || ""}
                options={[{ id: "", name: "Select Batch" }, ...batches.map((b) => ({ id: b, name: b }))]}
                onChange={(batch) => patch({ batch })}
              />

              <FeeSelect label="Fee Applicability Period *" value={s.cycle} options={legacyLocalEdit ? [{ id: "Yearly", name: "Annual" }, { id: "Semester-wise", name: "Semester" }] : [{ id: "Yearly", name: "Annual" }, { id: "Semester-wise", name: "Semester" }]} onChange={cycle => patch({ cycle })} />
              {semesterRequired && <div>
                <FeeSelect label="Applicable Semester *" value={selectedSemester?.id || ""}
                  disabled={!semesterScope || semesterPending || !semesters.length}
                  options={[{ id: "", name: semesterPending ? "Loading semesters?" : "Select Semester" }, ...semesters]}
                  onChange={semesterId => patch({ semesterId })} />
                {semesterPending && <p role="status">Loading semesters?</p>}
                {semesterError && <p role="alert">{semesterError}</p>}
                {semesterValidityMessage && error !== semesterValidityMessage && <p className="fm-scope-status">{semesterValidityMessage}</p>}
                {semesterScope && !semesterPending && !semesterError && !semesters.length &&
                  <p role="status">No active semesters are available for this course, branch, and academic year.</p>}
              </div>}
              <FeeInput className="fs-field fm-plan-name-field" label="Fee Plan Name *" value={s.name || ""} title={s.name || undefined} maxLength={100} placeholder="Suggested from academic details" onChange={name => { setNameEdited(Boolean(name)); patch({ name }); }} />
            </div>
            {academicContext.loading && <p role="status">Loading academic options…</p>}
            {academicContext.error && <p role="alert" className="fm-error-banner">{academicContext.error}</p>}
            {!academicContext.loading && <p className="fm-scope-status" role="status">{!masters.years.length ? "No active academic years for this college." : s.academicYearId && !masters.courses.length ? "No courses available." : s.courseId && !courseBranchLookup.loading && !branches.length ? "No branches found for this course in the selected college." : s.branchId && plansLoaded && !batches.length ? "No admission batch is available for this course and branch yet." : ""}</p>}
            {legacyLocalEdit && <div className="fm-form-grid"><FeeInput label="Student Category / Quota" value={s.category || ""} placeholder="Leave blank for all students" onChange={category => patch({ category, applicableTo: category ? "Selected Category" : "All Students" })} /></div>}
          </section>

          {/* SECTION 2: What should they pay? */}
          <section className="fm-form-section fm-academic-quota-step" hidden={formTab !== "breakdown"} role="tabpanel" id={formTabId + "-panel-breakdown"} aria-labelledby={formTabId + "-tab-breakdown"} tabIndex={0}>
            <FeeSectionHeading number="02" title="Academic Fee Breakdown" />
            {legacyLocalEdit ? <FeeBreakdownEditor academicSuggestionsOnly category="Academic" frequency={s.cycle} rows={s.components} onChange={components => patch({ components })} total={total} suggestions={components.filter(head => head.status === "Active" && academicFeeComponent(head))} /> : <>
              <div className="fm-form-grid">
                <FeeSelect label="Admission Quota" value={editingConfig?.quota || ''} options={[{id:'',name:quotaValues.length ? 'Select admission quota' : 'No quotas configured'}, ...quotaValues.map(quota => ({id:quota,name:quota}))]} onChange={quota => configPatch(editingConfig.id,{quota})} />
                <FeeSelect label="Student Category" value={editingConfig?.studentCategory || ''} options={[{id:'',name:'Not specified'}, ...studentCategoryValues.map(category => ({id:category,name:category}))]} onChange={studentCategory => configPatch(editingConfig.id,{studentCategory})} />
              </div>
              {duplicateConfig(editingConfig) && <p role="alert" className="fm-config-validation">This quota and category already has a fee breakdown.</p>}
              {!quotaValues.length && <p role="status">No admission quotas are available yet. Add admission quota data before configuring quota-specific fees.</p>}

              <div className="fm-component-toolbar">
                <FeeSelect label="Fee Type" value={selectedFeeType} options={[{ id: "", name: "Select configured fee type" }, ...selectableFeeCategories.map(row => ({ id: String(row.id), name: row.name }))]} onChange={setSelectedFeeType} disabled={!plansLoaded || !selectableFeeCategories.length} />
                <div className="fm-quota-toolbar-actions">
                  <button type="button" className="erp-btn erp-btn--primary" disabled={!selectedFeeType} onClick={addFeeComponent}><FiPlus aria-hidden="true" /> Add Component</button>
                  {canFeeAction('/fees/types', 'create') && <button type="button" className="erp-btn erp-btn--secondary" onClick={() => setAddingFeeType(true)}>Add Fee Type</button>}
                </div>
              </div>
              {!selectableFeeCategories.length && plansLoaded && <p role="status">No selectable fee types are configured. Add a fee type before creating a plan.</p>}
              <div className="fm-matrix-scroll"><table className="fm-table fm-quota-component-table" aria-label="Fee components">
                {defaultHeads.length > 0 && <thead><tr><th scope="col">Fee Type</th><th scope="col">Fee Amount</th><th scope="col">Actions</th></tr></thead>}
                <tbody>{defaultHeads.length ? defaultHeads.map((head, index) => (
                  <tr key={head.masterId || index}>
                    <td>{head.name}</td>
                    <td><input aria-label={head.name + ' amount'} type="number" min="0" step="0.01" value={head.amount} onChange={event => setDefaultHeads(defaultHeads.map((row, i) => i === index ? { ...row, amount: event.target.value } : row))} /></td>
                    <td><button type="button" className="erp-btn erp-btn--secondary" aria-label={'Remove ' + head.name} onClick={() => setDefaultHeads(defaultHeads.filter((_, i) => i !== index))}>Remove</button></td>
                  </tr>
                )) : <tr><td colSpan={3} className="fm-quota-empty">Select a fee type and add it to the breakdown.</td></tr>}</tbody>
                <tfoot><tr><td colSpan={3}><div className="fm-quota-total"><span>Academic Fee Total</span><strong>{feeMoney(totalFor(editingConfig))}</strong></div></td></tr></tfoot>
              </table></div>
              <div className="fm-quota-summary-heading">
                <h3 className="fm-matrix-title">Quota Fee Summary</h3>
                <button type="button" className="erp-btn erp-btn--secondary" onClick={() => {
                  const id = uid('CFG');
                  setConfigurations(current => [...current, { id, quota: '', studentCategory: '', components: [], overrides: {}, schedule: null }]);
                  setPreviewConfigId(id);
                  if (formBodyRef.current) formBodyRef.current.scrollTop = 0;
                }}><FiPlus aria-hidden="true" /> Add Quota Fee</button>
              </div>
              <div className="fm-matrix-scroll" tabIndex={0} role="region" aria-label="Quota fee configurations">
                <table className="fm-table fm-quota-summary-table" aria-label="Quota fee summary">
                  <thead><tr><th scope="col">Admission Quota</th><th scope="col">Student Category</th><th scope="col">Academic Fee</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead>
                  <tbody>{configurations.map(config => {
                    const isEditing = config.id === editingConfig?.id;
                    const status = duplicateConfig(config) ? "Duplicate combination" : headsFor(config).length ? "Configured" : "Incomplete";
                    return <tr key={config.id} className={isEditing ? "fm-quota-row-current" : undefined}>
                      <td>{config.quota || 'Not selected'}</td>
                      <td>{config.studentCategory || 'Not specified'}</td>
                      <td className="fm-quota-amount">{feeMoney(totalFor(config))}</td>
                      <td><span className={'fm-quota-status fm-quota-status--' + (status === 'Configured' ? 'ready' : status === 'Incomplete' ? 'pending' : 'duplicate')}>{status}</span></td>
                      <td><div className="fm-matrix-actions">
                        <button type="button" className="erp-btn erp-btn--secondary" aria-pressed={isEditing} onClick={() => {
                          setPreviewConfigId(config.id);
                          if (formBodyRef.current) formBodyRef.current.scrollTop = 0;
                        }}>View Breakdown / Edit</button>
                        {configurations.length > 1 && <button type="button" className="erp-btn erp-btn--secondary" onClick={() => setConfigurations(current => current.filter(row => row.id !== config.id))}>Remove</button>}
                      </div></td>
                    </tr>;
                  })}</tbody>
                </table>
              </div>
            </>}
          </section>

          {/* SECTION 3: When should they pay? */}
          <section className="fm-form-section" hidden={formTab !== "schedule"} role="tabpanel" id={formTabId + "-panel-schedule"} aria-labelledby={formTabId + "-tab-schedule"} tabIndex={0}>
            <FeeSectionHeading number="03" title="Payment Schedule" />
            {!legacyLocalEdit && <fieldset className="fm-plan-validity">
              <legend>Plan Validity</legend>
              <p>{useSemesterValidity && selectedSemester ? `Dates from ${selectedSemester.name}. ` : ""}All payment due dates must fall within this period.</p>
              <div className="fm-form-grid">{validityFields}</div>
            </fieldset>}
            {!legacyLocalEdit && <div className="fm-config-schedule-select"><FeeSelect label="Payment schedule for" value={scheduleTarget} options={[{ id: "common", name: "Shared schedule" }, ...configurations.map((row, index) => ({ id: row.id, name: `${row.quota || `Configuration ${index + 1}`} · ${row.studentCategory || "Category not set"}` }))]} onChange={setScheduleTarget} /><small>The shared due date applies to every configuration. For installments, amounts shown use the first configuration total; customize the schedule for configurations with different totals.</small></div>}
            <FeePaymentScheduleEditor editableNames={legacyLocalEdit} value={legacyLocalEdit || scheduleTarget === "common" ? s : (scheduleConfig?.schedule || s)} onChange={change => legacyLocalEdit || scheduleTarget === "common" ? patch(change) : scheduleConfig && configPatch(scheduleConfig.id, { schedule: { ...(scheduleConfig.schedule || structuredClone(s)), ...change } })} total={legacyLocalEdit || scheduleTarget === "common" ? total : (scheduleConfig ? totalFor(scheduleConfig) : total)} />
            {!legacyLocalEdit && scheduleTarget !== "common" && scheduleConfig && <button type="button" className="erp-btn erp-btn--secondary" onClick={() => configPatch(scheduleConfig.id, { schedule: null })}>Use shared schedule</button>}
          </section>

          {/* Advanced Options (Collapsible) */}
          {legacyLocalEdit && <section className="fm-form-section fm-advanced-section" hidden={formTab !== "schedule"}>
            <button
              type="button"
              className="fm-advanced-toggle"
              aria-expanded={advancedOpen}
              onClick={() => setAdvancedOpen((o) => !o)}
            >
              <span>{legacyLocalEdit && !value.workflowStructure ? "Advanced Options (Grace Period, Late Fees & Penalty Rules)" : "Plan Validity"}</span>
              {advancedOpen ? <FiChevronDown /> : <FiChevronRight />}
            </button>

            {(!legacyLocalEdit || value.workflowStructure) && <p className="fm-contract-note">Set the validity period for payment due dates.</p>}
            {advancedOpen && (
              <div className="fm-form-grid fm-advanced-content">
                {legacyLocalEdit && !value.workflowStructure && <>
                <FeeInput
                  label="Grace Period (days)"
                  type="number"
                  min="0"
                  max="365"
                  value={s.grace ?? 0}
                  onChange={(grace) => patch({ grace })}
                />

                <FeeSelect
                  label="Penalty Type"
                  value={s.penaltyType || "None"}
                  options={[
                    { id: "None", name: "No Penalty" },
                    { id: "Fixed Amount", name: "Fixed Amount" },
                    { id: "Percentage", name: "Percentage" },
                  ]}
                  onChange={(penaltyType) => patch({ penaltyType })}
                />

                {s.penaltyType !== "None" && (
                  <>
                    <FeeInput
                      label="Penalty Value *"
                      type="number"
                      min="0"
                      step="0.01"
                      value={s.penaltyValue ?? 0}
                      onChange={(penaltyValue) => patch({ penaltyValue })}
                    />
                    <FeeInput
                      label="Maximum Penalty (optional)"
                      type="number"
                      min="0"
                      step="0.01"
                      value={s.maximumPenalty ?? ""}
                      onChange={(maximumPenalty) => patch({ maximumPenalty })}
                    />
                  </>
                )}

                </>}
                {validityFields}
              </div>
            )}
          </section>}
          <section className="fm-form-section fm-plan-final-review" hidden={formTab !== 'review'} role="tabpanel" id={formTabId + "-panel-review"} aria-labelledby={formTabId + "-tab-review"} tabIndex={0} aria-label="Fee plan review">
            <div className="fm-review-heading"><h3>Review Fee Plan</h3><button type="button" className="erp-btn erp-btn--secondary" onClick={() => setFormTab('applicability')}>Edit Scope</button><button type="button" className="erp-btn erp-btn--secondary" onClick={() => setFormTab('breakdown')}>Edit Breakdown</button></div>
            <dl className="fm-review-scope">{[['Academic Year', selectedYear?.name], ['Program', course?.name], ['Branch', selectedBranch?.name], ['Batch', s.batch], ['Billing Cycle', semesterRequired ? 'Semester' : 'Annual'], ...(semesterRequired ? [['Semester', selectedSemester?.name]] : []), ['Status', submissionComplete ? saveResults.map(row => row.status).filter(Boolean).join(', ') : 'Draft until saved and submitted']].map(([label, text]) => <div key={label}><dt>{label}</dt><dd>{text || '—'}</dd></div>)}</dl>
            {configurations.map((config, index) => { const schedule = config.schedule || s; const installments = schedule.plan === 'Full Payment' ? [{ number: 1, dueDate: schedule.dueDate, amount: totalFor(config) }] : schedule.installments.map((row, i) => ({ ...row, number: i + 1 })); return <div className="fm-review-combination" key={config.id}><h4>{config.quota || 'All quotas'} / {config.studentCategory || 'All categories'} — {feeMoney(totalFor(config))}</h4><p>{headsFor(config).map(head => head.name + ': ' + feeMoney(configAmount(config, head))).join(' · ')}</p><ol>{installments.map((row, i) => <li key={i}>Installment {row.number || i + 1} · {row.dueDate || 'Choose due date'} · {feeMoney(row.amount)}</li>)}</ol></div> })}
            <p className="fm-contract-note">Published plans are available for matching student admissions.</p>
          </section>
        </div>

        {/* Sticky Form Footer */}
        <footer className="fm-sticky-footer">
          <button
            type="button"
            className="erp-btn erp-btn--secondary"
            disabled={saving}
            onClick={requestClose}
          >
            Cancel
          </button>
          <div className="fm-footer-right">
            {formTab !== 'applicability' && <button type="button" className="erp-btn erp-btn--secondary" onClick={() => setFormTab(formTabs[Math.max(0, formTabs.findIndex(([key]) => key === formTab) - 1)][0])}>Previous</button>}
            {formTab !== 'review' && <button type="button" className="erp-btn erp-btn--primary" onClick={() => changeFormTab(formTabs[Math.min(formTabs.length - 1, formTabs.findIndex(([key]) => key === formTab) + 1)][0])}>Continue <FiChevronRight /></button>}
            <button
              type="button"
              className="erp-btn erp-btn--secondary"
              disabled={saving || submissionComplete}
              onClick={() => handleSubmit("Draft")}
            >
              {saving ? "Saving configurations…" : "Save Draft"}
            </button>
            {submissionComplete && <button type="button" className="erp-btn erp-btn--primary" onClick={finishSubmission} disabled={saving}>{saving ? "Refreshing list…" : "Return to Fee Structure List"}</button>}
            {formTab === 'review' && !submissionComplete && !value.workflowStructure && <button
              type="button"
              className="erp-btn erp-btn--primary"
              disabled={saving}
              onClick={() => handleSubmit("Pending Approval")}
            >
              {saving ? "Saving configurations…" : "Submit for Approval"}
            </button>}
          </div>
        </footer>
        </div>
        </div>
        {addingFeeType && <FeeTypeCreateDialog rows={feeCategories} onClose={() => setAddingFeeType(false)} onSaved={async () => { const categories = await apiEndpointsModule.feeConfigurationApi.categories(); setFeeCategories(categories.filter(academicFeeComponent)); setAddingFeeType(false); }} />}
      </SharedFeeDialog>
      {confirmDiscard && <SharedFeeDialog
        title="Leave fee plan setup?"
        subtitle={savedSomeConfigurations ? "Some fee plans have already been saved." : "Your fee plan changes have not been saved."}
        icon={external3.FiAlertTriangle}
        onClose={() => setConfirmDiscard(false)}
        showExport={false}
        maxWidth="480px"
        className="fm-discard-confirm-dialog"
        footerContent={<>
          <button type="button" className="erp-btn erp-btn--secondary" onClick={() => setConfirmDiscard(false)}>Continue editing</button>
          <button type="button" className="erp-btn erp-btn--primary fm-discard-confirm-action" onClick={discardAndClose}>{savedSomeConfigurations ? "Leave setup" : "Discard changes"}</button>
        </>}
      >
        <div className="fm-discard-confirm-content">
          <p>{savedSomeConfigurations
            ? "Saved fee plans will remain in the system. Unsaved configurations and edits in this form will be lost if you leave."
            : "Leaving now will discard the changes in this fee plan. You can return to the form and keep editing instead."}</p>
          <div className="fm-discard-confirm-step"><span>Current step</span><strong>{currentStepLabel}</strong></div>
        </div>
      </SharedFeeDialog>}
    </>);
  }

  return {
    get FeeField() {
      return FeeField;
    },
    get FeeInput() {
      return FeeInput;
    },
    get FeeSelect() {
      return FeeSelect;
    },
    get FeeBadge() {
      return FeeBadge;
    },
    get financialLedgerRows() {
      return financialLedgerRows;
    },
    get FeeStats() {
      return FeeStats;
    },
    get FeeTable() {
      return FeeTable;
    },
    get FeeDialog() {
      return FeeDialog;
    },
    get FeeReview() {
      return FeeReview;
    },
    get FeeRowActions() {
      return FeeRowActions;
    },
    get default() {
      return CreateAcademicFeePlan;
    },
  };
})();
// ============================================================================
// MODULE 2: FEE STRUCTURE MODULE (NOW FEE PLANS: ACADEMIC, HOSTEL, TRANSPORT)
// ============================================================================
export const FeeStructureModule = (() => {
  const { useEffect, useMemo, useRef, useState } = external0;
  const { Link, useLocation, useNavigate, useParams } = external1;
  const {
    FiCheck,
    FiEdit2,
    FiEye,
    FiFilter,
    FiPlus,
    FiSearch,
    FiSettings,
    FiTrash2,
    FiX,
    FiArrowLeft,
    FiBookOpen,
    FiHome,
    FiTruck,
  } = external3;
  const { default: PageHeader } = PageHeaderModule;
  const { default: FilterPanel } = FilterPanelModule;
  const { FeeInput, FeeSelect, FeeBadge, FeeDialog, FeeTable, FeeReview, FeeRowActions } =
    FeeStructureWizardModule;
  const { default: ExportMenu } = ExportMenuModule;
  const {
    feeStructureColumns,
  } = exportColumnsModule;
  const { default: DashboardLayout } = DashboardLayoutModule;
  const { academicYearApi, branchApi, courseApi, departmentApi } =
    apiEndpointsModule;
  const { getSemesters } = collegeApiModule;
  const {
    blankAcademic,
    componentTotals,
    money,
    readHostelStructures,
    readTransportStructures,
    saveAcademic,
    uid,
    workflowAcademicRow,
  } = feeStructureServiceModule;
  const { useAcademic } = AcademicContextModule;
  const { showError, showSuccess } = toastModule;

  const STATUSES = ["All", "Active", "Draft", "Inactive"];

  const norm = (rows, ids, names) => {
    const read = (row, keys) => {
      for (const key of keys) {
        const match = Object.entries(row || {}).find(([field, value]) =>
          field.replaceAll("_", "").toLowerCase() === key.replaceAll("_", "").toLowerCase() && value != null
        );
        if (match) return match[1];
      }
      return undefined;
    };
    const map = new Map();
    for (const x of rows || []) {
      const id = read(x, ids);
      const nameStr = read(x, names);
      const cleanName = String(nameStr || "").trim();
      if (!id || !cleanName) continue;
      const key = String(id);
      if (!map.has(key)) map.set(key, { ...x, id, name: cleanName });
    }
    return Array.from(map.values());
  };

  const normSemesters = (response) => {
    let current = response;
    let list = null;
    for (let depth = 0; depth < 5; depth += 1) {
      if (Array.isArray(current)) {
        list = current;
        break;
      }
      if (!current || typeof current !== "object") break;
      const rows = [current.items, current.content, current.records, current.results, current.semesters, current.rows].find(Array.isArray);
      if (rows) {
        list = rows;
        break;
      }
      current = current.data;
    }
    if (!list) throw new Error("Unable to read the semester list. Please refresh and try again.");
    return list
      .filter((x) => x && typeof x === "object")
      .map((x) => ({
        ...x,
        id: collegeScopeModule.collegeField(x, "semester") || x.id,
        name: x.semesterName || x.name || `Semester ${x.semesterNumber || ""}`,
        courseId: collegeScopeModule.collegeField(x, "course") || x.courseId || "",
        branchId: collegeScopeModule.collegeField(x, "branch") || x.branchId || "",
        academicYearId: collegeScopeModule.collegeField(x, "academicYear") || x.academicYearId || "",
      }))
      .filter((x) => x.id && x.name);
  };

  // Facility (Hostel / Transport) Editor
  function FacilityEditor({ type, value, masters, close, save, existingHostels = [] }) {
    const hostel = type === "hostel";
    const category = hostel ? "Hostel" : "Transport";
    const tabId = external0.useId();
    const [formTab, setFormTab] = useState("details");
    const tabs = [["details", hostel ? "Hostel Details" : "Transport Details"], ["breakdown", hostel ? "Room Pricing" : "Transport Fee Breakdown"], ["schedule", "Payment Schedule"]];
    const [form, setForm] = useState(() => normalizeFacilityPlan(value, type));
    const [roomIndex, setRoomIndex] = useState(0);
    const activeRoom = form.roomPricing?.[roomIndex];
    const defaultRoomCategories = ['Single Sharing', 'Double Sharing', 'Triple Sharing', 'Four Sharing'];
    const savedRoomCategories = existingHostels.filter(item => feeHeadName(item.hostelName).toLowerCase() === feeHeadName(form.hostelName).toLowerCase()).flatMap(item => item.roomPricing || [item]);
    const roomCategories = [...new Set([...defaultRoomCategories, ...savedRoomCategories.map(room => room.roomType).filter(Boolean)])];
    const [manualRoomIndexes, setManualRoomIndexes] = useState([]);
    const total = hostel ? activeRoom ? hostelRoomTotal(activeRoom) : 0 : feeStructureServiceModule.rupees(form.components.reduce((sum, row) => sum + feeStructureServiceModule.cents(row.amount), 0));
    const [error, setError] = useState("");
    const [saving, setSaving] = useState(false);
    const [previewStarted, setPreviewStarted] = useState(Boolean(value.id));

    const patch = (change) => {
      setPreviewStarted(true);
      setForm((curr) => { const next = { ...curr, ...change }; if (change.components) next.fee = feeStructureServiceModule.rupees(change.components.reduce((sum, row) => sum + feeStructureServiceModule.cents(row.amount), 0)); return next; });
      setError("");
    };

    const updateRoomAt = (targetIndex, change) => patch({ roomPricing: form.roomPricing.map((room, index) => index === targetIndex ? { ...room, ...change } : room) });
    const updateRoom = change => updateRoomAt(roomIndex, change);
    const addRoom = () => {
      const nextIndex = form.roomPricing.length;
      setRoomIndex(nextIndex);
      patch({ roomPricing: [...form.roomPricing, { roomType: "", occupancy: "", acType: "", plan: "", dueDate: "", installments: [], components: ["Hostel Accommodation Fee"].map(name => ({ masterId: "", name, amount: "", category: "Hostel", frequency: form.frequency || "Annual", mandatory: true, refundable: false, recurring: true })) }] });
    };
    const removeRoom = targetIndex => {
      const nextRooms = form.roomPricing.filter((_, index) => index !== targetIndex);
      patch({ roomPricing: nextRooms });
      setManualRoomIndexes(indexes => indexes.filter(index => index !== targetIndex).map(index => index > targetIndex ? index - 1 : index));
      setRoomIndex(Math.max(0, Math.min(roomIndex > targetIndex ? roomIndex - 1 : roomIndex, nextRooms.length - 1)));
    };
    const nextStep = () => {
      const issue = validateFacilityPlan(form, type, masters.years, 'Active', formTab);
      if (issue) { setError(issue.message); setFormTab(issue.tab); return; }
      setError('');
      setFormTab(formTab === 'details' ? 'breakdown' : 'schedule');
    };
    const stepComplete = key => key === "details"
      ? !validateFacilityPlan(form, type, masters.years, "Draft", "details")
      : key === "breakdown"
      ? !validateFacilityPlan(form, type, masters.years, "Draft", "breakdown")
      : !validateFacilityPlan(form, type, masters.years, "Active", "schedule");
    const submit = async (status = "Active") => {
      if (saving) return;
      const err = validateFacilityPlan(form, type, masters.years, status);
      if (err) {
        setError(err.message);
        setFormTab(err.tab);
        return;
      }
      setSaving(true);
      try { await save(type, facilityPlanPayload(form, type, masters.years, status)); } catch (reason) { setError(reason.message || "Unable to save this fee plan."); } finally { setSaving(false); }
    };

    return (
      <SharedFeeDialog
        title={`${form.id ? "Edit" : "Create"} ${category} Fee Plan`}
        subtitle={hostel ? "Configure room occupancy and residential accommodation rates." : "Configure campus bus routes, pickup stops and transit fares."}
        onClose={close}
        showExport={false}
        hideFooter
        maxWidth="860px"
        className="fm-plan-editor-dialog fm-academic-plan-editor"
      >
        <div className="fm-create-layout" data-without-live-preview="true">
        <div className="fm-create-form-panel">

        <div className="fm-tabs-bar fm-plan-form-tabs" role="tablist" aria-label={category + " fee plan configuration"}>{tabs.map(([key, label], index) => <button key={key} type="button" role="tab" id={tabId + "-tab-" + key} aria-controls={tabId + "-panel-" + key} aria-selected={formTab === key} tabIndex={formTab === key ? 0 : -1} className={"fm-tab-btn " + (formTab === key ? "active" : "") + (stepComplete(key) && formTab !== key ? " complete" : "")} onClick={() => { setError(""); setFormTab(key); }} onKeyDown={event => {
          let next;
          if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
          else if (event.key === "ArrowLeft") next = (index + tabs.length - 1) % tabs.length;
          else if (event.key === "Home") next = 0;
          else if (event.key === "End") next = tabs.length - 1;
          else return;
          event.preventDefault(); setError(""); setFormTab(tabs[next][0]); event.currentTarget.parentElement.querySelectorAll('[role="tab"]')[next].focus();
        }}><span className="fm-form-tab-number" aria-hidden="true">{stepComplete(key) && formTab !== key ? <external3.FiCheck /> : index + 1}</span>{label}</button>)}</div>
        <div className="fm-create-form-body">
          {/* Section 1 */}
          <section className="fm-form-section" hidden={formTab !== "details"} role="tabpanel" id={tabId + "-panel-details"} aria-labelledby={tabId + "-tab-details"} tabIndex={0}>
            <FeeSectionHeading number="01" title={category + " Details"} description="Configure the applicable service and academic year." />

            <div className="fm-form-grid">
              <FeeSelect
                label="Academic Year *"
                value={form.academicYearId || ""}
                options={[{ id: "", name: "Select Academic Year" }, ...masters.years]}
                onChange={(academicYearId) => patch({ academicYearId })}
              />

              {hostel ? (
                <>
                  <FeeInput label="Hostel Name *" placeholder="Enter hostel name" value={form.hostelName || ""} onChange={hostelName => patch({ hostelName })} />
                  <FeeSelect
                    label="Hostel Type *"
                    required
                    value={form.hostelType || ""}
                    options={[
                      { id: "", name: "Select Hostel Type" },
                      { id: "Boys Hostel", name: "Boys Hostel" },
                      { id: "Girls Hostel", name: "Girls Hostel" },
                      { id: "Co-ed Residence", name: "Co-ed Residence" },
                    ]}
                    onChange={(hostelType) => patch({ hostelType })}
                  />
                </>
              ) : (
                <>
                  <FeeInput
                    label="Route Name *"
                    placeholder="e.g. Route 101 - City Central"
                    value={form.route || ""}
                    onChange={(route) => patch({ route })}
                  />
                  <FeeInput
                    label="Route Code"
                    placeholder="e.g. RTE-101"
                    value={form.routeCode || ""}
                    onChange={(routeCode) => patch({ routeCode })}
                  />
                  <FeeInput
                    label="Boarding Stop *"
                    placeholder="e.g. Central Bus Station"
                    value={form.pickupPoint || ""}
                    onChange={(pickupPoint) => patch({ pickupPoint })}
                  />
                  <FeeInput
                    label="Distance (km)"
                    type="number"
                    step="0.1"
                    placeholder="e.g. 15.5"
                    value={form.distance || ""}
                    onChange={(distance) => patch({ distance })}
                  />
                </>
              )}
              <FeeSelect label="Fee Cycle *" required value={form.frequency || ""} options={[{ id: "", name: "Select Fee Cycle" },{ id: "Annual", name: "Annual / Per Academic Year" }, { id: "Per Semester", name: "Per Semester" }, { id: "Monthly", name: "Monthly" }]} onChange={frequency => patch({ frequency })} />
            </div>
          </section>

          <section className="fm-form-section" hidden={formTab !== "breakdown"} role="tabpanel" id={tabId + "-panel-breakdown"} aria-labelledby={tabId + "-tab-breakdown"} tabIndex={0}>
            <FeeSectionHeading number="02" title={hostel ? 'Hostel Fee Breakdown' : 'Transport Charges'} description={hostel ? 'Select hostel charges and enter their amounts for each room category.' : 'Add transport charges and amounts for this route.'} />
            {hostel ? <div className="fm-hostel-pricing">
              <div className="fm-workspace-heading"><p>Configure each room category separately. Prices are alternatives, not added together.</p><button type="button" className="erp-btn erp-btn--secondary" onClick={addRoom}><FiPlus /> Add Room Category</button></div>
              {!form.roomPricing.length ? <div className="fm-room-empty"><span className="fm-room-empty-icon"><external3.FiHome /></span><strong>No room categories yet</strong><p>Add a room category to set occupancy, AC type and its fee breakdown.</p></div> : <div className="fm-room-cards">{form.roomPricing.map((room, index) => {
                const manual = manualRoomIndexes.includes(index) || Boolean(room.roomType && !roomCategories.includes(room.roomType));
                const occupancyOptions = Array.from({ length: Math.max(12, Number(room.occupancy) || 0) }, (_, i) => ({ id: String(i + 1), name: i === 0 ? "1 person" : `${i + 1} people` }));
                return <article className="fm-room-card" key={room.id || index}>
                  <header className="fm-room-card-header"><div><span className="fm-room-card-index">Room {String(index + 1).padStart(2, "0")}</span><h3>{room.roomType || `Room Category ${index + 1}`}</h3><p>{[room.occupancy ? `${room.occupancy} sharing` : "Occupancy not set", room.acType || "AC type not set"].join(" · ")}</p></div><div className="fm-room-card-total"><span>Category total</span><strong>{money(hostelRoomTotal(room))}</strong></div><button type="button" className="fm-remove-btn fm-room-remove" aria-label={`Remove room category ${index + 1}`} title="Remove room category" onClick={() => removeRoom(index)}><external3.FiTrash2 /></button></header>
                  <div className="fm-room-fields">
                    <div className="fm-room-category-field"><FeeSelect label="Room Category *" required value={manual ? "__other__" : room.roomType || ""} options={[{ id: "", name: "Select Room Category" }, ...roomCategories.map(name => ({ id: name, name })), { id: "__other__", name: "Other room type" }]} onChange={value => { setManualRoomIndexes(items => value === "__other__" ? [...new Set([...items, index])] : items.filter(item => item !== index)); const match = savedRoomCategories.find(item => item.roomType === value); updateRoomAt(index, { roomType: value === "__other__" ? "" : value, occupancy: match ? String(match.occupancy || "") : defaultRoomCategories.includes(value) ? String(defaultRoomCategories.indexOf(value) + 1) : room.occupancy || "", ...(match?.acType ? { acType: match.acType } : {}) }); }} />{manual && <FeeInput label="Other Room Category *" required placeholder="Enter room category" value={room.roomType || ""} onChange={roomType => updateRoomAt(index, { roomType })} />}</div>
                    <FeeSelect label="Occupancy *" value={String(room.occupancy || "")} options={[{ id: "", name: "Select occupancy" }, ...occupancyOptions]} onChange={occupancy => updateRoomAt(index, { occupancy })} />
                    <FeeSelect label="AC Category *" value={room.acType || ""} options={[{ id: "", name: "Select AC category" }, { id: "AC Room", name: "AC Room" }, { id: "Non-AC", name: "Non-AC" }]} onChange={acType => updateRoomAt(index, { acType })} />
                  </div>
                  <FeeBreakdownEditor category="Hostel" frequency={form.frequency} rows={room.components || []} onChange={components => updateRoomAt(index, { components })} total={hostelRoomTotal(room)} />
                </article>;
              })}</div>}
            </div> : <FeeBreakdownEditor category={category} frequency={form.frequency || (hostel ? "Annual" : "Per Semester")} rows={form.components} onChange={components => patch({ components })} total={total} />}
            {hostel && <div className="fm-hostel-inclusions"><FeeInput label="Fee Inclusions Description" value={form.componentsText || ""} onChange={componentsText => patch({ componentsText })} /></div>}
          </section>
          <section className="fm-form-section" hidden={formTab !== "schedule"} role="tabpanel" id={tabId + "-panel-schedule"} aria-labelledby={tabId + "-tab-schedule"} tabIndex={0}>
            <FeeSectionHeading number="03" title="Payment Schedule" description="Configure full payment or installments and service validity." />
            {hostel ? activeRoom ? <><FeeSelect label="Room Category" value={String(roomIndex)} options={form.roomPricing.map((room,index) => ({id:String(index),name:room.roomType || "Room Category " + (index + 1)}))} onChange={index => setRoomIndex(Number(index))} /><FeePaymentScheduleEditor value={activeRoom} onChange={updateRoom} total={total} /></> : <p className="fm-empty-text">Add a room category in Fee Breakdown first.</p> : <FeePaymentScheduleEditor value={form} onChange={patch} total={total} />}
          </section>
        </div>

        {error && <p className="fm-error-banner" role="alert">{error}</p>}
        {/* Sticky Footer */}
        <footer className="fm-sticky-footer">
          <button type="button" className="erp-btn erp-btn--secondary" onClick={close}>
            Cancel
          </button>
          <div className="fm-footer-right">
            {formTab !== 'details' && <button type="button" className="erp-btn erp-btn--secondary" onClick={() => { setError(''); setFormTab(formTab === 'schedule' ? 'breakdown' : 'details'); }}>Previous</button>}
            {formTab !== 'schedule' ? <button type="button" className="erp-btn erp-btn--primary" onClick={nextStep}>Next</button> : <>
            <button
              type="button"
              className="erp-btn erp-btn--secondary"
              disabled={saving}
              onClick={() => submit("Draft")}
            >
              Save Draft
            </button>
            <button
              type="button"
              className="erp-btn erp-btn--primary"
              onClick={() => submit("Active")}
            >
              Activate Fee Plan
            </button>
            </>}
          </div>
        </footer>
        </div>
        </div>
      </SharedFeeDialog>
    );
  }

  // Facility Preview / Details Modal
  function FacilityDetails({ type, value, close, edit }) {
    const hostel = type === "hostel";
    return (
      <FeeDialog
        title={`${hostel ? "Hostel" : "Transport"} Fee Plan Details`}
        close={close}
        footer={
          <>
            <button type="button" className="erp-btn erp-btn--secondary" onClick={close}>
              Close
            </button>
            <button type="button" className="erp-btn erp-btn--primary" onClick={edit}>
              <FiEdit2 /> Edit Plan
            </button>
          </>
        }
      >
        <div className="fm-dialog-details">
          <dl className="fm-review-grid">
            <div>
              <dt>Academic Year</dt>
              <dd>{value.academicYearName || "—"}</dd>
            </div>
            <div>
              <dt>{hostel ? "Hostel" : "Route"}</dt>
              <dd>{hostel ? value.hostelName : value.route}</dd>
            </div>
            <div>
              <dt>{hostel ? "Room / Type" : "Boarding Stop"}</dt>
              <dd>{hostel ? `${value.roomType} (${value.acType || "Non-AC"})` : value.pickupPoint}</dd>
            </div>
            <div>
              <dt>{hostel ? "Mess Plan" : "Distance"}</dt>
              <dd>{hostel ? value.messPlan || "Standard" : `${value.distance || 0} km`}</dd>
            </div>
            <div>
              <dt>Fee Rate</dt>
              <dd><strong>{money(value.fee)}</strong></dd>
            </div>
            <div>
              <dt>Frequency</dt>
              <dd>{value.frequency || (hostel ? "Annual" : "Per Semester")}</dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd><FeeBadge value={value.status} /></dd>
            </div>
            <div>
              <dt>Effective Period</dt>
              <dd>{value.effectiveFrom || "Immediate"} to {value.effectiveTo || "Open"}</dd>
            </div>
          </dl>
          {value.components?.length > 0 && <div><h3>Fee Breakdown</h3><FeeTable rows={value.components} columns={[{ label: "Fee Head", key: "name" }, { label: "Amount", align: "right", render: row => money(row.amount) }]} /></div>}
          {value.plan && <div><h3>Payment Schedule</h3>{value.plan === "Full Payment" ? <p>Full payment: {money(value.fee)} ? Due {value.dueDate || "Not set"}</p> : <FeeTable rows={value.installments || []} columns={[{ label: "Payment", key: "name" }, { label: "Due Date", key: "dueDate" }, { label: "Amount", align: "right", render: row => money(row.amount) }]} />}</div>}
        </div>
      </FeeDialog>
    );
  }

  // Details dialog for Academic Plans
  function PlanDetailsDialog({ row, close, edit }) {
    return (
      <FeeDialog
        title={row.name}
        close={close}
        footer={
          <>
            <button type="button" className="erp-btn erp-btn--secondary" onClick={close}>
              Close
            </button>
            <button type="button" className="erp-btn erp-btn--primary" onClick={edit}>
              <FiEdit2 /> Edit Fee Plan
            </button>
          </>
        }
      >
        <div className="fm-dialog-details">
          <dl className="fm-review-grid">
            <div>
              <dt>Academic Year</dt>
              <dd>{row.academicYearName || "—"}</dd>
            </div>
            <div>
              <dt>Program / Course</dt>
              <dd>{row.courseName || "—"}</dd>
            </div>
            <div>
              <dt>Branch</dt>
              <dd>{row.branchName || "—"}</dd>
            </div>
            <div>
              <dt>Batch</dt>
              <dd>{row.batch || "—"}</dd>
            </div>
            <div>
              <dt>Category</dt>
              <dd>{row.category || "All Students"}</dd>
            </div>
            <div>
              <dt>Payment Mode</dt>
              <dd>{row.plan || "Full Payment"}</dd>
            </div>
            <div>
              <dt>Total Fee</dt>
              <dd><strong>{money(row.components ? feeStructureServiceModule.feeTotal(row) : componentTotals(row.feeComponents || []).total)}</strong></dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd><FeeBadge value={row.status} /></dd>
            </div>
          </dl>

          {row.components?.length > 0 && (
            <div style={{ marginTop: "16px" }}>
              <h4>Fee Breakdown</h4>
              <FeeTable
                rows={row.components}
                columns={[
                  { label: "Charge", key: "name" },
                  { label: "Amount", align: "right", render: (c) => money(c.amount) },
                ]}
              />
            </div>
          )}
        </div>
      </FeeDialog>
    );
  }

  // ==========================================================================
  // MAIN FEE PLANS PAGE (Destination 2)
  // ==========================================================================
  /* export default */ function FeePlans({
    embedded = false,
    workflow,
    facilityType,
    viewPlan = false,
    feeManagementTabs = [],
  }) {
    const navigate = useNavigate();
    const {canAction}=useScreenAccess();
    const canCreatePlan=canAction('/fees','create'),canEditPlan=canAction('/fees','edit');
    const location = useLocation();
    const { facilityId, structureId } = useParams();
    const { academicYears, selectedCollegeId, selectedAcademicYearId, selectedAcademicYear } =
      useAcademic();

    const categoryFromUrl = () => {
      const category = new URLSearchParams(location.search).get('category');
      return ['hostel', 'transport'].includes(category) ? category : 'academic';
    };
    const [tab, setTab] = useState(categoryFromUrl);
    useEffect(() => { if (!facilityType) setTab(categoryFromUrl()); }, [location.search, facilityType]);
    const backToPlans = (category = facilityType || tab) => navigate('/fees/structures' + (category === 'academic' ? '' : '?category=' + category));
    const changeTab = category => {
      setTab(category);
      navigate('/fees/structures' + (category === 'academic' ? '' : '?category=' + category), { replace: true });
    };

    const [hostels, setHostels] = useState([]);
    const [transports, setTransports] = useState([]);
    const [facilityLoad, setFacilityLoad] = useState({});
    const [facilityAttempt, setFacilityAttempt] = useState(0);
    useEffect(() => {
      let active = true;
      setHostels([]); setTransports([]);
      setFacilityLoad({});
      if (Number(selectedCollegeId)) ['hostel', 'transport'].forEach(type => {
        apiEndpointsModule.facilityFeePlanApi.list(type, selectedCollegeId).then(rows => {
          if (active) {
            (type === 'hostel' ? setHostels : setTransports)(rows.filter(row => String(row.collegeId) === String(selectedCollegeId)));
            setFacilityLoad(current => ({ ...current, [type]: { collegeId: String(selectedCollegeId), loaded: true } }));
          }
        }).catch(reason => { if (active) setFacilityLoad(current => ({ ...current, [type]: { collegeId: String(selectedCollegeId), error: reason.message || 'Unable to load facility fees.' } })); });
      });
      setQuery('');
      return () => { active = false; };
    }, [selectedCollegeId, facilityAttempt]);
    const [allMasters, setMasters] = useState({
      years: [],
      departments: [],
      courses: [],
      branches: [],
      semesters: [],
    });
    const [loading, setLoading] = useState(true);
    const [lookupError, setLookupError] = useState("");
    const [lookupAttempt,setLookupAttempt]=useState(0);
    const [query, setQuery] = useState("");
    const [filters, setFilters] = useState({
      academicYearId: "",
      courseId: "",
      branchId: "",
      batch: "", quota: "",
      status: "All",
    });
    const [hostelFilters, setHostelFilters] = useState({
      academicYearId: "",
      hostelName: "",
      roomType: "",
      status: "All",
    });
    const [transportFilters, setTransportFilters] = useState({
      academicYearId: "",
      route: "",
      pickupPoint: "",
      status: "All",
    });

    // Scope the API results against this form's freshly loaded hierarchy. The
    // AcademicContext hierarchy may still be stale while this page's lookups
    // are loading, which previously filtered valid branches out of the select.
    const feeLookupScope = useMemo(
      () => collegeScopeModule.createCollegeScope(selectedCollegeId, {
        departments: allMasters.departments,
        courses: allMasters.courses,
        branches: allMasters.branches,
        semesters: allMasters.semesters,
      }),
      [selectedCollegeId, allMasters.departments, allMasters.courses, allMasters.branches, allMasters.semesters]
    );
    const masters = {
      ...allMasters,
      allBranches: allMasters.branches,
      years: activeFeeYearOptions(academicYears || []),
      ...Object.fromEntries(
        ["departments", "courses", "branches", "semesters"].map((type) => [
          type,
          feeLookupScope(allMasters[type]),
        ])
      ),
    };
    const branchMasters = [...masters.branches, ...(masters.allBranches || [])];
    const planCourseName = row => row.courseName || masters.courses
      .find(item => String(item.id ?? item.courseId) === String(row.courseId))?.name || '';
    const planBranchName = row => row.branchName || branchMasters
      .find(item => String(item.id ?? item.branchId) === String(row.branchId))?.name || '';
    const planDisplayName = row => {
      const excluded = new Set([planCourseName(row), planBranchName(row), row.batch]
        .filter(Boolean).map(value => String(value).trim().toLocaleLowerCase()));
      const remaining = String(row.name || row.code || '').split(/\s*·\s*/)
        .map(value => value.trim()).filter(value => value && !excluded.has(value.toLocaleLowerCase()));
      return remaining.join(' · ') || [row.semesterName, row.academicYearName, row.quota, row.studentCategory]
        .filter(Boolean).join(' · ') || 'Fee plan';
    };

    useEffect(() => {
      let active = true;
      setLoading(true);
      setLookupError("");
      const lookups = [departmentApi.getAll(), courseApi.getAll(), branchApi.getAll(), getSemesters()];
      Promise.allSettled(lookups)
        .then(results => {
          if (!active) return;
          const keys = ["departments", "courses", "branches", "semesters"];
          const errors = [];
          const loaded = {};
          results.forEach((result, index) => {
            const key = keys[index];
            try {
              if (result.status === "rejected") throw result.reason;
              loaded[key] = key === "semesters" ? normSemesters(result.value) : norm(result.value, [key === "departments" ? "departmentId" : key === "courses" ? "courseId" : "branchId", "id"], [key === "departments" ? "departmentName" : key === "courses" ? "courseName" : "branchName", "name"]);
            } catch (reason) {
              loaded[key] = [];
              errors.push(reason?.message || "Unable to load " + key + ".");
            }
          });
          setMasters(previous => ({ ...previous, ...loaded }));
          setLookupError(errors.join(" "));
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    }, [selectedCollegeId,lookupAttempt]);

    const academicRows = useMemo(() => (workflow?.rows || []).map(plan => ({
      ...workflowAcademicRow(plan),status:plan.status,effectiveFrom:plan.effectiveFrom,effectiveTo:plan.effectiveTo,
      assignedCount:plan.assignedCount ?? 'Unavailable',
    })),[workflow?.rows]);

    const uniqueBatches = useMemo(() => {
      return [...new Set(academicRows.map((r) => r.batch).filter(Boolean))];
    }, [academicRows]);

    const uniqueHostelNames = useMemo(() => {
      return [...new Set(hostels.map((h) => h.hostelName).filter(Boolean))];
    }, [hostels]);

    const uniqueRoomTypes = useMemo(() => {
      return [...new Set(hostels.map((h) => h.roomType).filter(Boolean))];
    }, [hostels]);

    const uniqueRoutes = useMemo(() => {
      return [...new Set(transports.map((t) => t.route).filter(Boolean))];
    }, [transports]);

    const uniqueStops = useMemo(() => {
      return [...new Set(transports.map((t) => t.pickupPoint).filter(Boolean))];
    }, [transports]);

    const filteredAcademicRows = useMemo(() => {
      return academicRows.filter((row) => {
        const text = `${row.name} ${row.code} ${row.courseName} ${row.branchName} ${row.batch}`.toLowerCase();
        const matchesQuery = !query || text.includes(query.toLowerCase());
        const matchesYear =
          !filters.academicYearId ||
          String(row.academicYearId) === String(filters.academicYearId);
        const matchesCourse =
          !filters.courseId || String(row.courseId) === String(filters.courseId);
        const matchesBranch =
          !filters.branchId || String(row.branchId) === String(filters.branchId);
        const matchesBatch = (!filters.batch || row.batch === filters.batch) && (!filters.quota || (row.quota || row.category) === filters.quota);
        const matchesStatus =
          filters.status === "All" || row.status === filters.status;
        return (
          matchesQuery &&
          matchesYear &&
          matchesCourse &&
          matchesBranch &&
          matchesBatch &&
          matchesStatus
        );
      });
    }, [academicRows, query, filters]);

    const filteredHostels = useMemo(() => {
      return hostels.filter((h) => {
        const text = `${h.hostelName} ${h.hostelType} ${h.roomType} ${h.messPlan}`.toLowerCase();
        const matchesQuery = !query || text.includes(query.toLowerCase());
        const matchesYear =
          !hostelFilters.academicYearId ||
          String(h.academicYearId) === String(hostelFilters.academicYearId);
        const matchesHostel =
          !hostelFilters.hostelName || h.hostelName === hostelFilters.hostelName;
        const matchesRoomType =
          !hostelFilters.roomType || h.roomType === hostelFilters.roomType;
        const matchesStatus =
          hostelFilters.status === "All" || h.status === hostelFilters.status;
        return (
          matchesQuery &&
          matchesYear &&
          matchesHostel &&
          matchesRoomType &&
          matchesStatus
        );
      });
    }, [hostels, query, hostelFilters]);

    const filteredTransports = useMemo(() => {
      return transports.filter((t) => {
        const text = `${t.route} ${t.routeCode} ${t.pickupPoint}`.toLowerCase();
        const matchesQuery = !query || text.includes(query.toLowerCase());
        const matchesYear =
          !transportFilters.academicYearId ||
          String(t.academicYearId) === String(transportFilters.academicYearId);
        const matchesRoute =
          !transportFilters.route || t.route === transportFilters.route;
        const matchesStop =
          !transportFilters.pickupPoint || t.pickupPoint === transportFilters.pickupPoint;
        const matchesStatus =
          transportFilters.status === "All" || t.status === transportFilters.status;
        return (
          matchesQuery &&
          matchesYear &&
          matchesRoute &&
          matchesStop &&
          matchesStatus
        );
      });
    }, [transports, query, transportFilters]);

    const isAcademicFiltered =
      Boolean(query) ||
      Boolean(filters.academicYearId) ||
      Boolean(filters.courseId) ||
      Boolean(filters.branchId) ||
      Boolean(filters.batch) || Boolean(filters.quota) ||
      filters.status !== "All";

    const clearAcademicFilters = () => {
      setQuery("");
      setFilters({
        academicYearId: "",
        courseId: "",
        branchId: "",
        batch: "", quota: "",
        status: "All",
      });
    };

    const isHostelFiltered =
      Boolean(query) ||
      Boolean(hostelFilters.academicYearId) ||
      Boolean(hostelFilters.hostelName) ||
      Boolean(hostelFilters.roomType) ||
      hostelFilters.status !== "All";

    const clearHostelFilters = () => {
      setQuery("");
      setHostelFilters({
        academicYearId: "",
        hostelName: "",
        roomType: "",
        status: "All",
      });
    };

    const isTransportFiltered =
      Boolean(query) ||
      Boolean(transportFilters.academicYearId) ||
      Boolean(transportFilters.route) ||
      Boolean(transportFilters.pickupPoint) ||
      transportFilters.status !== "All";

    const clearTransportFilters = () => {
      setQuery("");
      setTransportFilters({
        academicYearId: "",
        route: "",
        pickupPoint: "",
        status: "All",
      });
    };

    const switchTab = (nextTab) => {
      changeTab(nextTab);
      setQuery("");
    };

    const handleCreate = () => {
      if (!canCreatePlan) return;
      if (tab === "academic") {
        navigate("/fees/structures/create");
      } else if (tab === "hostel") {
        navigate("/fees/structures/hostel/create");
      } else {
        navigate("/fees/structures/transport/create");
      }
    };

    const saveFacility = async (type, payload) => {
      if (!(payload.id ? canEditPlan : canCreatePlan)) throw new Error('You do not have permission to save this fee plan.');
      if (!Number(selectedCollegeId)) throw new Error('Select a college before saving.');
      await apiEndpointsModule.facilityFeePlanApi.save(type, { ...payload, collegeId: Number(selectedCollegeId) });
      const rows = await apiEndpointsModule.facilityFeePlanApi.list(type, selectedCollegeId);
      (type === 'hostel' ? setHostels : setTransports)(rows.filter(row => String(row.collegeId) === String(selectedCollegeId)));
      backToPlans(type);
    };

    if (facilityType && facilityId) {
      const state = facilityLoad[facilityType];
      if (!state || state.collegeId !== String(selectedCollegeId) || (!state.loaded && !state.error)) return <p role="status">Loading saved fee plan...</p>;
      if (state.error) return <div role="alert" className="fm-error-banner">{state.error} <button type="button" onClick={() => setFacilityAttempt(value => value + 1)}>Retry fee plan</button></div>;
      const found = (facilityType === 'hostel' ? hostels : transports).some(row => String(row.id) === String(facilityId));
      if (!found) return <div role="alert">This fee plan is unavailable in the selected college. <button type="button" onClick={() => backToPlans()}>Back to Fee Plans</button></div>;
    }

    if (viewPlan) {
      const category = facilityType === "hostel" ? "Hostel" : facilityType === "transport" ? "Transport" : "Academic";
      const row = facilityType ? (facilityType === "hostel" ? hostels : transports).find(item => String(item.id) === String(facilityId)) : (workflow?.rows || []).find(item => String(item.id) === String(structureId));
      if (!row) return <div className="fm-page-container"><FeePageHeading title="Fee Plan Not Found" description="This fee plan is unavailable in the selected college." /><button type="button" className="erp-btn erp-btn--secondary" onClick={() => backToPlans()}>Back to Fee Plans</button></div>;
      const canEdit = canEditPlan && !facilityType && row.status === "Draft";
      return <FeePlanDetailsPage row={row} category={category} masters={masters} close={() => backToPlans()} canEdit={canEdit} edit={() => navigate(facilityType ? "/fees/structures/" + facilityType + "/" + row.id + "/edit" : "/fees/structures/" + row.id + "/edit", {state: {initialStructure: row}})} />;
    }

    // If on facility editor sub-route
    if (facilityType) {
      const existing = facilityId
        ? (facilityType === "hostel" ? hostels : transports).find(
            (r) => String(r.id) === String(facilityId)
          )
        : null;
      const initial =
        existing || {
          id: "",
          academicYearId: "",
          status: "Draft",
          fee: "",
        };

      return (
        <FacilityEditor
          key={`${selectedCollegeId}:${facilityType}:${facilityId || "new"}`}
          type={facilityType}
          value={initial}
          masters={masters}
          close={() => backToPlans()}
          save={saveFacility}
          existingHostels={hostels}
        />
      );
    }

    return (
      <div className="fm-page-container fm-structure-directory">
        <FeePageHeading title="Fee Structures" description="Configure fee applicability, components and payment schedules.">
          <Link to="/fees/management-quota" className="erp-btn erp-btn--secondary">Management Quota Seats</Link>
        </FeePageHeading>
        {tab==="academic" && workflow?.error && <p role="alert" className="fm-error-banner">{workflow.error} <button type="button" onClick={workflow.retry}>Retry fee structures</button></p>}
        {tab==="academic" && workflow?.loading && <p role="status">Loading academic fee plans…</p>}
        {lookupError && <div className="fm-error-banner" role="alert">{lookupError} <button type="button" onClick={()=>setLookupAttempt(value=>value+1)}>Retry academic options</button></div>}
        {loading && <div className="fm-request-state" role="status">Loading fee plan filters...</div>}
        {/* Fee Type Navigation (Segmented Tabs) */}
        <nav className="fm-fee-type-nav" role="tablist" aria-label="Fee plan categories">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "academic"}
            className={`fm-fee-type-tab ${tab === "academic" ? "active" : ""}`}
            onClick={() => switchTab("academic")}
          >
            <FiBookOpen />
            <span>Academic Fees</span><small>{academicRows.length}</small>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "hostel"}
            className={`fm-fee-type-tab ${tab === "hostel" ? "active" : ""}`}
            onClick={() => switchTab("hostel")}
          >
            <FiHome />
            <span>Hostel Fees</span><small>{hostels.length}</small>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "transport"}
            className={`fm-fee-type-tab ${tab === "transport" ? "active" : ""}`}
            onClick={() => switchTab("transport")}
          >
            <FiTruck />
            <span>Transport Fees</span><small>{transports.length}</small>
          </button>
        </nav>

        {/* Main Workspace */}
        <div className={`fm-plan-workspace fm-category--${tab}`}>
          {/* Workspace Context Header */}
          <div className="fm-plan-workspace-header">
            <div className="fm-plan-context">
              <h2>
                {tab === "academic"
                  ? "Academic Fees"
                  : tab === "hostel"
                  ? "Hostel Fees"
                  : "Transport Fees"}
              </h2>
              <p>
                {tab === "academic"
                  ? "Set course and batch fees."
                  : tab === "hostel"
                  ? "Configure hostel and room fees."
                  : "Configure route and boarding stop fees."}
              </p>
            </div>
          </div>


          {/* Contextual Filter Toolbar */}
          {tab === "academic" && (
            <FilterPanel active={isAcademicFiltered} onClear={clearAcademicFilters} actions={<div className="fm-list-toolbar-actions"><ExportMenu rows={filteredAcademicRows} columns={feeStructureColumns} title="Academic fee structures" filename="academic-fee-structures" loading={workflow?.loading} unavailable={workflow?.error}/><button type="button" className="fm-btn-context-primary" disabled={!canCreatePlan || workflow?.loading || Boolean(workflow?.error)} onClick={handleCreate}><FiPlus /><span>Create Academic Plan</span></button></div>}>
              <div className="course-toolbar">
                <label className="course-search">
                  <FiSearch />
                  <input
                    type="text"
                    aria-label="Search academic fee plans"
                    placeholder="Search fee plans..."
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </label>

                <select
                  aria-label="Filter by Academic Year"
                  value={filters.academicYearId}
                  onChange={(e) => setFilters((f) => ({ ...f, academicYearId: e.target.value }))}
                >
                  <option value="">All Years</option>
                  {masters.years.map((y) => (
                    <option key={y.id} value={y.id}>{y.name}</option>
                  ))}
                </select>

                <select
                  aria-label="Filter by Course"
                  value={filters.courseId}
                  onChange={(e) => setFilters((f) => ({ ...f, courseId: e.target.value, branchId: "" }))}
                >
                  <option value="">All Courses</option>
                  {masters.courses.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>

                <select
                  aria-label="Filter by Branch"
                  value={filters.branchId}
                  onChange={(e) => setFilters((f) => ({ ...f, branchId: e.target.value }))}
                >
                  <option value="">All Branches</option>
                  {masters.branches
                    .filter((b) => !filters.courseId || String(b.courseId) === String(filters.courseId))
                    .map((b) => (
                      <option key={b.id} value={b.id}>{b.name}</option>
                    ))}
                </select>

                <select aria-label="Filter by Quota" value={filters.quota || ''} onChange={event => setFilters(current => ({...current,quota:event.target.value}))}><option value="">All quotas</option>{[...new Set(academicRows.map(row => row.quota || row.category).filter(Boolean))].map(quota => <option key={quota} value={quota}>{quota}</option>)}</select>
                <select
                  aria-label="Filter by Batch"
                  value={filters.batch}
                  onChange={(e) => setFilters((f) => ({ ...f, batch: e.target.value }))}
                >
                  <option value="">All Batches</option>
                  {uniqueBatches.map((batch) => (
                    <option key={batch} value={batch}>{batch}</option>
                  ))}
                </select>

                <select
                  aria-label="Filter by Status"
                  value={filters.status}
                  onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}
                >
                  <option value="All">All Statuses</option>
                  <option value="Active">Active</option>
                  <option value="Draft">Draft</option>
                  <option value="Inactive">Inactive</option>
                  {["Pending Approval", "Approved", "Archived"].map((status) => (
                    <option key={status} value={status}>{status}</option>
                  ))}
                </select>
              </div>
            </FilterPanel>
          )}

          {tab === "hostel" && (
            <FilterPanel active={isHostelFiltered} onClear={clearHostelFilters} actions={<button type="button" className="fm-btn-context-primary" disabled={!canCreatePlan} onClick={handleCreate}><FiPlus /><span>Create Hostel Plan</span></button>}>
              <div className="course-toolbar">
                <label className="course-search">
                  <FiSearch />
                  <input
                    type="text"
                    aria-label="Search hostel fee plans"
                    placeholder="Search hostel or room..."
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </label>

                <select
                  aria-label="Filter by Academic Year"
                  value={hostelFilters.academicYearId}
                  onChange={(e) => setHostelFilters((f) => ({ ...f, academicYearId: e.target.value }))}
                >
                  <option value="">All Years</option>
                  {masters.years.map((y) => (
                    <option key={y.id} value={y.id}>{y.name}</option>
                  ))}
                </select>

                <select
                  aria-label="Filter by Hostel"
                  value={hostelFilters.hostelName}
                  onChange={(e) => setHostelFilters((f) => ({ ...f, hostelName: e.target.value }))}
                >
                  <option value="">All Hostels</option>
                  {uniqueHostelNames.map((name) => (
                    <option key={name} value={name}>{name}</option>
                  ))}
                </select>

                <select
                  aria-label="Filter by Room Type"
                  value={hostelFilters.roomType}
                  onChange={(e) => setHostelFilters((f) => ({ ...f, roomType: e.target.value }))}
                >
                  <option value="">All Room Types</option>
                  {uniqueRoomTypes.map((type) => (
                    <option key={type} value={type}>{type}</option>
                  ))}
                </select>

                <select
                  aria-label="Filter by Status"
                  value={hostelFilters.status}
                  onChange={(e) => setHostelFilters((f) => ({ ...f, status: e.target.value }))}
                >
                  <option value="All">All Statuses</option>
                  <option value="Active">Active</option>
                  <option value="Draft">Draft</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </div>
            </FilterPanel>
          )}

          {tab === "transport" && (
            <FilterPanel active={isTransportFiltered} onClear={clearTransportFilters} actions={<button type="button" className="fm-btn-context-primary" disabled={!canCreatePlan} onClick={handleCreate}><FiPlus /><span>Create Transport Plan</span></button>}>
              <div className="course-toolbar">
                <label className="course-search">
                  <FiSearch />
                  <input
                    type="text"
                    aria-label="Search transport fee plans"
                    placeholder="Search route or stop..."
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </label>

                <select
                  aria-label="Filter by Academic Year"
                  value={transportFilters.academicYearId}
                  onChange={(e) => setTransportFilters((f) => ({ ...f, academicYearId: e.target.value }))}
                >
                  <option value="">All Years</option>
                  {masters.years.map((y) => (
                    <option key={y.id} value={y.id}>{y.name}</option>
                  ))}
                </select>

                <select
                  aria-label="Filter by Route"
                  value={transportFilters.route}
                  onChange={(e) => setTransportFilters((f) => ({ ...f, route: e.target.value }))}
                >
                  <option value="">All Routes</option>
                  {uniqueRoutes.map((route) => (
                    <option key={route} value={route}>{route}</option>
                  ))}
                </select>

                <select
                  aria-label="Filter by Boarding Point"
                  value={transportFilters.pickupPoint}
                  onChange={(e) => setTransportFilters((f) => ({ ...f, pickupPoint: e.target.value }))}
                >
                  <option value="">All Stops</option>
                  {uniqueStops.map((stop) => (
                    <option key={stop} value={stop}>{stop}</option>
                  ))}
                </select>

                <select
                  aria-label="Filter by Status"
                  value={transportFilters.status}
                  onChange={(e) => setTransportFilters((f) => ({ ...f, status: e.target.value }))}
                >
                  <option value="All">All Statuses</option>
                  <option value="Active">Active</option>
                  <option value="Draft">Draft</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </div>
            </FilterPanel>
          )}

          {/* Academic Table / Empty State */}
          {tab === "academic" && !workflow?.loading && !workflow?.error && (
            <>
              {filteredAcademicRows.length === 0 ? (
                <div className="fm-plan-empty-state">
                  <div className="fm-plan-empty-icon">
                    <FiBookOpen />
                  </div>
                  <h3 className="fm-plan-empty-title">{isAcademicFiltered ? "No matching fee plans" : "No academic fee plans yet"}</h3>
                  <p className="fm-plan-empty-desc">
                    Create an academic fee plan to define charges and payment schedules for a course, branch and batch.
                  </p>
                </div>
              ) : (
                <FeeTable
                  rows={filteredAcademicRows}
                  className="fm-plan-table"
                  columns={[
                    {
                      label: "Plan Name",
                      render: (r) => (
                        <div className="fm-plan-identity">
                          <strong title={planDisplayName(r)}>{planDisplayName(r)}</strong>
                          {r.batch && <span className="fm-plan-context">{r.batch}</span>}
                        </div>
                      ),
                    },
                    {
                      label: "Academic Year",
                      render: (r) =>
                        r.academicYearName ||
                        masters.years.find((y) => String(y.id) === String(r.academicYearId))?.name ||
                        "—",
                    },
                    {
                      label: "Course / Branch",
                      render: (r) => {
                        const courseName = r.courseName || masters.courses.find(item => String(item.id ?? item.courseId) === String(r.courseId))?.name || "—";
                        const branchName = r.branchName || [...masters.branches, ...(masters.allBranches || [])]
                          .find(item => String(item.id ?? item.branchId) === String(r.branchId))?.name || "—";
                        return (
                          <div>
                            <span>{courseName}</span>
                            <small className="fm-cell-sub">{branchName}</small>
                          </div>
                        );
                      },
                    },
                    { label: "Quota / Category", render: row => <div>{row.quota || row.category || 'Not specified'}<small className="fm-cell-sub">{row.studentCategory || 'Not specified'}</small></div> },
                    {
                      label: "Total Fee",
                      align: "right",
                      render: (r) => {
                        const t = r.components ? feeStructureServiceModule.feeTotal(r) : r.feeComponents ? componentTotals(r.feeComponents).total : r.fee || 0;
                        return <strong>{money(t)}</strong>;
                      },
                    },
                    {
                      label: "Status",
                      render: (r) => <FeeBadge value={r.status} />,
                    },

                    {
                      label: "Actions",
                      align: "right",
                      render: (r) => (
                        <FeeRowActions>
                          <button
                            type="button"
                            className="fm-icon-btn"
                            title="View Plan Details"
                            onClick={() => navigate(`/fees/structures/${r.id}/view`)}
                          >
                            <FiEye />
                          </button>
                          {canEditPlan && r.status === "Draft" && <ResumeSetupAction completion={r.completion} name={r.name} to={`/fees/structures/${r.id}/edit`} />}
                          {canEditPlan && r.status === "Draft" && (
                            <button
                              type="button"
                              className="fm-icon-btn"
                              title="Edit Plan"
                              onClick={() =>
                                navigate(`/fees/structures/${r.id}/edit`, {
                                  state: { initialStructure: r },
                                })
                              }
                            >
                              <FiEdit2 />
                            </button>
                          )}
                          {canEditPlan && r.workflowStructure && (feeStructureServiceModule.feeTransitions[r.workflowStructure.status] || []).map(status => (
                            <button key={status} type="button"
                              disabled={Boolean(workflow.transitioning)}
                              title={status === "Pending Approval" ? "Submit for Approval" : status === "Approved" ? "Approve Plan" : status === "Published" ? "Publish Plan" : status === "Archived" ? "Archive Plan" : "Return to Draft"}
                              onClick={() => workflow.transition(r.id, status)}><FiCheck /></button>
                          ))}
                          {canCreatePlan && ["Published", "Archived"].includes(r.status) && <button type="button" onClick={()=>navigate("/fees/structures/create?revisionOf="+encodeURIComponent(r.id))}>New revision</button>}
                          {canEditPlan && r.status==="Draft" && <button type="button" disabled className="fm-icon-btn" title="Draft deletion is not supported by the academic fee plan API" aria-label="Delete draft unavailable"><FiTrash2/></button>}
                        </FeeRowActions>
                      ),
                    },
                  ]}
                />
              )}
            </>
          )}

          {/* Hostel Table / Empty State */}
          {tab === "hostel" && (
            <>
              {filteredHostels.length === 0 ? (
                <div className="fm-plan-empty-state">
                  <div className="fm-plan-empty-icon">
                    <FiHome />
                  </div>
                  <h3 className="fm-plan-empty-title">{isHostelFiltered ? "No matching fee plans" : "No hostel fee plans yet"}</h3>
                  <p className="fm-plan-empty-desc">
                    {isHostelFiltered ? "Adjust the filters to see more results." : "Saved hostel fee plans will appear here."}
                  </p>
                </div>
              ) : (
                <FeeTable
                  rows={filteredHostels}
                  className="fm-plan-table"
                  columns={[
                    {
                      label: "Plan Name",
                      render: (h) => (
                        <div className="fm-plan-identity">
                          <strong title={h.hostelName}>{h.hostelName}</strong>
                          <small className="fm-cell-sub">{h.hostelType || "Residence"}</small>
                        </div>
                      ),
                    },
                    {
                      label: "Academic Year",
                      render: (h) =>
                        h.academicYearName ||
                        masters.years.find((y) => String(y.id) === String(h.academicYearId))?.name ||
                        "—",
                    },
                    { label: "Hostel", render: (h) => h.hostelName },
                    {
                      label: "Room Type / Occupancy",
                      render: (h) => `${h.roomType} (${h.acType || "Non-AC"})`,
                    },
                    {
                      label: "Total Fee",
                      align: "right",
                      render: (h) => <strong>{hostelPriceLabel(h)}</strong>,
                    },
                    {
                      label: "Payment",
                      render: (h) => h.frequency || "Annual",
                    },
                    {
                      label: "Status",
                      render: (h) => <FeeBadge value={h.status} />,
                    },
                    {
                      label: "Actions",
                      align: "right",
                      render: (h) => (
                        <div className="fm-facility-row-actions">
                          <button type="button" className="fm-icon-btn" title="View Details" aria-label="View fee plan" onClick={() => navigate(`/fees/structures/hostel/${h.id}/view`)}><FiEye /></button>
                          {canEditPlan && <button type="button" className="fm-icon-btn" title="Edit" aria-label="Edit fee plan" onClick={() => navigate(`/fees/structures/hostel/${h.id}/edit`)}><FiEdit2 /></button>}
                        </div>
                      ),
                    },
                  ]}
                />
              )}
            </>
          )}

          {/* Transport Table / Empty State */}
          {tab === "transport" && (
            <>
              {filteredTransports.length === 0 ? (
                <div className="fm-plan-empty-state">
                  <div className="fm-plan-empty-icon">
                    <FiTruck />
                  </div>
                  <h3 className="fm-plan-empty-title">{isTransportFiltered ? "No matching fee plans" : "No transport fee plans yet"}</h3>
                  <p className="fm-plan-empty-desc">
                    Create a transport fee plan for routes and boarding points.
                  </p>
                </div>
              ) : (
                <FeeTable
                  rows={filteredTransports}
                  className="fm-plan-table"
                  columns={[
                    {
                      label: "Plan Name",
                      render: (t) => (
                        <div className="fm-plan-identity">
                          <strong title={t.route}>{t.route}</strong>
                          <small className="fm-cell-sub">{t.routeCode || "Route"}</small>
                        </div>
                      ),
                    },
                    {
                      label: "Academic Year",
                      render: (t) =>
                        t.academicYearName ||
                        masters.years.find((y) => String(y.id) === String(t.academicYearId))?.name ||
                        "—",
                    },
                    { label: "Route", render: (t) => t.route },
                    { label: "Boarding Point", render: (t) => t.pickupPoint },
                    {
                      label: "Total Fee",
                      align: "right",
                      render: (t) => <strong>{money(t.fee)}</strong>,
                    },
                    {
                      label: "Payment",
                      render: (t) => t.frequency || "Per Semester",
                    },
                    {
                      label: "Status",
                      render: (t) => <FeeBadge value={t.status} />,
                    },
                    {
                      label: "Actions",
                      align: "right",
                      render: (t) => (
                        <div className="fm-facility-row-actions">
                          <button type="button" className="fm-icon-btn" title="View Details" aria-label="View fee plan" onClick={() => navigate(`/fees/structures/transport/${t.id}/view`)}><FiEye /></button>
                          {canEditPlan && <button type="button" className="fm-icon-btn" title="Edit" aria-label="Edit fee plan" onClick={() => navigate(`/fees/structures/transport/${t.id}/edit`)}><FiEdit2 /></button>}
                        </div>
                      ),
                    },
                  ]}
                />
              )}
            </>
          )}
        </div>


      </div>
    );
  }

  return {
    get default() {
      return FeePlans;
    },
    get FacilityEditor() {
      return FacilityEditor;
    },
    get FacilityDetails() {
      return FacilityDetails;
    },
  };
})();
// ============================================================================
// MODULE 3: SERVER FEE COLLECTION MODULE (OVERVIEW, PAYMENTS, CASHIER, REPORTS)
// ============================================================================
export const ServerFeeCollectionModule = (() => {
  const { useEffect, useMemo, useRef, useState } = external0;
  const { Link, useLocation, useNavigate, useParams } = external1;
  const {
    FiAlertCircle,
    FiArrowLeft,
    FiCheck,
    FiCheckCircle,
    FiClock,
    FiCreditCard,
    FiDollarSign,
    FiDownload,
    FiEdit2,
    FiFileText,
    FiFilter,
    FiLayers,
    FiPieChart,
    FiPlus,
    FiPrinter,
    FiRefreshCw,
    FiSearch,
    FiSliders,
    FiTrendingUp,
    FiUsers,
    FiX,
  } = external3;
  const { feeCollectionApi } = apiEndpointsModule;
  const { cents, feeMoney, feeToday, rupees, money } = feeStructureServiceModule;
  const {
    FeeBadge,
    FeeDialog,
    FeeInput,
    FeeSelect,
    FeeStats,
    FeeTable,
  } = FeeStructureWizardModule;
  const { default: ExportMenu } = ExportMenuModule;
  const { default: FilterPanel } = FilterPanelModule;
  const { default: TablePagination } = TablePaginationModule;
  const { printSingleRecord } = exportUtilsModule;
  const { showError, showSuccess } = toastModule;

  const MODES = [
    { id: "CASH", name: "Cash" },
    { id: "UPI", name: "UPI" },
    { id: "CARD", name: "Card" },
    { id: "BANK_TRANSFER", name: "Bank Transfer" },
    { id: "CHEQUE", name: "Cheque" },
  ];

  function serverDueAmounts(row) {
    return {
      outstanding: Math.max(
        0,
        cents(row.payableAmount) - cents(row.paidAmount)
      ),
      overdue: row.overdue ? cents(row.balanceAmount) : 0,
      penalty: cents(row.finePending),
      total: cents(row.balanceAmount),
    };
  }

  function ServerReceiptDialog({ data: r, close }) {
    const printable = canPrintFeeReceipt(r);
    const rows = [
      ["Receipt Number", r.receiptNumber],
      ["Student", r.studentName],
      ["Student ID", r.studentCode],
      ["Issued Date", r.issuedAt || r.paymentDate],
      ["Component", r.feeCategory || "Fee Payment"],
      ["Payment Mode", r.paymentMode],
      ["Transaction Reference", r.transactionReference || "—"],
      ["Fee Amount", reportedMoney(r.feeAmount ?? r.totalAmount)],
      ["Total Amount", reportedMoney(r.totalAmount)],
      ["Collected By", r.issuedByName || "Unavailable"],
      ["Remarks", r.remarks || "—"],
    ];

    return (
      <FeeDialog
        title={`Receipt ${r.receiptNumber}`}
        close={close}
        footer={
          <>
            <button
              type="button"
              className="erp-btn erp-btn--secondary"
              onClick={close}
            >
              Close
            </button>
            <button
              type="button"
              className="erp-btn erp-btn--primary"
              disabled={!printable}
              onClick={() => {
                try {
                  printSingleRecord({
                    title: `Fee Receipt ${r.receiptNumber}`,
                    sections: [{ title: "Receipt Details", rows }],
                    receipt: true,
                  });
                } catch (e) {
                  showError(e.message);
                }
              }}
            >
              <FiPrinter /> Print Receipt
            </button>
          </>
        }
      >
        <div className="fm-receipt-content">
          <dl className="fm-review-grid">
            {rows.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </FeeDialog>
    );
  }

  // ==========================================================================
  // DESTINATION 1: FINANCE OVERVIEW (DASHBOARD + EMBEDDED REPORTS & EXPORTS)
  // ==========================================================================
  const REPORT_MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function formatReportMonth(val) {
    if (!val) return "—";
    const str = String(val).trim();
    const match = str.match(/^(\d{4})-(\d{2})$/);
    if (match) {
      const monthIndex = parseInt(match[2], 10) - 1;
      if (monthIndex >= 0 && monthIndex < 12) {
        return `${REPORT_MONTH_NAMES[monthIndex]} ${match[1]}`;
      }
    }
    return str;
  }

  function formatReportDate(val) {
    if (!val) return "—";
    const str = String(val).trim();
    const match = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) {
      const monthIndex = parseInt(match[2], 10) - 1;
      if (monthIndex >= 0 && monthIndex < 12) {
        return `${parseInt(match[3], 10)} ${REPORT_MONTH_NAMES[monthIndex]} ${match[1]}`;
      }
    }
    return str;
  }

  function FinanceOverview({ academic, configuration, feeManagementTabs = [], accountantWorkspace = false }) {
    const navigate = useNavigate();
    const [trendPeriod, setTrendPeriod] = useState("30");
    const [dashData, setDashData] = useState(null);
    const [recentPayments, setRecentPayments] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [selectedYear, setSelectedYear] = useState(
      academic.selectedAcademicYearId || ""
    );
    const [receiptView, setReceiptView] = useState(null);

    // Reports Section State
    const [reportType, setReportType] = useState("summary");
    const [reportFromDate, setReportFromDate] = useState("");
    const [reportToDate, setReportToDate] = useState("");
    const [reportResult, setReportResult] = useState(null);
    const [reportLoading, setReportLoading] = useState(false);
    const [reportError, setReportError] = useState("");

    const yearOptions = (academic.academicYears || []).map((y) => ({
      id: String(y.academicYearId || y.id),
      name: y.academicYearName || y.name,
    }));

    useEffect(() => {
      setSelectedYear(academic.selectedAcademicYearId || "");
    }, [academic.selectedCollegeId, academic.selectedAcademicYearId]);

    const fetchDashboard = () => {
      let active = true;
      setLoading(true);
      setError("");
      Promise.allSettled([
        feeCollectionApi.dashboard({
          academicYearId: selectedYear,
        }),
        feeCollectionApi.history({ page: 1, pageSize: 6 }),
      ])
        .then(([dashRes, histRes]) => {
          if (!active) return;
          const failures = [dashRes, histRes].filter((res) => res.status === "rejected");
          if (failures.length) {
            setError(failures.map((res) => res.reason?.message || "Unable to load financial records.").join(" "));
          }
          if (dashRes.status === "fulfilled" && dashRes.value) {
            setDashData(dashRes.value);
          }
          if (histRes.status === "fulfilled" && histRes.value) {
            setRecentPayments((histRes.value.items || []).filter(row => !isDemoFeeRecord(row)));
          }
        })
        .catch((e) => {
          if (active) setError(e.message);
        })
        .finally(() => {
          if (active) setLoading(false);
        });

      return () => {
        active = false;
      };
    };

    useEffect(() => {
      return fetchDashboard();
    }, [selectedYear, academic.selectedCollegeId]);

    // Fetch reports when report parameters change
    useEffect(() => {
      let active = true;
      setReportLoading(true);
      setReportError("");
      setReportResult(null);

      const isOutstanding = reportType === "outstanding" || reportType === "overdue";
      const isTx = reportType === "transactions";

      const req = isOutstanding
        ? feeCollectionApi.allPending({
            academicYearId: selectedYear,
            overdueOnly: reportType === "overdue",
            dueFrom: reportFromDate,
            dueTo: reportToDate,
          })
        : isTx
        ? feeCollectionApi.allHistory({
            fromDate: reportFromDate,
            toDate: reportToDate,
          })
        : feeCollectionApi.dashboard({
            academicYearId: selectedYear,
            fromDate: reportFromDate,
            toDate: reportToDate,
          });

      req
        .then((data) => {
          if (active) setReportResult(isTx && Array.isArray(data) ? data.filter(row => !isDemoFeeRecord(row)) : data);
        })
        .catch((err) => {
          if (active) setReportError(err.message || "Unable to load report data.");
        })
        .finally(() => {
          if (active) setReportLoading(false);
        });

      return () => {
        active = false;
      };
    }, [reportType, selectedYear, reportFromDate, reportToDate, academic.selectedCollegeId]);

    // KPI Metrics calculation
    const totalFees = dashData?.totalPayable || 0;
    const collected = dashData?.totalCollected || 0;
    const balance = dashData?.totalPending || 0;
    const overdue = dashData?.totalOverdue || 0;

    const pendingStudents = dashData?.studentsWithPending || 0;
    const overdueStudents = dashData?.studentsOverdue || 0;
    const dashboardTotalsAvailable = !accountantWorkspace || (!loading && !error && Boolean(dashData));

    const collectionPct =
      totalFees > 0 ? ((collected / totalFees) * 100).toFixed(1) : "0.0";

    // Chart processing
    const trendRows = dashData?.collectionTrend || [];
    const dailyMap = new Map();
    for (const r of trendRows) {
      const d = date(r.date);
      dailyMap.set(d, (dailyMap.get(d) || 0) + Number(r.amount || 0));
    }
    const daysCount = trendPeriod === "7" ? 7 : trendPeriod === "30" ? 30 : 90;
    const today = new Date();
    const recentTrendPoints = Array.from({ length: daysCount }, (_, i) => {
      const d = new Date(today);
      d.setDate(d.getDate() - (daysCount - 1 - i));
      const key = d.toISOString().slice(0, 10);
      return { date: key, amount: dailyMap.get(key) || 0 };
    });
    const trendPoints =
      trendPeriod === "year"
        ? [...dailyMap].sort(([a], [b]) => a.localeCompare(b)).map(([date, amount]) => ({ date, amount }))
        : recentTrendPoints;
    const maxVal = Math.max(1, ...trendPoints.map((p) => p.amount));

    // Reports processing
    const reportTitle =
      reportType === "summary"
        ? "Monthly Collection Summary"
        : reportType === "daily"
        ? "Daily Collections"
        : reportType === "outstanding"
        ? "Outstanding Fee Report"
        : reportType === "overdue"
        ? "Overdue Fee Report"
        : reportType === "category"
        ? "Category-wise Collections"
        : reportType === "mode"
        ? "Payment Methods Report"
        : "Transaction History Report";

    let reportRows = [];
    let reportColumns = [];
    let reportTotalRow = null;
    let reportSummaryMetrics = null;

    if (reportType === "outstanding" || reportType === "overdue") {
      reportRows = Array.isArray(reportResult) ? reportResult : [];
      reportColumns = [
        { label: "Student", render: (r) => <FeeIdentity name={r.studentName} detail={r.studentCode} /> },
        { label: "Category", render: (r) => r.feeCategory || "Academic" },
        { label: "Due Date", render: (r) => formatReportDate(r.dueDate) },
        { label: "Total Fee", align: "right", render: (r) => reportedMoney(r.payableAmount) },
        { label: "Paid", align: "right", render: (r) => reportedMoney(r.paidAmount) },
        {
          label: "Balance",
          align: "right",
          render: (r) => (
            <strong style={{ color: Number(r.balanceAmount) > 0 ? "var(--fee-warning, #F59E0B)" : "inherit" }}>
              {reportedMoney(r.balanceAmount)}
            </strong>
          ),
        },
      ];
      if (reportRows.length > 0) {
        const totalPayable = reportRows.reduce((sum, r) => sum + (Number(r.payableAmount) || 0), 0);
        const totalPaid = reportRows.reduce((sum, r) => sum + (Number(r.paidAmount) || 0), 0);
        const totalBalance = reportRows.reduce((sum, r) => sum + (Number(r.balanceAmount) || 0), 0);
        reportTotalRow = {
          studentName: <strong>Total</strong>,
          payableAmount: <strong>{feeMoney(totalPayable)}</strong>,
          paidAmount: <strong>{feeMoney(totalPaid)}</strong>,
          balanceAmount: <strong>{feeMoney(totalBalance)}</strong>,
        };
        reportSummaryMetrics = [
          { label: "Total Payable", value: feeMoney(totalPayable) },
          { label: "Total Paid", value: feeMoney(totalPaid) },
          { label: reportType === "overdue" ? "Total Overdue" : "Total Outstanding", value: feeMoney(totalBalance) },
        ];
      }
    } else if (reportType === "transactions") {
      reportRows = Array.isArray(reportResult) ? reportResult : [];
      reportColumns = [
        { label: "Receipt #", render: (r) => <button type="button" className="fm-text-link" onClick={() => setReceiptView(r)}>{r.receiptNumber || "Number unavailable"}</button> },
        { label: "Student", render: (r) => <FeeIdentity name={r.studentName} detail={r.studentCode} /> },
        { label: "Payment Date", render: (r) => formatReportDate(r.paymentDate || r.issuedAt) },
        { label: "Payment Mode", render: (r) => <FeePaymentMethod value={r.paymentMode} /> },
        { label: "Reference", render: (r) => r.transactionReference || "—" },
        { label: "Amount Paid", align: "right", render: (r) => <strong style={{ color: "var(--fee-success, #10B981)" }}>{feeMoney(r.totalAmount || r.feeAmount)}</strong> },
      ];
      if (reportRows.length > 0) {
        const totalPaid = reportRows.reduce((sum, r) => sum + (Number(r.totalAmount || r.feeAmount) || 0), 0);
        reportTotalRow = {
          receiptNumber: <strong>Total</strong>,
          totalAmount: <strong>{feeMoney(totalPaid)}</strong>,
        };
        reportSummaryMetrics = [
          { label: "Total Transactions", value: reportRows.length.toLocaleString() },
          { label: "Total Collected", value: feeMoney(totalPaid) },
        ];
      }
    } else if (reportType === "category") {
      reportRows = reportResult?.byCategory || [];
      reportColumns = [
        { label: "Fee Category", render: (r) => <strong>{r.categoryName}</strong> },
        { label: "Assigned Demand", align: "right", render: (r) => feeMoney(r.assigned) },
        { label: "Collected", align: "right", render: (r) => <span style={{ color: "var(--fee-success, #10B981)" }}>{feeMoney(r.collected)}</span> },
        { label: "Pending", align: "right", render: (r) => <span style={{ color: "var(--fee-warning, #F59E0B)" }}>{feeMoney(r.pending)}</span> },
      ];
      if (reportRows.length > 0) {
        const totAssigned = reportRows.reduce((sum, r) => sum + (Number(r.assigned) || 0), 0);
        const totCollected = reportRows.reduce((sum, r) => sum + (Number(r.collected) || 0), 0);
        const totPending = reportRows.reduce((sum, r) => sum + (Number(r.pending) || 0), 0);
        reportTotalRow = {
          categoryName: <strong>Total</strong>,
          assigned: <strong>{feeMoney(totAssigned)}</strong>,
          collected: <strong>{feeMoney(totCollected)}</strong>,
          pending: <strong>{feeMoney(totPending)}</strong>,
        };
        reportSummaryMetrics = [
          { label: "Total Assigned", value: feeMoney(totAssigned) },
          { label: "Total Collected", value: feeMoney(totCollected) },
          { label: "Total Pending", value: feeMoney(totPending) },
        ];
      }
    } else if (reportType === "mode") {
      reportRows = reportResult?.byPaymentMode || [];
      reportColumns = [
        { label: "Payment Method", render: (r) => <FeePaymentMethod value={r.paymentMode} /> },
        { label: "Transactions", align: "right", render: (r) => Number(r.paymentCount || 0).toLocaleString() },
        { label: "Collected Amount", align: "right", render: (r) => <strong>{feeMoney(r.amount)}</strong> },
      ];
      if (reportRows.length > 0) {
        const totTx = reportRows.reduce((sum, r) => sum + (Number(r.paymentCount) || 0), 0);
        const totAmount = reportRows.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
        reportTotalRow = {
          paymentMode: <strong>Total</strong>,
          paymentCount: <strong>{totTx.toLocaleString()}</strong>,
          amount: <strong>{feeMoney(totAmount)}</strong>,
        };
        reportSummaryMetrics = [
          { label: "Total Collected", value: feeMoney(totAmount) },
          { label: "Total Transactions", value: totTx.toLocaleString() },
        ];
      }
    } else {
      // "summary" or "daily"
      const groups = new Map();
      for (const row of reportResult?.collectionTrend || []) {
        const periodKey = date(row.date).slice(0, reportType === "summary" ? 7 : 10);
        const prev = groups.get(periodKey) || { period: periodKey, amount: 0, paymentCount: 0 };
        prev.amount += Number(row.amount || 0);
        prev.paymentCount += Number(row.paymentCount || 0);
        groups.set(periodKey, prev);
      }
      reportRows = [...groups.values()].sort((a, b) => a.period.localeCompare(b.period));
      reportColumns = [
        {
          label: reportType === "summary" ? "Month" : "Date",
          render: (r) => (reportType === "summary" ? formatReportMonth(r.period) : formatReportDate(r.period)),
        },
        {
          label: "Transactions",
          align: "right",
          render: (r) => Number(r.paymentCount || 0).toLocaleString(),
        },
        {
          label: "Collected Amount",
          align: "right",
          render: (r) => <strong>{feeMoney(r.amount)}</strong>,
        },
      ];
      if (reportRows.length > 0) {
        const totTx = reportRows.reduce((sum, r) => sum + Number(r.paymentCount || 0), 0);
        const totAmount = reportRows.reduce((sum, r) => sum + Number(r.amount || 0), 0);
        const avgTx = totTx > 0 ? Math.round(totAmount / totTx) : 0;
        reportTotalRow = {
          period: <strong>Total</strong>,
          paymentCount: <strong>{totTx.toLocaleString()}</strong>,
          amount: <strong>{feeMoney(totAmount)}</strong>,
        };
        reportSummaryMetrics = [
          { label: "Total Collected", value: feeMoney(totAmount) },
          { label: "Total Transactions", value: totTx.toLocaleString() },
          { label: "Average per Transaction", value: feeMoney(avgTx) },
        ];
      }
    }

    const reportFieldKeys = { 'Student': 'studentName', 'Category': 'feeCategory', 'Due Date': 'dueDate', 'Total Fee': 'payableAmount', 'Paid': 'paidAmount', 'Balance': 'balanceAmount', 'Receipt #': 'receiptNumber', 'Payment Date': 'paymentDate', 'Payment Mode': 'paymentMode', 'Reference': 'transactionReference', 'Amount Paid': 'totalAmount', 'Fee Category': 'categoryName', 'Assigned Demand': 'assigned', 'Collected': 'collected', 'Pending': 'pending', 'Payment Method': 'paymentMode', 'Transactions': 'paymentCount', 'Collected Amount': 'amount', 'Month': 'period', 'Date': 'period' };
    reportColumns = reportColumns.map(column => ({...column, key: reportFieldKeys[column.label], value: reportFieldKeys[column.label]}));

    return (
      <div className="fm-page-container fm-overview-page">
        {/* Page Header */}
        <FeePageHeading
          title="Finance Overview"
          description="Track fee demand, collections, outstanding balances and receipts."
          icon={FiPieChart}
          compactSummary={[
            { label: "Total Fee Demand", value: dashboardTotalsAvailable ? feeMoney(totalFees) : "—" },
            { label: "Total Collected", value: dashboardTotalsAvailable ? feeMoney(collected) : "—", tone: "active" },
            { label: "Outstanding Balance", value: dashboardTotalsAvailable ? feeMoney(balance) : "—", tone: "warning" },
            { label: "Overdue Amount", value: dashboardTotalsAvailable ? feeMoney(overdue) : "—", tone: "danger" },
          ]}
        />

        {yearOptions.length === 0 && <div className="fm-context-notice" role="status">
          <FiAlertCircle />
          <span>No academic years are configured for this college. Financial totals below are unscoped across academic years.</span>
          <Link to="/academic-year-management">Configure academic years</Link>
        </div>}

        <FeeRequestState loading={loading} error={error}>
          {/* COLLECTION PROGRESS BAR */}
          <div className="fm-progress-card">
            <div className="fm-progress-card__header">
              <div className="fm-progress-label">
                <FiTrendingUp />
                <div>
                  <h2>Collection Performance</h2>
                  <p>Overall collection progress against assigned institutional fee demand</p>
                </div>
              </div>
              <strong>
                {feeMoney(collected)} collected of {feeMoney(totalFees)} ({collectionPct}%)
              </strong>
            </div>
            <div className="fm-progress-card__track">
              <div
                className="fm-progress-card__fill"
                style={{ width: `${Math.min(100, Math.max(0, Number(collectionPct)))}%` }}
              />
            </div>
          </div>

          {/* OVERVIEW CONTENT GRID: LEFT (65%) / RIGHT (35%) */}
          <div className="fm-overview-grid">
            {/* Left: Collection Trend */}
            <div className="fm-trend-card">
              <div className="fm-card-header">
                <h2>Collection Trend</h2>
                <div className="fm-segmented-control" role="group" aria-label="Trend range">
                  <button
                    type="button"
                    className={trendPeriod === "7" ? "active" : ""}
                    onClick={() => setTrendPeriod("7")}
                  >
                    7 Days
                  </button>
                  <button
                    type="button"
                    className={trendPeriod === "30" ? "active" : ""}
                    onClick={() => setTrendPeriod("30")}
                  >
                    30 Days
                  </button>
                  <button
                    type="button"
                    className={trendPeriod === "year" ? "active" : ""}
                    onClick={() => setTrendPeriod("year")}
                  >
                    Available History
                  </button>
                </div>
              </div>

              <div className="fm-chart-wrap">
                {!trendPoints.some((p) => p.amount > 0) ? (
                  <div className="fm-chart-empty">
                    <FiLayers />
                    <strong>No collections in this period</strong>
                    <span>Choose another range to explore recorded payment activity.</span>
                  </div>
                ) : (
                  <svg viewBox="0 0 640 210" className="fm-trend-svg" role="img" aria-label="Collection trend chart">
                    {[0, 0.5, 1].map((fraction) => (
                      <g key={fraction}>
                        <line x1="95" y1={165 - fraction * 125} x2="615" y2={165 - fraction * 125} className="fm-axis" />
                        <text x="85" y={169 - fraction * 125} textAnchor="end" className="fm-chart-label">
                          {feeMoney(maxVal * fraction)}
                        </text>
                      </g>
                    ))}
                    <polyline
                      fill="none"
                      stroke="var(--fee-teal, #0D9488)"
                      strokeWidth="3"
                      strokeLinejoin="round"
                      points={trendPoints
                        .map((point, index) => [
                          95 + (index / Math.max(1, trendPoints.length - 1)) * 520,
                          165 - (point.amount / maxVal) * 125,
                        ].join(","))
                        .join(" ")}
                    />
                    {trendPoints.map((point, index) => (
                      <circle
                        key={point.date}
                        cx={95 + (index / Math.max(1, trendPoints.length - 1)) * 520}
                        cy={165 - (point.amount / maxVal) * 125}
                        r={trendPoints.length > 35 ? 2 : 3.5}
                        fill="var(--fee-teal, #0D9488)"
                      >
                        <title>{point.date}: {feeMoney(point.amount)}</title>
                      </circle>
                    ))}
                    <text x="95" y="195" className="fm-chart-label">{trendPoints[0]?.date}</text>
                    <text x="615" y="195" textAnchor="end" className="fm-chart-label">{trendPoints.at(-1)?.date}</text>
                  </svg>
                )}
              </div>
            </div>

            {/* Right: Fee Status & Category Breakdown */}
            <div className="fm-status-breakdown-card">
              <div className="fm-card-header">
                <h2>Fee Status & Collections</h2>
              </div>
              <div className="fm-status-visual">
                <div
                  className="fm-status-ring"
                  style={{ "--fm-collected-angle": `${Math.min(100, Math.max(0, Number(collectionPct)))}%` }}
                >
                  <div>
                    <strong>{collectionPct}%</strong>
                    <span>collected</span>
                  </div>
                </div>
                <div className="fm-status-list">
                  <div className="fm-status-item">
                    <div className="fm-status-item__left">
                      <span className="fm-status-dot fm-status-dot--paid" />
                      <span>Collected</span>
                    </div>
                    <strong>{feeMoney(collected)}</strong>
                  </div>
                  <div className="fm-status-item">
                    <div className="fm-status-item__left">
                      <span className="fm-status-dot fm-status-dot--due" />
                      <span>Outstanding</span>
                    </div>
                    <strong>{feeMoney(balance)}</strong>
                  </div>
                  <div className="fm-status-item">
                    <div className="fm-status-item__left">
                      <span className="fm-status-dot fm-status-dot--due" />
                      <span>Payment Due</span>
                    </div>
                    <strong>{pendingStudents} students</strong>
                  </div>
                  <div className="fm-status-item">
                    <div className="fm-status-item__left">
                      <span className="fm-status-dot" style={{ background: "var(--fee-danger, #EF4444)" }} />
                      <span>Overdue</span>
                    </div>
                    <strong>{overdueStudents} students</strong>
                  </div>
                </div>
              </div>

              {/* Category-wise Collections list */}
              {dashData?.byCategory?.length > 0 && (
                <div className="fm-category-breakdown-list">
                  <h4>Fee Category Collections</h4>
                  {dashData.byCategory.map((cat) => {
                    const catPct = cat.assigned > 0 ? Math.round((cat.collected / cat.assigned) * 100) : 0;
                    return (
                      <div key={cat.categoryName} className="fm-category-item">
                        <div className="fm-category-item-head">
                          <span>{cat.categoryName}</span>
                          <strong>{feeMoney(cat.collected)} / {feeMoney(cat.assigned)} ({catPct}%)</strong>
                        </div>
                        <div className="fm-category-track">
                          <div
                            className="fm-category-fill"
                            style={{ width: `${Math.min(100, Math.max(0, catPct))}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <p className="fm-report-data-note"><FiAlertCircle /> Course-wise and branch-wise totals are not included in the current dashboard response.</p>

              <div className="fm-overdue-note">
                <FiAlertCircle />
                <div>
                  <strong>{feeMoney(overdue)} overdue</strong>
                  <span>Included in outstanding balances</span>
                </div>
              </div>
            </div>
          </div>

          {/* Operational Needs Attention Card */}
          {(overdueStudents > 0 || pendingStudents > 0) && (
            <div className="fm-attention-card">
              <div className="fm-card-header">
                <h2>Needs Attention</h2>
              </div>
              <div className="fm-attention-items">
                {overdueStudents > 0 && (
                  <Link to="/fees/students" state={{ status: "Overdue" }} className="fm-attention-row">
                    <FeeBadge value="Overdue" />
                    <span>{overdueStudents} students have overdue payments</span>
                    <span className="fm-action-hint">Review in Student Fees →</span>
                  </Link>
                )}
                {pendingStudents > 0 && (
                  <Link to="/fees/students" state={{ status: "Pending" }} className="fm-attention-row">
                    <FeeBadge value="Pending" />
                    <span>{pendingStudents} students have pending fee installments</span>
                    <span className="fm-action-hint">Review in Student Fees →</span>
                  </Link>
                )}
              </div>
            </div>
          )}

          {/* Recent Payments Section */}
          <div className="fm-recent-payments-card">
            <div className="fm-card-header">
              <div>
                <h2>Recent Payments</h2>
                <p>Latest college-scoped transactions; payment history does not support academic-year filtering.</p>
              </div>
              <Link to="/fees/students" className="fm-link-more">
                View Student Fee Register →
              </Link>
            </div>

            <FeeTable
              rows={recentPayments}
              pageSize={6}
              columns={[
                {
                  label: "Receipt",
                  render: (r) => (
                    <button
                      type="button"
                      className="fm-text-link"
                      onClick={() => setReceiptView(r)}
                    >
                      {r.receiptNumber}
                    </button>
                  ),
                },
                { label: "Student", render: (r) => <FeeIdentity name={r.studentName} detail={r.studentCode} /> },
                { label: "Payment Method", render: (r) => <FeePaymentMethod value={r.paymentMode} /> },
                {
                  label: "Amount",
                  align: "right",
                  render: (r) => <strong>{reportedMoney(r.totalAmount)}</strong>,
                },
                { label: "Date", render: (r) => date(r.paymentDate) },
                { label: "Status", render: () => <FeeBadge value="Completed" /> },
              ]}
            />
          </div>

          {/* FINANCIAL REPORTS & EXPORTS SECTION */}
          <div className="fm-workspace fm-reports-section" id="fm-reports-section">
            <div className="fm-workspace-heading">
              <div>
                <h2>Financial Reports & Exports</h2>
                <p>Generate collection summaries, overdue balances, and export audit sheets.</p>
              </div>
              <div className="fm-workspace-actions">
                <ExportMenu
                  rows={reportRows}
                  columns={reportColumns.map(({label, key}) => ({label, key, value: key}))}
                  filename={`Fee_Report_${reportType}_${feeToday()}`}
                  title={reportTitle}
                />
              </div>
            </div>

            {/* Compact Report Toolbar */}
            <FilterPanel
              active={Boolean(reportFromDate || reportToDate || reportType !== "summary")}
              onClear={() => {
                setReportType("summary");
                setReportFromDate("");
                setReportToDate("");
              }}
            >
              <div className="course-toolbar">
                <select
                  aria-label="Report Type"
                  value={reportType}
                  onChange={(e) => setReportType(e.target.value)}
                >
                  <option value="summary">Monthly Collection Summary</option>
                  <option value="daily">Daily Collections</option>
                  <option value="outstanding">Outstanding Fee Report</option>
                  <option value="overdue">Overdue Fee Report</option>
                  <option value="category">Category-wise Collections</option>
                  <option value="mode">Payment Methods Report</option>
                  <option value="transactions">Transaction History Report</option>
                </select>

                <select
                  aria-label="Academic Year"
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(e.target.value)}
                >
                  <option value="">All Academic Years</option>
                  {yearOptions.map((y) => (
                    <option key={y.id} value={y.id}>
                      {y.name}
                    </option>
                  ))}
                </select>

                <input
                  type="date"
                  aria-label="From Date"
                  value={reportFromDate}
                  onChange={(e) => setReportFromDate(e.target.value)}
                />

                <input
                  type="date"
                  aria-label="To Date"
                  value={reportToDate}
                  onChange={(e) => setReportToDate(e.target.value)}
                />
              </div>
            </FilterPanel>

            {/* Summary Strip */}
            {reportSummaryMetrics && (
              <div className="fm-report-summary-strip">
                {reportSummaryMetrics.map((m) => (
                  <div key={m.label} className="fm-report-summary-chip">
                    <span>{m.label}</span>
                    <strong>{m.value}</strong>
                  </div>
                ))}
              </div>
            )}

            {/* Report Table */}
            <FeeTable
              loading={reportLoading}
              error={reportError}
              rows={reportRows}
              columns={reportColumns}
              pageSize={10}
              totalRow={reportTotalRow}
            />
          </div>
        </FeeRequestState>

        {/* Receipt Dialog */}
        {receiptView && (
          <ServerReceiptDialog
            data={receiptView}
            close={() => setReceiptView(null)}
          />
        )}
      </div>
    );
  }

  // ==========================================================================
  // DESTINATION 4: PAYMENTS SCREEN (`/fees/receipts`)
  // ==========================================================================
  function Payments({ academic }) {
    const navigate = useNavigate();
    const [search, setSearch] = useState("");
    const [paymentMode, setPaymentMode] = useState("");
    const [fromDate, setFromDate] = useState("");
    const [toDate, setToDate] = useState("");
    const [page, setPage] = useState(1);
    const [result, setResult] = useState(null);
    const [dailySummary, setDailySummary] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [receiptModal, setReceiptModal] = useState(null);

    useEffect(() => {
      let active = true;
      const collegeId = academic.selectedCollegeId;
      if (!collegeId) {
        setDailySummary(null);
        setError("");
        return () => { active = false; };
      }
      feeCollectionApi
        .dashboard({ collegeId, fromDate: feeToday(), toDate: feeToday() })
        .then((res) => {
          if (active) setDailySummary(res);
        })
        .catch((reason) => { if (active) setError(reason.message || "Unable to load fee records. Please try again."); });
      return () => {
        active = false;
      };
    }, [academic.selectedCollegeId]);

    useEffect(() => {
      let active = true;
      const collegeId = academic.selectedCollegeId;
      if (!collegeId) {
        setResult(null);
        setLoading(false);
        setError("");
        return () => { active = false; };
      }
      setLoading(true);
      setError("");
      feeCollectionApi
        .history({
          collegeId,
          search,
          paymentMode,
          fromDate,
          toDate,
          page,
          pageSize: 10,
        })
        .then((data) => {
          if (active) {
            const items = (data?.items || []).filter((row) =>
              !isDemoFeeRecord(row) && (row.collegeId == null || String(row.collegeId) === String(collegeId))
            );
            setResult({ ...data, items, totalPages: items.length ? data.totalPages : 1 });
          }
        })
        .catch((reason) => { if (active) setError(reason.message || "Unable to load fee records. Please try again."); })
        .finally(() => {
          if (active) setLoading(false);
        });

      return () => {
        active = false;
      };
    }, [search, paymentMode, fromDate, toDate, page, academic.selectedCollegeId]);

    const openReceipt = async (id) => {
      try {
        const full = await feeCollectionApi.receipt(id);
        if (!full || !hasOfficialFeeReceipt(full)) throw new Error("Official receipt details are unavailable.");
        setReceiptModal(full);
      } catch (reason) {
        setError(reason.message || "Unable to load official receipt details.");
      }
    };

    return (
      <div className="fm-page-container">
        {/* Page Header */}
        <FeePageHeading
          title="Receipts & History"
          description="Search confirmed transactions, open official receipts and review payment methods."
          icon={external3.FiCreditCard}
          compactSummary={[
            { label: 'Collected Today', value: dailySummary ? feeMoney(dailySummary.totalCollected ?? 0) : '—', tone: 'active' },
            { label: 'Payments Today', value: dailySummary?.paymentsCount ?? '—' },
            { label: 'Receipts Issued', value: dailySummary?.receiptsCount ?? '—', tone: 'warning' },
          ]}
        />

        {/* Main Content Surface */}
        <div className="fm-workspace">
          <div className="fm-workspace-heading">
            <div>
              <h2>Payment register</h2>
              <p>Search recorded transactions and open student receipts.</p>
            </div>
          </div>

          {/* Search / Filter Toolbar */}
          <FilterPanel
            active={Boolean(search || paymentMode || fromDate || toDate)}
            onClear={() => {
              setSearch("");
              setPaymentMode("");
              setFromDate("");
              setToDate("");
              setPage(1);
            }}
          >
            <div className="course-toolbar">
              <label className="course-search">
                <FiSearch />
                <input
                  type="text"
                  placeholder="Search student, roll no, or receipt no..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Search payments"
                />
              </label>

              <select
                aria-label="Filter by Payment Method"
                value={paymentMode}
                onChange={(e) => {
                  setPaymentMode(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Methods</option>
                {MODES.map((m) => (
                  <option key={m.id || m} value={m.id || m}>{m.name || m}</option>
                ))}
              </select>

              <input
                type="date"
                aria-label="From Date"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setPage(1);
                }}
              />

              <input
                type="date"
                aria-label="To Date"
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setPage(1);
                }}
              />
              <ExportMenu title="Filtered payment history" filename="payment-history" rows={result?.items || []} loading={loading} unavailable={error}
                onDownload={async options => {
                  const rows = (await feeCollectionApi.allHistory({ collegeId: academic.selectedCollegeId, search, paymentMode, fromDate, toDate })).filter(row =>
                    !isDemoFeeRecord(row) && (row.collegeId == null || String(row.collegeId) === String(academic.selectedCollegeId))
                  );
                  exportUtilsModule.exportToCsv({ ...options, rows, columns: [
                    {label:'Receipt',value:'receiptNumber'},{label:'Student',value:'studentName'},
                    {label:'Date',value:'paymentDate'},{label:'Method',value:'paymentMode'},
                    {label:'Amount',value:'totalAmount'},
                  ] });
                }}/>
            </div>
          </FilterPanel>

          {/* Payment Transactions Table */}
          <FeeTable
            loading={loading}
            error={error}
            rows={result?.items || []}
            pageSize={10}
            columns={[
              {
                label: "Receipt No",
                render: (r) => (
                  <button
                    type="button"
                    className="fm-text-link"
                    onClick={() => openReceipt(r.receiptId, r)}
                  >
                    {r.receiptNumber}
                  </button>
                ),
              },
              { label: "Student", render: r => <FeeIdentity name={r.studentName} detail={r.studentCode} /> },
              { label: "Date", render: (r) => date(r.paymentDate) },
              { label: "Payment Method", render: r => <FeePaymentMethod value={r.paymentMode} /> },
              {
                label: "Transaction ID",
                render: (r) => r.transactionReference || "—",
              },
              {
                label: "Amount",
                align: "right",
                render: (r) => <strong>{reportedMoney(r.totalAmount)}</strong>,
              },
              {
                label: "Status",
                render: () => <FeeBadge value="Confirmed" />,
              },
              {
                label: "Actions",
                align: "right",
                render: (r) => (
                  <button
                    type="button"
                    className="erp-btn erp-btn--secondary erp-btn--sm"
                    onClick={() => openReceipt(r.receiptId, r)}
                  >
                    View Receipt
                  </button>
                ),
              },
            ]}
          />

          {result?.totalPages > 1 && (
            <TablePagination
              currentPage={page}
              totalPages={result.totalPages}
              onPageChange={setPage}
            />
          )}
        </div>

        {receiptModal && (
          <ServerReceiptDialog
            data={receiptModal}
            close={() => setReceiptModal(null)}
          />
        )}
      </div>
    );
  }

  // ==========================================================================
  // CASHIER WORKFLOW: COLLECT PAYMENT (`/fees/collection`)
  // ==========================================================================
  function CollectPayment({ academic, basePath = '' }) {
    const navigate = useNavigate();
    const location = useLocation();
    const initialQuery = location.state?.studentSearch || "";

    const [step, setStep] = useState(1);
    const [searchQuery, setSearchQuery] = useState(initialQuery);
    const [studentsList, setStudentsList] = useState([]);
    const [searching, setSearching] = useState(false);
    const [loadingDues, setLoadingDues] = useState(false);
    const [selectedStudent, setSelectedStudent] = useState(null);
    const [studentDues, setStudentDues] = useState([]);
    const [selectedDues, setSelectedDues] = useState([]);
    const [selectedReimb, setSelectedReimb] = useState(null);

    const [form, setForm] = useState({
      feeAmount: "",
      paymentMode: "CASH",
      transactionReference: "",
      paymentDate: feeToday(),
      remarks: "",
    });
    const [submitting, setSubmitting] = useState(false);
    const [successReceipt, setSuccessReceipt] = useState(null);
    const [error, setError] = useState("");

    // Step 1: Search students
    useEffect(() => {
      let active = true;
      const collegeId = academic.selectedCollegeId;
      if (!collegeId) {
        setStudentsList([]);
        setSearching(false);
        setError("");
        return () => { active = false; };
      }
      setSearching(true);
      setStudentsList([]);
      setError("");
      feeCollectionApi
        .pending({
          collegeId,
          search: searchQuery,
          page: 1,
          pageSize: 8,
        })
        .then((res) => {
          if (active) {
            const items = res?.items || [];
            // Keep records scoped to the selected college even if an API response
            // unexpectedly includes a row from another college.
            setStudentsList(items.filter((item) =>
              item.collegeId == null || String(item.collegeId) === String(collegeId)
            ));
          }
        })
        .catch(reason => { if (active) setError(reason.message || "Unable to search students."); })
        .finally(() => {
          if (active) setSearching(false);
        });

      return () => {
        active = false;
      };
    }, [searchQuery, academic.selectedCollegeId]);

    // When student selected, load their unpaid dues
    const duesRequest = useRef(0);
    useEffect(() => () => { duesRequest.current += 1; }, [academic.selectedCollegeId]);
    const handleSelectStudent = (st) => {
      const request = ++duesRequest.current;
      setSelectedStudent(st);
      setLoadingDues(true);
      setStudentDues([]);
      setSelectedDues([]);
      setSelectedReimb(null);
      setError("");
      Promise.all([
        feeCollectionApi.allPending({ studentId: st.studentId, collegeId: academic.selectedCollegeId }),
        apiEndpointsModule.feeReimbursementApi.studentSummary({ collegeId: academic.selectedCollegeId, studentId: st.studentId }).catch(() => []),
      ])
        .then(([dues, reimbRows]) => {
          if (request !== duesRequest.current) return;
          dues = (dues || []).filter(row => String(row.studentId) === String(st.studentId));
          const summary = Array.isArray(reimbRows) ? (reimbRows.find(r => String(r.studentId) === String(st.studentId)) || reimbRows[0] || null) : null;
          setSelectedReimb(summary);
          setStudentDues(dues);
          if (dues.length > 0) {
            setSelectedDues([dues[0].studentFeeId]);
            const rawBal = Number(dues[0].balanceAmount ?? 0);
            const capped = summary?.studentOutstandingBalance != null
              ? Math.max(0, Math.min(rawBal, Number(summary.studentOutstandingBalance)))
              : rawBal;
            setForm((f) => ({
              ...f,
              feeAmount: String(capped),
            }));
          }
          setStep(2);
        })
        .catch(reason => { if (request === duesRequest.current) setError(reason.message || "Unable to load the student's dues."); })
        .finally(() => { if (request === duesRequest.current) setLoadingDues(false); });
    };

    // Calculate total balance from selected items (capped by student-funded outstanding balance when reimbursed)
    const selectedTotalBalance = useMemo(() => {
      const raw = studentDues
        .filter((d) => selectedDues.includes(d.studentFeeId))
        .reduce((sum, d) => sum + (Number(d.balanceAmount) || 0), 0);
      if (selectedReimb?.studentOutstandingBalance != null) {
        return Math.max(0, Math.min(raw, Number(selectedReimb.studentOutstandingBalance)));
      }
      return raw;
    }, [studentDues, selectedDues, selectedReimb]);

    const { canAction } = useScreenAccess();
    const collectionProgress = useRef({});
    const handleConfirmPayment = async () => {
      if (!canAction("/fees", "create") && !canAction("/fees", "edit")) { setError("You do not have permission to collect payments."); return; }
      if (submitting || loadingDues || selectedDues.length !== 1 || !form.paymentDate || !validFeeHeadAmount(form.feeAmount) || !form.paymentMode || Number(form.feeAmount) <= 0 || Number(form.feeAmount) > selectedTotalBalance) { setError("Select an installment, a payment date and an amount within its outstanding balance."); return; }
      setSubmitting(true);
      setError("");
      try {
        const payload = {
          studentFeeId: selectedDues[0] || selectedStudent.studentFeeId,
          feeAmount: Number(form.feeAmount),
          fineAmount: 0,
          paymentMode: form.paymentMode,
          transactionReference: form.transactionReference?.trim() || null,
          paymentDate: form.paymentDate,
          remarks: form.remarks,
        };
        const receipt = await collectVerifiedPayment(feeCollectionApi.collect, payload, collectionProgress.current, academic.selectedCollegeId);
        if (!receipt) {
          showError("The server returned no receipt. Check payment history before collecting again.");
          navigate(basePath ? `${basePath}/payment-receipts` : "/fees/receipts");
          return;
        }
        setSuccessReceipt(receipt);
        showSuccess("Payment collected successfully.");
      } catch (e) {
        setError(e.message || "Failed to record payment.");
      } finally {
        setSubmitting(false);
      }
    };

    return (
      <div className="fm-create-plan-container">
        {/* Header */}
        <header className="fm-page-header">
          <div>
            <button
              type="button"
              className="fm-back-btn"
              onClick={() => navigate(basePath ? `${basePath}/fee-collection` : "/fees/students")}
            >
              <FiArrowLeft /> Back to Student Fees
            </button>
            <h1>Collect Payment</h1>
            <p>Cashier desk: search student, select unpaid items, and collect payment.</p>
          </div>
        </header>

        {error && (
          <div className="fm-error-banner" role="alert">
            <FiX /> <span>{error}</span>
          </div>
        )}

        {/* SUCCESS SCREEN */}
        {successReceipt ? (
          <div className="fm-payment-success-card">
            <div className="fm-success-icon-wrap">
              <FiCheckCircle size={48} />
            </div>
            <h2>Payment Successful</h2>
            <p>{hasOfficialFeeReceipt(successReceipt) ? 'The server returned an official receipt.' : 'The payment was acknowledged. Check payment history for the official receipt.'}</p>

            <dl className="fm-review-grid" style={{ margin: "24px 0" }}>
              <div>
                <dt>Receipt No</dt>
                <dd><strong>{successReceipt.receiptNumber || 'Unavailable'}</strong></dd>
              </div>
              <div>
                <dt>Student</dt>
                <dd>{successReceipt.studentName || selectedStudent?.studentName}</dd>
              </div>
              <div>
                <dt>Amount Paid</dt>
                <dd><strong>{feeAmountReported(successReceipt.totalAmount ?? successReceipt.feeAmount) ? feeMoney(successReceipt.totalAmount ?? successReceipt.feeAmount) : 'Unavailable'}</strong></dd>
              </div>
              <div>
                <dt>Method</dt>
                <dd>{successReceipt.paymentMode || 'Unavailable'}</dd>
              </div>
              <div>
                <dt>Date</dt>
                <dd>{successReceipt.issuedAt || successReceipt.paymentDate || 'Unavailable'}</dd>
              </div>
            </dl>

            <div className="fm-success-actions">
              {canPrintFeeReceipt(successReceipt) && <button
                type="button"
                className="erp-btn erp-btn--secondary"
                onClick={() => {
                  try {
                    printSingleRecord({
                      title: `Fee Receipt ${successReceipt.receiptNumber || 'ID ' + successReceipt.receiptId}`,
                      receipt: true,
                      sections: [
                        {
                          title: "Payment Summary",
                          rows: [
                            ["Receipt Number", successReceipt.receiptNumber || 'Unavailable'],
                            ["Receipt ID", successReceipt.receiptId || 'Unavailable'],
                            ["Student Name", selectedStudent?.studentName],
                            ["Student ID", selectedStudent?.studentCode],
                            ["Amount Paid", feeAmountReported(successReceipt.totalAmount ?? successReceipt.feeAmount) ? feeMoney(successReceipt.totalAmount ?? successReceipt.feeAmount) : 'Unavailable'],
                            ["Payment Mode", successReceipt.paymentMode || 'Unavailable'],
                            ["Date", successReceipt.issuedAt || successReceipt.paymentDate || 'Unavailable'],
                          ],
                        },
                      ],
                    });
                  } catch (e) {
                    showError(e.message);
                  }
                }}
              >
                <FiPrinter /> Print Receipt
              </button>}
              <button
                type="button"
                className="erp-btn erp-btn--primary"
                onClick={() => navigate(basePath ? `${basePath}/payment-receipts` : "/fees/receipts")}
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <div className="fm-form-surface">
            {/* STEP 1: FIND STUDENT */}
            <section className="fm-form-section">
              <FeeSectionHeading number="01" title="Find Student" description="Search by student name, roll number or admission number." />

              <div className="fm-search-bar" style={{ maxWidth: "480px", marginBottom: "16px" }}>
                <FiSearch />
                <input
                  type="text"
                  placeholder="Search student name, roll number..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>

              {step === 1 && (
                <div className="fm-student-search-results">
                  {loadingDues ? <p role="status">Loading student dues...</p> : studentsList.length === 0 ? (
                    <p className="fm-empty-text">
                      {searching ? "Searching students..." : "No matching students with pending fee balances."}
                    </p>
                  ) : (
                    <div className="fm-student-select-grid">
                      {studentsList.map((st) => (
                        <div
                          key={st.studentFeeId || st.studentId}
                          className="fm-student-select-card"
                          role="button"
                          tabIndex={0}
                          onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); handleSelectStudent(st); } }}
                          onClick={() => handleSelectStudent(st)}
                        >
                          <div>
                            <strong>{st.studentName}</strong>
                            <small>{st.studentCode} · {st.courseName || "Program"}</small>
                          </div>
                          <div className="fm-student-balance-chip">
                            <span>Balance:</span>
                            <strong>{feeMoney(st.balanceAmount)}</strong>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {selectedStudent && step > 1 && (
                <div className="fm-selected-student-banner">
                  <div>
                    <strong>{selectedStudent.studentName}</strong>
                    <span>{selectedStudent.studentCode} · {selectedStudent.courseName} {selectedStudent.branchName}</span>
                  </div>
                  <button
                    type="button"
                    className="fm-change-btn"
                    onClick={() => {
                      setSelectedStudent(null);
                      setStep(1);
                    }}
                  >
                    Change Student
                  </button>
                </div>
              )}
            </section>

            {/* STEP 2: REVIEW BALANCE & SELECT ITEMS */}
            {step >= 2 && selectedStudent && (
              <section className="fm-form-section">
                <FeeSectionHeading number="02" title="Review Balance" description="Choose the fee installment or charges to settle." />

                <div className="fm-review-balances-grid">
                  <div className="fm-balance-stat">
                    <span>Total Fee</span>
                    <strong>{feeMoney(selectedStudent.payableAmount)}</strong>
                  </div>
                  <div className="fm-balance-stat">
                    <span>Paid So Far</span>
                    <strong>{feeMoney(selectedStudent.paidAmount)}</strong>
                  </div>
                  <div className="fm-balance-stat">
                    <span>Outstanding Balance</span>
                    <strong style={{ color: "var(--brand)" }}>
                      {feeMoney(selectedStudent.balanceAmount)}
                    </strong>
                  </div>
                  {selectedStudent.overdue && (
                    <div className="fm-balance-stat">
                      <span>Overdue</span>
                      <strong style={{ color: "var(--danger)" }}>
                        {feeMoney(selectedStudent.balanceAmount)}
                      </strong>
                    </div>
                  )}
                </div>

                <div style={{ marginTop: "16px" }}>
                  <h4>Select Installment to Pay</h4>
                  <div className="fm-dues-picker-list">
                    {studentDues.map((due) => (
                      <label key={due.studentFeeId} className="fm-due-item-checkbox">
                        <input
                          type="radio"
                          name="fee-installment"
                          checked={selectedDues.includes(due.studentFeeId)}
                          onChange={(e) => {
                            const next = e.target.checked ? [due.studentFeeId] : [];
                            setSelectedDues(next);
                            const newTotal = studentDues
                              .filter((d) => next.includes(d.studentFeeId))
                              .reduce((s, d) => s + (Number(d.balanceAmount) || 0), 0);
                            setForm((f) => ({ ...f, feeAmount: String(newTotal || "") }));
                          }}
                        />
                        <div className="fm-due-item-copy">
                          <strong>{due.feeCategory || "Fee Installment"}</strong>
                          <small>Due Date: {date(due.dueDate)} · {due.installmentNumber ? `Installment ${due.installmentNumber}` : "Single Plan"}</small>
                        </div>
                        <div className="fm-due-item-amount">
                          {feeMoney(due.balanceAmount)}
                        </div>
                      </label>
                    ))}
                  </div>
                </div>
              </section>
            )}

            {/* STEP 3: PAYMENT DETAILS */}
            {step >= 2 && selectedStudent && (
              <section className="fm-form-section">
                <FeeSectionHeading number="03" title="Payment Details" description="Specify the amount and payment mode." />

                <div className="fm-form-grid">
                  <FeeInput
                    label="Amount Being Paid (₹) *"
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={form.feeAmount}
                    onChange={(feeAmount) => setForm((f) => ({ ...f, feeAmount }))}
                  />

                  <FeeSelect
                    label="Payment Method *"
                    value={form.paymentMode}
                    options={MODES}
                    onChange={(paymentMode) => setForm((f) => ({ ...f, paymentMode }))}
                  />

                  <FeeInput
                    label="Payment Date *"
                    type="date"
                    max={feeToday()}
                    value={form.paymentDate}
                    onChange={(paymentDate) => setForm((f) => ({ ...f, paymentDate }))}
                  />

                  <FeeInput
                    label={form.paymentMode === "CASH" ? "Reference (optional)" : "Transaction Reference *"}
                    placeholder={form.paymentMode === "CASH" ? "Receipt/counter note" : "e.g. UPI Ref / Cheque No / Tx ID"}
                    value={form.transactionReference}
                    onChange={(transactionReference) =>
                      setForm((f) => ({ ...f, transactionReference }))
                    }
                  />

                  <div style={{ gridColumn: "1 / -1" }}>
                    <FeeInput
                      label="Remarks (optional)"
                      placeholder="Additional notes for receipt"
                      value={form.remarks}
                      onChange={(remarks) => setForm((f) => ({ ...f, remarks }))}
                    />
                  </div>
                </div>
              </section>
            )}

            {/* STEP 4: CONFIRM & SUBMIT */}
            {step >= 2 && selectedStudent && (
              <footer className="fm-sticky-footer">
                <button
                  type="button"
                  className="erp-btn erp-btn--secondary"
                  onClick={() => navigate(basePath ? `${basePath}/payment-receipts` : "/fees/receipts")}
                >
                  Cancel
                </button>
                <div className="fm-footer-right">
                  <button
                    type="button"
                    className="erp-btn erp-btn--primary"
                    disabled={
                      submitting || loadingDues || selectedDues.length !== 1 || !form.paymentDate ||
                      Number(form.feeAmount) > selectedTotalBalance ||
                      !Number(form.feeAmount) ||
                      Number(form.feeAmount) <= 0 ||
                      (form.paymentMode !== "CASH" && !form.transactionReference.trim())
                    }
                    onClick={handleConfirmPayment}
                  >
                    {submitting ? "Processing…" : `Confirm & Collect ${feeMoney(form.feeAmount || 0)}`}
                  </button>
                </div>
              </footer>
            )}
          </div>
        )}
      </div>
    );
  }

  // ==========================================================================
  // DESTINATION 5: FEE REPORTS (`/fees/reports`)
  // ==========================================================================
  function formatReportMonth(val) {
    if (!val) return "—";
    const str = String(val).trim();
    const match = str.match(/^(\d{4})-(\d{2})$/);
    if (match) {
      const monthIndex = parseInt(match[2], 10) - 1;
      if (monthIndex >= 0 && monthIndex < 12) {
        return `${REPORT_MONTH_NAMES[monthIndex]} ${match[1]}`;
      }
    }
    return str;
  }

  function formatReportDate(val) {
    if (!val) return "—";
    const str = String(val).trim();
    const match = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) {
      const monthIndex = parseInt(match[2], 10) - 1;
      if (monthIndex >= 0 && monthIndex < 12) {
        return `${parseInt(match[3], 10)} ${REPORT_MONTH_NAMES[monthIndex]} ${match[1]}`;
      }
    }
    return date(val);
  }

  function FeeReports({ academic, page }) {
    const reportTypes = [
      { id: "summary", name: "Monthly Collection Report" },
      { id: "daily", name: "Daily Collection Report" },
      { id: "outstanding", name: "Student Outstanding Dues" },
      { id: "overdue", name: "Overdue Dues" },
      { id: "category", name: "Fee Category Report" },
      { id: "mode", name: "Payment Method Report" },
      { id: "transactions", name: "Payment Transactions" },
      { id: "ledger", name: "Student Payment History" },
    ];
    const [type, setType] = useState(page === "dues" ? "overdue" : page === "pending" ? "outstanding" : page === "ledger" ? "ledger" : "summary");
    const [academicYearId, setAcademicYearId] = useState(academic.selectedAcademicYearId || "");
    const [courseId, setCourseId] = useState("");
    const [branchId, setBranchId] = useState("");
    const [fromDate, setFromDate] = useState("");
    const [toDate, setToDate] = useState("");
    const [studentId, setStudentId] = useState("");
    const [reportSearch, setReportSearch] = useState("");
    const [reportCategory, setReportCategory] = useState("");
    const [result, setResult] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const outstanding = type === "outstanding" || type === "overdue";
    const transactions = type === "transactions" || type === "ledger";
    const invalidRange = fromDate && toDate && fromDate > toDate;

    useEffect(() => {
      setAcademicYearId(academic.selectedAcademicYearId || "");
      setCourseId("");
      setBranchId("");
    }, [academic.selectedCollegeId, academic.selectedAcademicYearId]);

    useEffect(() => {
      let active = true;
      setResult(null);
      setError("");
      if (invalidRange || (type === "ledger" && !studentId.trim())) { setLoading(false); return; }
      setLoading(true);
      const request = outstanding
        ? feeCollectionApi.allPending({ academicYearId, courseId, branchId, overdueOnly: type === "overdue", dueFrom: fromDate, dueTo: toDate })
        : transactions
        ? feeCollectionApi.allHistory({ ...(type === "ledger" ? { studentId } : {}), fromDate, toDate })
        : feeCollectionApi.dashboard({ academicYearId, courseId, branchId, fromDate, toDate });
      request.then(data => { if (active) setResult(data); })
        .catch(reason => { if (active) setError(reason.message || "Unable to load this report."); })
        .finally(() => { if (active) setLoading(false); });
      return () => { active = false; };
    }, [type, academicYearId, courseId, branchId, fromDate, toDate, studentId, academic.selectedCollegeId, invalidRange, outstanding, transactions]);

    const title = reportTypes.find(report => report.id === type).name;
    let rows = [], columns = [];
    let totalRow = null;
    let summaryMetrics = null;

    const amount = (label, key, width = "30%") => ({
      label,
      value: key,
      width,
      align: "right",
      render: row => reportedMoney(row[key]),
    });

    if (outstanding) {
      rows = Array.isArray(result) ? result : [];
      columns = [
        { label: "Student", value: "studentName", width: "20%", align: "left" },
        { label: "Student ID", value: "studentCode", width: "13%", align: "left" },
        { label: "Charge", value: "feeCategory", width: "16%", align: "left" },
        { label: "Due Date", value: row => formatReportDate(row.dueDate), key: "dueDate", width: "13%", align: "left", render: row => formatReportDate(row.dueDate) },
        amount("Payable", "payableAmount", "12%"),
        amount("Paid", "paidAmount", "12%"),
        amount("Balance", "balanceAmount", "14%"),
      ];
      if (result !== null) {
        const totalPayable = rupees(rows.reduce((sum, r) => sum + cents(r.payableAmount || 0), 0));
        const totalPaid = rupees(rows.reduce((sum, r) => sum + cents(r.paidAmount || 0), 0));
        const totalBalance = rupees(rows.reduce((sum, r) => sum + cents(r.balanceAmount || 0), 0));
        totalRow = {
          studentName: <strong>Total</strong>,
          payableAmount: <strong>{feeMoney(totalPayable)}</strong>,
          paidAmount: <strong>{feeMoney(totalPaid)}</strong>,
          balanceAmount: <strong>{feeMoney(totalBalance)}</strong>,
        };
        summaryMetrics = [
          { label: "Pending Installments", value: rows.length.toLocaleString() },
          { label: "Total Payable", value: feeMoney(totalPayable) },
          { label: "Total Paid", value: feeMoney(totalPaid) },
          { label: type === "overdue" ? "Total Overdue" : "Total Outstanding", value: feeMoney(totalBalance) },
        ];
      }
    } else if (transactions) {
      rows = Array.isArray(result) ? result : [];
      columns = [
        { label: "Receipt", value: "receiptNumber", width: "16%", align: "left" },
        { label: "Student", value: "studentName", width: "22%", align: "left" },
        { label: "Date", value: row => formatReportDate(row.paymentDate), key: "paymentDate", width: "15%", align: "left", render: row => formatReportDate(row.paymentDate) },
        { label: "Method", value: "paymentMode", width: "15%", align: "left" },
        { label: "Reference", value: "transactionReference", width: "16%", align: "left" },
        amount("Paid", "totalAmount", "16%"),
      ];
      if (result !== null) {
        const totalPaid = rupees(rows.reduce((sum, r) => sum + cents(r.totalAmount || 0), 0));
        totalRow = {
          receiptNumber: <strong>Total</strong>,
          totalAmount: <strong>{feeMoney(totalPaid)}</strong>,
        };
        summaryMetrics = [
          { label: "Total Paid", value: feeMoney(totalPaid) },
          { label: "Total Receipts", value: rows.length.toLocaleString() },
          { label: "Outstanding", value: "—" },
          { label: "Collection Rate", value: "—" },
        ];
      }
    } else if (type === "mode") {
      rows = result?.byPaymentMode || [];
      columns = [
        { label: "Payment Method", value: "paymentMode", width: "40%", align: "left" },
        { label: "Transactions", value: "paymentCount", width: "30%", align: "right", render: row => Number(row.paymentCount || 0).toLocaleString() },
        amount("Collected Amount", "amount", "30%"),
      ];
      if (result !== null) {
        const totalTx = rows.reduce((sum, r) => sum + Number(r.paymentCount || 0), 0);
        const totalCollected = rupees(rows.reduce((sum, r) => sum + cents(r.amount || 0), 0));
        totalRow = {
          paymentMode: <strong>Total</strong>,
          paymentCount: <strong>{totalTx.toLocaleString()}</strong>,
          amount: <strong>{feeMoney(totalCollected)}</strong>,
        };
        summaryMetrics = [
          { label: "Total Collected", value: feeMoney(totalCollected) },
          { label: "Total Transactions", value: totalTx.toLocaleString() },
          { label: "Outstanding Dues", value: feeMoney(result.totalPending || 0) },
          { label: "Collection Rate", value: result.totalPayable > 0 ? `${((result.totalCollected / result.totalPayable) * 100).toFixed(1)}%` : "—" },
        ];
      }
    } else if (type === "category") {
      rows = result?.byCategory || [];
      columns = [
        { label: "Charge", value: "categoryName", width: "34%", align: "left" },
        amount("Assigned", "assigned", "22%"),
        amount("Collected", "collected", "22%"),
        amount("Pending", "pending", "22%"),
      ];
      if (result !== null) {
        const totalAssigned = rupees(rows.reduce((sum, r) => sum + cents(r.assigned || 0), 0));
        const totalCollected = rupees(rows.reduce((sum, r) => sum + cents(r.collected || 0), 0));
        const totalPending = rupees(rows.reduce((sum, r) => sum + cents(r.pending || 0), 0));
        totalRow = {
          categoryName: <strong>Total</strong>,
          assigned: <strong>{feeMoney(totalAssigned)}</strong>,
          collected: <strong>{feeMoney(totalCollected)}</strong>,
          pending: <strong>{feeMoney(totalPending)}</strong>,
        };
        summaryMetrics = [
          { label: "Total Assigned", value: feeMoney(totalAssigned) },
          { label: "Total Collected", value: feeMoney(totalCollected) },
          { label: "Total Pending", value: feeMoney(totalPending) },
          { label: "Collection Rate", value: totalAssigned > 0 ? `${((totalCollected / totalAssigned) * 100).toFixed(1)}%` : "—" },
        ];
      }
    } else {
      const groups = new Map();
      for (const row of result?.collectionTrend || []) {
        const period = date(row.date).slice(0, type === "summary" ? 7 : 10);
        const previous = groups.get(period) || { period, amount: 0, paymentCount: 0 };
        previous.amount = rupees(cents(previous.amount) + cents(row.amount));
        previous.paymentCount += Number(row.paymentCount || 0);
        groups.set(period, previous);
      }
      rows = [...groups.values()].sort((a, b) => a.period.localeCompare(b.period));
      columns = [
        {
          label: type === "summary" ? "Month" : "Date",
          value: row => (type === "summary" ? formatReportMonth(row.period) : formatReportDate(row.period)),
          key: "period",
          width: "40%",
          align: "left",
          render: row => (type === "summary" ? formatReportMonth(row.period) : formatReportDate(row.period)),
        },
        {
          label: "Transactions",
          value: "paymentCount",
          width: "30%",
          align: "right",
          render: row => Number(row.paymentCount || 0).toLocaleString(),
        },
        amount("Collected Amount", "amount", "30%"),
      ];
      if (result !== null) {
        const totalTx = rows.reduce((sum, r) => sum + Number(r.paymentCount || 0), 0);
        const totalCollected = rupees(rows.reduce((sum, r) => sum + cents(r.amount || 0), 0));
        totalRow = {
          period: <strong>Total</strong>,
          paymentCount: <strong>{totalTx.toLocaleString()}</strong>,
          amount: <strong>{feeMoney(totalCollected)}</strong>,
        };
        summaryMetrics = [
          { label: "Total Collected", value: feeMoney(totalCollected) },
          { label: "Total Transactions", value: totalTx.toLocaleString() },
          { label: "Outstanding Dues", value: feeMoney(result?.totalPending || 0) },
          { label: "Collection Rate", value: result?.totalPayable > 0 ? `${((result.totalCollected / result.totalPayable) * 100).toFixed(1)}%` : "—" },
        ];
      }
    }

    const tableColumns = columns.map(column => ({
      ...column,
      render: column.render || (row => typeof column.value === "function" ? column.value(row) : row[column.value] ?? "—")
    }));
    const rangeError = invalidRange ? "From Date must be on or before To Date." : error;

    const filteredRows = (() => {
      const matchingCategory = rows.filter(row => !reportCategory || (row.feeCategory || row.categoryName) === reportCategory);
      if (!reportSearch.trim()) return matchingCategory;
      const q = reportSearch.toLowerCase().trim();
      return matchingCategory.filter((r) =>
        columns.some((col) => {
          const val = typeof col.value === "function" ? col.value(r) : r[col.value];
          return String(val || "").toLowerCase().includes(q);
        })
      );
    })();

    // Keep one totals presentation: the KPI strip above the report table.
    totalRow = null;

    return (
      <div className="fm-page-container fm-reports-container">
        <FeePageHeading
          title={page === "dues" ? "Overdues" : page === "pending" ? "Outstanding Student Fees" : page === "ledger" ? "Student Ledger" : "Fee Reports & Analytics"}
          description={page === "pending" ? "Review student balances that remain outstanding." : page === "ledger" ? "Search confirmed payment history for an individual student." : "Review collections, outstanding dues and confirmed payment activity."}
          icon={external3.FiFileText}
        >
          <ExportMenu rows={filteredRows} columns={columns} filename={"fee-report-" + type} title={title} loading={loading} unavailable={rangeError} />
        </FeePageHeading>

        <div className="fm-workspace fm-reports-workspace">
          {/* 2. Standard report filter toolbar */}
          <FilterPanel
            active={Boolean(academicYearId || courseId || branchId || fromDate || toDate || studentId || reportSearch || reportCategory)}
            onClear={() => {
              setAcademicYearId(academic.selectedAcademicYearId || "");
              setCourseId("");
              setBranchId("");
              setFromDate("");
              setToDate("");
              setStudentId("");
              setReportSearch("");
              setReportCategory("");
            }}
          >
            <div className="course-toolbar">
              <label className="course-search">
                <FiSearch />
                <input
                  type="text"
                  placeholder="Search report records..."
                  value={reportSearch}
                  onChange={(e) => setReportSearch(e.target.value)}
                  aria-label="Search report records"
                />
              </label>

              <select
                aria-label="Report Type"
                value={type}
                onChange={(e) => {
                  setType(e.target.value);
                  setReportCategory("");
                  setReportSearch("");
                }}
              >
                {reportTypes.map((rt) => (
                  <option key={rt.id} value={rt.id}>{rt.name}</option>
                ))}
              </select>

              {(outstanding || transactions || type === "category") && <select aria-label="Fee category" value={reportCategory} onChange={event=>setReportCategory(event.target.value)}>
                <option value="">All fee categories</option>
                {[...new Set(rows.map(row=>row.feeCategory || row.categoryName).filter(Boolean))].sort().map(category=><option key={category}>{category}</option>)}
              </select>}
              {type === "ledger" ? (
                <input
                  type="text"
                  placeholder="Enter student ID..."
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  aria-label="Student ID"
                />
              ) : transactions ? (
                <span className="fm-filter-scope-note">Transactions are limited to this college and date range.</span>
              ) : (
                <>
                <select
                  aria-label="Academic Year"
                  value={academicYearId}
                  onChange={(e) => setAcademicYearId(e.target.value)}
                >
                  <option value="">All Years</option>
                  {(academic.academicYears || []).map((y) => (
                    <option key={String(y.academicYearId || y.id)} value={String(y.academicYearId || y.id)}>
                      {y.academicYearName || y.name}
                    </option>
                  ))}
                </select>
                <select aria-label="Filter by Course" value={courseId} onChange={event => { setCourseId(event.target.value); setBranchId(""); }}>
                  <option value="">All courses</option>
                  {(academic.courses || []).map(course => <option key={String(course.courseId || course.id)} value={String(course.courseId || course.id)}>{course.courseName || course.name}</option>)}
                </select>
                <select aria-label="Filter by Branch" value={branchId} onChange={event => setBranchId(event.target.value)}>
                  <option value="">All branches</option>
                  {(academic.getBranchesForCourse ? academic.getBranchesForCourse(courseId) : academic.branches || []).map(branch => <option key={String(branch.branchId || branch.id)} value={String(branch.branchId || branch.id)}>{branch.branchName || branch.name}</option>)}
                </select>
                </>
              )}

              <input
                type="date"
                aria-label="From Date"
                value={fromDate}
                max={toDate || undefined}
                onChange={(e) => setFromDate(e.target.value)}
              />

              <input
                type="date"
                aria-label="To Date"
                value={toDate}
                min={fromDate || undefined}
                onChange={(e) => setToDate(e.target.value)}
              />
            </div>
          </FilterPanel>

          {(type === "summary" || type === "daily" || type === "category" || type === "mode") && (
            <div className="fm-report-data-note" role="status">
              <FiAlertCircle /> Course and branch selections scope supported reports. The current dashboard API does not provide course-wise or branch-wise aggregate series, so those comparison charts are unavailable.
            </div>
          )}
          {(academic.academicYears || []).length === 0 && !transactions && (
            <div className="fm-context-notice" role="status">
              <FiAlertCircle />
              <span>No academic years are configured. “All academic years” includes the college-wide data returned by the API.</span>
              <Link to="/academic-year-management">Configure academic years</Link>
            </div>
          )}

          {/* 3. Relevant report summary strip */}
          {summaryMetrics && !loading && !rangeError && result !== null && (
            <div className="fm-report-summary-strip" role="region" aria-label="Report summary">
              {summaryMetrics.map((item, idx) => (
                <FeeMetric key={item.label} label={item.label} value={item.value} tone={["blue", "green", "amber", "teal"][idx % 4]} />
              ))}
            </div>
          )}

          {/* 4. Report title and record count */}
          <div className="fm-report-context">
            <strong>{title}</strong>
            <span>
              {filteredRows.length} {filteredRows.length === 1 ? "record" : "records"} |{" "}
              {outstanding
                ? "Dates filter installment due dates"
                : "Dates filter payment dates"} | KPI totals follow the API scope; search narrows the table and export.
            </span>
          </div>

          {/* 5. Properly aligned report table */}
          <FeeTable
            columns={tableColumns}
            rows={filteredRows}
            totalRow={totalRow}
            className="fm-report-table"
            wrapClassName="fm-reports-table-wrap"
            loading={loading}
            error={rangeError}
            rowKey={(row) =>
              row.studentFeeId ||
              row.paymentId ||
              row.feeCategoryId ||
              row.paymentMode ||
              row.period ||
              row.receiptNumber
            }
            empty={
              type === "ledger" && !studentId
                ? "Enter a student ID to view payment history."
                : "No records for the selected report and filters."
            }
          />
        </div>
      </div>
    );
  }

  // Router component wrapper
  /* export default */ function ServerFeeCollection(props) {
    if (props.overview) {
      return <FinanceOverview {...props} />;
    }
    if (props.page === "collection") {
      return <CollectPayment {...props} />;
    }
    if (props.page === "receipts") {
      return <Payments {...props} />;
    }
    if (props.page === "reports" || props.page === "dues" || props.page === "pending" || props.page === "ledger") {
      return <FeeReports {...props} />;
    }
    return <FinanceOverview {...props} />;
  }

  return {
    get default() {
      return ServerFeeCollection;
    },
    get FinanceOverview() {
      return FinanceOverview;
    },
    get Payments() {
      return Payments;
    },
    get CollectPayment() {
      return CollectPayment;
    },
    get FeeReports() {
      return FeeReports;
    },
  };
})();
// ============================================================================
// MODULE 4: FEE MANAGEMENT MODULE (STUDENT FEES, DETAILS, ASSIGNMENTS & ROUTER)
// ============================================================================
import AccountantWorkspace from '../staff-portal/AccountantWorkspace.jsx'

function FinanceRegisters() {
  const { access, status, collegeId } = useScreenAccess()
  if (status === 'loading') return <p role="status">Checking access...</p>
  if (status !== 'ready' || !access?.roleCodes?.includes('COLLEGE_ADMIN') ||
      access.roleCodes.includes('STUDENT') || access.permissions?.fees?.view !== true ||
      !collegeId || String(access.collegeId) !== String(collegeId)) {
    return <p role="alert">College administrator finance access required.</p>
  }
  return <AccountantWorkspace adminView key={collegeId} screen="student-accounts" />
}

export const FeeManagementModule = (() => {
  const { useEffect, useId, useMemo, useRef, useState } = external0;
  const { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate, useParams } =
    external1;
  const {
    FiAlertCircle,
    FiArrowLeft,
    FiCheck,
    FiCheckCircle,
    FiClock,
    FiCreditCard,
    FiDollarSign,
    FiDownload,
    FiEdit2,
    FiEye,
    FiFileText,
    FiFilter,
    FiLayers,
    FiPieChart,
    FiPlus,
    FiPrinter,
    FiRefreshCw,
    FiSearch,
    FiSettings,
    FiTrash2,
    FiUpload,
    FiUser,
    FiUsers,
    FiX,
  } = external3;
  const { default: DashboardLayout } = DashboardLayoutModule;
  const { default: PageHeader } = PageHeaderModule;
  const { default: FilterPanel } = FilterPanelModule;
  const { default: ExportMenu } = ExportMenuModule;
  const { default: TablePagination } = TablePaginationModule;
  const { useAcademic } = AcademicContextModule;
  const { studentProfilesApi, feeCollectionApi } = apiEndpointsModule;
  const { getAuthStorage } = authModule;
  const { collegeField } = collegeScopeModule;
  const { printSingleRecord } = exportUtilsModule;
  const { showError, showSuccess } = toastModule;
  const { default: FeeStructureConfiguration } = FeeStructureModule;
  const {
    FeeBadge,
    FeeDialog,
    FeeInput,
    FeeReview,
    FeeSelect,
    FeeStats,
    FeeTable,
    financialLedgerRows,
  } = FeeStructureWizardModule;
  const { default: CreateAcademicFeePlan } = FeeStructureWizardModule;
  const { default: ServerFeeCollection } = ServerFeeCollectionModule;
  const {
    emptyFeeWorkspace,
    feeLedger,
    feeMoney,
    feeToday,
    feeTotal,
    newFeeStructure,
    readFeeWorkspace,
    rupees,
    transitionFeeStructure,
  } = feeStructureServiceModule;

  // Resolve fee heads through the existing local master model. Never send local IDs to an API.

  function studentRecord(r) {
    const personal = r.personalDetails || r.personal || {};
    const text = (...vals) => vals.find((v) => v != null && String(v).trim()) || "";
    let formData = r.formData ?? r.FormData ?? r.frontendFormData ?? r.frontendFormDataJson ?? {};
    if (typeof formData === "string") {
      try { formData = JSON.parse(formData); } catch { formData = {}; }
    }
    if (!formData || typeof formData !== "object" || Array.isArray(formData)) formData = {};
    const admission = r.admissionDetails || r.admission || formData.admission || {};
    const academic = r.academicDetails || r.academic || formData.academic || {};
    const merged = { ...r, ...admission, ...academic };
    const quotaOther = text(
      r.quotaOther, r.QuotaOther, academic.quotaOther, academic.QuotaOther,
      formData.quotaOther, formData.QuotaOther, formData.academic?.quotaOther
    );
    const quotaSource = text(
      r.admissionQuota, r.AdmissionQuota, admission.admissionQuota, admission.AdmissionQuota,
      r.quota, r.Quota, admission.quota, academic.quota, academic.Quota,
      formData.admissionQuota, formData.AdmissionQuota, formData.quota, formData.Quota,
      formData.academic?.quota
    );
    const quota = String(quotaSource).trim().toLowerCase() === "other"
      ? text(quotaOther, quotaSource)
      : text(quotaSource, quotaOther);
    const studentCategory = text(
      r.studentCategory, r.StudentCategory, admission.studentCategory, academic.studentCategory,
      formData.studentCategory, formData.StudentCategory, formData.academic?.studentCategory,
      formData.admission?.studentCategory, r.category, r.Category
    );
    return {
      id: String(r.studentId || r.id || ""),
      admissionId: r.admissionId || admission.admissionId,
      name: text(
        r.studentName,
        r.fullName,
        r.name,
        [r.firstName, r.lastName].filter(Boolean).join(" "),
        personal.fullName,
        [personal.firstName, personal.lastName].filter(Boolean).join(" ")
      ),
      code: text(r.studentCode, r.rollNumber, r.rollNo, String(r.id || "")),
      roll: text(r.rollNumber, r.rollNo, academic.rollNumber),
      application: text(
        r.admissionNo,
        r.admissionNumber,
        r.applicationNumber,
        r.registrationNumber,
        admission.applicationNumber,
        r.admissionNumber
      ),
      academicYearId: String(collegeField(merged, "academicYear") || ""),
      courseId: String(collegeField(merged, "course") || ""),
      branchId: String(collegeField(merged, "branch") || ""),
      batch: text(r.batch, academic.batch, admission.batch),
      courseName: text(r.courseName, r.course, academic.courseName),
      branchName: text(r.branchName, r.branch, academic.branchName),
      collegeId: text(merged.collegeId),
      category: text(quota, studentCategory, r.category, r.Category),
      quota,
      studentCategory,
      admissionType: text(merged.admissionType),
    };
  }

  // ==========================================================================
  // MANAGE CHARGES PAGE (`/fees/components`)
  // ==========================================================================
  // Convert number to Indian Rupee Words
  function inrWords(num) {
    const n = Math.floor(Math.abs(Number(num) || 0));
    if (n === 0) return "Zero Rupees Only";
    const units = [
      "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
      "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen",
    ];
    const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

    function twoDigits(val) {
      if (val < 20) return units[val];
      const u = val % 10;
      return tens[Math.floor(val / 10)] + (u ? " " + units[u] : "");
    }

    function threeDigits(val) {
      if (val === 0) return "";
      const h = Math.floor(val / 100);
      const rem = val % 100;
      let res = "";
      if (h > 0) res += units[h] + " Hundred";
      if (rem > 0) res += (res ? " " : "") + twoDigits(rem);
      return res;
    }

    const crore = Math.floor(n / 10000000);
    let rem = n % 10000000;
    const lakh = Math.floor(rem / 100000);
    rem = rem % 100000;
    const thousand = Math.floor(rem / 1000);
    rem = rem % 1000;
    const hundreds = rem;

    const parts = [];
    if (crore > 0) parts.push(threeDigits(crore) + " Crore");
    if (lakh > 0) parts.push(twoDigits(lakh) + " Lakh");
    if (thousand > 0) parts.push(twoDigits(thousand) + " Thousand");
    if (hundreds > 0) parts.push(threeDigits(hundreds));

    return parts.filter(Boolean).join(" ") + " Rupees Only";
  }

  // ==========================================================================
  // OFFICIAL ERP STUDENT FEE RECEIPT MODAL
  // ==========================================================================
  function StudentReceiptModal({ receipt, student, academic, onClose }) {
    const official = hasOfficialFeeReceipt(receipt);
    const collegeId = receipt?.collegeId ?? academic?.selectedCollegeId;
    const studentId = Number(receipt?.studentId);
    const selectedCollege = academic?.selectedCollege ?? academic?.currentCollege;
    const receiptCollege = String(collegeId) === String(academic?.selectedCollegeId)
      ? selectedCollege
      : academic?.colleges?.find(college => String(college.id ?? college.collegeId) === String(collegeId));
    const collegeName = receipt?.collegeName || receiptCollege?.collegeName || receiptCollege?.name || "College unavailable";
    const savedBalance = feeNumber(receipt?.balanceAmount) ?? feeNumber(receipt?.remainingBalance);
    const needsBalance = official && savedBalance === null && Number.isSafeInteger(studentId) && studentId > 0 &&
      Boolean(collegeId) && String(collegeId) === String(academic?.selectedCollegeId);
    const [balanceLookup, setBalanceLookup] = useState(null);
    const [balanceAttempt, setBalanceAttempt] = useState(0);
    const lookupKey = JSON.stringify([collegeId, studentId, receipt?.receiptId, receipt?.receiptNumber, balanceAttempt]);

    useEffect(() => {
      if (!needsBalance) return undefined;
      let active = true;
      feeCollectionApi.allPending({ studentId, collegeId }).then(rows => {
        if (!active) return;
        const valid = Array.isArray(rows) && rows.every(row => Number(row.studentId) === studentId &&
          (row.collegeId == null || String(row.collegeId) === String(collegeId)));
        // The pending register returns only positive balances, so a successful empty result is zero.
        const balance = valid ? (rows.length ? sumFeeRows(rows, 'balanceAmount') : 0) : null;
        setBalanceLookup({ key: lookupKey, balance });
      }).catch(() => { if (active) setBalanceLookup({ key: lookupKey, balance: null }); });
      return () => { active = false; };
    }, [needsBalance, lookupKey, studentId, collegeId]);

    if (!official) return <FeeDialog title="Payment acknowledged" close={onClose}><p>An official receipt was not returned. Check payment history for the receipt.</p></FeeDialog>;
    const amountVal = receipt?.totalAmount ?? receipt?.feeAmount;
    const balanceLoading = needsBalance && balanceLookup?.key !== lookupKey;
    const balanceVal = savedBalance ?? (balanceLookup?.key === lookupKey ? balanceLookup.balance : null);
    const balanceName = savedBalance === null ? 'Current Remaining Fee' : 'Remaining Fee';
    const amountLabel = feeAmountReported(amountVal) ? feeMoney(amountVal) : "Unavailable";
    const balanceLabel = balanceLoading ? 'Loading…' : balanceVal === null ? 'Unavailable' : feeMoney(balanceVal);
    const amountWords = feeAmountReported(amountVal) ? inrWords(Number(amountVal)) : "Unavailable";
    const receiptNum = receipt?.receiptNumber || ('ID ' + receipt.receiptId);
    const dateStr = receipt?.issuedAt || receipt?.paymentDate || 'Not provided';

    const handlePrint = () => {
      try {
        const rows = [
          ["Receipt Number", receiptNum],
          ["Student Name", receipt?.studentName || student?.name || "—"],
          ["Admission / Roll No", receipt?.studentCode || student?.roll || "—"],
          ["Course / Program", receipt?.courseName || student?.courseName || "—"],
          ["Branch", receipt?.branchName || student?.branchName || "—"],
          ["Payment Date", dateStr],
          ["Payment Mode", receipt?.paymentMode || "Unavailable"],
          ["Transaction Ref", receipt?.transactionReference || "—"],
          ["Amount Paid", amountLabel],
          ["Amount in Words", amountWords],
          [balanceName, balanceLabel],
          ["Collected By", receipt?.issuedByName || "Unavailable"],
        ];
        printSingleRecord({
          title: `Fee Receipt - ${receiptNum}`,
          sections: [{ title: collegeName, rows }],
          receipt: true,
        });
      } catch {
        window.print();
      }
    };

    return (
      <SharedFeeDialog
        title={`Receipt Preview — ${receiptNum}`}
        onClose={onClose}
        showExport={false}
        maxWidth="760px"
        className="fm-receipt-preview-dialog"
        footerActions={
          <button type="button" className="erp-btn erp-btn--primary" disabled={balanceLoading || !canPrintFeeReceipt(receipt)} onClick={handlePrint}>
            <FiPrinter aria-hidden="true" /> Print Receipt
          </button>
        }
      >
        <div className="fm-receipt-wrap">
          <div className="fm-receipt-card" id="fm-printable-receipt">
            <div className="fm-receipt-top">
              <div className="fm-receipt-college">
                <h2>{collegeName}</h2>
                <p>Fee Collection & Accounts Department · Official Receipt</p>
              </div>
              <div className="fm-receipt-badge-col">
                <span className="fm-receipt-badge">FEE RECEIPT</span>
                <div className="fm-receipt-no">#{receiptNum}</div>
                <div className="fm-receipt-date">Date: {dateStr}</div>
              </div>
            </div>

            <dl className="fm-receipt-meta-grid">
              <div className="fm-receipt-meta-item">
                <dt>Student Name</dt>
                <dd>{receipt?.studentName || student?.name || "—"}</dd>
              </div>
              <div className="fm-receipt-meta-item">
                <dt>Admission / Roll No</dt>
                <dd>{receipt?.studentCode || student?.roll || "—"}</dd>
              </div>
              <div className="fm-receipt-meta-item">
                <dt>Program / Course</dt>
                <dd>{receipt?.courseName || student?.courseName || "—"}</dd>
              </div>
              <div className="fm-receipt-meta-item">
                <dt>Branch & Batch</dt>
                <dd>{[receipt?.branchName || student?.branchName, student?.batch].filter(Boolean).join(" · ") || "—"}</dd>
              </div>
            </dl>

            <div className="fm-receipt-table-wrap">
              <table className="fm-receipt-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Fee Category / Description</th>
                    <th>Payment Mode & Reference</th>
                    <th className="text-right">Amount Paid</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>1</td>
                    <td>{receipt?.feeCategory || receipt?.planName || "Unavailable"}</td>
                    <td>
                      {receipt?.paymentMode || "Unavailable"}
                      {receipt?.transactionReference && receipt.transactionReference !== "Cash payment" ? ` · Ref: ${receipt.transactionReference}` : ""}
                    </td>
                    <td className="text-right">
                      <strong>{amountLabel}</strong>
                    </td>
                  </tr>
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan="3">Total Received</td>
                    <td className="text-right">{amountLabel}</td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <div className="fm-receipt-words-box">
              <strong>Amount in Words:</strong>
              <span>{amountWords}</span>
            </div>

            <div className="fm-collect-calc-strip" style={{ marginBottom: 16 }}>
              <div className="fm-collect-calc-item">
                <span>Amount Paid</span>
                <strong style={{ color: "#059669" }}>{amountLabel}</strong>
              </div>
              <div className="fm-collect-calc-item">
                <span>Payment Mode</span>
                <strong>{receipt?.paymentMode || "Unavailable"}</strong>
              </div>
              <div className="fm-collect-calc-item">
                <span>{balanceName}</span>
                <strong aria-live="polite" style={{ color: balanceVal === null ? undefined : balanceVal > 0 ? "#b45309" : "#059669" }}>{balanceLabel}</strong>
                {needsBalance && !balanceLoading && balanceVal === null && <button type="button" className="erp-btn erp-btn--secondary" onClick={() => setBalanceAttempt(value => value + 1)}>Retry balance</button>}
              </div>
            </div>

            <div className="fm-receipt-footer-grid">
              <div className="fm-receipt-barcode-box">
                <div className="fm-receipt-barcode" aria-hidden="true" />
                <span className="fm-receipt-barcode-text">VERIFIED · {receiptNum}</span>
              </div>
              <div className="fm-receipt-signature">
                <div>Authorized Signatory / Cashier</div>
                <small style={{ color: "#64748b" }}>{receipt?.issuedByName || "Unavailable"}</small>
              </div>
            </div>
          </div>
        </div>
      </SharedFeeDialog>
    );
  }

  // ==========================================================================
  // CASHIER IN-ROW COLLECT PAYMENT MODAL
  // ==========================================================================
  function CollectPaymentModal({ student, academic, onClose, onSuccess }) {
    const { canAction } = useScreenAccess();
    const paymentProgress = useRef({});
    const [amount, setAmount] = useState(String(student.balance || ""));
    const [paymentMode, setPaymentMode] = useState("CASH");
    const [paymentDate, setPaymentDate] = useState(feeToday());
    const [reference, setReference] = useState("");
    const [remarks, setRemarks] = useState("");
    const [studentDues, setStudentDues] = useState([]);
    const [selectedDueId, setSelectedDueId] = useState(student.studentFeeId || "");
    const [loadingDues, setLoadingDues] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
      let active = true;
      if (student.id) {
        setLoadingDues(true);
        feeCollectionApi
          .allPending({ studentId: student.id })
          .then((dues) => {
            if (!active) return;
            const items = dues || [];
            setStudentDues(items);
            if (items.length > 0) {
              setSelectedDueId(items[0].studentFeeId);
              const rawBal = feePrincipalBalance(items[0]);
              const defaultBal = student.studentOutstandingBalance != null
                ? Math.max(0, Math.min(rawBal, Number(student.studentOutstandingBalance)))
                : rawBal;
              setAmount(String(defaultBal));
            }
          })
          .catch(reason => { if (active) setError(reason.message || 'Unable to load outstanding installments. Please reopen this payment to retry.'); })
          .finally(() => {
            if (active) setLoadingDues(false);
          });
      }
      return () => {
        active = false;
      };
    }, [student.id, student.balance]);

    const activeDue = studentDues.find((d) => String(d.studentFeeId) === String(selectedDueId));
    const rawMaxBalance = activeDue ? feePrincipalBalance(activeDue) : 0;
    const maxBalance = student.studentOutstandingBalance != null
      ? Math.max(0, Math.min(rawMaxBalance, Number(student.studentOutstandingBalance)))
      : rawMaxBalance;
    const numAmount = Number(amount) || 0;
    const balanceAfter = Math.max(0, maxBalance - numAmount);

    const handleSubmit = async (e) => {
      e?.preventDefault();
      if (!canAction("/fees", "create") && !canAction("/fees", "edit")) { setError("You do not have permission to collect payments."); return; }
      if (submitting) return;
      setError("");

      if (loadingDues || !activeDue) {
        setError('Load and select an outstanding installment before collecting payment.');
        return;
      }
      if (!validFeeDate(paymentDate) || paymentDate > feeToday()) {
        setError('Enter a valid payment date on or before today.');
        return;
      }
      if (!validFeeHeadAmount(amount)) {
        setError('Enter a positive payment amount with at most two decimal places.');
        return;
      }

      const targetFeeId = selectedDueId || activeDue?.studentFeeId || student.studentFeeId;
      if (!targetFeeId) {
        setError("No valid assigned fee installment found for this student. Please ensure fees are assigned before collecting payments.");
        return;
      }
      if (maxBalance <= 0) {
        setError("This student has no outstanding fee balance to collect.");
        return;
      }
      if (numAmount <= 0) {
        setError("Please enter a valid payment amount greater than zero.");
        return;
      }
      if (numAmount > maxBalance) {
        setError(`Payment amount cannot exceed the outstanding balance of ${feeMoney(maxBalance)}.`);
        return;
      }
      if (paymentMode !== "CASH" && !reference.trim()) {
        setError("Please enter transaction reference / cheque / UPI reference.");
        return;
      }

      setSubmitting(true);
      try {
        const payload = {
          studentFeeId: Number(targetFeeId),
          feeAmount: numAmount,
          fineAmount: 0,
          paymentMode,
          transactionReference: reference.trim() || null,
          paymentDate: paymentDate || feeToday(),
          remarks: remarks.trim() || undefined,
        };
        const receipt = await collectVerifiedPayment(feeCollectionApi.collect, payload, paymentProgress.current, academic.selectedCollegeId);
        showSuccess('Payment acknowledged by the server.');
        onSuccess(receipt, student);
      } catch (err) {
        setError(err.message || "Failed to record payment. Please check network and try again.");
      } finally {
        setSubmitting(false);
      }
    };

    return (
      <FeeDialog
        title={`Collect Payment — ${student.name}`}
        busy={submitting}
        close={onClose}
        footer={
          <>
            <button type="button" className="erp-btn erp-btn--secondary" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
            <button
              type="button"
              className="erp-btn fm-collect-action"
              onClick={handleSubmit}
              disabled={submitting || loadingDues || !activeDue || !Number.isFinite(numAmount) || numAmount <= 0 || numAmount > maxBalance || maxBalance <= 0}
            >
              <FiCheck /> {submitting ? "Processing..." : `Collect ${numAmount > 0 ? feeMoney(numAmount) : "Payment"}`}
            </button>
          </>
        }
      >
        <div className="fm-collect-modal">
          {error && <div className="fm-error-banner" role="alert">{error}</div>}

          {/* Student Summary Strip */}
          <div className="fm-collect-student-summary">
            <div className="fm-collect-student-info">
              <h3>{student.name}</h3>
              <p>
                {student.roll} · {student.courseName || "Program"} ({student.branchName || "Branch"}) · {student.batch}
              </p>
            </div>
            <div className="fm-collect-student-kpis">
              <div className="fm-collect-student-kpi">
                <small>Total Assigned</small>
                <strong>{reportedMoney(student.totalFee)}</strong>
              </div>
              {Number(student.approvedReimbursement || 0) > 0 && (
                <>
                  <div className="fm-collect-student-kpi">
                    <small>Approved Reimbursement</small>
                    <strong style={{ color: "#1d4ed8" }}>− {feeMoney(student.approvedReimbursement)}</strong>
                  </div>
                  <div className="fm-collect-student-kpi">
                    <small>Student-funded Fee</small>
                    <strong>{reportedMoney(student.studentFundedFee)}</strong>
                  </div>
                </>
              )}
              <div className="fm-collect-student-kpi">
                <small>Paid So Far</small>
                <strong style={{ color: "#059669" }}>{reportedMoney(student.paid)}</strong>
              </div>
              <div className="fm-collect-student-kpi fm-highlight-balance">
                <small>Student Payable Balance</small>
                <strong>{feeMoney(maxBalance)}</strong>
              </div>
            </div>
          </div>

          {/* Dues Breakdown Selector */}
          {studentDues.length > 1 && (
            <label className="fs-field">
              <span>Select Installment / Fee Item <b className="required-mark">*</b></span>
              <ProjectSelect
                value={selectedDueId}
                onChange={(e) => {
                  setSelectedDueId(e.target.value);
                  const selected = studentDues.find((d) => String(d.studentFeeId) === String(e.target.value));
                  if (selected) {
                    const raw = feePrincipalBalance(selected);
                    const capped = student.studentOutstandingBalance != null
                      ? Math.max(0, Math.min(raw, Number(student.studentOutstandingBalance)))
                      : raw;
                    setAmount(String(capped));
                  }
                }}
              >
                {studentDues.map((d) => (
                  <option key={d.studentFeeId} value={d.studentFeeId}>
                    {academic.semesters?.find(s => String(s.semesterId || s.id) === String(d.semesterId))?.semesterName || d.semesterName || "Semester not reported"} · {d.feeCategory || "Academic"} · Installment {d.installmentNumber || "—"} — Due: {reportedMoney(d.balanceAmount)} (Due Date: {date(d.dueDate)})
                  </option>
                ))}
              </ProjectSelect>
            </label>
          )}

          {/* Payment Form Fields */}
          <div className="fm-collect-form-grid">
            <label className="fs-field">
              <span>
                Amount to Collect (₹) <b className="required-mark">*</b>
              </span>
              <input
                type="number"
                min="0.01"
                max={maxBalance}
                step="0.01"
                placeholder="Enter amount"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                disabled={submitting}
                autoFocus
              />
              <div className="fm-quick-presets">
                <button
                  type="button"
                  className="fm-preset-btn"
                  onClick={() => setAmount(String(maxBalance))}
                  disabled={submitting}
                >
                  Pay Full ({feeMoney(maxBalance)})
                </button>
                {maxBalance > 1000 && (
                  <button
                    type="button"
                    className="fm-preset-btn"
                    onClick={() => setAmount(String(Math.round(maxBalance / 2)))}
                    disabled={submitting}
                  >
                    Pay Half ({feeMoney(Math.round(maxBalance / 2))})
                  </button>
                )}
              </div>
            </label>

            <label className="fs-field">
              <span>Payment Mode <b className="required-mark">*</b></span>
              <ProjectSelect value={paymentMode} onChange={(e) => setPaymentMode(e.target.value)} disabled={submitting}>
                <option value="CASH">Cash</option>
                <option value="UPI">UPI / QR Code</option>
                <option value="CARD">Credit / Debit Card</option>
                <option value="BANK_TRANSFER">Bank Transfer (NEFT/RTGS/IMPS)</option>
                <option value="CHEQUE">Cheque / Demand Draft</option>
              </ProjectSelect>
            </label>

            <label className="fs-field">
              <span>Payment Date <b className="required-mark">*</b></span>
              <input
                type="date"
                value={paymentDate}
                max={feeToday()}
                onChange={(e) => setPaymentDate(e.target.value)}
                disabled={submitting}
              />
            </label>

            <label className="fs-field">
              <span>
                Transaction Ref / Cheque No {paymentMode !== "CASH" && <b className="required-mark">*</b>}
              </span>
              <input
                type="text"
                placeholder={paymentMode === "CASH" ? "Optional for cash" : "e.g. UTR / Txn ID / Cheque #"}
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                disabled={submitting}
              />
            </label>

            <label className="fs-field full-span">
              <span>Remarks / Note</span>
              <input
                type="text"
                placeholder="Optional notes or receipt remark"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                disabled={submitting}
              />
            </label>
          </div>

          {/* Payment Calculation Strip */}
          <div className="fm-collect-calc-strip">
            <div className="fm-collect-calc-item">
              <span>Current Outstanding</span>
              <strong style={{ color: "#b45309" }}>{feeMoney(maxBalance)}</strong>
            </div>
            <div className="fm-collect-calc-item">
              <span>Amount Being Paid</span>
              <strong style={{ color: "#1d4ed8" }}>{feeMoney(numAmount)}</strong>
            </div>
            <div className="fm-collect-calc-item">
              <span>Balance After Payment</span>
              <strong style={{ color: balanceAfter > 0 ? "#b45309" : "#059669" }}>
                {feeMoney(balanceAfter)}
              </strong>
            </div>
          </div>
        </div>
      </FeeDialog>
    );
  }

  // ==========================================================================
  // STUDENT FEE DETAILS MODAL
  // ==========================================================================
  function StudentFeeDetailsModal({ student, academic, onClose, onCollect, onOpenReceipt, onRefreshDirectory, keepOpenForCollection = false }) {
    const { canAction } = useScreenAccess();
    const [loading, setLoading] = useState(true);
    const [details, setDetails] = useState({ dues: [], payments: [], structure: null, reimbursement: null });
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(0);
    const [showGovtForm, setShowGovtForm] = useState(false);
    const [govtAmount, setGovtAmount] = useState('');
    const [govtRef, setGovtRef] = useState('');
    const [govtDate, setGovtDate] = useState(feeToday());
    const [govtRemarks, setGovtRemarks] = useState('');
    const [govtSaving, setGovtSaving] = useState(false);
    const [govtError, setGovtError] = useState('');
    useEffect(() => {
      let active = true;
      setLoading(true); setError('');
      Promise.allSettled([
        feeCollectionApi.allPending({ studentId: student.id }),
        feeCollectionApi.allHistory({ studentId: student.id }),
        student.admissionId ? apiEndpointsModule.studentFeeApi.getStructure(student.admissionId) : Promise.resolve(null),
        apiEndpointsModule.feeReimbursementApi.studentSummary({ collegeId: academic.selectedCollegeId, studentId: student.id }).catch(() => []),
      ]).then(([pending, history, structure, reimbRes]) => {
        if (!active) return;
        const failures = [pending, history].filter(result => result.status === 'rejected');
        if (failures.length) setError(failures.map(result => result.reason?.message || 'Unable to load fee records.').join(' '));
        const reimbRows = reimbRes?.status === 'fulfilled' && Array.isArray(reimbRes.value) ? reimbRes.value : [];
        const reimbursement = reimbRows.find(r => String(r.studentId) === String(student.id)) || reimbRows[0] || null;
        setDetails({ dues: pending.status === 'fulfilled' ? pending.value : [], payments: history.status === 'fulfilled' ? history.value.filter(row => !isDemoFeeRecord(row)) : [],
          structure: structure.status === 'fulfilled' ? structure.value : null, reimbursement, integrationUnavailable: structure.status === 'rejected' });
      }).finally(() => { if (active) setLoading(false); });
      return () => { active = false; };
    }, [student.id, student.admissionId, attempt, academic.selectedCollegeId]);
    const groups = semesterFeeGroups(details.dues);
    const outstanding = sumFeeRows(details.dues, 'balanceAmount');
    const collected = sumFeeRows(details.payments, 'feeAmount');
    const overdue = groups.reduce((sum, group) => sum + group.overdue, 0);
    const reimb = details.reimbursement;
    const totalAssignedFee = reimb?.totalAssignedFee ?? student.totalFee ?? (details.dues.length ? sumFeeRows(details.dues, 'payableAmount') : null);
    const approvedReimbursement = Number(reimb?.approvedReimbursement ?? student.approvedReimbursement ?? 0);
    const studentFundedFee = reimb?.studentFundedFee ?? student.studentFundedFee ?? (totalAssignedFee != null ? Math.max(0, Number(totalAssignedFee) - approvedReimbursement) : null);
    const studentBalance = reimb?.studentOutstandingBalance ?? student.studentOutstandingBalance ?? Math.max(0, outstanding - approvedReimbursement);
    const govtReceived = Number(reimb?.governmentReimbursementReceived ?? student.governmentReimbursementReceived ?? 0);
    const pendingGovt = Number(reimb?.pendingGovernmentReimbursement ?? student.pendingGovernmentReimbursement ?? 0);
    const paymentStatusLabel = reimb?.paymentStatus || student.status || 'Pending';
    const reimbursementId = reimb?.reimbursementId ?? student.reimbursementId;
    const semesterName = group => group.semesterName || academic.semesters?.find(row => String(row.semesterId || row.id) === String(group.semesterId))?.semesterName || academic.semesters?.find(row => String(row.semesterId || row.id) === String(group.semesterId))?.name || (group.semesterId ? 'Semester reference ' + group.semesterId : 'Semester not reported');
    const structure = details.structure;
    const components = structure?.feeComponents || structure?.academicFeePlan?.components || [];
    const installments = structure?.paymentSchedule || [];
    const handleSaveGovtReceipt = async (e) => {
      e.preventDefault();
      if (!reimbursementId || govtSaving) return;
      const amt = Number(govtAmount);
      if (!Number.isFinite(amt) || amt <= 0 || amt > pendingGovt) {
        setGovtError(`Enter an amount between 0.01 and ${pendingGovt}.`);
        return;
      }
      if (!govtRef.trim()) {
        setGovtError('Enter the government UTR / sanction receipt reference.');
        return;
      }
      setGovtSaving(true);
      setGovtError('');
      try {
        await apiEndpointsModule.feeReimbursementApi.recordGovernmentReceipt(reimbursementId, {
          collegeId: academic.selectedCollegeId,
          receivedAmount: amt,
          receiptReference: govtRef.trim(),
          receiptDate: govtDate || null,
          remarks: govtRemarks.trim() || null,
        });
        setShowGovtForm(false);
        setGovtAmount('');
        setGovtRef('');
        setGovtRemarks('');
        setAttempt(v => v + 1);
        onRefreshDirectory?.();
      } catch (err) {
        setGovtError(err?.message || 'Unable to record government reimbursement receipt.');
      } finally {
        setGovtSaving(false);
      }
    };
    return <SharedFeeDialog title={'Student Fee Profile — ' + student.name} onClose={onClose} maxWidth="1240px" className="fm-student-profile-dialog" showExport={false}
      footerActions={<>
        <button type="button" className="erp-btn erp-btn--secondary" onClick={onClose}>Close</button>
        {!loading && !error && reimbursementId && pendingGovt > 0 && (canAction("/fees", "create") || canAction("/fees", "edit")) && (
          <button type="button" className="erp-btn erp-btn--secondary" onClick={() => { setShowGovtForm(v => !v); setGovtAmount(String(pendingGovt)); setGovtError(''); }}>
            {showGovtForm ? 'Hide Govt Receipt' : 'Record Govt Receipt'}
          </button>
        )}
        {!loading && !error && studentBalance > 0 && (canAction("/fees", "create") || canAction("/fees", "edit")) && <button type="button" className="erp-btn fm-collect-action" onClick={() => { if (!keepOpenForCollection) onClose(); onCollect({ ...student, totalFee: totalAssignedFee, approvedReimbursement, studentFundedFee, studentOutstandingBalance: studentBalance, balance: studentBalance }); }}>Collect Payment</button>}
      </>}>
      <div className="fm-student-profile">
        <dl className="fm-student-facts">{[['Admission Number', student.admissionNumber || student.application], ['Student', student.name], ['Course / Branch', [student.courseName, student.branchName].filter(Boolean).join(' / ')], ['Admission Quota', structure?.quota || student.quota], ['Student Category', structure?.studentCategory || student.studentCategory], ['Batch', student.batch], ['Hall Ticket No', reimb?.hallTicketNo || student.hallTicketNo], ['Entrance Exam', reimb?.entranceExam || student.entranceExam]].map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value || 'Not reported'}</dd></div>)}</dl>
        {loading ? <p role="status">Loading student fee records…</p> : error ? <div role="alert" className="fm-error-banner">{error}<button type="button" className="erp-btn erp-btn--secondary" onClick={() => setAttempt(value => value + 1)}>Retry</button></div> : <>
          <section className="fm-profile-overview" aria-label="Fee summary">
            <div className="fm-profile-totals">{[
              ['Total Assigned Fee', totalAssignedFee],
              ['Approved Reimbursement', approvedReimbursement],
              ['Student-funded Fee', studentFundedFee],
              ['Student Payments Received', collected],
              ['Student Outstanding Balance', studentBalance],
              ['Govt Reimb. Received', govtReceived],
              ['Pending Govt Reimb.', pendingGovt],
              ['Overdue', details.dues.length ? overdue : null],
            ].map(([label,value]) => <div key={label}><small>{label}</small><strong>{reportedMoney(value)}</strong></div>)}</div>
            <p className="fm-data-note">Status: <strong>{paymentStatusLabel}</strong>{reimb?.reimbursementReferenceNo ? ` · Reimbursement Ref: ${reimb.reimbursementReferenceNo} (${reimb.verificationStatus})` : ''}. Student payments and government reimbursement receipts are tracked separately.</p>
            {showGovtForm && (
              <form onSubmit={handleSaveGovtReceipt} style={{ marginTop: '12px', padding: '12px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px', alignItems: 'end' }}>
                <label className="fs-field" style={{ margin: 0 }}>
                  <span>Govt Received Amount (₹)</span>
                  <input type="number" min="0.01" max={pendingGovt} step="0.01" value={govtAmount} onChange={e => setGovtAmount(e.target.value)} required />
                </label>
                <label className="fs-field" style={{ margin: 0 }}>
                  <span>Receipt / UTR Reference</span>
                  <input type="text" value={govtRef} onChange={e => setGovtRef(e.target.value)} placeholder="Sanction / UTR number" required />
                </label>
                <label className="fs-field" style={{ margin: 0 }}>
                  <span>Receipt Date</span>
                  <input type="date" value={govtDate} onChange={e => setGovtDate(e.target.value)} />
                </label>
                <label className="fs-field" style={{ margin: 0 }}>
                  <span>Remarks</span>
                  <input type="text" value={govtRemarks} onChange={e => setGovtRemarks(e.target.value)} placeholder="Optional" />
                </label>
                <button type="submit" className="erp-btn fm-collect-action" disabled={govtSaving}>{govtSaving ? 'Saving…' : 'Save Govt Receipt'}</button>
                {govtError && <div role="alert" style={{ gridColumn: '1 / -1', color: '#dc2626', fontSize: '12px' }}>{govtError}</div>}
              </form>
            )}
          </section>
          <section className="fm-profile-section" aria-labelledby="fm-profile-fees-title">
          <div className="fm-profile-section-heading"><h3 id="fm-profile-fees-title">Semester Fees</h3><span className="fm-profile-count">{groups.length} {groups.length === 1 ? 'semester' : 'semesters'}</span></div>
          <div className="fm-profile-table-wrap" role="region" aria-label="Semester fee obligations" tabIndex={0}>
          <table className="fm-profile-table"><thead><tr>{['Semester / Fee', 'Fee Amount', 'Paid', 'Balance', 'Due Date', 'Status'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead><tbody>
            {groups.map(group => <external0.Fragment key={group.key}><tr><th scope="row">{semesterName(group)}<small>{group.category}</small></th><td>{reportedMoney(group.amount)}</td><td>{reportedMoney(group.paid)}</td><td>{reportedMoney(group.balance)}</td><td>{date(group.dueDate)}</td><td>{group.status}</td></tr><tr><td colSpan={6}><details><summary>Installments and fee items ({group.rows.length})</summary><ul className="fm-obligation-list">{group.rows.map(row => <li key={row.studentFeeId}><strong>{row.feeCategory || 'Academic'} · {row.feeCode || 'Fee item'}</strong><span>Installment {row.installmentNumber || '—'} · Due {date(row.dueDate)}</span><span>Assigned {reportedMoney(row.payableAmount)} · Paid {reportedMoney(row.paidAmount)} · Balance {reportedMoney(row.balanceAmount)}</span></li>)}</ul></details></td></tr></external0.Fragment>)}
            {!groups.length && <tr><td colSpan={6}>No pending obligations returned. This does not confirm that no fees were assigned.</td></tr>}
          </tbody></table>
          </div>
          </section>
          {structure && <details className="fm-assignment-snapshot"><summary>Admission fee assignment — saved configuration</summary><p>Quota: {structure.quota || 'Not reported'} · Category: {structure.studentCategory || 'Not reported'}. This snapshot is shown separately from collection balances.</p>{components.length ? <ul>{components.map((row,index) => <li key={row.code || index}>{row.name || row.componentName || row.code}: {reportedMoney(row.amount)}</li>)}</ul> : <p>No component details returned.</p>}{installments.length > 0 && <ul>{installments.map((row,index) => <li key={row.number || index}>Installment {row.number || index + 1}: {reportedMoney(row.amount)} · {date(row.dueDate)}</li>)}</ul>}</details>}
          {details.integrationUnavailable && <p role="status">The admission fee configuration could not be loaded. Collection balances above are from the fee collection service.</p>}
          <section className="fm-profile-section" aria-labelledby="fm-profile-payments-title">
          <div className="fm-profile-section-heading"><div><h3 id="fm-profile-payments-title">Payment History & Receipts</h3><p>Confirmed payments recorded for this student.</p></div><ExportMenu title="Student payment history" filename={'student-payments-' + student.id} rows={details.payments} columns={[{label:'Receipt Number',value:'receiptNumber'},{label:'Date',value:'paymentDate'},{label:'Method',value:'paymentMode'},{label:'Fee',value:'feeAmount'},{label:'Fine',value:'fineAmount'},{label:'Total',value:'totalAmount'},{label:'Reference',value:'transactionReference'}]} /></div>
          <div className="fm-profile-table-wrap" role="region" aria-label="Payment history and receipts" tabIndex={0}>
          <table className="fm-profile-table"><thead><tr>{['Receipt Number','Payment Date','Method / Reference','Semester','Amount','Receipt'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead><tbody>{details.payments.map(payment => <tr key={payment.paymentId}><td>{payment.receiptNumber || 'Unavailable'}</td><td>{date(payment.paymentDate)}</td><td>{payment.paymentMode}<small>{payment.transactionReference || '—'}</small></td><td>{payment.semesterName || (payment.semesterId ? semesterName(payment) : 'Not reported')}</td><td>{reportedMoney(payment.totalAmount)}</td><td><button type="button" className="erp-btn erp-btn--secondary" disabled={!payment.receiptId} onClick={() => onOpenReceipt(payment, student)}>Receipt</button></td></tr>)}{!details.payments.length && <tr><td colSpan={6}>No confirmed payments returned.</td></tr>}</tbody></table>
          </div>
          </section>
        </>}
      </div>
    </SharedFeeDialog>;
  }

  function StudentFees({ academic, ledgers, assignments, masters, students = [], structures = [], view = "directory", feeManagementTabs = [], rosterLoading = false, rosterError = "" }) {
    const navigate = useNavigate();
    const location = useLocation();
    const activeView = view;

    const [query, setQuery] = useState("");
    const [academicYearId, setAcademicYearId] = useState(
      academic.selectedAcademicYearId || ""
    );
    const [courseId, setCourseId] = useState("");
    const [branchId, setBranchId] = useState("");
    const [semesterId, setSemesterId] = useState("");
    const [categoryFilter, setCategoryFilter] = useState("All");
    const [statusFilter, setStatusFilter] = useState(
      location.state?.status || "All"
    );

    const [serverRows, setServerRows] = useState([]);
    const [serverHistory, setServerHistory] = useState([]);
    const [serverReimbursements, setServerReimbursements] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    // Transaction Register State
    const [txQuery, setTxQuery] = useState("");
    const [txMode, setTxMode] = useState("");
    const [txFromDate, setTxFromDate] = useState("");
    const [txPage, setTxPage] = useState(1);
    const [txData, setTxData] = useState({ items: [], total: 0, totalPages: 1 });
    const [txLoading, setTxLoading] = useState(false);
    const [txError, setTxError] = useState("");

    // Action Modals State
    const [collectModalStudent, setCollectModalStudent] = useState(null);
    const [receiptModalData, setReceiptModalData] = useState(null);
    const [detailsModalStudent, setDetailsModalStudent] = useState(null);

    const fetchRecords = () => {
      let active = true;
      setLoading(true);
      setError("");
      Promise.allSettled([
        feeCollectionApi.allPending({}),
        feeCollectionApi.allHistory({}),
        apiEndpointsModule.feeReimbursementApi.studentSummary({ collegeId: academic.selectedCollegeId }).catch(() => []),
      ])
        .then(([pendingRes, historyRes, reimbRes]) => {
          if (!active) return;
          if (pendingRes.status === "fulfilled") {
            setServerRows(pendingRes.value || []);
          } else {
            setServerRows([]);
            setError(pendingRes.reason?.message || "Unable to load fee records. Please try again.");
          }
          if (historyRes.status === "fulfilled") {
            setServerHistory((historyRes.value || []).filter(row => !isDemoFeeRecord(row)));
          } else {
            setServerHistory([]);
            setError(historyRes.reason?.message || "Unable to load payment history.");
          }
          if (reimbRes?.status === "fulfilled" && Array.isArray(reimbRes.value)) {
            setServerReimbursements(reimbRes.value);
          } else {
            setServerReimbursements([]);
          }
        })
        .catch((reason) => {
          if (active) setError(reason.message || "Unable to load fee records. Please try again.");
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    };

    useEffect(() => {
      if (activeView !== "directory") return;
      return fetchRecords();
    }, [activeView, academic.selectedCollegeId]);

    // Aggregate only students in the selected college roster and merge fee reimbursement summary.
    const studentRows = useMemo(() => {
      const ids = new Set(students.map(row => String(row.id)));
      const accounts = studentFeeAccounts(students, serverRows.filter(row => ids.has(String(row.studentId))), serverHistory.filter(row => ids.has(String(row.studentId))));
      const byStudentId = new Map();
      const byAdmissionId = new Map();
      serverReimbursements.forEach((item) => {
        if (item.studentId != null) byStudentId.set(String(item.studentId), item);
        if (item.admissionId != null) byAdmissionId.set(String(item.admissionId), item);
      });
      return accounts.map((acc) => {
        const s = byStudentId.get(String(acc.id)) || (acc.admissionId != null ? byAdmissionId.get(String(acc.admissionId)) : null);
        if (!s) {
          return {
            ...acc,
            approvedReimbursement: 0,
            studentFundedFee: acc.totalFee,
            studentOutstandingBalance: acc.balance,
            governmentReimbursementReceived: 0,
            pendingGovernmentReimbursement: 0,
          };
        }
        const status = s.paymentStatus || acc.status;
        const statusSlug = status === 'Paid' ? 'paid' : (status === 'Partial' || status === 'Partially Paid') ? 'partial' : status === 'Fee Not Assigned' ? 'unassigned' : (status === 'Pending Govt' || status === 'Student Share Paid (Govt Pending)') ? 'pending' : acc.statusSlug;
        return {
          ...acc,
          reimbursementId: s.reimbursementId ?? null,
          reimbursementReferenceNo: s.reimbursementReferenceNo ?? null,
          verificationStatus: s.verificationStatus ?? null,
          hallTicketNo: s.hallTicketNo ?? acc.hallTicketNo,
          entranceExam: s.entranceExam ?? acc.entranceExam,
          totalFee: s.totalAssignedFee ?? acc.totalFee,
          approvedReimbursement: Number(s.approvedReimbursement || 0),
          studentFundedFee: s.studentFundedFee ?? acc.totalFee,
          paid: Number(s.studentPaymentsReceived ?? acc.paid ?? 0),
          studentOutstandingBalance: s.studentOutstandingBalance ?? acc.balance,
          balance: s.studentOutstandingBalance ?? acc.balance,
          governmentReimbursementReceived: Number(s.governmentReimbursementReceived || 0),
          pendingGovernmentReimbursement: Number(s.pendingGovernmentReimbursement || 0),
          status,
          statusSlug,
        };
      });
    }, [students, serverRows, serverHistory, serverReimbursements]);

    const filteredStudents = useMemo(() => {
      return studentRows.filter((st) => {
        const text = `${st.name} ${st.roll} ${st.application}`.toLowerCase();
        const matchesQuery = !query || text.includes(query.toLowerCase());
        const matchesCourse =
          !courseId ||
          String(st.courseId) === String(courseId) ||
          (st.courseName && masters.courses.find((c) => c.id === courseId)?.name === st.courseName);
        const matchesBranch =
          !branchId ||
          String(st.branchId) === String(branchId) ||
          (st.branchName && masters.branches.find((b) => b.id === branchId)?.name === st.branchName);
        const matchesSemester =
          !semesterId || st.semesterIds?.includes(String(semesterId));
        const matchesCategory = !categoryFilter || categoryFilter === "All" || st.rows.some(row => { const domain = /hostel/i.test(row.feeCategory || "") ? "Hostel" : /transport/i.test(row.feeCategory || "") ? "Transport" : "Academic"; return domain === categoryFilter; });
        const matchesStatus =
          !statusFilter || statusFilter === "All"
            ? true
            : st.status === statusFilter;
        const matchesYear = !academicYearId || String(st.academicYearId || "") === String(academicYearId) || st.rows.some(row => String(row.academicYearId || "") === String(academicYearId));
        return matchesQuery && matchesYear && matchesCourse && matchesBranch && matchesSemester && matchesCategory && matchesStatus;
      });
    }, [studentRows, query, academicYearId, courseId, branchId, semesterId, categoryFilter, statusFilter, masters]);

    // Financial Summary KPI metrics calculated from active filtered student records
    // Open receipt modal for a student
    const handleOpenReceipt = async (student, payment = null) => {
      try {
        let receiptId = payment ? payment.receiptId : student.receiptId;
        if (!receiptId && !payment) {
          const history = await feeCollectionApi.allHistory({ studentId: student.id });
          receiptId = history.find(row => !isDemoFeeRecord(row) && row.receiptId)?.receiptId;
        }
        if (!receiptId) throw new Error('An official receipt is unavailable for this payment.');
        const receipt = await feeCollectionApi.receipt(receiptId);
        setReceiptModalData({ receipt, student });
      } catch (reason) {
        showError(reason.message || 'Unable to verify the official receipt.');
      }
    };

    const fetchTransactions = () => {
      let active = true;
      setTxLoading(true);
      setTxError("");
      feeCollectionApi
        .history({
          collegeId: academic.selectedCollegeId,
          page: txPage,
          pageSize: 10,
          search: txQuery,
          paymentMode: txMode,
          fromDate: txFromDate,
        })
        .then((res) => {
          if (active) {
            const items = (res?.items || []).filter(row =>
              !isDemoFeeRecord(row) && (row.collegeId == null || String(row.collegeId) === String(academic.selectedCollegeId))
            );
            const removedFromPage = (res?.items || []).length - items.length;
            const total = Math.max(0, Number(res?.total || 0) - removedFromPage);
            setTxData({ ...(res || {}), items, total, totalPages: Math.max(1, Math.ceil(total / 10)) });
          }
        })
        .catch((reason) => {
          if (active) setTxError(reason.message || "Unable to load transaction register.");
        })
        .finally(() => {
          if (active) setTxLoading(false);
        });
      return () => {
        active = false;
      };
    };

    useEffect(() => {
      if (activeView === "transactions") {
        return fetchTransactions();
      }
    }, [activeView, txPage, txQuery, txMode, txFromDate, academic.selectedCollegeId]);

    const handleOpenTxReceipt = payment => handleOpenReceipt(
      { name: payment.studentName, roll: payment.studentCode, ...payment }, payment
    );

    const handlePaymentSuccess = (receipt, student) => {
      setCollectModalStudent(null);
      fetchRecords();
      if (activeView === "transactions") fetchTransactions();
      if (receipt) setReceiptModalData({ receipt, student });
      else showError('Payment recorded, but no receipt was returned. Open Payment History to retrieve the official receipt before collecting again.');
    };

    const paymentModes = [
      { id: "", name: "All Payment Modes" },
      { id: "CASH", name: "Cash" },
      { id: "UPI", name: "UPI" },
      { id: "NET_BANKING", name: "Net Banking" },
      { id: "CARD", name: "Debit / Credit Card" },
      { id: "CHEQUE", name: "Cheque" },
      { id: "DEMAND_DRAFT", name: "Demand Draft" },
    ];

    return (
      <div className={`fm-page-container ${activeView === "directory" ? "fm-student-fees-page" : ""}`}>
        {/* Page Header */}
        <FeePageHeading
          title="Student Fees"
          description={activeView === "transactions" ? "Review confirmed payments, transaction references, and official receipts." : "Manage student fee balances, collections, and receipts."}
          icon={activeView === "transactions" ? FiCreditCard : FiUsers}
        />
        <FeeWorkspaceTabs tabs={[
          { label: "Directory", to: "/fees/students", active: activeView === "directory", icon: FiUsers },
          { label: "Receipts", to: "/fees/students/receipts", active: activeView === "transactions", icon: FiFileText },
          { label: "Upload Fee Reimbursement List", to: "/fees/reimbursement", active: false, icon: FiUpload },
          { label: "Management Quota", to: "/fees/management-quota", active: false, icon: FiPieChart },
        ]} />

        {/* DIRECTORY VIEW: STUDENT TABLE */}
        {activeView === "directory" && (
          <>
            {/* Main Content Workspace */}
            <div className="fm-workspace">
              <div className="fm-workspace-heading">
                <div>
                  <h2>Student Fee Register</h2>
                  <p>Search students, inspect individual dues, track fee reimbursements, collect payments, and print receipts.</p>
                </div>
                <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                  <Link to="/fees/reimbursement" className="erp-btn erp-btn--secondary">Upload Fee Reimbursement List</Link>
                  <span className="fm-count-chip">{filteredStudents.length} Students</span>
                </div>
              </div>

              {/* Clean Horizontal Filter Toolbar */}
              <FilterPanel
                active={Boolean(
                  query ||
                    courseId ||
                    branchId ||
                    semesterId ||
                    (categoryFilter && categoryFilter !== "All") ||
                    (statusFilter && statusFilter !== "All")
                )}
                onClear={() => {
                  setQuery("");
                  setCourseId("");
                  setBranchId("");
                  setSemesterId("");
                  setCategoryFilter("All");
                  setStatusFilter("All");
                }}
              >
                <div className="course-toolbar">
                  <label className="course-search">
                    <FiSearch />
                    <input
                      type="text"
                      placeholder="Search student name, roll or admission no..."
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      aria-label="Search student fees"
                    />
                  </label>

                  <ProjectSelect
                    aria-label="Filter by Course"
                    value={courseId}
                    onChange={(e) => {
                      setCourseId(e.target.value);
                      setBranchId("");
                      setSemesterId("");
                    }}
                  >
                    <option value="">All Courses</option>
                    {masters.courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </ProjectSelect>

                  <ProjectSelect
                    aria-label="Filter by Branch"
                    value={branchId}
                    onChange={(e) => {
                      setBranchId(e.target.value);
                      setSemesterId("");
                    }}
                  >
                    <option value="">All Branches</option>
                    {masters.branches
                      .filter((b) => !courseId || String(b.courseId) === String(courseId))
                      .map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                  </ProjectSelect>

                  <ProjectSelect
                    aria-label="Filter by Semester"
                    value={semesterId}
                    onChange={(e) => setSemesterId(e.target.value)}
                  >
                    <option value="">All Semesters</option>
                    {masters.semesters
                      .filter(
                        (s) =>
                          (!courseId || String(s.courseId) === String(courseId)) &&
                          (!branchId || String(s.branchId) === String(branchId))
                      )
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                  </ProjectSelect>

                  <ProjectSelect
                    aria-label="Filter by Fee Category"
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                  >
                    <option value="All">All Categories</option>
                    <option value="Academic">Academic</option>
                    <option value="Hostel">Hostel</option>
                    <option value="Transport">Transport</option>
                  </ProjectSelect>

                  <ProjectSelect
                    aria-label="Filter by Payment Status"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                  >
                    <option value="All">All Statuses</option>
                    <option value="Paid">Paid</option>
                    <option value="Partially Paid">Partially Paid</option>
                    <option value="Pending">Pending</option>
                    <option value="Overdue">Overdue</option>
                    <option value="Balance Unavailable">Balance Unavailable</option>
                  </ProjectSelect>
                </div>
              </FilterPanel>

              {/* Student Fees Table */}
              <FeeTable
                wrapClassName="fm-student-accounts-table"
                keepTable
                loading={loading || rosterLoading}
                error={rosterError || error}
                rows={filteredStudents}
                rowKey={(st) => st.id}
                pageSize={10}
                columns={[
                  { label: "Admission Number", render: st => st.admissionNumber || "—" },
                  {
                    label: "Student Name",
                    render: (st) => (
                      <FeeIdentity
                        name={st.name}
                        detail={st.roll || st.admissionNumber || st.application || ""}
                      />
                    ),
                  },
                  {
                    label: "Course / Branch",
                    render: (st) => (
                      <div>
                        <span style={{ fontWeight: 600 }}>{st.courseName || "—"}</span>
                        <small className="fm-cell-sub">
                          {[st.branchName, st.semesterName || st.batch].filter(Boolean).join(" · ")}
                        </small>
                      </div>
                    ),
                  },
                  { label: "Admission Quota", render: st => st.quota || "—" },
                  { label: "Student Category", render: st => st.studentCategory || "—" },
                  {
                    label: "Total Assigned Fee",
                    align: "right",
                    render: (st) => st.totalFee == null ? "Unavailable" : feeMoney(st.totalFee),
                  },
                  {
                    label: "Approved Reimbursement",
                    align: "right",
                    render: (st) => (
                      <span style={{ color: st.approvedReimbursement > 0 ? "#1d4ed8" : "#64748b", fontWeight: st.approvedReimbursement > 0 ? 700 : 400 }}>
                        {feeMoney(st.approvedReimbursement || 0)}
                      </span>
                    ),
                  },
                  {
                    label: "Student-funded Fee",
                    align: "right",
                    render: (st) => st.studentFundedFee == null ? "Unavailable" : feeMoney(st.studentFundedFee),
                  },
                  {
                    label: "Student Payments Received",
                    align: "right",
                    render: (st) => (
                      <span style={{ color: "#059669", fontWeight: 700 }}>
                        {st.paid == null ? "Unavailable" : feeMoney(st.paid)}
                      </span>
                    ),
                  },
                  {
                    label: "Student Outstanding Balance",
                    align: "right",
                    render: (st) => (
                      <strong
                        style={{
                          color: st.balance > 0 ? "#b45309" : "#059669",
                          fontWeight: 800,
                        }}
                      >
                        {st.balance == null ? "Unavailable" : feeMoney(st.balance)}
                      </strong>
                    ),
                  },
                  {
                    label: "Govt Reimb. Received",
                    align: "right",
                    render: (st) => feeMoney(st.governmentReimbursementReceived || 0),
                  },
                  {
                    label: "Pending Govt Reimb.",
                    align: "right",
                    render: (st) => (
                      <span style={{ color: st.pendingGovernmentReimbursement > 0 ? "#7c3aed" : "#64748b", fontWeight: st.pendingGovernmentReimbursement > 0 ? 700 : 400 }}>
                        {feeMoney(st.pendingGovernmentReimbursement || 0)}
                      </span>
                    ),
                  },
                  {
                    label: "Payment Status",
                    render: (st) => (
                      <span className={`fm-badge fm-badge--${st.statusSlug}`}>
                        {st.status}
                      </span>
                    ),
                  },
                  {
                    label: "Actions",
                    align: "right",
                    render: (st) => (
                      <div className="fm-account-actions">
                        <TableActionButton
                          type="view"
                          title="View Details"
                          ariaLabel={`View fee details for ${st.name}`}
                          onClick={() => setDetailsModalStudent(st)}
                        />
                        {st.balance > 0 && st.status !== "Fee Not Assigned" ? (
                          <TableActionButton
                            type="collect"
                            icon={FiDollarSign}
                            title="Collect Payment"
                            ariaLabel={`Collect payment for ${st.name}`}
                            onClick={() => setCollectModalStudent(st)}
                          />
                         ) : null}
                        {st.paid > 0 ? (
                          <TableActionButton
                            type="receipt"
                            icon={FiPrinter}
                            title="Print Receipt"
                            ariaLabel={`Print receipt for ${st.name}`}
                            onClick={() => handleOpenReceipt(st)}
                          />
                         ) : null}
                      </div>
                    ),
                  },
                ]}
              />
            </div>
          </>
        )}

        {/* TRANSACTIONS VIEW: AUDIT REGISTER + FILTERS + RECEIPT ACTIONS */}
        {activeView === "transactions" && (
          <div className="fm-workspace">
            <div className="fm-workspace-heading">
              <div>
                <h2>Payment Register</h2>
                <p>Audit trail of all recorded student fee payments, receipts, and payment channels.</p>
              </div>
              <span className="fm-count-chip">{txData.total || txData.items?.length || 0} Records</span>
            </div>

            {/* Filter Toolbar for Transactions */}
            <FilterPanel
              className="fm-transaction-filter-panel"
              active={Boolean(txQuery || txMode || txFromDate)}
              actions={<button type="button" className="erp-btn erp-btn--primary" onClick={() => navigate("/fees/collection")}><FiPlus /> Collect Payment</button>}
              onClear={() => {
                setTxQuery("");
                setTxMode("");
                setTxFromDate("");
                setTxPage(1);
              }}
            >
              <div className="course-toolbar">
                <label className="course-search">
                  <FiSearch />
                  <input
                    type="text"
                    placeholder="Search receipt #, student name, roll no, transaction ref..."
                    value={txQuery}
                    onChange={(e) => {
                      setTxQuery(e.target.value);
                      setTxPage(1);
                    }}
                    aria-label="Search payment transactions"
                  />
                </label>

                <ProjectSelect
                  aria-label="Filter by Payment Mode"
                  value={txMode}
                  onChange={(e) => {
                    setTxMode(e.target.value);
                    setTxPage(1);
                  }}
                >
                  {paymentModes.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </ProjectSelect>

                <input
                  type="date"
                  aria-label="From Date"
                  value={txFromDate}
                  onChange={(e) => {
                    setTxFromDate(e.target.value);
                    setTxPage(1);
                  }}
                  title="From Date"
                />

              </div>
            </FilterPanel>

            {/* Transactions Table */}
            <FeeTable
              loading={txLoading}
              error={txError}
              rows={txData?.items || []}
              rowKey={(r) => r.paymentId || r.receiptId || r.receiptNumber}
              pageSize={10}
              columns={[
                {
                  label: "Receipt #",
                  render: (r) => (
                    <button
                      type="button"
                      className="fm-text-link"
                      onClick={() => handleOpenTxReceipt(r)}
                    >
                      {r.receiptNumber || "Number unavailable"}
                    </button>
                  ),
                },
                {
                  label: "Date",
                  render: (r) => date(r.paymentDate || r.issuedAt),
                },
                {
                  label: "Student",
                  render: (r) => (
                    <FeeIdentity name={r.studentName} detail={r.studentCode} />
                  ),
                },
                {
                  label: "Payment Method",
                  render: (r) => <FeePaymentMethod value={r.paymentMode} />,
                },
                {
                  label: "Transaction Ref",
                  render: (r) => r.transactionReference || "—",
                },
                {
                  label: "Amount",
                  align: "right",
                  render: (r) => (
                    <strong style={{ color: "#059669", fontWeight: 700 }}>
                      {feeMoney(r.totalAmount || r.feeAmount)}
                    </strong>
                  ),
                },
                {
                  label: "Status",
                  render: () => <FeeBadge value="Confirmed" />,
                },
                {
                  label: "Actions",
                  align: "right",
                  render: (r) => (
                    <button
                      type="button"
                      className="erp-btn erp-btn--secondary erp-btn--sm"
                      onClick={() => handleOpenTxReceipt(r)}
                      title="View and print official receipt"
                    >
                      <FiPrinter /> Receipt
                    </button>
                  ),
                },
              ]}
            />

            {txData?.totalPages > 1 && (
              <TablePagination
                currentPage={txPage}
                totalPages={txData.totalPages}
                onPageChange={setTxPage}
              />
            )}
          </div>
        )}

        {/* Collect Payment Modal */}
        {collectModalStudent && (
          <CollectPaymentModal
            student={collectModalStudent}
            academic={academic}
            onClose={() => setCollectModalStudent(null)}
            onSuccess={handlePaymentSuccess}
          />
        )}

        {/* Receipt Preview & Print Modal */}
        {receiptModalData && (
          <StudentReceiptModal
            receipt={receiptModalData.receipt}
            student={receiptModalData.student}
            academic={academic}
            onClose={() => setReceiptModalData(null)}
          />
        )}

        {/* Student Fee Details Modal */}
        {detailsModalStudent && (
          <StudentFeeDetailsModal
            student={detailsModalStudent}
            academic={academic}
            onClose={() => setDetailsModalStudent(null)}
            onCollect={(st) => setCollectModalStudent(st)}
            onOpenReceipt={(rec, st) => handleOpenReceipt(st, rec)}
            onRefreshDirectory={fetchRecords}
          />
        )}
      </div>
    );
  }

  // ==========================================================================
  // STUDENT FEE DETAILS (`/fees/accounts/:studentId` & `/fees/ledger/:id`)
  // ==========================================================================
  function StudentFeeDetails({ academic, state, students = [] }) {
    const { studentId, assignmentId } = useParams();
    const navigate = useNavigate();
    const resolvedId = studentId || state.assignments.find(row => row.id === assignmentId)?.student?.id;
    const student = students.find(row => String(row.id) === String(resolvedId)) || { id: resolvedId, name: 'Student ' + resolvedId };
    const [collect, setCollect] = useState(null);
    const [receipt, setReceipt] = useState(null);
    const [revision, setRevision] = useState(0);
    if (!resolvedId) return <p role="alert">The saved student reference is unavailable. <Link to="/fees/students">Back to Student Fees</Link></p>;
    const close = () => navigate('/fees/students');
    const openReceipt = async payment => {
      try { setReceipt(await feeCollectionApi.receipt(payment.receiptId)); }
      catch (reason) { showError(reason.message || 'Unable to load official receipt.'); }
    };
    return <>{!collect && !receipt && <StudentFeeDetailsModal key={revision} student={student} academic={academic} onClose={close} onCollect={setCollect} onOpenReceipt={openReceipt} keepOpenForCollection />}
      {collect && <CollectPaymentModal student={collect} academic={academic} onClose={() => setCollect(null)} onSuccess={saved => { setCollect(null); setRevision(value => value + 1); if (saved) setReceipt(saved); }} />}
      {receipt && <StudentReceiptModal receipt={receipt} student={student} academic={academic} onClose={() => setReceipt(null)} />}</>;
  }

  function AssignFeePlan({
    state,
    students,
    assignmentProgress,
  }) {
    const [assigning, setAssigning] = useState(false);
    const assignmentLock = useRef(false);
    const { canAction } = useScreenAccess();
    const navigate = useNavigate();
    const location = useLocation();
    const targetStudentId = location.state?.feeStudentId;
    const [selectedPlanId, setSelectedPlanId] = useState("");
    const [selectedStudents, setSelectedStudents] = useState([]);
    const [searchStudent, setSearchStudent] = useState("");
    const [replaceExisting, setReplaceExisting] = useState(false);
    const [replacementReason, setReplacementReason] = useState("");

    const publishedPlans = state.structures.filter(
      (s) =>
        s.status === "Published"
    );
    const plan = publishedPlans.find((p) => p.id === selectedPlanId);

    // Eligible students matching the selected plan
    const eligibleStudents = useMemo(() => {
      if (!plan) return [];
      return students.filter((s) => {
        const matchesPlan = matchesPublishedFeeScope(s, plan);
        const text = `${s.name} ${s.code} ${s.roll}`.toLowerCase();
        const matchesSearch =
          !searchStudent || text.includes(searchStudent.toLowerCase());
        return matchesPlan && matchesSearch && (!targetStudentId || String(s.id) === String(targetStudentId) || String(s.studentId) === String(targetStudentId));
      });
    }, [plan, students, searchStudent, targetStudentId]);

    const handleConfirm = async () => {
      if (assignmentLock.current || assigning || (!canAction('/fees','edit') && !canAction('/fees','create'))) return;
      const chosen = students.filter(student => matchesPublishedFeeScope(student, plan) && selectedStudents.includes(student.id));
      assignmentLock.current = true;
      setAssigning(true);
      try {
        if (replaceExisting && !canAction('/fees', 'edit')) throw new Error('Editing permission is required to replace an existing fee plan.');
        if (replaceExisting && !replacementReason.trim()) throw new Error('Enter a reason to replace an existing fee plan.');
        const saved = await assignPublishedStudentFees(plan, chosen, assignmentProgress.current, {
          replacementReason: replaceExisting ? replacementReason : '',
        });
        showSuccess('Backend confirmed fee assignments for ' + saved.length + ' students.');
        navigate('/fees/students');
      } catch (reason) { showError(reason.message); }
      finally { assignmentLock.current = false; setAssigning(false); }
    };

    return (
      <div className="fm-create-plan-container">
        <header className="fm-page-header">
          <div>
            <button
              type="button"
              className="fm-back-btn"
              onClick={() => navigate("/fees/students")}
            >
              <FiArrowLeft /> Back to Student Fees
            </button>
            <h1>Assign Fee Plan</h1>
            <p>Assign published fee plans to eligible student cohorts.</p>
          </div>
        </header>

        <div className="fm-form-surface">
          {/* Step 1: Select Fee Plan */}
          <section className="fm-form-section">
            <FeeSectionHeading number="01" title="Select Fee Plan" description="Choose the fee plan to assign." />

            <div className="fm-form-grid">
              <FeeSelect
                label="Fee Plan *"
                value={selectedPlanId}
                options={[
                  { id: "", name: "Select an active fee plan" },
                  ...publishedPlans.map((p) => ({
                    id: p.id,
                    name: `${p.name} · ${p.academicYearName} (₹${feeTotal(p)})`,
                  })),
                ]}
                onChange={(id) => {
                  setSelectedPlanId(id);
                  setReplaceExisting(false);
                  setReplacementReason("");
                  const selectedPlan = publishedPlans.find(p => String(p.id) === String(id));
                  setSelectedStudents(targetStudentId && selectedPlan ? students.filter(s => (String(s.id) === String(targetStudentId) || String(s.studentId) === String(targetStudentId)) && matchesPublishedFeeScope(s, selectedPlan)).map(s => s.id) : []);
                }}
              />
            </div>
          </section>

          {/* Step 2: Select Students */}
          {plan && (
            <section className="fm-form-section">
              <div className="fm-section-header">
                <h2>2. Select Students ({eligibleStudents.length} Eligible)</h2>
                <p>Pick students matching {plan.courseName} / {plan.branchName} / {plan.batch}.</p>
              </div>

              <div className="fm-search-bar" style={{ maxWidth: "400px", marginBottom: "16px" }}>
                <FiSearch />
                <input
                  type="text"
                  placeholder="Filter eligible students..."
                  value={searchStudent}
                  onChange={(e) => setSearchStudent(e.target.value)}
                />
              </div>

              <FeeTable
                rows={eligibleStudents}
                empty="No eligible students found matching this fee plan scope."
                columns={[
                  {
                    label: (
                      <input
                        type="checkbox"
                        aria-label="Select all matching students"
                        checked={
                          eligibleStudents.length > 0 &&
                          eligibleStudents.every(student => selectedStudents.includes(student.id))
                        }
                        onChange={(e) =>
                          setSelectedStudents(
                            e.target.checked ? [...new Set([...selectedStudents, ...eligibleStudents.map(s => s.id)])] : selectedStudents.filter(id => !eligibleStudents.some(s => s.id === id))
                          )
                        }
                      />
                    ),
                    render: (s) => (
                      <input
                        type="checkbox"
                        aria-label={"Select " + s.name}
                        checked={selectedStudents.includes(s.id)}
                        onChange={(e) =>
                          setSelectedStudents((prev) =>
                            e.target.checked
                              ? [...prev, s.id]
                              : prev.filter((id) => id !== s.id)
                          )
                        }
                      />
                    ),
                  },
                  { label: "Student Name", key: "name" },
                  { label: "Roll Number", key: "roll" },
                  { label: "Course", key: "courseName" },
                  { label: "Branch", key: "branchName" },
                  { label: "Batch", key: "batch" },
                  { label: "Category", render: (s) => s.studentCategory || s.category || "—" },
                ]}
              />
            </section>
          )}

          {/* Step 3: Review & Step 4: Confirm */}
          {plan && selectedStudents.length > 0 && (
            <section className="fm-form-section">
              <div className="fm-section-header">
                <h2>3. Review &amp; Confirm</h2>
              </div>
              <label>
                <input type="checkbox" checked={replaceExisting} disabled={assigning || !canAction('/fees', 'edit')} onChange={event => setReplaceExisting(event.target.checked)} />
                Replace different fee plans for eligible Draft or Registered admissions
              </label>
              {replaceExisting && <label>
                Reason for replacing existing plans
                <textarea value={replacementReason} maxLength={500} disabled={assigning} onChange={event => setReplacementReason(event.target.value)} />
              </label>}
              <div className="fm-summary-calculation">
                <div className="fm-calc-row">
                  <span>Selected Fee Plan</span>
                  <strong>{plan.name}</strong>
                </div>
                <div className="fm-calc-row">
                  <span>Fee Amount per Student</span>
                  <strong>{feeMoney(feeTotal(plan))}</strong>
                </div>
                <div className="fm-calc-row">
                  <span>Students Selected</span>
                  <strong>{selectedStudents.length}</strong>
                </div>
                <div className="fm-calc-total-row">
                  <span>Total Scheduled Charges</span>
                  <strong>{feeMoney(feeTotal(plan) * selectedStudents.length)}</strong>
                </div>
              </div>
            </section>
          )}
        </div>

        {plan && selectedStudents.length > 0 && (
          <footer className="fm-sticky-footer">
            <button
              type="button"
              className="erp-btn erp-btn--secondary"
              onClick={() => navigate("/fees/students")}
            >
              Cancel
            </button>
            <button
              type="button"
              className="erp-btn erp-btn--primary"
              onClick={handleConfirm}
              disabled={assigning || (replaceExisting && !replacementReason.trim()) || (!canAction('/fees', 'edit') && !canAction('/fees', 'create'))}
            >
              Confirm &amp; Assign to {selectedStudents.length} Students
            </button>
          </footer>
        )}
      </div>
    );
  }

  // ==========================================================================
  // ROOT WORKSPACE: ORCHESTRATOR FOR ALL 5 DESTINATIONS
  // ==========================================================================
  function FeeWorkspace() {
    const { canAction } = useScreenAccess()
    const academic = useAcademic();
    const navigate = useNavigate();
    const { pathname, search: routeSearch } = useLocation();
    const revisionOf = new URLSearchParams(routeSearch).get("revisionOf");
    const draftWrites = useRef(new Map());
    const assignmentProgress = useRef(new Map());

    const [state, setState] = useState(emptyFeeWorkspace);
    const [transitioningPlan, setTransitioningPlan] = useState(false);
    const [storageError, setStorageError] = useState("");
    const [livePlans,setLivePlans]=useState([]),[planError,setPlanError]=useState(''),[planLoading,setPlanLoading]=useState(true),[planAttempt,setPlanAttempt]=useState(0);
    const isStructureWorkspace=pathname.startsWith('/fees/structures') || /^\/fees\/assignments\/?$/.test(pathname);
    const feeCollege=academic.selectedCollegeId;
    useEffect(()=>{
      if(!isStructureWorkspace)return;
      let active=true;
      const load=async()=>{
        setPlanLoading(true);setPlanError('');setLivePlans([]);
        try{if(!feeCollege)throw new Error('Select a college to load its fee structures.');const rows=await loadAcademicPlans(feeCollege);if(active)setLivePlans(rows.filter(plan=>plan.feeStructureId && (!plan.collegeId || String(plan.collegeId)===String(feeCollege))).map(liveFeePlanRow));}
        catch(error){if(active)setPlanError(error.message || 'Unable to load fee structures.');}
        finally{if(active)setPlanLoading(false);}
      };load();return()=>{active=false;};
    },[isStructureWorkspace,feeCollege,planAttempt]);
    const [workspaceReady, setWorkspaceReady] = useState(false);
    const [students, setStudents] = useState([]);
    const [rosterError, setRosterError] = useState("");
    const [loading, setLoading] = useState(true);

    const [filter, setFilter] = useState({
      academicYearId: academic.selectedAcademicYearId || "",
      courseId: "",
      branchId: "",
      batch: "",
    });

    useEffect(() => {
      try {
        setState(readFeeWorkspace(academic.selectedCollegeId));
        setStorageError("");
      } catch (e) {
        setStorageError(e.message);
      } finally { setWorkspaceReady(true); }
    }, [academic.selectedCollegeId]);

    useEffect(() => {
      let active = true;
      setStudents([]); setLoading(true); setRosterError("");
      apiEndpointsModule.studentAdmissionApi
        .getAll({ collegeId: academic.selectedCollegeId })
        .then((rows) => {
          if (active) setStudents((rows || []).filter(row => row.studentId && String(row.collegeId) === String(academic.selectedCollegeId)).map(row => studentRecord({ ...row, admissionId: row.admissionId || row.id })));
        })
        .catch(reason => { if (active) setRosterError(reason.message || "Unable to load student admissions."); })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    }, [academic.selectedCollegeId]);

    const masters = {
      years: activeFeeYearOptions(academic.academicYears || []),
      courses: (academic.courses || []).map((c) => ({
        ...c,
        id: String(c.courseId || c.id),
        name: c.courseName || c.name,
      })),
      branches: (academic.branches || []).map((b) => ({
        id: String(b.branchId || b.id),
        name: b.branchName || b.name,
        courseId: String(b.courseId || ""),
      })),
      semesters: (academic.semesters || []).map((s) => ({
        id: String(s.semesterId || s.id),
        name: s.semesterName || s.name,
        courseId: String(s.courseId || ""),
        branchId: String(s.branchId || ""),
        academicYearId: String(s.academicYearId || ""),
      })),
      batches: [
        ...new Set([
          ...students.map((s) => s.batch).filter(Boolean),
          ...state.structures.map((s) => s.batch).filter(Boolean),
        ]),
      ],
      batchScopes: students.map(({ academicYearId, courseId, branchId, batch }) => ({
        academicYearId,
        courseId,
        branchId,
        batch,
      })),
      categories: ["Convener", "Management", "NRI", "Lateral Entry"],
    };

    const ledgers = []; // Financial rows are loaded from backend fee APIs only.

    const feeManagementTabs = [
      ['Overview','overview'],['Fee Types','types'],['Fee Structure','structures'],['Student Fees','students'],['Fee Reimbursement','reimbursement'],['Management Quota','management-quota']
    ].map(([label,path]) => ({label,to:'/fees/' + path,active:pathname === '/fees/' + path || pathname.startsWith('/fees/' + path + '/')}));


    const mutationRoute = /\/(create|edit|assignments|collection)(\/|$)/.test(pathname)
    if (mutationRoute && !canAction('/fees','edit') && !canAction('/fees','create')) return <DashboardLayout><p role="alert">You do not have permission to change fee records.</p><Link to="/fees/students">Back to Student Fees</Link></DashboardLayout>
    return (
      <DashboardLayout>
        <main className="fs-page fm-page">
          {pathname !== '/fees/registers' && <Link className="erp-btn erp-btn--secondary" to="/fees/registers">Finance registers</Link>}
          <FeeRequestState loading={!workspaceReady} error={storageError}>
          <Routes>
            <Route path="types" element={<FeeTypesConfiguration feeManagementTabs={feeManagementTabs} />} />
            <Route path="reports" element={<Navigate to="/fees/overview" replace />} />
            <Route path="payments" element={<Navigate to="/fees/students/receipts" replace />} />
            <Route path="receipts" element={<Navigate to="/fees/students/receipts" replace />} />
            <Route path="dues" element={<Navigate to="/fees/students" replace state={{ status: "Overdue" }} />} />
            <Route index element={<Navigate to="/fees/structures" replace />} />

            {/* Kept as a redirect for existing bookmarks; the workspace has no overview tab. */}
            <Route path="overview" element={<Navigate to="/fees/structures" replace />} />

            {/* 2. FEE PLANS */}
            <Route
              path="structures"
              element={
                <FeeStructureConfiguration
                  feeManagementTabs={feeManagementTabs}
                  masters={masters}
                  state={state}
                  workflow={{ rows: livePlans, assignments: state.assignments, loading:planLoading,error:planError,retry:()=>setPlanAttempt(value=>value+1),
                    transitioning: transitioningPlan,
                    transition: async (id, status) => {
                      if (!canAction('/fees','edit')) return showError('You do not have permission to change fee plans.');
                      if (transitioningPlan) return;
                      setTransitioningPlan(true);
                      try {
                        if (status === "Approved" || status === "Published") {
                          const current = await apiEndpointsModule.academicFeePlanApi.get(id, academic.selectedCollegeId);
                          const target = status.toUpperCase();
                          const action = target === "APPROVED" ? "approve" : "publish";
                          const saved = String(current.status).toUpperCase() === target
                            ? current
                            : await apiEndpointsModule.academicFeePlanApi.transition(id, academic.selectedCollegeId, action, current.revision);
                          if(!saved?.revision || String(saved.status).toUpperCase() !== target)throw new Error(`The fee plan ${target === "APPROVED" ? "approval" : "publication"} was not confirmed. Refresh before retrying.`);
                          setPlanAttempt(value=>value+1);
                          showSuccess(target === "APPROVED" ? "Fee plan approved." : "Fee plan published and available for Student Admission.");
                        } else if (/^[1-9]\d*$/.test(String(id))) {
                          const actions = { "Pending Approval": "submit", Draft: "return-to-draft", Archived: "archive" };
                          const current = await apiEndpointsModule.academicFeePlanApi.get(id, academic.selectedCollegeId);
                          const target = { "Pending Approval": "SUBMITTED", Draft: "DRAFT", Archived: "ARCHIVED" }[status];
                          const saved = current.status === target ? current : await apiEndpointsModule.academicFeePlanApi.transition(id, academic.selectedCollegeId, actions[status], current.revision);
                          if(!saved?.revision)throw new Error("The fee plan revision was not confirmed. Refresh before retrying.");
                          setPlanAttempt(value=>value+1);
                        } else { throw new Error("Save this draft through the backend workflow before changing its status."); }
                      } catch (reason) { showError(reason.message); }
                      finally { setTransitioningPlan(false); }
                    },
                  }}
                />
              }
            />
            <Route
              path="components"
              element={<Navigate to="/fees/structures" replace />}
            />
            <Route
              path="structures/create"
              element={!canAction("/fees","create") ? <p role="alert">You do not have permission to create fee plans.</p> : revisionOf ? (() => {
                const parent = livePlans.find(plan=>plan.id===revisionOf);
                if(planLoading || planError)return <FeeRequestState loading={planLoading} error={planError}/>;
                if(!canAction("/fees","create") || !parent || !["Published","Archived"].includes(parent.status))return <p role="alert">Select a published or archived plan to revise.</p>;
                return <CreateAcademicFeePlan key={feeCollege+":revision:"+parent.id} value={parent} collegeId={feeCollege} masters={masters} components={state.components} close={()=>navigate("/fees/structures")} save={async(form)=>{
                  const key=feeCollege+":revision:"+parent.id;
                  if(!draftWrites.current.has(key))draftWrites.current.set(key,{});
                  await updateAcademicFeeDraft(apiEndpointsModule.academicFeePlanApi,parent,form,feeCollege,{revision:true,progress:draftWrites.current.get(key)});
                  draftWrites.current.delete(key);setPlanAttempt(value=>value+1);navigate("/fees/structures");
                }}/>;
              })() :
                <CreateAcademicFeePlan
                  key={`${pathname}:${academic.selectedCollegeId}`}
                  collegeId={academic.selectedCollegeId}
                  value={{
                    ...newFeeStructure(filter.academicYearId),
                    academicYearName:
                      masters.years.find((y) => y.id === String(filter.academicYearId))
                        ?.name || "",
                  }}
                  masters={masters}
                  components={state.components}
                  students={students}
                  close={() => navigate("/fees/structures")}
                  save={(form, status, configurations, savedPlans) => {
                    if(!savedPlans.every(plan=>plan.feeStructureId))throw new Error("The backend did not confirm all fee plan identities.");
                    setPlanAttempt(value=>value+1);
                    navigate("/fees/structures");
                  }}
                />
              }
            />
            <Route path="structures/:structureId/edit" element={(() => {
              const original=livePlans.find(plan=>plan.id===pathname.split('/')[3]);
              if(planLoading || planError)return <><FeeRequestState loading={planLoading} error={planError}/>{planError && <button type="button" onClick={()=>setPlanAttempt(value=>value+1)}>Retry fee structures</button>}</>;
              if(!original || original.status!=='Draft' || !canAction('/fees','edit'))return <p role="alert">Only a saved draft can be edited. <Link to="/fees/structures">Back to fee structures</Link></p>;
              return <CreateAcademicFeePlan key={pathname+':'+feeCollege} collegeId={feeCollege} value={original} masters={masters} components={state.components} students={students} close={()=>navigate('/fees/structures')} save={async(form,status)=>{
                if(status!=='Draft')throw new Error('Save the draft first, then submit it from the fee structure directory.');
                const key=feeCollege+":draft:"+original.id+":"+original.backendRevision;
                if(!draftWrites.current.has(key))draftWrites.current.set(key,{});
                await updateAcademicFeeDraft(apiEndpointsModule.academicFeePlanApi,original,form,feeCollege,{progress:draftWrites.current.get(key)});
                setPlanAttempt(value=>value+1);showSuccess('Fee draft saved.');navigate('/fees/structures');
              }}/>;
            })()}/>
            <Route path="structures/:structureId/view" element={<FeeStructureConfiguration viewPlan workflow={{ rows: livePlans, assignments: state.assignments,loading:planLoading,error:planError,retry:()=>setPlanAttempt(value=>value+1) }} />} />
            {["hostel", "transport"].map((type) => (
              <Route key={type} path={`structures/${type}`}><Route path=":facilityId/view" element={<FeeStructureConfiguration facilityType={type} viewPlan />} />
                <Route
                  path="create"
                  element={<FeeStructureConfiguration facilityType={type} />}
                />
                <Route
                  path=":facilityId/edit"
                  element={<FeeStructureConfiguration facilityType={type} />}
                />
              </Route>
            ))}

            {/* 3. STUDENT FEES */}
            {[["students", "directory"], ["students/receipts", "transactions"]].map(([path, view]) => <Route
              key={path}
              path={path}
              element={
                <StudentFees
                  key={academic.selectedCollegeId}
                  view={view}
                  academic={academic}
                  ledgers={ledgers}
                  assignments={state.assignments}
                  masters={masters}
                  students={students}
                  rosterLoading={loading}
                  rosterError={rosterError}
                  structures={state.structures}
                  feeManagementTabs={feeManagementTabs}
                />
              }
            />)}
            <Route
              path="accounts/:studentId"
              element={
                <StudentFeeDetails
                  key={academic.selectedCollegeId}
                  academic={academic}
                  state={state}
                  ledgers={ledgers}
                  students={students}
                />
              }
            />
            <Route
              path="ledger/:assignmentId"
              element={
                <StudentFeeDetails
                  key={academic.selectedCollegeId}
                  academic={academic}
                  state={state}
                  ledgers={ledgers}
                  students={students}
                />
              }
            />
            <Route
              path="assignments"
              element={planLoading || planError ? <><FeeRequestState loading={planLoading} error={planError}/>{planError && <button type="button" onClick={()=>setPlanAttempt(value=>value+1)}>Retry fee plans</button>}</> :
                <AssignFeePlan
                  key={`${feeCollege}:${academic.selectedAcademicYearId}`}
                  state={{ ...state, structures: livePlans }}
                  students={students}
                  assignmentProgress={assignmentProgress}
                />
              }
            />
            <Route
              path="reimbursement"
              element={
                <div className="fm-page-container">
                  <FeeWorkspaceTabs tabs={feeManagementTabs} />
                  <FeeReimbursementUpload
                    key={academic.selectedCollegeId || 'none'}
                    collegeId={academic.selectedCollegeId}
                    canCreate={canAction('/fees', 'create')}
                    canEdit={canAction('/fees', 'edit')}
                    canExport={canAction('/fees', 'export')}
                  />
                </div>
              }
            />
            <Route
              path="management-quota"
              element={<ManagementQuotaDashboard />}
            />
            <Route path="scholarships" element={<Navigate to="/fees/reimbursement" replace />} />
            <Route path="student-lookup" element={<Navigate to="/fees/reimbursement" replace />} />
            <Route path="concessions" element={<Navigate to="/fees/reimbursement" replace />} />
            {/* Payment receipts and overdue installments are available from each student's fee profile. */}
            <Route
              path="collection"
              element={<ServerFeeCollection page="collection" academic={academic} configuration={state} />}
            />
            <Route path="refunds" element={<Navigate to="/fees/students" replace />} />

            <Route path="*" element={<Navigate to="/fees/overview" replace />} />
          </Routes>
          </FeeRequestState>
        </main>
      </DashboardLayout>
    );
  }

  function FeeManagement() {
    return (
      <Routes>
        <Route path="registers" element={<DashboardLayout><Link to="/fees/structures">Back to fees</Link><FinanceRegisters /></DashboardLayout>} />
        <Route path="legacy" element={<Navigate to="/fees/structures" replace />} />
        <Route path="*" element={<FeeWorkspace />} />
      </Routes>
    );
  }

  return {
    get default() {
      return FeeManagement;
    },
    get StudentFees() {
      return StudentFees;
    },
    get FeeWorkspace() {
      return FeeWorkspace;
    },
  };
})();

// Re-export the primary modules
export const FeeStructureWizard = FeeStructureWizardModule.default;
export const FeeStructure = FeeStructureModule.default;
export const ServerFeeCollection = ServerFeeCollectionModule.default;
export const FeeManagement = FeeManagementModule.default;

export default FeeManagement;

function structureDraftAssigned(state, id) {
  return state.assignments.some(a => a.structureId === id || a.structure?.id === id)
}
function structureDraftDeleteBlocked(state, id) {
  const s = state.structures.find(s => s.id === id)
  if (!s) return 'Fee structure not found.'
  if (s.status !== 'Draft') return 'Only drafts can be deleted.'
  if (structureDraftAssigned(state, id)) return 'Drafts with student assignments cannot be deleted.'
  if (state.structures.some(s => s.parentId === id)) return 'Drafts referenced by revisions cannot be deleted.'
  return ''
}
function deleteStructureDraft(state, id) {
  const reason = structureDraftDeleteBlocked(state, id)
  if (reason) throw new Error(reason)
  return { ...state, structures: state.structures.filter(s => s.id !== id) }
}
function StructureRowActions() {}

