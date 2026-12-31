import { COURSE_DEPARTMENT, NON_COURSE_DEPARTMENT, departmentTypeOf, departmentTypeLabels, unitTypeOf, unitTypeLabels } from '../../utils/departmentType'
import CollegeProfileView from '../settings/CollegeProfile.jsx'
import CollegeProfileEditor from '../settings/CollegeProfileEditor.jsx'
import { calculateCompletion, completionSchemas, departmentDirectoryCompletion } from '../../utils/recordCompletion'
import { CompletionSummary, ProgressiveFormFooter, ResumeSetupAction, completionColumn } from '../../components/RecordCompletion'
import SectionsRoomsHeader from '../../components/SectionsRoomsHeader'
import { accessGovernance } from '../../services/accessGovernanceService'
import { deleteCollege, deleteDepartment, generateNextAcademicYear } from '../../auth/collegeApi'
import ViewDialog from '../../components/ViewDialog'
import { Link, useLocation } from 'react-router-dom'
import DataTable from '../../components/DataTable'
import AsyncState from '../../components/AsyncState'
import DepartmentDetailsDialog from './DepartmentDetailsDialog'
import FormLayout, { FormField, FormGroup } from '../../components/FormLayout'
import DirectoryEmptyStateImports_default from '../../components/DirectoryEmptyState'
import { facultyForCollege } from '../../utils/departmentFaculty.js'
import { getUserCollegeId } from '../../auth/auth.js'
import { newestFirst as newestFirstImports_newestFirst, rememberCreated as newestFirstImports_rememberCreated } from '../../utils/newestFirst'
import { showWarning as toastImports_showWarning, showSuccess as toastImports_showSuccess, showError as toastImports_showError } from '../../utils/toast'
import useToastStateImports_default from '../../hooks/useToastState'
import { useLayoutEffect as reactImports_useLayoutEffect, useEffect as reactImports_useEffect, useMemo as reactImports_useMemo, useState as reactImports_useState, useRef as reactImports_useRef, Fragment as reactImports_Fragment, useCallback as reactImports_useCallback } from 'react'
import ExportMenuImports_default, { PrintDetailsButton as ExportMenuImports_PrintDetailsButton } from '../../components/ExportMenu'
import { yearColumns as exportColumnsImports_yearColumns, collegeColumns as exportColumnsImports_collegeColumns, collegeSettingsColumns as exportColumnsImports_collegeSettingsColumns, departmentColumns as exportColumnsImports_departmentColumns } from '../../utils/exportColumns'
import { exportToXlsx } from '../../utils/exportUtils'
import DashboardLayoutImports_default from '../../layouts/DashboardLayout'
import PageHeaderImports_default from '../../components/PageHeader'
import StatusBadgeImports_default from '../../components/StatusBadge'
import FilterPanelImports_default from '../../components/FilterPanel'
import TablePaginationImports_default, { PAGE_SIZE as TablePaginationImports_PAGE_SIZE } from '../../components/TablePagination'
import StatusConfirmDialogImports_default from '../../components/StatusConfirmDialog'
import InfoCardImports_default from '../../components/InfoCard'
import { academicYearApi as apiEndpointsImports_academicYearApi, studentApi as apiEndpointsImports_studentApi, studentProfilesApi as apiEndpointsImports_studentProfilesApi, studentAdmissionApi as apiEndpointsImports_studentAdmissionApi, studentParentApi as apiEndpointsImports_studentParentApi, facultyApi as apiEndpointsImports_facultyApi, courseApi as apiEndpointsImports_courseApi, roleApi as apiEndpointsImports_roleApi, userDirectoryApi as apiEndpointsImports_userDirectoryApi, sectionApi as apiEndpointsImports_sectionApi, sectionAssignmentApi as apiEndpointsImports_sectionAssignmentApi } from '../../api/apiEndpoints'
import { isAllocatedRollNumber as studentCanonicalImports_isAllocatedRollNumber } from '../../utils/studentCanonicalModel'
import eventBusImports_default, { ERP_EVENTS as eventBusImports_ERP_EVENTS } from '../../services/eventBus'
import { showDeactivationBlocked as DeactivationBlockedDialogImports_showDeactivationBlocked } from '../../components/DeactivationBlockedDialog'
import { FiEye, FiEdit2, FiToggleLeft, FiToggleRight, FiPlus, FiCalendar, FiClock, FiSearch, FiX, FiCheck, FiArrowLeft, FiAlertCircle, FiHome, FiFilter, FiTrash2, FiUserPlus, FiLayers, FiBookOpen, FiUser, FiUserCheck, FiShield, FiAward, FiUsers, FiKey, FiSliders, FiChevronLeft, FiChevronRight, FiInfo, FiRotateCcw, FiGrid, FiCheckCircle, FiBookmark, FiLink, FiUnlock, FiCpu, FiMonitor, FiMapPin, FiAlertTriangle, FiSlash, FiDownload, FiZap, FiUploadCloud, FiMail } from 'react-icons/fi'
import SearchableSelectImports_default, { ProjectSelect as SearchableSelectImports_ProjectSelect } from '../../components/SearchableSelect'
import { GENERIC_ERROR_MESSAGE as userErrorImports_GENERIC_ERROR_MESSAGE } from '../../utils/userError.js'
import { collegeLogoValue as collegeLogoImports_collegeLogoValue } from '../../utils/collegeLogo'
import { useNavigate as react_router_domImports_useNavigate, useSearchParams as react_router_domImports_useSearchParams, useParams as react_router_domImports_useParams } from 'react-router-dom'
import { cacheCollegeLogo as collegeApiImports_cacheCollegeLogo, cacheCollegeDates as collegeApiImports_cacheCollegeDates, createCollege as collegeApiImports_createCollege, fetchCollegeLogo as collegeApiImports_fetchCollegeLogo, getCollegeById as collegeApiImports_getCollegeById, getCollegeLogoUrl as collegeApiImports_getCollegeLogoUrl, getColleges as collegeApiImports_getColleges, isBackendCollegeLogo as collegeApiImports_isBackendCollegeLogo, isValidWebsite as collegeApiImports_isValidWebsite, normalizeWebsite as collegeApiImports_normalizeWebsite, readCachedCollegeLogo as collegeApiImports_readCachedCollegeLogo, readCachedCollegeDates as collegeApiImports_readCachedCollegeDates, readCollegeExtendedDetails as collegeApiImports_readCollegeExtendedDetails, unwrapCollegeRecord as collegeApiImports_unwrapCollegeRecord, updateCollege as collegeApiImports_updateCollege, uploadCollegeLogo as collegeApiImports_uploadCollegeLogo, WEBSITE_VALIDATION_MESSAGE as collegeApiImports_WEBSITE_VALIDATION_MESSAGE, createCollegeSettings as collegeApiImports_createCollegeSettings, getCollegeLogoEndpoint as collegeApiImports_getCollegeLogoEndpoint, getCollegeDeactivationImpact as collegeApiImports_getCollegeDeactivationImpact, getCollegeSettings as collegeApiImports_getCollegeSettings, searchColleges as collegeApiImports_searchColleges, updateCollegeSettings as collegeApiImports_updateCollegeSettings, updateCollegeStatus as collegeApiImports_updateCollegeStatus, createDepartment as collegeApiImports_createDepartment, getDepartmentById as collegeApiImports_getDepartmentById, getDepartments as collegeApiImports_getDepartments, searchDepartments as collegeApiImports_searchDepartments, updateDepartment as collegeApiImports_updateDepartment, updateDepartmentStatus as collegeApiImports_updateDepartmentStatus } from '../../auth/collegeApi'
import { normalizeCollegeImpact as collegeImpactImports_normalizeCollegeImpact, countCollegeFaculty as collegeImpactImports_countCollegeFaculty } from '../../utils/collegeImpact'
import CompactSummaryImports_default from '../../components/CompactSummary'
import facultyServiceImports_default, { normalizeFaculty as facultyServiceImports_normalizeFaculty } from '../../services/facultyService'
import { useAcademic as AcademicContextImports_useAcademic } from '../../context/AcademicContext'
import { useScreenAccess as screenAccessImports_useScreenAccess } from '../../auth/ScreenAccess'
import useCollegeStateImports_default from '../../hooks/useCollegeState'
import { collegeStorageKey as collegeScopeImports_collegeStorageKey } from '../../utils/collegeScope.js'
import academicServiceImports_default, { isRecordActive as academicRecordIsActive } from '../../services/academicService'
import EmptyStateImports_default from '../../components/EmptyState'
import LabSubjectMappings from '../../components/LabSubjectMappings.jsx'
import LabSectionPicker from './LabSectionPicker.jsx'
import roomServiceImports_default, { ROOM_TYPES as roomServiceImports_ROOM_TYPES, BUILDING_BLOCKS as roomServiceImports_BUILDING_BLOCKS, FLOORS as roomServiceImports_FLOORS, ROOM_FACILITIES as roomServiceImports_ROOM_FACILITIES, isLaboratoryRoom } from '../../services/roomService'
import '../../styles/directory-search.css'
import './AdminManagement.css'
import { selectedCollegeId as readSelectedCollegeId, createCollegeScope } from '../../utils/collegeScope.js'
import CreateCollegeForm from './CreateCollegeForm.jsx'
import AccountAccessDialog from './AccountAccessDialog.jsx'
import { SYSTEM_MODULES as systemPermissionModules } from './systemPermissionModules.js'
import {
  getRoleEligibleModules,
  newHodPermissions,
  getRolePermissionPresets,
  getRoleScopeNotice,
  buildPortalPresetPermissions,
  modulePermissionKey,
} from './rolePortalModules.js'

// AcademicYearManagement screen and private helpers.
const AcademicYearManagementScreen = (() => {
const newestFirst = newestFirstImports_newestFirst
const rememberCreated = newestFirstImports_rememberCreated
const showWarning = toastImports_showWarning
const useToastState = useToastStateImports_default
const useEffect = reactImports_useEffect
const useMemo = reactImports_useMemo
const useState = reactImports_useState

const ExportMenu = ExportMenuImports_default
const yearColumns = exportColumnsImports_yearColumns
const DashboardLayout = DashboardLayoutImports_default
const PageHeader = PageHeaderImports_default
const StatusBadge = StatusBadgeImports_default
const FilterPanel = FilterPanelImports_default
const PAGE_SIZE = TablePaginationImports_PAGE_SIZE
const StatusConfirmDialog = StatusConfirmDialogImports_default
const InfoCard = InfoCardImports_default
const academicYearApi = apiEndpointsImports_academicYearApi
const studentApi = apiEndpointsImports_studentApi
const ERP_EVENTS = eventBusImports_ERP_EVENTS
const eventBus = eventBusImports_default
const showDeactivationBlocked = DeactivationBlockedDialogImports_showDeactivationBlocked
const DAY = 864e5;
const states = ['UPCOMING', 'ACTIVE', 'COMPLETED', 'INACTIVE', 'ARCHIVED'];
const blank = { name: '', startDate: '', endDate: '', autoActivate: false };

const normalizeDate = (val) => {
  if (!val) return '';
  const str = String(val).trim();
  const ymd = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (ymd) return `${ymd[1]}-${ymd[2]}-${ymd[3]}`;
  const dmy = str.match(/^(\d{2})[-/](\d{2})[-/](\d{4})/);
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
  const d = new Date(str);
  if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  return str.slice(0, 10);
};

const d = (x) => {
  const norm = normalizeDate(x);
  if (!norm) return new Date(NaN);
  let z = new Date(`${norm}T00:00:00`);
  z.setHours(0, 0, 0, 0);
  return z;
};
const now = () => {
  let z = new Date();
  z.setHours(0, 0, 0, 0);
  return z;
};
const isPresentYear = (x) => {
  if (!x?.startDate || !x?.endDate) return false;
  const start = d(x.startDate);
  const end = d(x.endDate);
  if (isNaN(start.getTime()) || isNaN(end.getTime())) return false;
  return now() >= start && now() <= end;
};
const isPastYear = (x) => {
  if (!x?.endDate) return false;
  const end = d(x.endDate);
  if (isNaN(end.getTime())) return false;
  return now() > end;
};
const formatDate = (x) => {
  if (!x) return '-';
  const parsed = d(x);
  return isNaN(parsed.getTime()) ? '-' : parsed.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};
const days = (x) => Math.ceil((d(x) - now()) / DAY);
const duration = (a, b) => {
  const start = d(a);
  const end = d(b);
  if (isNaN(start.getTime()) || isNaN(end.getTime())) return 0;
  return Math.round((end - start) / DAY) + 1;
};
const progress = (a, b) => {
  const start = d(a);
  const end = d(b);
  if (isNaN(start.getTime()) || isNaN(end.getTime()) || end <= start) return 0;
  return Math.max(0, Math.min(100, Math.round(((now() - start) * 100) / (end - start))));
};
const autoStatus = (a, b) => {
  const start = d(a);
  const end = d(b);
  if (isNaN(start.getTime()) || isNaN(end.getTime())) return 'UPCOMING';
  return now() < start ? 'UPCOMING' : now() > end ? 'ARCHIVED' : 'ACTIVE';
};
const dateOnly = (value) => `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
const nextCycle = (year) => {
  if (!year) return null;
  const start = d(year.endDate);
  start.setDate(start.getDate() + 1);
  const end = new Date(start);
  end.setFullYear(end.getFullYear() + 1);
  end.setDate(end.getDate() - 1);
  return {
    name: `${start.getFullYear()} - ${end.getFullYear()}`,
    startDate: dateOnly(start),
    endDate: dateOnly(end),
    status: 'UPCOMING',
    autoActivate: false,
  };
};
const ACADEMIC_YEAR_DATES_KEY = 'academic_year_dates_cache';

const readCachedYearDates = (id, name) => {
  try {
    const raw = localStorage.getItem(ACADEMIC_YEAR_DATES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    const key = [id, name].filter(Boolean).map(String).find((candidate) => parsed[candidate]);
    return key ? (parsed[key] || {}) : {};
  } catch {
    return {};
  }
};

const cacheYearDates = (id, name, dates) => {
  if (!dates || (!dates.startDate && !dates.endDate)) return;
  try {
    const raw = localStorage.getItem(ACADEMIC_YEAR_DATES_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    const keys = [id, name].filter(Boolean).map(String);
    keys.forEach((k) => {
      parsed[k] = {
        startDate: dates.startDate || parsed[k]?.startDate || '',
        endDate: dates.endDate || parsed[k]?.endDate || '',
      };
    });
    localStorage.setItem(ACADEMIC_YEAR_DATES_KEY, JSON.stringify(parsed));
  } catch {
    // Ignore storage errors
  }
};

const mapYear = (x) => {
  if (!x) return blank;
  const id = String(x.academicYearId ?? x.AcademicYearId ?? x.id ?? '');
  const name = String(x.academicYearName ?? x.AcademicYearName ?? x.name ?? '').trim();
  const cachedDates = readCachedYearDates(id, name);
  const rawStart = x.startDate ?? x.StartDate ?? x.start_date ?? x.fromDate ?? x.FromDate ?? x.academicYearStartDate ?? x.AcademicYearStartDate ?? cachedDates.startDate ?? '';
  const rawEnd = x.endDate ?? x.EndDate ?? x.end_date ?? x.toDate ?? x.ToDate ?? x.academicYearEndDate ?? x.AcademicYearEndDate ?? cachedDates.endDate ?? '';
  const startDate = normalizeDate(rawStart);
  const endDate = normalizeDate(rawEnd);

  if (startDate || endDate) {
    cacheYearDates(id, name, { startDate, endDate });
  }

  const rawStatus = String(x.backendStatus ?? x.status ?? x.Status ?? x.academicYearStatus ?? '').trim().toLowerCase();
  const activeValue = x.isActive ?? x.IsActive;
  const archived = Number(x.isArchived ?? x.IsArchived) === 1 || rawStatus === 'archived';
  const explicitlyInactive = activeValue === false || String(activeValue).toLowerCase() === 'false' || rawStatus === '0' || ['inactive','disabled','deactivated'].includes(rawStatus);
  const backendActive = !archived && !explicitlyInactive && (activeValue === true || Number(activeValue) === 1 || ['active','current','1','true'].includes(rawStatus));
  const lifecycle = archived ? 'ARCHIVED' : backendActive ? 'ACTIVE' : startDate && d(startDate) > now() ? 'UPCOMING' : endDate && d(endDate) < now() ? 'COMPLETED' : 'INACTIVE';
  return {
    id, name, startDate, endDate, backendActive,
    status: lifecycle,
    autoActivate: Boolean(x.autoActivate ?? x.AutoActivate ?? false),
  };
};

function AcademicYear() {
  const [settingsParams, setSettingsParams] = react_router_domImports_useSearchParams();
  const { selectedCollegeId, selectedCollege, loading: contextLoading } = AcademicContextImports_useAcademic();
  const loadRequest = reactImports_useRef(0);
  const { canAction } = screenAccessImports_useScreenAccess();
  const mayCreate = canAction('/academic-year-management', 'create');
  const mayEdit = canAction('/academic-year-management', 'edit');
  const viewRequest = reactImports_useRef(0);
  const [viewLoading, setViewLoading] = useState(false);
  const [viewError, setViewError] = useState('');
  const [years, setYears] = useState([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('ALL');
  const [modal, setModal] = useState(null); // 'add' | 'edit' | 'view' | 'generate'
  const [confirmStatus, setConfirmStatus] = useState(null); // { year, targetStatus }
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState(blank);
  const [errors, setErrors] = useToastState({}, 'error');
  const [generationDates, setGenerationDates] = useState(null);
  const [, setNoticeValue] = useToastState('', 'success');
  const [noticeTone, setNoticeTone] = useState('info');
  const [exportLoading, setExportLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [firstYearStart] = useState(() => {
    const today = new Date();
    return `${today.getFullYear() - (today.getMonth() < 5 ? 1 : 0)}-06-01`;
  });
  const [page, setPage] = useState(1);

  const close = () => {
    viewRequest.current++;
    setForm({ ...blank });
    setModal(null);
    setSelected(null);
    setErrors({});
  };

  const setNotice = (message, tone = 'info') => {
    setNoticeValue(message, tone);
    setNoticeTone(tone);
  };

  const openAdd = () => {
    if (!selectedCollegeId || contextLoading) {
      showWarning('Select a college before adding an academic year.');
      return;
    }
    setSelected(null);
    setForm(blank);
    setErrors({});
    setModal('add');
  };

  const loadYears = async () => {
    const requestId = ++loadRequest.current;
    setLoadError('');
    if (!selectedCollegeId) {
      setYears([]);
      setExportLoading(false);
      return;
    }
    setExportLoading(true);
    try {
      const data = await academicYearApi.getAll();
      if (requestId !== loadRequest.current || String(selectedCollegeId) !== readSelectedCollegeId()) return;
      const list = Array.isArray(data) ? data : data?.records || data?.items || [];
      const scoped = createCollegeScope(selectedCollegeId)(list);
      setYears(newestFirst('academic-years', scoped).map(mapYear));
      if (settingsParams.get('action') === 'add' && mayCreate && !contextLoading) {
        openAdd();
        const nextParams = new URLSearchParams(settingsParams);
        nextParams.delete('action');
        setSettingsParams(nextParams, { replace: true });
      }
    } catch (error) {
      if (requestId !== loadRequest.current || String(selectedCollegeId) !== readSelectedCollegeId()) return;
      setLoadError(error.message || 'Unable to load academic years.');
      setNotice(error.message || 'Unable to load academic years.', 'error');
    } finally {
      if (requestId === loadRequest.current) setExportLoading(false);
    }
  };

  useEffect(() => {
    setYears([]);
    close();
    loadYears();
    return () => { loadRequest.current++; };
  }, [selectedCollegeId]);

  const active = years.find((x) => x.backendActive);
  const next = years
    .filter((x) => x.status === 'UPCOMING')
    .sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
  const generationBase = years.reduce(
    (latest, year) => (!latest || year.endDate > latest.endDate ? year : latest),
    null
  );
  const suggestedCycle = generationBase ? nextCycle(generationBase) : (() => {
    if (!firstYearStart) return null;
    const start = d(firstYearStart);
    if (isNaN(start.getTime())) return null;
    const end = new Date(start);
    end.setFullYear(end.getFullYear() + 1);
    end.setDate(end.getDate() - 1);
    return { name: `${start.getFullYear()} - ${end.getFullYear()}`, startDate: firstYearStart, endDate: dateOnly(end), autoActivate: false };
  })();
  const generatedCycle = suggestedCycle && generationDates ? (() => {
    const start = d(generationDates.startDate);
    const end = d(generationDates.endDate);
    return {
      ...suggestedCycle,
      startDate: generationDates.startDate,
      endDate: generationDates.endDate,
      name: !isNaN(start.getTime()) && !isNaN(end.getTime())
        ? `${start.getFullYear()} - ${end.getFullYear()}`
        : '',
    };
  })() : suggestedCycle;

  const openGenerate = () => {
    setGenerationDates(suggestedCycle
      ? { startDate: suggestedCycle.startDate, endDate: suggestedCycle.endDate }
      : { startDate: '', endDate: '' });
    setErrors({});
    setModal('generate');
  };

  const shown = useMemo(
    () =>
      years.filter(
        (x) =>
          `${x.name} ${x.status}`.toLowerCase().includes(search.toLowerCase().trim()) &&
          (filter === 'ALL' || x.status === filter)
      ),
    [years, search, filter]
  );

  useEffect(() => setPage(1), [search, filter]);



  const edit = (x) => {
    const item = mapYear(x);
    if (!mayEdit || ['ACTIVE', 'ARCHIVED', 'COMPLETED'].includes(item.status)) {
      showWarning('Active, completed, or archived academic years cannot be edited.');
      return;
    }
    setSelected(item);
    setForm({
      name: item.name,
      startDate: item.startDate,
      endDate: item.endDate,
      autoActivate: item.autoActivate || false,
    });
    setErrors({});
    setModal('edit');
  };

  function validate() {
    let e = {},
      others = years.filter((x) => x.id !== selected?.id);
    if (!selectedCollegeId) e.form = 'Select a college before adding an academic year.';
    if (!form.name.trim()) e.name = 'Academic year title is required.';
    if (!form.startDate) e.startDate = 'Start date is required.';
    if (!form.endDate) e.endDate = 'End date is required.';
    if (form.startDate && form.endDate && d(form.endDate) <= d(form.startDate))
      e.endDate = 'End date must be after start date.';
    if (form.name.trim() && others.some((x) => x.name.toLowerCase() === form.name.trim().toLowerCase()))
      e.name = 'This academic year already exists.';
    if (
      form.startDate &&
      form.endDate &&
      d(form.endDate) > d(form.startDate) &&
      others.some((x) => x.startDate && x.endDate && d(form.startDate) <= d(x.endDate) && d(form.endDate) >= d(x.startDate))
    )
      e.range = 'This date range overlaps an existing academic year.';
    setErrors(e);
    if (Object.keys(e).length) showWarning('Correct the highlighted academic year fields.');
    return !Object.keys(e).length;
  }

  async function save(e) {
    e.preventDefault();
    if (selected && ['ACTIVE', 'ARCHIVED', 'COMPLETED'].includes(selected.status)) {
      showWarning('Active, completed, or archived academic years cannot be edited.');
      return;
    }
    if (!validate() || saving) return;
    setSaving(true);
    try {
      const dates = { startDate: form.startDate, endDate: form.endDate };
      const payload = {
        name: form.name.trim(),
        academicYearName: form.name.trim(),
        startDate: dates.startDate,
        endDate: dates.endDate,
        StartDate: dates.startDate,
        EndDate: dates.endDate,
        autoActivate: form.autoActivate,
      };
      const data = selected ? await academicYearApi.update(selected.id, payload) : await academicYearApi.create(payload);
      const targetId = data?.academicYearId ?? data?.id ?? selected?.id;
      cacheYearDates(targetId, payload.name, { startDate: dates.startDate, endDate: dates.endDate });
      if (!selected) {
        if (targetId) rememberCreated('academic-years', { id: targetId });
        setSearch(''); setFilter('ALL'); setPage(1);
      }
      setNotice(`${payload.name} has been ${selected ? 'updated' : 'created'} successfully.`, 'success');
      close();
      await loadYears();
      eventBus.emit(ERP_EVENTS.ACADEMIC_UPDATED);
    } catch (error) {
      setErrors({ form: error.message || 'Unable to save the academic year.' });
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusConfirm() {
    if (!confirmStatus || saving) return;
    const { year, targetStatus } = confirmStatus;
    setSaving(true);
    try {
      if (targetStatus === 'ACTIVE') {
        await academicYearApi.activate(year.id);
      } else {
        await academicYearApi.deactivate(year.id);
      }
      setNotice(`${year.name} has been ${targetStatus === 'ACTIVE' ? 'activated' : 'archived'} successfully.`, 'success');
      setConfirmStatus(null);
      await loadYears();
      eventBus.emit(ERP_EVENTS.ACADEMIC_UPDATED);
    } catch (error) {
      setNotice(error.message || 'Unable to update academic year status.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function requestStatusChange(year, targetStatus) {
    if (targetStatus === 'ARCHIVED') {
      try {
        const students = await studentApi.getAll({ AcademicYearId: Number(year.id) });
        if (students.length > 0) {
          showDeactivationBlocked(`Cannot deactivate ${year.name}. ${students.length} student${students.length === 1 ? '' : 's'} are associated with this academic year.`);
          return;
        }
      } catch (error) {
        setNotice(error.message || 'Unable to verify associated students. The academic year was not deactivated.', 'error');
        return;
      }
    }
    setConfirmStatus({ year, targetStatus });
  }

  async function generate() {
    if (!selectedCollegeId || contextLoading || saving) return;
    setErrors({});
    const dateErrors = {};
    if (!generationDates?.startDate) dateErrors.startDate = 'Start date is required.';
    if (!generationDates?.endDate) dateErrors.endDate = 'End date is required.';
    if (generationDates?.startDate && generationDates?.endDate && d(generationDates.endDate) <= d(generationDates.startDate)) {
      dateErrors.endDate = 'End date must be after start date.';
    }
    if (!Object.keys(dateErrors).length && years.some((year) =>
      year.startDate && year.endDate && d(generationDates.startDate) <= d(year.endDate) && d(generationDates.endDate) >= d(year.startDate)
    )) {
      dateErrors.range = 'This date range overlaps an existing academic year.';
    }
    if (Object.keys(dateErrors).length) {
      setErrors(dateErrors);
      showWarning('Correct the highlighted academic year dates.');
      return;
    }
    if (!generatedCycle) return;
    const item = generatedCycle;
    if (years.some((x) => x.name === item.name)) {
      setNotice(`${item.name} already exists, so no duplicate was created.`, 'info');
    } else {
      setSaving(true);
      try {
        const response = await generateNextAcademicYear({ collegeId: Number(selectedCollegeId), activateImmediately: false, startDate: item.startDate, endDate: item.endDate });
        const genResult = response?.data?.data ?? response?.data ?? response;
        cacheYearDates(genResult?.academicYearId ?? genResult?.id, genResult?.name || genResult?.academicYearName || item.name, { startDate: item.startDate, endDate: item.endDate });
        rememberCreated('academic-years', genResult);
        setSearch(''); setFilter('ALL'); setPage(1);
        setNotice(`${item.name} was generated successfully.`, 'success');
        await loadYears();
        eventBus.emit(ERP_EVENTS.ACADEMIC_UPDATED);
      } catch (error) {
        setErrors({ form: error.status === 403
          ? `Access denied for ${selectedCollege?.name || selectedCollege?.collegeName || 'the selected college'} (ID: ${selectedCollegeId}). An administrator must verify your college assignment and access on the server.`
          : error.message || 'Unable to generate the academic year. Please try again.' });
        return;
      } finally {
        setSaving(false);
      }
    }
    close();
  }

  const openView = async (x) => {
    const request = ++viewRequest.current;
    setViewLoading(true); setViewError('');
    setSelected(x);
    setModal('view');
    try {
      const data = await academicYearApi.getById(x.id);
      if (request === viewRequest.current && data) setSelected(mapYear(data));
    } catch (error) {
      if (request === viewRequest.current) setViewError(error.message || 'Unable to load academic year details.');
    } finally { if (request === viewRequest.current) setViewLoading(false); }
  };

  return (
    <DashboardLayout>
      <main className="ay">
        <PageHeader
          title="Academic Year"
          subtitle="Add and manage academic years separately for each college."
        >
          <Link className="erp-btn erp-btn--secondary" to="/settings" aria-label="Back to Global Settings">
            <FiArrowLeft aria-hidden="true" /> Back
          </Link>
        </PageHeader>
        {modal === 'view' && selected && <ViewDialog title="Academic Year Details" subtitle={selected.name} onClose={close} exportFilename={`academic-year_${selected.id}`}><div className="ay-detail-grid">{viewLoading ? <AsyncState status="loading" title="Loading academic year details…" /> : viewError ? <AsyncState status="error" message={viewError} onRetry={() => openView(selected)} /> : <>
                <InfoCard
                  title="Cycle Information"
                  icon={FiCalendar}
                  items={[
                    { label: 'Academic Year', value: selected.name },
                    { label: 'Start Date', value: formatDate(selected.startDate) },
                    { label: 'End Date', value: formatDate(selected.endDate) },
                    { label: 'Duration', value: `${duration(selected.startDate, selected.endDate)} days` },
                  ]}
                />
                <InfoCard
                  title="Lifecycle & Governance"
                  icon={FiClock}
                  items={[
                    { label: 'Status', value: selected.status },
                    { label: 'Present Active Cycle', value: isPresentYear(selected) ? 'Yes (Current Ongoing)' : 'No' },
                  ]}
                /></>}</div></ViewDialog>}
          <>
            {!contextLoading && !exportLoading && !loadError && selectedCollegeId && <section className="ay-session-strip" aria-label="Active college academic year"><div><span>Active academic year</span><h2>{active?.name || 'No active academic year'}</h2><p>{active ? `${formatDate(active.startDate)} – ${formatDate(active.endDate)}` : 'Activate a configured academic year to use it for college operations.'}</p></div>{active && <div><span>{Math.max(0, days(active.endDate))} days remaining · {progress(active.startDate, active.endDate)}% elapsed</span><progress aria-label="Academic year progress" max="100" value={progress(active.startDate, active.endDate)} /></div>}</section>}

            <section className="ay-directory">
              <header className="ay-directory-heading">
                <div>
                  <h2>Academic Year Directory</h2>
                  <p>{shown.length} records</p>
                </div>
                <div className="directory-export-actions">
                  <ExportMenu
                    rows={shown}
                    columns={yearColumns}
                    title="Academic Years"
                    filename="academic-years"
                    loading={exportLoading || noticeTone === 'error'}
                  />
                  {mayCreate && <button type="button" className="erp-btn erp-btn--secondary" disabled={!selectedCollegeId || contextLoading || exportLoading || Boolean(loadError)} onClick={openGenerate}>
                    {generationBase ? 'Generate Next Year' : 'Generate Academic Year'}
                  </button>}
                  {mayCreate && <button type="button" className="erp-btn erp-btn--primary" disabled={!selectedCollegeId || contextLoading} onClick={openAdd}>
                    <FiPlus /> Add Academic Year
                  </button>}
                </div>
              </header>

              <FilterPanel
                active={Boolean(search || filter !== 'ALL')}
                appliedFilters={[search && `Search: ${search}`, filter !== 'ALL' && filter].filter(Boolean)}
                onClear={() => { setSearch(''); setFilter('ALL'); setPage(1); }}
                search={
                  <label className="course-search">
                    <FiSearch />
                    <input
                      aria-label="Search academic years"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search year title or status..."
                    />
                  </label>
                }
                filters={
                  <div className="erp-filter-buttons" role="group" aria-label="Academic year status">
                    {['ALL', ...states].map((x) => (
                      <button
                        key={x}
                        type="button"
                        className={`erp-pill ${filter === x ? 'active' : ''}`}
                        aria-pressed={filter === x}
                        onClick={() => setFilter(x)}
                      >
                        {x === 'ALL' ? 'All' : x.charAt(0) + x.slice(1).toLowerCase()}
                      </button>
                    ))}
                  </div>
                }
              />

              <DataTable
                key={selectedCollegeId || 'unselected'}
                caption="Academic year directory"
                rows={shown}
                columns={[
                  { key: 'name', label: 'Academic Year', sortable: true, render: x => <button type="button" className="ay-name-link table-cell-truncate" title={`Click to view details for ${x.name || 'Academic Year'}`} onClick={() => openView(x)}>{x.name}</button> },
                  { key: 'startDate', label: 'Start Date', className: 'table-center', width: '130px', sortable: true, render: x => formatDate(x.startDate) },
                  { key: 'endDate', label: 'End Date', className: 'table-center', width: '130px', sortable: true, render: x => formatDate(x.endDate) },
                  { key: 'status', label: 'Status', className: 'table-center', width: '120px', sortable: true, render: x => <StatusBadge value={x.status} /> },
                  { key: 'duration', label: 'Duration', className: 'table-center', width: '120px', sortable: true, sortValue: x => duration(x.startDate, x.endDate), render: x => `${duration(x.startDate, x.endDate)} days` },
                  { key: 'autoActivate', label: 'Auto Activation', className: 'table-center', width: '140px', render: x => x.autoActivate ? 'Enabled' : 'Manual' },
                ]}
                pagination={{ page, pageSize: PAGE_SIZE, onPageChange: setPage }}
                loading={(contextLoading || exportLoading) && 'Loading academic years...'}
                error={loadError}
                onRetry={loadYears}
                emptyState={<AsyncState status="empty" title={!selectedCollegeId ? 'Select a college to view academic years.' : 'No academic years found.'} />}
                rowActions={x => (
                          <div className="erp-row-actions table-actions-group">
                            <button type="button" className="table-action-btn" aria-label={`View ${x.name}`} onClick={() => openView(x)}><FiEye /></button>
                            {mayEdit && <>
                            <button
                              type="button"
                              className="table-action-btn action-edit erp-action-btn"
                              title={`Edit ${x.name || 'Academic Year'}`}
                              aria-label={`Edit ${x.name || 'Academic Year'}`}
                              onClick={() => edit(x)}
                              disabled={['ACTIVE','ARCHIVED','COMPLETED'].includes(x.status)}
                            >
                              <FiEdit2 />
                            </button>
                            {['UPCOMING','INACTIVE','ARCHIVED'].includes(x.status) && (
                              <button
                                type="button"
                                className="table-action-btn action-activate erp-action-btn erp-action-btn--danger"
                                title={`Activate ${x.name || 'Academic Year'}`}
                                aria-label={`Activate ${x.name || 'Academic Year'}`}
                                onClick={() => requestStatusChange(x, 'ACTIVE')}
                              >
                                <FiToggleLeft data-status="inactive" />
                              </button>
                            )}
                            {(x.status === 'ACTIVE' || (isPastYear(x) && x.status !== 'ARCHIVED')) && (
                              <button
                                type="button"
                                className="table-action-btn action-deactivate erp-action-btn erp-action-btn--success"
                                title={`Deactivate ${x.name || 'Academic Year'}`}
                                aria-label={`Deactivate ${x.name || 'Academic Year'}`}
                                onClick={() => requestStatusChange(x, 'ARCHIVED')}
                              >
                                <FiToggleRight data-status="active" />
                              </button>
                            )}
                            </>}
                          </div>
                )}
              />
            </section>
          </>

        {/* Add/Edit Modal */}
        {(modal === 'add' || modal === 'edit') && (
          <ViewDialog title={modal === 'add' ? 'Add Academic Year' : 'Edit Academic Year'} onClose={close} busy={saving} showExport={false} hideFooter>
              <FormLayout className="ay-editor" onSubmit={save} noValidate busy={saving} error={errors.form} actions={<>
                <button type="button" className="erp-btn erp-btn--secondary" onClick={close} disabled={saving}>Cancel</button>
                <button type="submit" className="erp-btn erp-btn--primary" disabled={saving}>{saving ? 'Saving...' : modal === 'add' ? 'Add Academic Year' : 'Save Changes'}</button>
              </>}>
                <p>College: <strong>{selectedCollege?.name || selectedCollege?.collegeName || 'Selected college'}</strong></p>
                <FormGroup>
                  <FormField label="Academic Year Title" required error={errors.name} className="erp-form-field--full">
                    <input autoFocus placeholder="e.g. 2025 - 2026" value={form.name} onChange={e => setForm(x => ({ ...x, name: e.target.value }))} />
                  </FormField>
                  <FormField label="Start Date" required error={errors.startDate}>
                    <input type="date" value={form.startDate} onChange={e => setForm(x => ({ ...x, startDate: e.target.value }))} />
                  </FormField>
                  <FormField label="End Date" required error={errors.endDate}>
                    <input type="date" value={form.endDate} onChange={e => setForm(x => ({ ...x, endDate: e.target.value }))} />
                  </FormField>
                {modal === 'add' && (
                  <label className="toggle erp-form-field--full">
                    <input
                      type="checkbox"
                      checked={form.autoActivate}
                      onChange={(e) => setForm((x) => ({ ...x, autoActivate: e.target.checked }))}
                    />
                    <span>Enable auto activation</span>
                    <small>Activation follows the existing college workflow.</small>
                  </label>
                )}

                </FormGroup>
                {errors.range && <p className="field-error" role="alert">{errors.range}</p>}
              </FormLayout>
          </ViewDialog>
        )}

        {/* Generate Next Year Modal */}
        {modal === 'generate' && (
          <ViewDialog title={generationBase ? 'Generate Next Academic Year' : 'Generate First Academic Year'} onClose={close} busy={saving} showExport={false} hideFooter>
              <p>College: <strong>{selectedCollege?.name || selectedCollege?.collegeName || 'Selected college'}</strong></p>
              {!generationBase && generatedCycle && <p className="ay-generation-note">The first academic year becomes active automatically if its dates include today.</p>}
              {errors.form && <p className="field-error" role="alert">{errors.form}</p>}
              <FormGroup className="ay-generation-fields">
                <FormField label="Start Date" required error={errors.startDate}>
                  <input type="date" aria-label="Academic year start date" value={generationDates?.startDate || ''} onChange={(event) => {
                    const startDate = event.target.value;
                    setGenerationDates((current) => ({ ...(current || {}), startDate }));
                    setErrors((current) => ({ ...current, startDate: '', range: '', form: '' }));
                  }} />
                </FormField>
                <FormField label="End Date" required error={errors.endDate}>
                  <input type="date" aria-label="Academic year end date" value={generationDates?.endDate || ''} onChange={(event) => {
                    const endDate = event.target.value;
                    setGenerationDates((current) => ({ ...(current || {}), endDate }));
                    setErrors((current) => ({ ...current, endDate: '', range: '', form: '' }));
                  }} />
                </FormField>
              </FormGroup>
              {errors.range && <p className="field-error" role="alert">{errors.range}</p>}
              <p style={{ marginTop: '12px', color: 'var(--text-secondary)' }}>
                {generationBase ? `Generate the next annual cycle after ${generationBase.name}.` : 'Generate a new annual academic cycle for this college.'}
                {generatedCycle && <> <strong>{generatedCycle.name}</strong> ({formatDate(generatedCycle.startDate)} – {formatDate(generatedCycle.endDate)}).</>}
              </p>
              <footer className="ay-generation-actions">
                <button type="button" className="erp-btn erp-btn--secondary" onClick={close} disabled={saving}>
                  Cancel
                </button>
                <button type="button" className="erp-btn erp-btn--primary" onClick={generate} disabled={saving || !selectedCollegeId || contextLoading}>
                  {saving ? 'Generating...' : 'Generate Cycle'}
                </button>
              </footer>
          </ViewDialog>
        )}

        {/* Status Confirmation Dialog */}
        {confirmStatus && (
          <StatusConfirmDialog
            entity="Academic Year"
            name={confirmStatus.year.name}
            nextStatus={confirmStatus.targetStatus}
            onCancel={() => setConfirmStatus(null)}
            onConfirm={handleStatusConfirm}
            busy={saving}
            description={
              confirmStatus.targetStatus === 'ACTIVE'
                ? active && active.id !== confirmStatus.year.id ? `The selected college already has an active year (${active.name}). The activation workflow will validate the change. Continue?` : 'Activate this academic year for the selected college.'
                : 'Archiving marks this academic cycle as historical records.'
            }
          />
        )}
      </main>
    </DashboardLayout>
  );
}

return { default: AcademicYear }
})()

const NEW_COLLEGE_DRAFT_KEY = 'pirnav-college-draft-new'
const readNewCollegeDraft = () => {
  try { return JSON.parse(localStorage.getItem(NEW_COLLEGE_DRAFT_KEY) || 'null') } catch { return null }
}

// AddCollege screen and private helpers.
const AddCollegeScreen = (() => {
const eventBus = eventBusImports_default
const ERP_EVENTS = eventBusImports_ERP_EVENTS
const ProjectSelect = SearchableSelectImports_ProjectSelect
const GENERIC_ERROR_MESSAGE = userErrorImports_GENERIC_ERROR_MESSAGE
const collegeLogoValue = collegeLogoImports_collegeLogoValue
const rememberCreated = newestFirstImports_rememberCreated
const useToastState = useToastStateImports_default
const useEffect = reactImports_useEffect
const useRef = reactImports_useRef
const useState = reactImports_useState
const useNavigate = react_router_domImports_useNavigate
const useSearchParams = react_router_domImports_useSearchParams
const DashboardLayout = DashboardLayoutImports_default
const SearchableSelect = SearchableSelectImports_default
const cacheCollegeLogo = collegeApiImports_cacheCollegeLogo
const cacheCollegeDates = collegeApiImports_cacheCollegeDates
const createCollege = collegeApiImports_createCollege
const fetchCollegeLogo = collegeApiImports_fetchCollegeLogo
const getCollegeById = collegeApiImports_getCollegeById
const getCollegeLogoUrl = collegeApiImports_getCollegeLogoUrl
const getColleges = collegeApiImports_getColleges
const isBackendCollegeLogo = collegeApiImports_isBackendCollegeLogo
const isValidWebsite = collegeApiImports_isValidWebsite
const normalizeWebsite = collegeApiImports_normalizeWebsite
const readCachedCollegeLogo = collegeApiImports_readCachedCollegeLogo
const readCachedCollegeDates = collegeApiImports_readCachedCollegeDates
const readCollegeExtendedDetails = collegeApiImports_readCollegeExtendedDetails
const unwrapCollegeRecord = collegeApiImports_unwrapCollegeRecord
const updateCollege = collegeApiImports_updateCollege
const uploadCollegeLogo = collegeApiImports_uploadCollegeLogo
const WEBSITE_VALIDATION_MESSAGE = collegeApiImports_WEBSITE_VALIDATION_MESSAGE

const hasValue = (value) => value !== null && value !== undefined && String(value).trim() !== ''
const dateInputValue = (value) => value ? String(value).slice(0, 10) : ''

const TYPES = ['Engineering College', 'Degree College', 'University', 'Autonomous College', 'Affiliated College', 'Deemed University', 'Others']
const isOtherType = (type) => ['Other', 'Others'].includes(type)
const normalizeCollegeType = (rawType) => {
  if (!rawType) return { collegeType: '', collegeTypeOther: '' }
  if (rawType === 'Engineering') return { collegeType: 'Engineering College', collegeTypeOther: '' }
  if (rawType === 'Degree') return { collegeType: 'Degree College', collegeTypeOther: '' }
  const matchedPredefined = TYPES.find((t) => !isOtherType(t) && t.toLowerCase() === String(rawType).trim().toLowerCase())
  if (matchedPredefined) {
    return { collegeType: matchedPredefined, collegeTypeOther: '' }
  }
  if (isOtherType(rawType)) {
    return { collegeType: 'Others', collegeTypeOther: '' }
  }
  return { collegeType: 'Others', collegeTypeOther: String(rawType).trim() }
}
const ACCREDITATION_STATUSES = ['Accredited', 'Not Accredited', 'Under Review', 'Expired']
const FORM_TABS = [
  { id: 'college', label: 'Organization Information', shortLabel: 'Organization' },
  { id: 'address', label: 'Address', shortLabel: 'Address' },
  { id: 'contact', label: 'Contact Information', shortLabel: 'Contact' },
  { id: 'administration', label: 'Administration', shortLabel: 'Admin' },
  { id: 'accreditation', label: 'Accreditation Details', shortLabel: 'Accreditation' },
  { id: 'review', label: 'Review & Submit', shortLabel: 'Review' },
]
const TAB_FIELDS = {
  review: [],
  college: ['collegeName', 'collegeCode', 'collegeType', 'collegeTypeOther', 'universityName', 'startDate', 'endDate'],
  address: ['addressLine1', 'addressLine2', 'area', 'district', 'city', 'state', 'pincode', 'country'],
  contact: ['contactNumber', 'alternateContactNumber', 'email', 'website'],
  administration: ['principalName', 'principalEmail', 'principalContact'],
  accreditation: ['accreditationBody', 'accreditationStatus', 'accreditationGrade', 'accreditationNumber', 'validFrom', 'validUntil'],
}
const initialValues = {
  collegeName: '', collegeCode: '', collegeType: '', collegeTypeOther: '', universityName: '', logo: '', logoName: '',
  addressLine1: '', addressLine2: '', area: '', district: '', city: '', state: '', pincode: '', country: '',
  contactNumber: '', alternateContactNumber: '', email: '', website: '',
  principalName: '', principalEmail: '', principalContact: '',
  accreditationBody: '', accreditationStatus: '', accreditationGrade: '',
  accreditationNumber: '', validFrom: '', validUntil: '', startDate: '', endDate: '',
}
const requiredDraftFields = ['collegeName', 'collegeCode', 'collegeType', 'universityName', 'addressLine1', 'city', 'state', 'pincode', 'contactNumber', 'email', 'principalName']
const draftKey = (editId) => `pirnav-college-draft-${editId || 'new'}`
const draftProgress = (values) => Math.round(requiredDraftFields.filter((field) => String(values[field] || '').trim()).length / requiredDraftFields.length * 100)

const phonePattern = /^[6-9]\d{9}$/
const contactPattern = /^(?:[6-9]\d{9}|0[1-9]\d{7,9}|[1-9]\d{7,10})$/
const emailPattern = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z]{2,})+$/
const codePattern = /^[A-Z0-9]{2,12}$/
const personNamePattern = /^[a-zA-Z\s.'-]+$/
const institutionNamePattern = /^[a-zA-Z\s.,&'()-]+$/

const getApiErrorMessage = (error) => {
  const data = error?.response?.data
  let parsedData = data
  if (typeof data === 'string') {
    try { parsedData = JSON.parse(data) } catch { parsedData = null }
  }
  const rawError = `${typeof data === 'string' ? data : ''} ${error?.message || ''}`
  const validationFields = parsedData && typeof parsedData === 'object' ? Object.keys(parsedData.errors || {}) : []
  if (/PrincipalEmail/i.test(rawError)) return 'Please enter a valid principal email address.'
  if (validationFields.some((field) => field.toLowerCase() === 'principalemail')) return 'Please enter a valid principal email address.'
  if (validationFields.length) return 'Please check the entered college details and try again.'
  const apiMessage = parsedData && typeof parsedData === 'object'
    ? parsedData.message || parsedData.error || (parsedData.title === 'One or more validation errors occurred.' ? '' : parsedData.title) || parsedData.detail
    : typeof data === 'string' && !/^\s*[{[]/.test(data) ? data : ''
  if (apiMessage) return apiMessage

  const technicalMessage = /<!doctype|<html|ngrok|err_ngrok|failed to fetch|networkerror|https?:\/\//i.test(String(error?.message || ''))
  return technicalMessage || error?.response?.status >= 500
    ? GENERIC_ERROR_MESSAGE
    : error?.message || 'The college could not be saved. Please try again.'
}

function validate(values) {
  const errors = {}
  const name = values.collegeName.trim()
  if (!name) errors.collegeName = 'College name is required.'
  else if (/\d/.test(name) || !institutionNamePattern.test(name)) errors.collegeName = 'College name cannot contain numbers.'
  else if (name.length < 3 || name.length > 120) errors.collegeName = 'Use between 3 and 120 characters.'
  if (!values.collegeCode) errors.collegeCode = 'College code is required.'
  else if (!codePattern.test(values.collegeCode)) errors.collegeCode = 'Use 2-12 uppercase letters and numbers only.'
  if (isOtherType(values.collegeType) && !values.collegeTypeOther.trim()) errors.collegeTypeOther = 'Enter the college type.'
  const university = values.universityName.trim()
  if (university && (/\d/.test(university) || !institutionNamePattern.test(university))) errors.universityName = 'University name cannot contain numbers.'
  else if (university && (university.length < 3 || university.length > 120)) errors.universityName = 'Use between 3 and 120 characters.'
  if (values.city.trim() && !personNamePattern.test(values.city.trim())) errors.city = 'City can only contain letters and spaces.'
  if (values.state.trim() && !personNamePattern.test(values.state.trim())) errors.state = 'State can only contain letters and spaces.'
  if (values.pincode.trim() && !/^[1-9]\d{5}$/.test(values.pincode.trim())) errors.pincode = 'Enter a valid 6-digit Indian pincode (cannot start with 0).'
  const cleanContact = String(values.contactNumber || '').replace(/\D/g, '')
  if (cleanContact && !contactPattern.test(cleanContact)) errors.contactNumber = 'Enter a valid 10-digit mobile number or landline number with STD code.'
  const cleanAltContact = String(values.alternateContactNumber || '').replace(/\D/g, '')
  if (values.alternateContactNumber && !contactPattern.test(cleanAltContact)) errors.alternateContactNumber = 'Enter a valid 10-digit mobile number or landline number with STD code.'
  if (values.email.trim() && !emailPattern.test(values.email.trim())) errors.email = 'Enter a valid email address.'
  if (values.principalName.trim() && !personNamePattern.test(values.principalName.trim())) errors.principalName = 'Principal name can only contain letters, spaces, and dots.'
  else if (values.principalName.trim() && values.principalName.trim().length < 2) errors.principalName = 'Principal name must be at least 2 characters.'
  const website = normalizeWebsite(values.website)
  if (values.website.trim() && !isValidWebsite(website)) errors.website = WEBSITE_VALIDATION_MESSAGE
  if (values.principalEmail.trim() && !emailPattern.test(values.principalEmail.trim())) errors.principalEmail = 'Enter a valid email address.'
  if (values.principalContact && !phonePattern.test(values.principalContact)) errors.principalContact = 'Enter a valid 10-digit Indian mobile number.'
  if (values.validFrom && values.validUntil && values.validUntil <= values.validFrom) errors.validUntil = 'Valid until must be after valid from.'
  return errors
}

function Field({ label, name, values, errors, touched, onChange, required, maxLength, ...props }) {
  const showCounter = maxLength && values[name].length >= maxLength * .8
  const error = (touched?.[name] || Boolean(values?.[name])) && errors?.[name]
  return <label className="ac-field" htmlFor={`ac-${name}`}>
    <span>{label}{required && <b aria-hidden="true"> *</b>}</span>
    <input id={`ac-${name}`} name={name} value={values[name]} onChange={onChange} required={required} maxLength={maxLength} aria-invalid={Boolean(error)} aria-describedby={error ? `ac-${name}-error` : undefined} {...props} />
    {(error || showCounter) && <span className="ac-field-meta">
      {error && <small id={`ac-${name}-error`} className="ac-error" role="alert">{error}</small>}
      {showCounter && <small className="ac-counter">{values[name].length}/{maxLength}</small>}
    </span>}
  </label>
}

function Dialog({ title, children, actions, onClose }) {
  return <ViewDialog title={title} onClose={onClose} maxWidth="520px" showExport={false} hideFooter>{children}<footer className="ac-dialog-actions">{actions}</footer></ViewDialog>
}

function AddCollege() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const editId = searchParams.get('edit')
  const { access, loading: accessLoading } = screenAccessImports_useScreenAccess()
  if (accessLoading) return <DashboardLayout><AsyncState status="loading" title="Loading account access…" /></DashboardLayout>
  if (access?.isSuperAdmin !== true) return <DashboardLayout><AsyncState status="error" message="Only the platform Super Admin can access college creation. Use College Profile to edit your assigned college." /></DashboardLayout>
  // Direct add/edit URLs use the same dialog as the College Configuration
  // directory, so navigation context never changes the form presentation.
  return <DashboardLayout><CollegeForm key={editId || 'new'} editId={editId} onDismiss={() => navigate('/college-institution-management')} onSaved={editId ? undefined : () => navigate('/college-institution-management')} /></DashboardLayout>
}

function LegacyCollegeForm({ editId, onDismiss, onSaved, resumeDraft = false }) {
  const navigate = useNavigate()
  const { collegeAccess, loading: contextLoading } = AcademicContextImports_useAcademic()
  const { access: effectiveAccess, loading: accessLoading } = screenAccessImports_useScreenAccess()
  const inModal = Boolean(onDismiss)
  const bodyRef = useRef(null)
  reactImports_useLayoutEffect(() => {
    if (!inModal) window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [editId, inModal])
  const isSuperAdmin = collegeAccess?.isSuperAdmin === true || effectiveAccess?.isSuperAdmin === true
  const assignedCollegeId = String(effectiveAccess?.primaryCollegeId ?? collegeAccess?.primaryCollegeId ?? effectiveAccess?.collegeId ?? collegeAccess?.collegeId ?? '')
  const isOutsideAssignedCollege = !isSuperAdmin && (!editId || !assignedCollegeId || String(editId) !== assignedCollegeId)
  const fileRef = useRef(null)
  const logoObjectUrlRef = useRef('')
  const tabsNavRef = useRef(null)
  const [storedValues, setValues] = useState(initialValues)
  const values = storedValues.collegeType === 'Deemed University'
    ? { ...storedValues, universityName: storedValues.collegeName }
    : storedValues
  const [logoFile, setLogoFile] = useState(null)
  const [readingLogo, setReadingLogo] = useState(false)
  const logoReadSequence = reactImports_useRef(0)
  const [submitError, setSubmitError] = useState('')
  const submitLock = reactImports_useRef(false)
  useEffect(() => () => { logoReadSequence.current++ }, [logoReadSequence])
  const [removeExistingLogo, setRemoveExistingLogo] = useState(false)
  const [pendingLogoCollegeId, setPendingLogoCollegeId] = useState(null)
  const [existingCollegeCodes, setExistingCollegeCodes] = useState([])
  const [existingColleges, setExistingColleges] = useState([])
  const [touched, setTouched] = useState({})
  const [logoError, setLogoError] = useToastState('', 'error')
  const [dirty, setDirty] = useState(false)
  const [dialog, setDialog] = useState(null)
  const [, setNotice] = useToastState('', 'success')
  const [submitting, setSubmitting] = useState(false)
  const [activeTab, setActiveTab] = useState('college')
  const [highestUnlockedTab, setHighestUnlockedTab] = useState(editId ? FORM_TABS.length - 1 : 0)
  const [loadingCollege, setLoadingCollege] = useState(Boolean(editId))
  const [postOffices, setPostOffices] = useState([])
  const [pincodeStatus, setPincodeStatus] = useState('')
  const [saved, setSaved] = useState(false)
  const redirectTimer = useRef(null)
  const originalEditValues = useRef(null)
  const loadedFormScope = useRef(null)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [collegeLoadError, setCollegeLoadError] = useState('')
  const formUserId = String(effectiveAccess?.userId ?? '')
  const accessReady = Boolean(collegeAccess || effectiveAccess)
  const errors = validate(values)
  const normalizeDuplicate = (value) => String(value || '').trim().toLowerCase()
  const currentId = normalizeDuplicate(editId || pendingLogoCollegeId)
  const currentCode = normalizeDuplicate(values.collegeCode)
  const original = originalEditValues.current || {}
  const changedFromOriginal = (field) => !editId || normalizeDuplicate(values[field]) !== normalizeDuplicate(original[field])
  const duplicateCandidates = existingColleges.filter((college) => {
    const collegeId = normalizeDuplicate(college.id ?? college.collegeId ?? college.CollegeId ?? college.Id)
    const collegeCode = normalizeDuplicate(college.code ?? college.collegeCode ?? college.CollegeCode)
    const isCurrentById = currentId && collegeId === currentId
    const isCurrentByCode = editId && currentCode && collegeCode === currentCode
    return !isCurrentById && !isCurrentByCode
  })
  const duplicateCode = normalizeDuplicate(values.collegeCode) && duplicateCandidates.some((college) => normalizeDuplicate(college.code ?? college.collegeCode) === normalizeDuplicate(values.collegeCode))
  const duplicateName = changedFromOriginal('collegeName') && normalizeDuplicate(values.collegeName) && duplicateCandidates.some((college) => normalizeDuplicate(college.name ?? college.collegeName) === normalizeDuplicate(values.collegeName))
  const duplicateEmail = changedFromOriginal('email') && normalizeDuplicate(values.email) && duplicateCandidates.some((college) => normalizeDuplicate(college.email ?? college.collegeEmail) === normalizeDuplicate(values.email))
  const duplicateContact = changedFromOriginal('contactNumber') && normalizeDuplicate(values.contactNumber) && duplicateCandidates.some((college) => normalizeDuplicate(college.contact ?? college.contactNumber ?? college.phoneNumber) === normalizeDuplicate(values.contactNumber))
  const identityChanged = ['collegeName', 'addressLine1', 'city', 'state', 'pincode'].some(changedFromOriginal)
  const duplicateIdentity = identityChanged && [values.collegeName, values.addressLine1, values.city, values.state, values.pincode].every((value) => normalizeDuplicate(value)) && duplicateCandidates.some((college) => [college.name ?? college.collegeName, college.addressLine1 ?? college.address, college.city, college.state, college.pincode].map(normalizeDuplicate).join('|') === [values.collegeName, values.addressLine1, values.city, values.state, values.pincode].map(normalizeDuplicate).join('|'))
  const duplicateReason = duplicateName ? 'A college with this name already exists.' : duplicateCode ? 'This college code already exists.' : duplicateEmail ? 'This college email already exists.' : duplicateContact ? 'This college contact number already exists.' : duplicateIdentity ? 'A college with the same name and address already exists.' : ''
  const duplicateTab = duplicateName || duplicateCode ? 'college' : duplicateIdentity ? 'address' : duplicateEmail || duplicateContact ? 'contact' : ''
  const duplicateReasonForTab = activeTab === 'college'
    ? (duplicateName ? 'A college with this name already exists.' : duplicateCode ? 'This college code already exists.' : '')
    : activeTab === 'address'
      ? (duplicateIdentity ? 'A college with the same name, university, and address already exists.' : '')
      : activeTab === 'contact'
        ? (duplicateEmail ? 'This college email already exists.' : duplicateContact ? 'This college contact number already exists.' : '')
        : ''
  const hasDuplicate = Boolean(duplicateReason)
  const isValid = Object.keys(errors).length === 0 && !logoError && !hasDuplicate
  const firstInvalidTab = duplicateTab || FORM_TABS.find((tab) => TAB_FIELDS[tab.id]?.some((field) => errors[field]))?.id || ''
  const invalidMessage = duplicateReason || Object.values(errors)[0] || logoError || 'Please complete the highlighted fields before continuing.'

  useEffect(() => {
    if (contextLoading || accessLoading || !accessReady) return undefined
    if (isOutsideAssignedCollege) { setCollegeLoadError('You can edit only your assigned college profile.'); return undefined }
    const formScope = `${editId || 'new'}:${formUserId}:${isOutsideAssignedCollege}:${loadAttempt}`
    if (loadedFormScope.current === formScope) return undefined
    setCollegeLoadError('')
    logoReadSequence.current++
    setReadingLogo(false)
    setSubmitError('')
    if (logoObjectUrlRef.current) {
      URL.revokeObjectURL(logoObjectUrlRef.current)
      logoObjectUrlRef.current = ''
    }
    // Reset wizard state whenever the edited college changes so a previous save/preview doesn't carry over.
    window.clearTimeout(redirectTimer.current)
    setActiveTab('college')
    setHighestUnlockedTab(editId ? FORM_TABS.length - 1 : 0)
    setTouched({})
    setDirty(false)
    setNotice('')
    setSaved(false)
    setDialog(null)
    setLoadingCollege(Boolean(editId))
    setLogoFile(null)
    setRemoveExistingLogo(false)
    setPendingLogoCollegeId(null)
    if (!editId) {
      loadedFormScope.current = formScope
      originalEditValues.current = null
      const draft = resumeDraft ? readNewCollegeDraft() : null
      const draftValues = draft?.values ? { ...draft.values } : {}
      if (isOtherType(draftValues.collegeType)) {
        draftValues.collegeType = 'Others'
      } else if (draftValues.collegeType && !isOtherType(draftValues.collegeType)) {
        draftValues.collegeTypeOther = ''
      }
      setValues({ ...initialValues, ...draftValues })
      const draftStep = FORM_TABS.findIndex(tab => tab.id === draft?.activeTab)
      if (draftStep > 0) {
        setActiveTab(FORM_TABS[draftStep].id)
        setHighestUnlockedTab(draftStep)
      }
      if (draft?.values?.logo?.startsWith('data:image/')) {
        try {
          const [metadata, data] = draft.values.logo.split(',')
          const mime = metadata.slice(5, metadata.indexOf(';'))
          const bytes = Uint8Array.from(atob(data), character => character.charCodeAt(0))
          setLogoFile(new File([bytes], draft.values.logoName || 'college-logo', { type: mime }))
        } catch {
          setValues(current => ({ ...current, logo: '', logoName: '' }))
        }
      }
      return undefined
    }
    let active = true
    getCollegeById(editId).then((response) => {
      if (!active) return
      const record = unwrapCollegeRecord(response)
      loadedFormScope.current = formScope
      const recordCreatorId = record.createdBy ?? record.CreatedBy
      if (isOutsideAssignedCollege && String(recordCreatorId ?? '') !== String(effectiveAccess?.userId ?? '')) {
        if (onDismiss) onDismiss()
        else navigate('/college-institution-management', { replace: true })
        return
      }
      const addressRecord = record.addressDetails ?? record.addressInfo ?? {}
      const contactRecord = record.contactDetails ?? record.contactInfo ?? {}
      const principalRecord = record.administration ?? record.principalDetails ?? {}
      const accreditationRecord = record.accreditationDetails && typeof record.accreditationDetails === 'object' ? record.accreditationDetails : {}
      const extended = readCollegeExtendedDetails(record)
      const addressParts = String(record.address ?? '').split(',').map((part) => part.trim())
      const rawType = record.type ?? record.collegeType ?? record.institutionType ?? ''
      const normalizedType = normalizeCollegeType(rawType)
      const loadedCollegeType = normalizedType.collegeType
      const loadedCollegeTypeOther = normalizedType.collegeTypeOther || (isOtherType(rawType) ? (record.collegeTypeOther ?? '') : '')
      const loadedLogo = collegeLogoValue(record) || readCachedCollegeLogo(editId) || (record.code ? readCachedCollegeLogo(record.code) : '') || (record.collegeCode ? readCachedCollegeLogo(record.collegeCode) : '') || (record.name ? readCachedCollegeLogo(record.name) : '') || (record.collegeName ? readCachedCollegeLogo(record.collegeName) : '') || ''
      const logoUrl = getCollegeLogoUrl(editId, loadedLogo)
      // Backend logo URLs need an authorization header, which an <img> element
      // cannot send. They are fetched below and displayed as a blob URL.
      const resolvedLogo = logoUrl && !isBackendCollegeLogo(logoUrl) ? logoUrl : ''
      const cachedDates = readCachedCollegeDates(editId) ||
        (record.code ? readCachedCollegeDates(record.code) : null) ||
        (record.collegeCode ? readCachedCollegeDates(record.collegeCode) : null) ||
        (record.name ? readCachedCollegeDates(record.name) : null) ||
        (record.collegeName ? readCachedCollegeDates(record.collegeName) : null) || {}
      const loadedStartDate = dateInputValue(record.startDate ?? record.StartDate ?? record.start_date ?? extended.startDate ?? cachedDates?.startDate)
      const loadedEndDate = dateInputValue(record.endDate ?? record.EndDate ?? record.end_date ?? extended.endDate ?? cachedDates?.endDate)
      const loadedValues = { ...initialValues, collegeName: record.name ?? record.collegeName ?? record.CollegeName ?? '', collegeCode: record.code ?? record.collegeCode ?? record.CollegeCode ?? '', collegeType: loadedCollegeType, collegeTypeOther: loadedCollegeTypeOther, universityName: record.university ?? record.universityName ?? record.UniversityName ?? '', startDate: loadedStartDate, endDate: loadedEndDate, addressLine1: record.addressLine1 ?? addressRecord.addressLine1 ?? addressParts[0] ?? '', addressLine2: record.addressLine2 ?? addressRecord.addressLine2 ?? addressParts.slice(1).join(', '), area: record.area ?? addressRecord.area ?? extended.area ?? '', district: record.district ?? addressRecord.district ?? extended.district ?? '', city: record.city ?? addressRecord.city ?? record.City ?? '', state: record.state ?? addressRecord.state ?? record.State ?? '', pincode: String(record.pincode ?? addressRecord.pincode ?? record.Pincode ?? ''), country: record.country ?? addressRecord.country ?? '', contactNumber: String(record.contact ?? record.contactNumber ?? record.phoneNumber ?? record.mobile ?? record.phone ?? contactRecord.contactNumber ?? contactRecord.phoneNumber ?? contactRecord.mobile ?? contactRecord.phone ?? record.Contact ?? ''), alternateContactNumber: String(record.alternateContact ?? record.alternateContactNumber ?? record.alternatePhoneNumber ?? contactRecord.alternateContactNumber ?? extended.alternateContactNumber ?? ''), email: record.email ?? record.collegeEmail ?? contactRecord.email ?? record.Email ?? '', website: record.website ?? record.Website ?? contactRecord.website ?? contactRecord.Website ?? '', principalName: record.principal ?? record.principalName ?? principalRecord.principalName ?? record.PrincipalName ?? '', principalEmail: record.principalEmail ?? principalRecord.principalEmail ?? extended.principalEmail ?? '', principalContact: String(record.principalContact ?? record.principalPhone ?? principalRecord.principalContact ?? extended.principalContact ?? ''), accreditationBody: record.accreditationBody ?? accreditationRecord.body ?? accreditationRecord.accreditationBody ?? extended.accreditationBody ?? '', accreditationStatus: record.accreditationStatus ?? accreditationRecord.status ?? '', accreditationGrade: record.accreditationGrade ?? accreditationRecord.grade ?? extended.accreditationGrade ?? '', accreditationNumber: record.accreditationNumber ?? accreditationRecord.number ?? extended.accreditationNumber ?? '', validFrom: dateInputValue(record.validFrom ?? record.accreditationValidFrom ?? accreditationRecord.validFrom ?? extended.validFrom), validUntil: dateInputValue(record.validUntil ?? record.accreditationValidUntil ?? accreditationRecord.validUntil ?? extended.validUntil), logo: resolvedLogo, logoName: record.logoName ?? extended.logoName ?? '' }
      setValues(loadedValues)
      originalEditValues.current = loadedValues
      if (logoUrl && isBackendCollegeLogo(logoUrl)) {
        fetchCollegeLogo(logoUrl).then((blob) => {
          if (!active) return
          const objectUrl = URL.createObjectURL(blob)
          logoObjectUrlRef.current = objectUrl
          setValues((current) => ({ ...current, logo: objectUrl }))
          originalEditValues.current = { ...originalEditValues.current, logo: objectUrl }
        }).catch(() => {
          // Some deployments expose the logo URL to the browser but reject a
          // cross-origin fetch. Let the image element make that final request
          // instead of hiding an existing saved logo.
          if (active) setValues((current) => ({ ...current, logo: logoUrl }))
        })
      }
    }).catch((error) => { if (active) { loadedFormScope.current = null; setCollegeLoadError(getApiErrorMessage(error)); setNotice(error.message || 'Unable to load college details.', 'error') } }).finally(() => { if (active) setLoadingCollege(false) })
    return () => {
      active = false
      if (logoObjectUrlRef.current) {
        URL.revokeObjectURL(logoObjectUrlRef.current)
        logoObjectUrlRef.current = ''
      }
    }
  }, [editId, isOutsideAssignedCollege, navigate, setNotice, contextLoading, accessLoading, accessReady, formUserId, loadAttempt, logoReadSequence, onDismiss, resumeDraft])

  useEffect(() => {
    if (!dirty) return
    localStorage.setItem(draftKey(editId), JSON.stringify({ values, activeTab, progress: draftProgress(values), savedAt: new Date().toISOString() }))
  }, [values, activeTab, dirty, editId])

  useEffect(() => {
    getColleges()
      .then((response) => {
        const records = response?.data?.data ?? response?.data ?? response
        const colleges = Array.isArray(records) ? records : Array.isArray(records?.items) ? records.items : []
        setExistingColleges(colleges)
        setExistingCollegeCodes(colleges.map((college) => String(college.code ?? college.collegeCode ?? '').trim().toUpperCase()).filter(Boolean))
      })
      .catch(() => setExistingCollegeCodes([]))
  }, [])

  useEffect(() => {
    const warn = (event) => { if (dirty) event.preventDefault() }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
  useEffect(() => () => window.clearTimeout(redirectTimer.current), [])

  useEffect(() => {
    if (values.pincode.length !== 6) return undefined
    const controller = new AbortController()
    setPincodeStatus('Looking up location...')
    fetch(`https://api.postalpincode.in/pincode/${values.pincode}`, { signal: controller.signal })
      .then((response) => { if (!response.ok) throw new Error('Lookup failed'); return response.json() })
      .then(([result]) => {
        const offices = result?.Status === 'Success' && Array.isArray(result.PostOffice) ? result.PostOffice : []
        if (!offices.length) throw new Error('Not found')
        const first = offices[0]
        setPostOffices(offices)
        setValues((current) => ({ ...current, area: current.area || first.Name || '', district: current.district || first.District || '', city: current.city || first.Block || first.District || '', state: current.state || first.State || '', country: current.country || first.Country || 'India' }))
        setPincodeStatus('Location found. Select the area if required; all fields remain editable.')
      })
      .catch((error) => {
        if (error.name !== 'AbortError') { setPostOffices([]); setPincodeStatus('Location not found. Enter the address manually.') }
      })
    return () => controller.abort()
  }, [values.pincode])

  const update = ({ target: { name, value } }) => {
    let next = value
    if (name === 'collegeCode') next = value.toUpperCase().replace(/[^A-Z0-9]/g, '')
    if (['pincode', 'principalContact'].includes(name)) next = value.replace(/\D/g, '').slice(0, name === 'pincode' ? 6 : 10)
    if (['contactNumber', 'alternateContactNumber'].includes(name)) next = value.replace(/\D/g, '').slice(0, 12)
    if (['principalName', 'city', 'state', 'district'].includes(name)) next = value.replace(/[^a-zA-Z\s.'-]/g, '')
    if (['collegeName', 'universityName'].includes(name)) next = value.replace(/[0-9]/g, '')
    setValues((current) => {
      if (name === 'pincode') return { ...current, pincode: next, area: '', district: '', city: '', state: '' }
      if (name === 'collegeType') {
        const isSwitchingToPredefined = !isOtherType(next)
        return {
          ...current,
          collegeType: next,
          ...(isSwitchingToPredefined ? { collegeTypeOther: '' } : {}),
        }
      }
      return { ...current, [name]: next }
    })
    if (name === 'pincode') { setPostOffices([]); setPincodeStatus('') }
    setTouched((current) => ({
      ...current,
      [name]: true,
      ...(name === 'collegeType' && !isOtherType(next) ? { collegeTypeOther: false } : {}),
    }))
    setDirty(true); setNotice(''); setSaved(false)
  }

  const normalizeWebsiteField = () => {
    setValues((current) => {
      const website = normalizeWebsite(current.website)
      return website === current.website ? current : { ...current, website }
    })
  }

  const selectLogo = (file) => {
    if (!file) return
    const sequence = ++logoReadSequence.current
    setReadingLogo(false)
    setLogoError('')
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) return setLogoError('Choose a PNG, JPG, JPEG, or WEBP image.')
    if (file.size > 2 * 1024 * 1024) {
      if (fileRef.current) fileRef.current.value = ''
      setLogoError('Logo must be 2 MB or smaller. Save was stopped.')
      setDirty(true)
      return
    }
    setReadingLogo(true)
    const reader = new FileReader()
    reader.onload = () => { if (sequence !== logoReadSequence.current) return; setLogoFile(file); setRemoveExistingLogo(false); setValues((current) => ({ ...current, logo: reader.result, logoName: file.name })); setDirty(true); setReadingLogo(false) }
    reader.onerror = () => { if (sequence !== logoReadSequence.current) return; setReadingLogo(false); setLogoError('The image could not be read. Please try another file.') }
    reader.readAsDataURL(file)
  }

  const touchAll = () => setTouched(Object.keys(initialValues).reduce((all, key) => ({ ...all, [key]: true }), {}))
  const reset = () => { setValues(initialValues); setLogoFile(null); setRemoveExistingLogo(false); setPendingLogoCollegeId(null); setTouched({}); setLogoError(''); setDirty(false); setActiveTab('college'); setHighestUnlockedTab(0); setDialog(null); setNotice('Form reset successfully.') }
  const saveDraft = () => { localStorage.setItem(draftKey(editId), JSON.stringify({ values, activeTab, progress: draftProgress(values), savedAt: new Date().toISOString() })) }
  const closeForm = () => {
    if (onDismiss) onDismiss()
    else navigate('/college-institution-management')
  }
  const requestLeave = () => {
    if (submitting || saved) return
    if (dirty) {
      saveDraft()
      setDialog('leave')
      return
    }
    closeForm()
  }
  const scrollToTop = () => {
    if (inModal) {
      if (bodyRef.current) bodyRef.current.scrollTop = 0
    } else window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }
  const showTab = (tabId) => {
    if (FORM_TABS.findIndex(tab => tab.id === tabId) > FORM_TABS.findIndex(tab => tab.id === activeTab)) {
      const fields = TAB_FIELDS[activeTab]
      setTouched(current => fields.reduce((next, field) => ({ ...next, [field]: true }), { ...current }))
      if (fields.some(field => errors[field]) || duplicateReasonForTab || (activeTab === 'college' && (logoError || readingLogo))) return
    }
    setSubmitError('')
    setActiveTab(tabId)
    scrollToTop()
    return true
  }

  const goPrevious = () => {
    const currentIndex = FORM_TABS.findIndex((tab) => tab.id === activeTab)
    if (currentIndex > 0) {
      showTab(FORM_TABS[currentIndex - 1].id)
    }
  }

  useEffect(() => {
    if (tabsNavRef.current) {
      const navContainer = tabsNavRef.current
      const activeButton = navContainer.querySelector('button.active')
      if (activeButton) {
        const offsetLeft = activeButton.offsetLeft
        const buttonWidth = activeButton.offsetWidth
        const containerWidth = navContainer.clientWidth
        const targetScrollLeft = offsetLeft - (containerWidth / 2) + (buttonWidth / 2)

        navContainer.scrollTo({
          left: Math.max(0, targetScrollLeft),
          behavior: 'smooth',
        })
      }
    }
  }, [activeTab])
  const saveAndNext = () => {
    const fields = TAB_FIELDS[activeTab]
    setTouched((current) => fields.reduce((next, field) => ({ ...next, [field]: true }), { ...current }))
    if (duplicateReasonForTab) {
      if (inModal) {
        setSubmitError(duplicateReasonForTab)
        scrollToTop()
      }
      else setNotice(duplicateReasonForTab, 'warning')
      return
    }
    if (fields.some((field) => errors[field])) {
      if (!inModal) setNotice(errors[fields.find((field) => errors[field])] || 'Please correct the highlighted fields before continuing.', 'warning')
      return
    }
    if (activeTab === 'college' && (logoError || readingLogo)) return
    const currentIndex = FORM_TABS.findIndex((tab) => tab.id === activeTab)
    const nextIndex = currentIndex + 1
    if (nextIndex < FORM_TABS.length) {
      setHighestUnlockedTab((current) => Math.max(current, nextIndex))
      setSubmitError('')
      setActiveTab(FORM_TABS[nextIndex].id)
      setNotice('')
      scrollToTop()
    }
  }

  const submit = async () => {
    touchAll()
    if (readingLogo || submitting || saved || submitLock.current) return
    if (isOutsideAssignedCollege) { setSubmitError('You can edit only your assigned college profile.'); return }
    if (!isValid) {
      setSubmitError(invalidMessage)
      if (firstInvalidTab) {
        setActiveTab(firstInvalidTab)
        scrollToTop()
      }
      return
    }
    submitLock.current = true
    setSubmitting(true)
    setSubmitError('')
    let collegeId = editId || pendingLogoCollegeId
    try {
      // Re-read the directory immediately before writing.  The form-level
      // checks are useful feedback, but this closes the gap when another user
      // creates the same college while this form is open.
      const latestResponse = await getColleges()
      const latestData = latestResponse?.data?.data ?? latestResponse?.data ?? latestResponse
      const latestColleges = Array.isArray(latestData) ? latestData : Array.isArray(latestData?.items) ? latestData.items : []
      const normalized = (item) => String(item || '').trim().toLowerCase()
      const duplicate = latestColleges.find((item) => {
        const itemId = normalized(item.id ?? item.collegeId)
        if (collegeId && itemId === normalized(collegeId)) return false
        return normalized(item.code ?? item.collegeCode) === normalized(values.collegeCode)
          || normalized(item.name ?? item.collegeName) === normalized(values.collegeName)
          || (values.email.trim() && normalized(item.email ?? item.collegeEmail) === normalized(values.email))
          || (values.contactNumber && normalized(item.contact ?? item.contactNumber ?? item.phoneNumber ?? item.mobile) === normalized(values.contactNumber))
      })
      if (duplicate) throw new Error('A college with the same name, code, email, or contact number already exists.')
      const website = normalizeWebsite(values.website)
      const college = {
        name: values.collegeName.trim(), code: values.collegeCode, type: isOtherType(values.collegeType) ? (values.collegeTypeOther.trim() || values.collegeType) : values.collegeType,
        university: values.universityName.trim(), address: [values.addressLine1, values.addressLine2].map(part => part.trim()).filter(Boolean).join(', '),
        addressLine1: values.addressLine1.trim(), addressLine2: values.addressLine2.trim(),
        area: values.area.trim(), district: values.district.trim(), country: values.country.trim(),
        city: values.city.trim(), state: values.state.trim(), pincode: values.pincode.trim(), contact: values.contactNumber,
        email: values.email.trim(), logo: values.logo || '', clearLogo: Boolean(editId && removeExistingLogo && !logoFile), logoName: values.logoName, principal: values.principalName.trim(),
        accreditation: [values.accreditationBody, values.accreditationGrade, values.accreditationNumber].filter(Boolean).join(' - '),
        accreditationStatus: values.accreditationStatus, accreditationBody: values.accreditationBody.trim(),
        accreditationGrade: values.accreditationGrade.trim(), accreditationNumber: values.accreditationNumber.trim(),
        startDate: values.startDate ? values.startDate.trim() : '',
        endDate: values.endDate ? values.endDate.trim() : '',
        ...(website ? { Website: website } : {}),
        ...(values.alternateContactNumber ? { alternateContactNumber: values.alternateContactNumber } : {}),
        ...(values.principalEmail.trim() ? { principalEmail: values.principalEmail.trim() } : {}),
        ...(values.principalContact ? { principalContact: values.principalContact } : {}),
        ...(values.validFrom ? { validFrom: values.validFrom } : {}),
        ...(values.validUntil ? { validUntil: values.validUntil } : {}),
      }
      if (!collegeId) {
        const response = await createCollege(college)
        const created = unwrapCollegeRecord(response)
        collegeId = created.id ?? created.collegeId ?? response?.data?.id ?? response?.data?.collegeId
        if (!collegeId) throw new Error('College was created, but its identifier was not returned for logo upload.')
        setPendingLogoCollegeId(collegeId)
        rememberCreated('colleges', collegeId)
        academicServiceImports_default?.registerNewCollege?.({
          ...college,
          ...created,
          id: collegeId,
          collegeId,
          name: values.collegeName.trim(),
          collegeName: values.collegeName.trim(),
          code: values.collegeCode,
          collegeCode: values.collegeCode,
          status: 'Active',
        })
        academicServiceImports_default?.clearCache?.()
        eventBus.emit(ERP_EVENTS.ACADEMIC_UPDATED, { collegeId, college: created })
      } else if (editId) {
        await updateCollege(editId, college)
        academicServiceImports_default?.clearCache?.()
        eventBus.emit(ERP_EVENTS.ACADEMIC_UPDATED, { collegeId: editId })
      }
      if (values.startDate || values.endDate) {
        cacheCollegeDates(collegeId, { startDate: values.startDate, endDate: values.endDate }, [values.collegeCode, values.collegeName, college?.code, college?.name])
      } else if (editId) {
        cacheCollegeDates(collegeId, { startDate: '', endDate: '' }, [values.collegeCode, values.collegeName])
      }
      if (values.logo) {
        if (logoFile) {
          await uploadCollegeLogo(collegeId, logoFile)
        }
        // Persist the authenticated API endpoint, not the temporary data URL.
        // This keeps the sidebar logo working after a refresh or a new session.
        cacheCollegeLogo(collegeId, getCollegeLogoUrl(collegeId, ''), [values.collegeCode, values.collegeName, college?.code, college?.name])
      } else if (editId && removeExistingLogo) {
        cacheCollegeLogo(collegeId, '', [values.collegeCode, values.collegeName])
      }

      setDirty(false)
      localStorage.removeItem(draftKey(editId))
      setDialog(null)
      setSaved(true)
      if (onSaved) {
        redirectTimer.current = window.setTimeout(() => onSaved({ created: !editId }), 2000)
      } else {
        setNotice(editId ? 'College updated successfully.' : 'College added successfully!')
        navigate('/college-institution-management')
      }
    } catch (error) {
      const partialSave = !editId && collegeId
      const message = partialSave
        ? `College was created, but the logo upload failed: ${getApiErrorMessage(error)} Submit again to retry the logo upload.`
        : getApiErrorMessage(error)
      setSubmitError(message)
      scrollToTop()
      // A modal keeps the user in context, but failures still need the same
      // global feedback as the full-page editor (especially upload retries).
      setNotice(message, 'error')
      setDialog(null)
    }
    finally { submitLock.current = false; setSubmitting(false) }
  }

  const section = (title, subtitle, content) => <section className="ac-section"><header><h2>{title}</h2><p>{subtitle}</p></header><div className="ac-grid">{content}</div></section>

  const optionalStep = completionSchemas.college.some(group => group.id === activeTab && !group.fields.some(field => field.required))
  const step = FORM_TABS.findIndex(tab => tab.id === activeTab) + 1
  const busy = submitting || saved
  const title = editId ? 'Edit Organization' : inModal ? 'Add New Organization' : 'Add Organization'
  const footer = <>
    {saved
      ? <span className="ac-save-success" role="status">{editId ? 'Organization updated successfully.' : 'Organization added successfully!'}</span>
      : <span className="ac-step-count">Step {step} of {FORM_TABS.length}</span>}
    <div className="ac-footer-buttons">
      {inModal && activeTab !== 'review' && <button type="button" className="ac-secondary" disabled={busy} onClick={requestLeave}>Cancel</button>}
      {step > 1 && <button type="button" className="ac-secondary" disabled={busy || loadingCollege} onClick={goPrevious}>Previous</button>}
      {activeTab !== 'review' && <ProgressiveFormFooter canSkip={optionalStep} onSkip={saveAndNext} onSaveLater={submit} disabled={busy || readingLogo || loadingCollege || Boolean(collegeLoadError)} />}
      {activeTab !== 'review'
        ? <button type="button" className="ac-primary" disabled={busy || readingLogo || loadingCollege || Boolean(collegeLoadError)} onClick={saveAndNext}>Next</button>
        : <button type="button" className="ac-primary" disabled={busy || readingLogo || loadingCollege} onClick={submit}>
          {submitting ? 'Saving...' : saved ? 'Saved' : editId ? 'Save Changes' : 'Submit Organization'}
        </button>}
    </div>
  </>
  const form = collegeLoadError
    ? <AsyncState status="error" message={collegeLoadError} onRetry={() => setLoadAttempt(value => value + 1)} />
    : <>
    {loadingCollege && <div className="ac-notice" role="status">Loading organization details...</div>}
    {submitError && <div className="ac-submit-error" role="alert">{submitError}</div>}
    <div className="college-form-layout" data-without-live-preview="true">
      <form className="college-form-main" aria-busy={submitting || loadingCollege || readingLogo} onSubmit={(event) => event.preventDefault()} noValidate>
        <nav ref={tabsNavRef} className="ac-tabs" aria-label="Organization form sections" role="tablist">
          {FORM_TABS.map((tab, index) => {
            const isCompleted = index < highestUnlockedTab
            const isActive = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`college-tab-${tab.id}`}
                aria-controls={`college-panel-${tab.id}`}
                tabIndex={isActive ? 0 : -1}
                onKeyDown={event => { if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return; event.preventDefault(); const next = event.key === 'Home' ? 0 : event.key === 'End' ? highestUnlockedTab : (index + (event.key === 'ArrowRight' ? 1 : -1) + highestUnlockedTab + 1) % (highestUnlockedTab + 1); if (showTab(FORM_TABS[next].id)) document.getElementById(`college-tab-${FORM_TABS[next].id}`)?.focus({ preventScroll: true }) }}
                aria-selected={isActive}
                aria-current={isActive ? 'step' : undefined}
                aria-label={tab.label}
                title={tab.label}
                aria-disabled={index > highestUnlockedTab || busy || loadingCollege}
                disabled={index > highestUnlockedTab || busy || loadingCollege}
                className={isActive ? 'active' : isCompleted ? 'completed' : ''}
                onClick={() => showTab(tab.id)}
              >
                <span>{isCompleted ? <FiCheck /> : index + 1}</span>
                {tab.shortLabel || tab.label}
              </button>
            )
          })}
        </nav>
        <fieldset className="ac-panel" disabled={busy || loadingCollege} role="tabpanel" id={`college-panel-${activeTab}`} aria-labelledby={`college-tab-${activeTab}`} tabIndex={0}>
        {activeTab === 'college' && <>
        {section('Organization Information', 'Core identity and affiliation details.', <>
          <Field label="Organization Name" name="collegeName" values={values} errors={{ ...errors, ...(duplicateName ? { collegeName: 'An organization with this name already exists.' } : {}) }} touched={touched} onChange={update} required maxLength={120} placeholder="e.g. Crescent Institute of Technology" />
          <Field label="Organization Code" name="collegeCode" values={values} errors={{ ...errors, ...(duplicateCode ? { collegeCode: 'This organization code already exists.' } : {}) }} touched={touched} onChange={update} required maxLength={12} placeholder="e.g. CIT2026" />
          <label className="ac-field" htmlFor="ac-collegeType"><span>Organization Type</span><ProjectSelect id="ac-collegeType" name="collegeType" value={values.collegeType} onChange={update} onBlur={() => setTouched((current) => ({ ...current, collegeType: true }))} aria-invalid={Boolean((touched.collegeType || Boolean(values.collegeType)) && errors.collegeType)}><option value="">Select type</option>{TYPES.map((type) => <option key={type}>{type}</option>)}{values.collegeType === 'Other' && <option value="Other">Other</option>}</ProjectSelect>{(touched.collegeType || Boolean(values.collegeType)) && errors.collegeType && <small className="ac-error" role="alert">{errors.collegeType}</small>}</label>
          {isOtherType(values.collegeType) && <Field label="Specify Organization Type" name="collegeTypeOther" values={values} errors={errors} touched={touched} onChange={update} required maxLength={60} placeholder="e.g. Community College" />}
          <Field label="University Name" name="universityName" values={values} errors={errors} touched={touched} onChange={update} maxLength={120} placeholder="Affiliated university" readOnly={values.collegeType === 'Deemed University'} />
          <div className="ac-upload ac-span-2" role="group" aria-label="College logo" aria-busy={readingLogo} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); selectLogo(e.dataTransfer.files[0]) }}>
            <input ref={fileRef} type="file" aria-label="Choose college logo" accept=".png,.jpg,.jpeg,.webp" onChange={(e) => selectLogo(e.target.files?.[0])} hidden />
            {values.logo ? (
              <div className="ac-logo-preview">
                <img src={values.logo} alt="College logo preview" onError={() => setValues((v) => ({ ...v, logo: '' }))} />
                <div>
                  <strong>{values.logoName || (logoFile ? logoFile.name : 'College logo')}</strong>
                  <div className="ac-logo-actions">
                    <button type="button" className="ac-change-btn" onClick={() => fileRef.current?.click()}>Change image</button>
                    <button type="button" onClick={() => { logoReadSequence.current++; setReadingLogo(false); setLogoError(''); setLogoFile(null); setRemoveExistingLogo(Boolean(editId)); setValues((v) => ({ ...v, logo: '', logoName: '' })); if (fileRef.current) fileRef.current.value = ''; setDirty(true) }}>Remove image</button>
                  </div>
                </div>
              </div>
            ) : (
              <button type="button" className="ac-upload-button" onClick={() => fileRef.current?.click()}>
                <FiUploadCloud aria-hidden="true" />
                <span className="ac-upload-copy"><strong>Upload college logo</strong><span>Select a file or drag and drop · PNG, JPG, JPEG or WEBP · Max 2 MB</span></span>
              </button>
            )}
            {readingLogo && <small role="status">Reading logo preview…</small>}
            {logoError && <small className="ac-error" role="alert">{logoError}</small>}
          </div>
        </>)}
        </>}
        {activeTab === 'address' && <>
        {section('Address', 'Official postal address of the college.', <>
          <Field label="Address Line 1" name="addressLine1" values={values} errors={errors} touched={touched} onChange={update} maxLength={150} placeholder="Building, street, locality" />
          <Field label="Land Mark" name="addressLine2" values={values} errors={errors} touched={touched} onChange={update} maxLength={150} placeholder="Landmark or area (optional)" />
          <Field label="City" name="city" values={values} errors={errors} touched={touched} onChange={update} maxLength={60} />
          <Field label="State" name="state" values={values} errors={errors} touched={touched} onChange={update} maxLength={60} />
          <Field label="Pincode" name="pincode" values={values} errors={errors} touched={touched} onChange={update} maxLength={6} inputMode="numeric" />
          <Field label="Country" name="country" values={values} errors={errors} touched={touched} onChange={update} readOnly />
          <label className="ac-field" htmlFor="ac-area"><span>Area / Post Office</span><SearchableSelect label="Area / Post Office" value={values.area} options={postOffices.map((office) => ({ id: office.Name, name: office.Name, code: office.BranchType || '' }))} onChange={(value) => update({ target: { name: 'area', value } })} placeholder={postOffices.length ? 'Select area' : 'Enter pincode first'} searchPlaceholder="Search area..." noOptionsMessage="No area found." disabled={!postOffices.length} /></label>
          <Field label="District" name="district" values={values} errors={errors} touched={touched} onChange={update} maxLength={60} />
          {pincodeStatus && <p className="ac-lookup-status ac-span-2" role="status">{pincodeStatus}</p>}
        </>)}
        </>}
        {activeTab === 'contact' && section('Contact Information', 'Public college contact channels.', <>
          <Field label="Official Contact Number" name="contactNumber" values={values} errors={{ ...errors, ...(duplicateContact ? { contactNumber: 'This contact number already exists.' } : {}) }} touched={touched} onChange={update} maxLength={12} inputMode="tel" placeholder="Mobile or Landline with STD code" />
          <Field label="Alternate Contact Number" name="alternateContactNumber" values={values} errors={errors} touched={touched} onChange={update} maxLength={12} inputMode="tel" placeholder="Optional alternate mobile or landline" />
          <Field label="Official Email" name="email" type="email" values={values} errors={{ ...errors, ...(duplicateEmail ? { email: 'This college email already exists.' } : {}) }} touched={touched} onChange={update} maxLength={120} placeholder="office@college.edu" />
          <Field label="Website" name="website" type="url" values={values} errors={errors} touched={touched} onChange={update} onBlur={normalizeWebsiteField} maxLength={160} placeholder="https://college.edu" />
        </>)}
        {activeTab === 'administration' && section('Administration', 'Principal or institutional head details.', <>
          <Field label="Principal Name" name="principalName" values={values} errors={errors} touched={touched} onChange={update} maxLength={100} />
          <Field label="Principal Email" name="principalEmail" type="email" values={values} errors={errors} touched={touched} onChange={update} maxLength={120} />
          <Field label="Principal Contact Number" name="principalContact" values={values} errors={errors} touched={touched} onChange={update} maxLength={10} inputMode="tel" />
        </>)}
        {activeTab === 'accreditation' && section('Accreditation Details', 'Current accreditation standing and validity.', <>
          <label className="ac-field" htmlFor="ac-accreditationStatus"><span>Accreditation Status</span><ProjectSelect id="ac-accreditationStatus" name="accreditationStatus" value={values.accreditationStatus} onChange={update}><option value="">Select Accreditation Status</option>{ACCREDITATION_STATUSES.map((status) => <option key={status}>{status}</option>)}</ProjectSelect></label>
          <Field label="Accreditation Body" name="accreditationBody" values={values} errors={errors} touched={touched} onChange={update} maxLength={120} placeholder="e.g. NAAC or NBA" />
          <Field label="Accreditation Grade" name="accreditationGrade" values={values} errors={errors} touched={touched} onChange={update} maxLength={20} placeholder="e.g. A+" />
          <Field label="Accreditation Number" name="accreditationNumber" values={values} errors={errors} touched={touched} onChange={update} maxLength={50} />
          <Field label="Valid From" name="validFrom" type="date" values={values} errors={errors} touched={touched} onChange={update} />
          <Field label="Valid Until" name="validUntil" type="date" values={values} errors={errors} touched={touched} onChange={update} />
          {values.accreditationStatus === 'Accredited' && <p className="ac-hint ac-span-2">Complete the accreditation grade, number, and validity dates for a comprehensive record.</p>}
        </>)}
        {activeTab === 'review' && <section className="ac-review" aria-labelledby="college-review-title"><h2 id="college-review-title">Review college details</h2><p>Check the information below before submitting. Return to any section to make changes.</p><div className="ac-review-grid">{FORM_TABS.filter(tab => tab.id !== 'review').map(tab => <section key={tab.id}><h3>{tab.label}</h3><dl>{TAB_FIELDS[tab.id].filter(name => !['startDate', 'endDate'].includes(name) && (name !== 'collegeTypeOther' || isOtherType(values.collegeType))).map(name => <div key={name}><dt>{name.replace(/([A-Z])/g, ' $1').replace(/^./, letter => letter.toUpperCase())}</dt><dd>{values[name] || 'Not provided'}</dd></div>)}</dl></section>)}</div>{values.logo && <p>Logo: {values.logoName || 'Existing college logo'}</p>}</section>}
        </fieldset>
        {!inModal && <footer className="ac-actions">{footer}</footer>}
      </form>
    </div>
    </>

  const confirmation = <>
    {dialog === 'reset' && <Dialog title="Reset College Form?" onClose={() => setDialog(null)} actions={<><button className="ac-secondary" onClick={() => setDialog(null)}>Cancel</button><button className="ac-danger-btn" onClick={reset}>Reset</button></>}><p>All entered information will be cleared.</p></Dialog>}
    {dialog === 'leave' && <Dialog title="Unsaved Changes" onClose={() => setDialog(null)} actions={<><button className="ac-secondary" onClick={() => setDialog(null)}>Stay</button><button className="ac-danger-btn" onClick={closeForm}>Leave</button></>}><p>Leave the form? Your draft is saved locally.</p></Dialog>}
  </>

  const leaveActions = <div className="ac-footer-buttons">
    <button type="button" className="ac-secondary" onClick={() => setDialog(null)}>Stay</button>
    <button type="button" className="ac-primary" onClick={closeForm}>Leave</button>
  </div>

  if (inModal) return <ViewDialog title={title} subtitle={editId ? 'Update college details' : 'Configure college details'} className="college-workspace-dialog college-form-dialog" maxWidth="920px" onClose={dialog === 'leave' ? () => setDialog(null) : requestLeave} busy={busy} showExport={false} bodyRef={bodyRef} footerContent={dialog === 'leave' ? leaveActions : footer}>
    {dialog === 'leave' && <section className="ac-leave-confirmation" aria-labelledby="ac-leave-title">
      <h3 id="ac-leave-title">Leave this form?</h3>
      <p>Your draft is saved locally.</p>
    </section>}
    <div className="add-college" hidden={dialog === 'leave'}>{form}</div>
  </ViewDialog>

  return <main className="add-college">
    <nav className="ac-breadcrumb" aria-label="Breadcrumb"><Link to="/settings">Global Settings</Link><span aria-hidden="true">/</span><Link to="/college-institution-management">Organization Configuration</Link><span aria-hidden="true">/</span><span aria-current="page">{title}</span></nav>
    <header className="ac-page-header"><div><h1>{title}</h1><p>{editId ? 'Update college details' : 'Configure college details'}</p></div><button className="ac-back" type="button" onClick={requestLeave}><FiArrowLeft aria-hidden="true" />Back</button></header>
    {form}
    {confirmation}
  </main>
}

function CollegeForm(props) {
  if (props.resumeDraft && !props.editId) return <LegacyCollegeForm {...props} />
  return <CreateCollegeForm {...props} />
}

return { default: AddCollege, CollegeForm }
})()

// CollegeInstitutionManagement screen and private helpers.
const CollegeInstitutionManagementScreen = (() => {
const ProjectSelect = SearchableSelectImports_ProjectSelect
const collegeLogoValue = collegeLogoImports_collegeLogoValue
const normalizeCollegeImpact = collegeImpactImports_normalizeCollegeImpact
const countCollegeFaculty = collegeImpactImports_countCollegeFaculty
const facultyApi = apiEndpointsImports_facultyApi
const newestFirst = newestFirstImports_newestFirst
const rememberCreated = newestFirstImports_rememberCreated
const showSuccess = toastImports_showSuccess
const showError = toastImports_showError
const userDirectoryApi = apiEndpointsImports_userDirectoryApi
const useToastState = useToastStateImports_default

const ExportMenu = ExportMenuImports_default
const collegeColumns = exportColumnsImports_collegeColumns
const collegeSettingsColumns = exportColumnsImports_collegeSettingsColumns
const useState = reactImports_useState
const useEffect = reactImports_useEffect
const useRef = reactImports_useRef
const useNavigate = react_router_domImports_useNavigate

const EditIcon = FiEdit2
const Plus = FiPlus
const DashboardLayout = DashboardLayoutImports_default

const PAGE_SIZE = TablePaginationImports_PAGE_SIZE
const TablePagination = TablePaginationImports_default
const StatusConfirmDialog = StatusConfirmDialogImports_default
const StatusBadge = StatusBadgeImports_default
const ERP_EVENTS = eventBusImports_ERP_EVENTS
const eventBus = eventBusImports_default
const InfoCard = InfoCardImports_default

const createCollegeSettings = collegeApiImports_createCollegeSettings
const cacheCollegeLogo = collegeApiImports_cacheCollegeLogo
const cacheCollegeDates = collegeApiImports_cacheCollegeDates
const fetchCollegeLogo = collegeApiImports_fetchCollegeLogo
const isBackendCollegeLogo = collegeApiImports_isBackendCollegeLogo
const getCollegeLogoUrl = collegeApiImports_getCollegeLogoUrl
const getCollegeLogoEndpoint = collegeApiImports_getCollegeLogoEndpoint
const getCollegeById = collegeApiImports_getCollegeById
const getCollegeDeactivationImpact = collegeApiImports_getCollegeDeactivationImpact
const getCollegeSettings = collegeApiImports_getCollegeSettings
const getColleges = collegeApiImports_getColleges
const isValidWebsite = collegeApiImports_isValidWebsite
const normalizeWebsite = collegeApiImports_normalizeWebsite
const readCollegeExtendedDetails = collegeApiImports_readCollegeExtendedDetails
const readCachedCollegeLogo = collegeApiImports_readCachedCollegeLogo
const readCachedCollegeDates = collegeApiImports_readCachedCollegeDates
const unwrapCollegeRecord = collegeApiImports_unwrapCollegeRecord
const searchColleges = collegeApiImports_searchColleges
const updateCollege = collegeApiImports_updateCollege
const updateCollegeSettings = collegeApiImports_updateCollegeSettings
const updateCollegeStatus = collegeApiImports_updateCollegeStatus
const uploadCollegeLogo = collegeApiImports_uploadCollegeLogo
const WEBSITE_VALIDATION_MESSAGE = collegeApiImports_WEBSITE_VALIDATION_MESSAGE
const showDeactivationBlocked = DeactivationBlockedDialogImports_showDeactivationBlocked

const COLLEGE_TYPES = ['Engineering', 'Arts & Science', 'Medical', 'Management', 'Polytechnic', 'Other']

const emptyCollege = {
  id: null,
  name: '',
  code: '',
  type: '',
  university: '',
  address: '',
  city: '',
  state: '',
  pincode: '',
  contact: '',
  email: '',
  website: '',
  logo: '',
  principal: '',
  accreditation: '',
  status: 'active',
}

// Matches CollegeSettingRequestDto from the Swagger doc
const emptySettingsForm = {
  collegeName: '',
  collegeCode: '',
  collegeEmail: '',
  phoneNumber: '',
  website: '',
  addressLine1: '',
  addressLine2: '',
  city: '',
  state: '',
  pincode: '',
  academicYear: '',
  semester: '',
  institutionType: COLLEGE_TYPES[0],
  dateFormat: 'dd-MM-yyyy',
  timeZone: 'Asia/Kolkata',
  status: 1,
}

function AcademicIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
      <path d="M6 12v5c3 3 9 3 12 0v-5" />
    </svg>
  )
}

function ContactIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  )
}

function validateCollege(values) {
  const errors = {}
  if (!values.name.trim()) errors.name = 'College name is required.'
  if (!values.code.trim()) errors.code = 'College code is required.'
  if (!values.university.trim()) errors.university = 'University name is required.'
  if (!values.city.trim()) errors.city = 'City is required.'
  if (!values.state.trim()) errors.state = 'State is required.'
  if (!values.pincode.trim()) {
    errors.pincode = 'Pincode is required.'
  } else if (!/^\d{6}$/.test(values.pincode.trim())) {
    errors.pincode = 'Pincode must be exactly 6 digits.'
  }
  if (!values.contact.trim()) {
    errors.contact = 'Contact number is required.'
  } else if (!/^\d{10}$/.test(values.contact.trim())) {
    errors.contact = 'Contact number must be exactly 10 digits.'
  }
  if (!values.email.trim()) {
    errors.email = 'Email is required.'
  } else if (!/^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z]{2,})+$/.test(values.email.trim())) {
    errors.email = 'Enter a valid email address.'
  }
  if (values.website.trim() && !isValidWebsite(normalizeWebsite(values.website))) {
    errors.website = WEBSITE_VALIDATION_MESSAGE
  }
  if (!values.principal.trim()) errors.principal = "Principal's name is required."
  return errors
}

function validateSettings(values) {
  const errors = {}
  if (!values.collegeName.trim()) errors.collegeName = 'College name is required.'
  if (!values.collegeCode.trim()) errors.collegeCode = 'College code is required.'
  if (!values.collegeEmail.trim()) {
    errors.collegeEmail = 'College email is required.'
  } else if (!/^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z]{2,})+$/.test(values.collegeEmail.trim())) {
    errors.collegeEmail = 'Enter a valid email address.'
  }
  return errors
}

const getResponseList = (responseData) => {
  const data = responseData?.data ?? responseData
  if (Array.isArray(data)) return data
  if (Array.isArray(data?.items)) return data.items
  if (Array.isArray(data?.records)) return data.records
  if (data && typeof data === 'object') return [data]
  return []
}

const getApiErrorMessage = (error, fallback) => {
  if (error?.response?.status === 401) return 'Your session has expired. Please sign in again.'
  if (error?.response?.status === 403) return "You don't have permission to manage colleges."
  const responseData = error?.response?.data
  let parsedData = responseData
  if (typeof responseData === 'string') {
    try { parsedData = JSON.parse(responseData) } catch { parsedData = null }
  }
  const rawError = `${typeof responseData === 'string' ? responseData : ''} ${error?.message || ''}`
  const validationFields = Object.keys(parsedData?.errors || {})
  if (/PrincipalEmail/i.test(rawError)) return 'Please enter a valid principal email address.'
  if (validationFields.some((field) => field.toLowerCase() === 'principalemail')) return 'Please enter a valid principal email address.'
  if (validationFields.length) return 'Please check the entered college details and try again.'
  const responseMessage = parsedData?.message || parsedData?.error || (parsedData?.title === 'One or more validation errors occurred.' ? '' : parsedData?.title)
  const errorMessage = /^\s*[{[]/.test(String(error?.message || '')) ? '' : error?.message
  return responseMessage || errorMessage || fallback
}

const getCollegeRecords = (responseData) => {
  const data = responseData?.data ?? responseData
  if (Array.isArray(data)) return data
  if (Array.isArray(data?.items)) return data.items
  if (Array.isArray(data?.colleges)) return data.colleges
  if (Array.isArray(data?.records)) return data.records
  if (Array.isArray(data?.result)) return data.result
  if (Array.isArray(data?.data)) return data.data
  return data && typeof data === 'object' ? [data] : []
}

const hasValue = (value) => value !== null && value !== undefined && String(value).trim() !== ''
const displayValue = (value) => hasValue(value) ? value : 'Not provided'

const toFiniteNumber = (value) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null
}

const extractSummaryValue = (source, keys) => {
  if (!source || typeof source !== 'object') return null
  const seen = new Set()
  const queue = [source]

  while (queue.length) {
    const current = queue.shift()
    if (!current || typeof current !== 'object') continue
    const identity = typeof current === 'object' ? JSON.stringify(current) : String(current)
    if (seen.has(identity)) continue
    seen.add(identity)

    for (const key of keys) {
      if (Object.prototype.hasOwnProperty.call(current, key)) {
        const value = toFiniteNumber(current[key])
        if (value !== null) return value
      }
    }

    Object.values(current).forEach((entry) => {
      if (entry && typeof entry === 'object') queue.push(entry)
    })
  }

  return null
}

const deriveCollegeSummary = (source, records = []) => {
  const normalizedSource = source?.data ?? source ?? {}
  const defaultCounts = {
    total: records.length,
    active: records.filter((college) => college.status === 'active').length,
    inactive: records.filter((college) => college.status === 'inactive').length,
  }

  const total = extractSummaryValue(normalizedSource, ['totalElements', 'total', 'count', 'totalCount', 'totalRecords']) ?? defaultCounts.total
  const active = extractSummaryValue(normalizedSource, ['activeCount', 'activeTotal', 'active', 'totalActive', 'activeElements']) ?? defaultCounts.active
  const inactive = extractSummaryValue(normalizedSource, ['inactiveCount', 'inactiveTotal', 'inactive', 'totalInactive', 'inactiveElements']) ?? Math.max(total - active, 0)

  return {
    total,
    active,
    inactive,
    hasGlobalMeta: extractSummaryValue(normalizedSource, ['totalElements', 'total', 'count', 'totalCount', 'totalRecords']) !== null || extractSummaryValue(normalizedSource, ['activeCount', 'activeTotal', 'active', 'totalActive', 'activeElements']) !== null || extractSummaryValue(normalizedSource, ['inactiveCount', 'inactiveTotal', 'inactive', 'totalInactive', 'inactiveElements']) !== null,
  }
}

const mapCollege = (record) => {
  const id = record.id ?? record.collegeId ?? record.CollegeId ?? record.Id
  const code = record.code ?? record.collegeCode ?? record.CollegeCode ?? ''
  const name = record.name ?? record.collegeName ?? record.CollegeName ?? ''
  const logoValue = collegeLogoValue(record)
  const cachedLogo = (id ? readCachedCollegeLogo(id) : '') || (code ? readCachedCollegeLogo(code) : '') || (name ? readCachedCollegeLogo(name) : '') || (record.collegeName ? readCachedCollegeLogo(record.collegeName) : '') || (record.collegeCode ? readCachedCollegeLogo(record.collegeCode) : '')
  if (logoValue) {
    cacheCollegeLogo(id, logoValue, [code, name, record.collegeCode, record.collegeName])
  }
  const address = record.addressDetails ?? record.addressInfo ?? {}
  const contact = record.contactDetails ?? record.contactInfo ?? {}
  const administration = record.administration ?? record.principalDetails ?? {}
  const accreditation = record.accreditationDetails && typeof record.accreditationDetails === 'object' ? record.accreditationDetails : {}
  const extended = readCollegeExtendedDetails(record)
  const cachedDates = (id ? readCachedCollegeDates(id) : null) || (code ? readCachedCollegeDates(code) : null) || (name ? readCachedCollegeDates(name) : null) || (record.collegeName ? readCachedCollegeDates(record.collegeName) : null) || (record.collegeCode ? readCachedCollegeDates(record.collegeCode) : null) || {}
  const startDate = record.startDate ?? record.StartDate ?? record.start_date ?? extended.startDate ?? cachedDates?.startDate ?? ''
  const endDate = record.endDate ?? record.EndDate ?? record.end_date ?? extended.endDate ?? cachedDates?.endDate ?? ''
  if (startDate || endDate) {
    cacheCollegeDates(id, { startDate, endDate }, [code, name, record.collegeCode, record.collegeName])
  }
  return ({
  id,
  completion: calculateCompletion(completionSchemas.college, { ...record, logoPath: logoValue }),
  createdBy: record.createdBy ?? record.CreatedBy ?? '',
  name: record.name ?? record.collegeName ?? record.CollegeName ?? '',
  code: record.code ?? record.collegeCode ?? record.CollegeCode ?? '',
  type: record.type ?? record.collegeType ?? record.CollegeType ?? record.institutionType ?? '',
  university: record.university ?? record.universityName ?? record.UniversityName ?? '',
  startDate,
  endDate,
  address: record.address ?? record.addressLine1 ?? record.Address ?? '',
  addressLine1: record.addressLine1 ?? address.addressLine1 ?? record.address ?? '',
  addressLine2: record.addressLine2 ?? address.addressLine2 ?? '',
  area: record.area ?? address.area ?? extended.area ?? '',
  district: record.district ?? address.district ?? extended.district ?? '',
  country: record.country ?? address.country ?? '',
  city: record.city ?? address.city ?? record.City ?? '',
  state: record.state ?? address.state ?? record.State ?? '',
  pincode: String(record.pincode ?? address.pincode ?? record.Pincode ?? ''),
  contact: String(record.contact ?? record.contactNumber ?? record.phoneNumber ?? record.mobile ?? record.phone ?? contact.contactNumber ?? contact.phoneNumber ?? contact.mobile ?? contact.phone ?? record.Contact ?? ''),
  alternateContact: String(record.alternateContact ?? record.alternateContactNumber ?? record.alternatePhoneNumber ?? contact.alternateContactNumber ?? extended.alternateContactNumber ?? ''),
  email: record.email ?? record.collegeEmail ?? contact.email ?? record.Email ?? '',
  website: record.website ?? record.Website ?? contact.website ?? contact.Website ?? '',
  logo: getCollegeLogoUrl(id, logoValue || cachedLogo, [code, name, record.collegeCode, record.collegeName]),
  principal: record.principal ?? record.principalName ?? administration.principalName ?? record.PrincipalName ?? '',
  contactPerson: record.contactPerson ?? record.ContactPerson ?? '',
  principalEmail: record.principalEmail ?? administration.principalEmail ?? extended.principalEmail ?? '',
  principalContact: record.principalContact ?? record.principalPhone ?? administration.principalContact ?? extended.principalContact ?? '',
  accreditation: extended.accreditationSummary ?? '',
  accreditationStatus: record.accreditationStatus ?? accreditation.status ?? extended.accreditationStatus ?? '',
  accreditationBody: record.accreditationBody ?? accreditation.body ?? accreditation.accreditationBody ?? extended.accreditationBody ?? '',
  accreditationGrade: record.accreditationGrade ?? accreditation.grade ?? extended.accreditationGrade ?? '',
  accreditationNumber: record.accreditationNumber ?? accreditation.number ?? extended.accreditationNumber ?? '',
  validFrom: record.validFrom ?? record.accreditationValidFrom ?? accreditation.validFrom ?? extended.validFrom ?? '',
  validUntil: record.validUntil ?? record.accreditationValidUntil ?? accreditation.validUntil ?? extended.validUntil ?? '',
  status: String(record.status ?? (record.isActive === false ? 'inactive' : 'active')).toLowerCase() === 'active' || record.isActive === true || Number(record.status) === 1 ? 'active' : 'inactive',
  })
}

function CollegeEmblemBadge({ name, code, className = 'cm-logo-thumb' }) {
  const cleanCode = String(code || '').trim().toUpperCase()
  const cleanName = String(name || '').trim()
  const displayCode = cleanCode || cleanName.split(/\s+/).filter(Boolean).map(w => w[0]).join('').slice(0, 3).toUpperCase() || 'COL'

  const seed = Array.from(cleanCode || cleanName).reduce((acc, c) => acc + c.charCodeAt(0), 0)
  const palettes = [
    { bg1: '#0F172A', bg2: '#0F172A', accent: '#f2bc35', text: '#ffffff' },
    { bg1: '#064e3b', bg2: '#059669', accent: '#34d399', text: '#ffffff' },
    { bg1: '#123F73', bg2: '#1769C2', accent: '#A9D3F7', text: '#ffffff' },
    { bg1: '#831843', bg2: '#db2777', accent: '#fbcfe8', text: '#ffffff' },
    { bg1: '#0F172A', bg2: '#1769C2', accent: '#C7DFFF', text: '#ffffff' },
    { bg1: '#78350f', bg2: '#1769C2', accent: '#C7DFFF', text: '#ffffff' },
  ]
  const palette = palettes[seed % palettes.length]

  return (
    <div
      className={`cm-logo-emblem ${className}`}
      title={`${cleanName}${cleanCode ? ` (${cleanCode})` : ''}`}
      style={{
        background: `linear-gradient(135deg, ${palette.bg1} 0%, ${palette.bg2} 100%)`,
        borderColor: `${palette.accent}88`,
        color: palette.text,
      }}
    >
      <svg className="cm-emblem-icon" viewBox="0 0 24 24" fill="none" stroke={palette.accent} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
        <path d="M6 12v5c3 3 9 3 12 0v-5" />
      </svg>
      <span className="cm-emblem-code">{displayCode}</span>
    </div>
  )
}

function CollegeLogoImage({ src, fallbackSrc = '', alt, code, className = 'cm-logo-thumb', onError }) {
  const [objectUrl, setObjectUrl] = useState('')
  const [hasError, setHasError] = useState(false)
  const [failedSource, setFailedSource] = useState('')
  const source = !src || failedSource === src ? fallbackSrc : src
  const retryFallback = () => {
    if (fallbackSrc && source !== fallbackSrc) setFailedSource(src)
    else { setHasError(true); onErrorRef.current?.() }
  }
  const onErrorRef = useRef(onError)
  const isProtectedLogo = Boolean(source) && isBackendCollegeLogo(source)
  const isDirectImage = Boolean(source) && !isProtectedLogo

  useEffect(() => { onErrorRef.current = onError }, [onError])

  useEffect(() => {
    setHasError(false)
    if (!isProtectedLogo) {
      setObjectUrl('')
      return undefined
    }

    setObjectUrl('')
    let active = true
    let nextObjectUrl = ''
    fetchCollegeLogo(source)
      .then((image) => {
        nextObjectUrl = URL.createObjectURL(image)
        if (active) setObjectUrl(nextObjectUrl)
      })
      .catch(() => {
        if (active) {
          if (fallbackSrc && source !== fallbackSrc) setFailedSource(src)
          else { setHasError(true); onErrorRef.current?.() }
        }
      })

    return () => {
      active = false
      if (nextObjectUrl) URL.revokeObjectURL(nextObjectUrl)
    }
  }, [src, source, fallbackSrc, isProtectedLogo])

  if (isDirectImage && !hasError) {
    return (
      <img
        src={source}
        alt={alt}
        className={className}
        onError={retryFallback}
      />
    )
  }

  if (isProtectedLogo && objectUrl && !hasError) {
    return (
      <img
        src={objectUrl}
        alt={alt}
        className={className}
        onError={retryFallback}
      />
    )
  }

  return <CollegeEmblemBadge name={alt} code={code} className={className} />
}

const collegePayload = (college, hasNewLogo = false) => ({
  name: college.name.trim(),
  code: college.code.trim(),
  type: college.type,
  university: college.university.trim(),
  address: college.address.trim(),
  city: college.city.trim(),
  state: college.state.trim(),
  pincode: college.pincode.trim(),
  contact: college.contact.trim(),
  email: college.email.trim(),
  ...(normalizeWebsite(college.website) ? { Website: normalizeWebsite(college.website) } : {}),
  logo: college.logo || '',
  principal: college.principal.trim(),
  accreditation: college.accreditation.trim(),
})

const mapRecordToForm = (record) => ({
  collegeName: record.collegeName ?? '',
  collegeCode: record.collegeCode ?? '',
  collegeEmail: record.collegeEmail ?? '',
  phoneNumber: record.phoneNumber ?? '',
  website: record.website ?? record.Website ?? '',
  addressLine1: record.addressLine1 ?? '',
  addressLine2: record.addressLine2 ?? '',
  city: record.city ?? '',
  state: record.state ?? '',
  pincode: record.pincode ?? '',
  academicYear: record.academicYear ?? '',
  semester: record.semester ?? '',
  institutionType: record.institutionType || COLLEGE_TYPES[0],
  dateFormat: record.dateFormat ?? 'dd-MM-yyyy',
  timeZone: record.timeZone ?? 'Asia/Kolkata',
  status: record.status ?? 1,
})

function CollegeInstitutionManagement({ initialView = 'list' }) {
  const navigate = useNavigate()
  const { collegeAccess } = AcademicContextImports_useAcademic()
  const { access: effectiveAccess, canAction } = screenAccessImports_useScreenAccess()
  const assignedCollegeId = getUserCollegeId()
  const isSuperAdmin = collegeAccess?.isSuperAdmin === true || effectiveAccess?.isSuperAdmin === true
  const canCreateCollege = canAction('/college-institution-management', 'create')
  const canEditCollege = canAction('/college-institution-management', 'edit')
  const canDeleteCollege = isSuperAdmin && canAction('/college-institution-management', 'delete')
  const isAssignedCollegeAdmin = !isSuperAdmin && Boolean(assignedCollegeId)
  const currentUserId = effectiveAccess?.userId == null ? '' : String(effectiveAccess.userId)
  const canManageCollege = (college) => isSuperAdmin || String(college.id) === String(assignedCollegeId) || (currentUserId && String(college.createdBy) === currentUserId)
  const listRequest = reactImports_useRef(0)
  const detailRequest = reactImports_useRef(0)
  const [colleges, setColleges] = useState([])
  const [isCollegesLoading, setIsCollegesLoading] = useState(true)
  const [collegeError, setCollegeError] = useToastState('', 'error')
  const [isCollegeSaving, setIsCollegeSaving] = useState(false)
  const [isCollegeDetailsLoading, setIsCollegeDetailsLoading] = useState(false)

  const [viewMode, setViewMode] = useState(initialView) // list | edit | details | settings | settings-form
  const [activeId, setActiveId] = useState(null)
  const [formValues, setFormValues] = useState(emptyCollege)
  const [editLogoFile, setEditLogoFile] = useState(null)
  const [errors, setErrors] = useToastState({}, 'error')
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const statusFilterRef = useRef(null)
  const [collegeDraft, setCollegeDraft] = useState(readNewCollegeDraft)
  const [collegeForm, setCollegeForm] = useState(null)

  // College Settings state - real list from the backend
  const [settingsList, setSettingsList] = useState([])
  const [isSettingsLoading, setIsSettingsLoading] = useState(false)
  const [settingsListError, setSettingsListError] = useToastState('', 'error')

  const [settingsForm, setSettingsForm] = useState(emptySettingsForm)
  const [settingsErrors, setSettingsErrors] = useToastState({}, 'error')
  const [activeSettingsId, setActiveSettingsId] = useState(null)
  const [isSettingsSaving, setIsSettingsSaving] = useState(false)
  const [settingsSubmitError, setSettingsSubmitError] = useToastState('', 'error')
  const [settingsPage, setSettingsPage] = useState(1)
  const statusLock = useRef(false)
  const [statusError, setStatusError] = useToastState('', 'error')
  const [, setStatusNotice] = useToastState('', 'success')
  const [pendingStatus, setPendingStatus] = useState(null)
  const [collegeImpact, setCollegeImpact] = useState(null)
  const [isStatusSaving, setIsStatusSaving] = useState(false)
  const [collegeToDelete, setCollegeToDelete] = useState(null)
  const [collegeDeleteError, setCollegeDeleteError] = useState('')
  const [isCollegeDeleting, setIsCollegeDeleting] = useState(false)
  const collegeDeleteLock = useRef(false)
  const [adminInvitationsByCollege, setAdminInvitationsByCollege] = useState({})
  const [resendAdminModal, setResendAdminModal] = useState(null)
  const [collegeSummary, setCollegeSummary] = useState({ total: null, active: null, inactive: null, loading: true, error: '' })

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(5)

  // Logos that failed to load (broken/invalid URLs) fall back to the initial-letter avatar
  const [brokenLogoIds, setBrokenLogoIds] = useState(() => new Set())
  const markLogoBroken = (id) => setBrokenLogoIds((current) => new Set(current).add(id))

  const activeCollege = colleges.find((c) => String(c.id) === String(activeId)) || null

  const refreshCollegeSummary = async () => {
    try {
      const response = await getColleges()
      const loadedRecords = newestFirst('colleges', getCollegeRecords(response?.data ?? response)).map(mapCollege)
      const records = isAssignedCollegeAdmin ? loadedRecords.filter(canManageCollege) : loadedRecords
      const summary = deriveCollegeSummary(isAssignedCollegeAdmin ? null : response?.data ?? response, records)
      setCollegeSummary({
        total: summary.total,
        active: summary.active,
        inactive: summary.inactive,
        loading: false,
        error: '',
      })
      return records
    } catch (error) {
      setCollegeSummary({ total: null, active: null, inactive: null, loading: false, error: getApiErrorMessage(error, 'Unable to load college summary.') })
      return []
    }
  }

  const pickPreferredAdminRecord = (invitations = [], users = []) => {
    const normalizeEmail = val => String(val || '').trim()
    const inv = invitations.find(row => row.canResend || row.setupRequired) || invitations[0]
    const usr = users.find(row => row.canResendRegistrationEmail || row.mustChangePassword) || users[0]
    if (!inv && !usr) return null
    const email = normalizeEmail(inv?.email || usr?.email)
    const canResend = typeof inv?.canResend === 'boolean'
      ? inv.canResend
      : Boolean(usr?.canResendRegistrationEmail ?? usr?.mustChangePassword)
    const setupRequired = typeof inv?.setupRequired === 'boolean'
      ? inv.setupRequired
      : Boolean(usr?.mustChangePassword)
    return {
      userId: inv?.userId ?? usr?.userId,
      fullName: inv?.fullName || usr?.fullName || 'College Admin',
      email,
      invitationStatus: inv?.invitationStatus || usr?.invitationStatus || (setupRequired ? 'Pending Invitation' : 'Setup Complete'),
      emailStatus: inv?.emailStatus || usr?.emailStatus || 'Not Sent',
      accountStatus: usr?.accountStatus || (setupRequired ? 'Pending Invitation' : 'Active'),
      retryAfterSeconds: Math.max(Number(inv?.retryAfterSeconds || 0), Number(usr?.retryAfterSeconds || 0)),
      canResend,
      setupRequired,
      eligible: Boolean((inv?.userId ?? usr?.userId) && email && canResend && setupRequired),
    }
  }

  const loadAdminInvitations = async (collegeId = null) => {
    if (!isSuperAdmin || !userDirectoryApi?.invitations) return {}
    try {
      const params = { pageNumber: 1, pageSize: 1000, ...(collegeId ? { collegeId } : {}) }
      const rows = await userDirectoryApi.invitations(params)
      const list = Array.isArray(rows) ? rows : []
      const mapped = {}
      for (const row of list) {
        const key = String(row.collegeId || '')
        if (!key) continue
        if (!mapped[key] || row.canResend || row.setupRequired) {
          mapped[key] = row
        }
      }
      setAdminInvitationsByCollege(prev => (collegeId ? { ...prev, ...mapped } : mapped))
      return mapped
    } catch {
      return {}
    }
  }

  const resolveOrganizationAdmin = async (collegeId) => {
    const [invResult, usersResult] = await Promise.allSettled([
      userDirectoryApi?.invitations ? userDirectoryApi.invitations({ pageNumber: 1, pageSize: 50, collegeId }) : Promise.resolve([]),
      userDirectoryApi?.getAll ? userDirectoryApi.getAll({ collegeId, roleCode: 'COLLEGE_ADMIN', pageNumber: 1, pageSize: 50 }) : Promise.resolve([]),
    ])
    const invitations = invResult.status === 'fulfilled' && Array.isArray(invResult.value) ? invResult.value : []
    const users = usersResult.status === 'fulfilled' && Array.isArray(usersResult.value) ? usersResult.value : []
    return pickPreferredAdminRecord(invitations, users)
  }

  const openResendAdminModal = async (college) => {
    if (!isSuperAdmin || !college?.id) return
    const cached = adminInvitationsByCollege[String(college.id)]
    const initialAdmin = cached ? pickPreferredAdminRecord([cached], []) : null
    setResendAdminModal({
      college,
      admin: initialAdmin,
      loading: true,
      busy: false,
      error: '',
    })
    try {
      const resolved = await resolveOrganizationAdmin(college.id)
      setResendAdminModal(current => current && String(current.college?.id) === String(college.id)
        ? { ...current, admin: resolved || current.admin, loading: false }
        : current)
      if (resolved) {
        setAdminInvitationsByCollege(prev => ({ ...prev, [String(college.id)]: resolved }))
      }
    } catch (error) {
      setResendAdminModal(current => current && String(current.college?.id) === String(college.id)
        ? { ...current, loading: false, error: getApiErrorMessage(error, 'Unable to verify College Admin account details.') }
        : current)
    }
  }

  const confirmResendAdminEmail = async () => {
    if (!resendAdminModal || resendAdminModal.busy || !isSuperAdmin) return
    const { college, admin } = resendAdminModal
    if (!admin?.userId || !admin?.email) {
      const msg = 'No registered College Admin email address is available for this organization.'
      setResendAdminModal(curr => curr ? { ...curr, error: msg } : curr)
      showError(msg)
      return
    }
    setResendAdminModal(curr => curr ? { ...curr, busy: true, error: '' } : curr)
    try {
      const res = typeof userDirectoryApi.resendRegistrationEmail === 'function'
        ? await userDirectoryApi.resendRegistrationEmail(admin.userId, college.id)
        : await userDirectoryApi.resendInvitation(admin.userId)
      const msg = res?.message || `Registration email sent successfully to ${admin.email}.`
      setResendAdminModal(null)
      showSuccess(msg)
      await loadAdminInvitations(college.id)
    } catch (error) {
      const msg = getApiErrorMessage(error, 'Unable to resend registration email.')
      setResendAdminModal(curr => curr ? { ...curr, busy: false, error: msg } : curr)
      showError(msg)
    }
  }

  const filteredColleges = colleges.filter((college) =>
    (!statusFilter || college.status === statusFilter)
  )
  const activeCollegeFilters = [statusFilter === 'active' ? 'Active' : statusFilter === 'inactive' ? 'Inactive' : ''].filter(Boolean)
  const visibleCollegeDraft = collegeDraft

  // Calculate pagination details
  const totalPages = Math.max(1, Math.ceil(filteredColleges.length / itemsPerPage))
  const safeCurrentPage = Math.min(currentPage, totalPages)
  const startIndex = (safeCurrentPage - 1) * itemsPerPage
  const endIndex = Math.min(startIndex + itemsPerPage, filteredColleges.length)
  const displayedColleges = filteredColleges.slice(startIndex, endIndex)
  const settingsTotalPages = Math.max(1, Math.ceil(settingsList.length / PAGE_SIZE))
  const currentSettingsPage = Math.min(settingsPage, settingsTotalPages)
  const displayedSettings = settingsList.slice((currentSettingsPage - 1) * PAGE_SIZE, currentSettingsPage * PAGE_SIZE)

  const loadColleges = async (term = '') => {
    const request = ++listRequest.current
    setIsCollegesLoading(true)
    setCollegeError('')
    try {
      const response = term.trim() ? await searchColleges(term.trim()) : await getColleges()
      if (request !== listRequest.current) return
      const loadedRecords = newestFirst('colleges', getCollegeRecords(response?.data ?? response)).map(mapCollege)
      const records = isAssignedCollegeAdmin ? loadedRecords.filter(canManageCollege) : loadedRecords
      setColleges(newestFirst('colleges', records))

      if (!term.trim()) {
        const summary = deriveCollegeSummary(isAssignedCollegeAdmin ? null : response?.data ?? response, records)
        setCollegeSummary({
          total: summary.total,
          active: summary.active,
          inactive: summary.inactive,
          loading: false,
          error: '',
        })
      }
    } catch (error) {
      if (request !== listRequest.current) return
      setColleges([])
      setCollegeError(getApiErrorMessage(error, 'Unable to load colleges. Please try again.'))
      if (!searchTerm.trim()) {
        setCollegeSummary({ total: null, active: null, inactive: null, loading: false, error: getApiErrorMessage(error, 'Unable to load college summary.') })
      }
    } finally {
      if (request === listRequest.current) setIsCollegesLoading(false)
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => loadColleges(searchTerm), searchTerm.trim() ? 300 : 0)
    return () => { window.clearTimeout(timer); listRequest.current++ }
  }, [searchTerm])

  useEffect(() => {
    if (isSuperAdmin) loadAdminInvitations()
  }, [isSuperAdmin])

  useEffect(() => {
    const refreshDraft = () => setCollegeDraft(readNewCollegeDraft())
    window.addEventListener('storage', refreshDraft)
    const timer = window.setInterval(refreshDraft, 1000)
    return () => { window.removeEventListener('storage', refreshDraft); window.clearInterval(timer) }
  }, [])

  const handleSearchChange = (e) => {
    setSearchTerm(e.target.value)
    setCurrentPage(1)
  }

  const updateField = ({ target: { name, value } }) => {
    setFormValues((current) => ({ ...current, [name]: value }))
    setErrors((current) => ({ ...current, [name]: '' }))
  }

  const normalizeEditWebsite = () => {
    setFormValues((current) => ({ ...current, website: normalizeWebsite(current.website) }))
  }

  const handleLogoUpload = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    // Use the same server-safe image rules as the Add College screen. The
    // edit panel previously accepted any file and only failed after it had
    // been submitted to the logo endpoint.
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      e.target.value = ''
      setCollegeError('Choose a PNG, JPG, JPEG, or WEBP image for the college logo.')
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      e.target.value = ''
      setCollegeError('College logo must be 2 MB or smaller.')
      return
    }
    setCollegeError('')
    setEditLogoFile(file)
    const reader = new FileReader()
    reader.onload = () => {
      setFormValues((current) => ({ ...current, logo: reader.result }))
    }
    reader.onerror = () => {
      setEditLogoFile(null)
      setCollegeError('The selected college logo could not be read. Please choose another image.')
    }
    reader.readAsDataURL(file)
  }

  const openAdd = () => setCollegeForm({})

  const closeCollegeForm = reactImports_useCallback(() => {
    setCollegeForm(null)
    setCollegeDraft(readNewCollegeDraft())
  }, [])

  const afterCollegeSave = ({ created }) => {
    closeCollegeForm()
    if (created) setCurrentPage(1)
    loadColleges(searchTerm)
    if (searchTerm.trim()) refreshCollegeSummary()
  }

  const openEdit = async (college) => {
    if (!canManageCollege(college)) {
      setCollegeError('You can only edit colleges assigned to or created by your account.')
      return
    }
    backToList()
    setCollegeForm({ editId: String(college.id) })
  }

  const openDetails = async (college) => {
    const request = ++detailRequest.current
    setIsCollegeDetailsLoading(true)
    setCollegeError('')
    setActiveId(college.id)
    setViewMode('details')
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' })
    try {
      const response = await getCollegeById(college.id)
      if (request !== detailRequest.current) return
      const detailRecord = unwrapCollegeRecord(response)
      const detail = mapCollege(Object.keys(detailRecord).length ? detailRecord : college)
      setColleges((current) => current.map((item) => (String(item.id) === String(detail.id) ? detail : item)))
      if (isSuperAdmin) {
        resolveOrganizationAdmin(college.id).then(resolved => {
          if (resolved) setAdminInvitationsByCollege(prev => ({ ...prev, [String(college.id)]: resolved }))
        }).catch(() => {})
      }
    } catch (error) {
      if (request !== detailRequest.current) return
      setCollegeError(getApiErrorMessage(error, 'Unable to load college details. Please try again.'))
    } finally {
      if (request === detailRequest.current) setIsCollegeDetailsLoading(false)
    }
  }

  const backToList = () => {
    detailRequest.current++
    if (initialView === 'settings') {
      navigate('/college-institution-management')
      return
    }
    setViewMode('list')
    setActiveId(null)
    setErrors({})
  }

  const handleSave = async (e) => {
    e.preventDefault()
    const nextErrors = validateCollege(formValues)
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    if (!activeId || isCollegeSaving) return

    setIsCollegeSaving(true)
    setCollegeError('')
    try {
      const response = await updateCollege(activeId, collegePayload(formValues, Boolean(editLogoFile)))
      if (editLogoFile || formValues.logo) {
        if (editLogoFile) {
          try {
            await uploadCollegeLogo(activeId, editLogoFile)
          } catch (logoErr) {
            console.warn('Backend logo upload notice:', logoErr.message)
          }
        }
        // The server persists only a filename. Cache its logo endpoint so the
        // sidebar can load the uploaded image after navigation/reload.
        cacheCollegeLogo(activeId, getCollegeLogoUrl(activeId, ''), [formValues.code, formValues.name, formValues.collegeCode, formValues.collegeName])
        setBrokenLogoIds((current) => { const next = new Set(current); next.delete(activeId); return next })
      }
      const updated = mapCollege((response.data?.data ?? response.data) || { ...formValues, id: activeId })
      setColleges((current) => current.map((college) => (college.id === activeId ? updated : college)))
      backToList()
      eventBus.emit(ERP_EVENTS.ACADEMIC_UPDATED, { collegeId: activeId })
      showSuccess('College updated successfully.'); await Promise.all([loadColleges(searchTerm), refreshCollegeSummary()])
    } catch (error) {
      setCollegeError(getApiErrorMessage(error, 'Unable to update this college. Please try again.'))
    } finally {
      setIsCollegeSaving(false)
    }
  }

  const loadCollegeImpact = async (collegeId) => {
    try {
      const response = await getCollegeDeactivationImpact(collegeId)
      const impact = response.data?.data
      const facultyCount = impact && impact.facultyCount == null
        ? await countCollegeFaculty(facultyApi.getAll, collegeId)
        : undefined
      return normalizeCollegeImpact(impact, facultyCount)
    } catch (error) {
      throw new Error(getApiErrorMessage(error, 'Unable to verify associated data. The college was not deactivated. Please retry.'))
    }
  }

  const showCollegeBlocked = (college, impact) => showDeactivationBlocked({
    entity: 'college', name: college.name, ...impact,
  })

  const toggleStatus = async (college) => {
    if (statusLock.current) return
    setStatusError('')
    setStatusNotice('')
    const nextStatus = college.status === 'active' ? 'inactive' : 'active'
    setCollegeImpact(null)
    if (nextStatus === 'inactive') {
      try {
        const impact = await loadCollegeImpact(college.id)
        if (impact.totalCount > 0) {
          showCollegeBlocked(college, impact)
          return
        }
        setCollegeImpact(impact)
      } catch (error) {
        setStatusError(`${college.name}: ${error.message}`)
        return
      }
    }
    setPendingStatus({ college, nextStatus })
  }
  const confirmStatusChange = async () => {
    if (!pendingStatus || statusLock.current) return
    statusLock.current = true
    const { college, nextStatus } = pendingStatus
    if (nextStatus === 'inactive' && collegeImpact?.totalCount > 0) {
      setPendingStatus(null)
      showCollegeBlocked(college, collegeImpact)
      statusLock.current = false
      return
    }
    setIsStatusSaving(true)
    setStatusError('')
    try {
      const response = await updateCollegeStatus(college.id, nextStatus === 'active' ? 1 : 0)
      if (response.data?.success === false) throw new Error('College status could not be updated. Please try again.')
      eventBus.emit(ERP_EVENTS.ACADEMIC_UPDATED)
      setPendingStatus(null)
      setCollegeImpact(null)
      setStatusNotice(nextStatus === 'active' ? 'College activated successfully.' : 'College deactivated successfully.')
      await Promise.all([loadColleges(searchTerm), refreshCollegeSummary()])
    } catch (error) {
      if (error.response?.data?.impact) {
        setPendingStatus(null)
        showCollegeBlocked(college, error.response.data.impact)
        return
      }
      setStatusError(getApiErrorMessage(error, 'Unable to update college status. Please try again.'))
    } finally {
      statusLock.current = false
      setIsStatusSaving(false)
    }
  }

  const confirmCollegeDelete = async () => {
    if (!canDeleteCollege || !collegeToDelete || collegeDeleteLock.current) return
    collegeDeleteLock.current = true
    setIsCollegeDeleting(true)
    setCollegeDeleteError('')
    try {
      await deleteCollege(collegeToDelete.id)
      setCollegeToDelete(null)
      eventBus.emit(ERP_EVENTS.ACADEMIC_UPDATED)
      showSuccess('Organization deleted successfully.')
      await Promise.all([loadColleges(searchTerm), refreshCollegeSummary()])
    } catch (error) {
      setCollegeDeleteError(getApiErrorMessage(error, 'Unable to delete this organization. Please try again.'))
    } finally {
      collegeDeleteLock.current = false
      setIsCollegeDeleting(false)
    }
  }

  // -- College Settings: list --
  const fetchSettingsList = async () => {
    setIsSettingsLoading(true)
    setSettingsListError('')
    try {
      const response = await getCollegeSettings()
      setSettingsList(newestFirst('college-settings', getResponseList(response.data)))
      setSettingsPage(1)
    } catch (error) {
      setSettingsListError(getApiErrorMessage(error, 'Unable to load college settings. Please try again.'))
    } finally {
      setIsSettingsLoading(false)
    }
  }

  useEffect(() => {
    if (initialView === 'settings') fetchSettingsList()
  }, [initialView])

  const backToSettingsList = () => {
    setSettingsForm({ ...emptySettingsForm })
    setViewMode('settings')
    setActiveSettingsId(null)
    setSettingsErrors({})
    setSettingsSubmitError('')
  }

  const openAddSettings = () => {
    setSettingsForm(emptySettingsForm)
    setActiveSettingsId(null)
    setSettingsErrors({})
    setSettingsSubmitError('')
    setViewMode('settings-form')
  }

  const openEditSettings = (record) => {
    setSettingsForm(mapRecordToForm(record))
    setActiveSettingsId(record.id ?? null)
    setSettingsErrors({})
    setSettingsSubmitError('')
    setViewMode('settings-form')
  }

  const updateSettingsField = ({ target: { name, value } }) => {
    setSettingsForm((current) => ({
      ...current,
      [name]: name === 'status' ? Number(value) : value,
    }))
    setSettingsErrors((current) => ({ ...current, [name]: '' }))
  }

  const handleSaveSettings = async (e) => {
    e.preventDefault()
    const nextErrors = validateSettings(settingsForm)
    setSettingsErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    setIsSettingsSaving(true)
    setSettingsSubmitError('')
    try {
      if (activeSettingsId) {
        await updateCollegeSettings(activeSettingsId, settingsForm)
      } else {
        rememberCreated('college-settings', await createCollegeSettings(settingsForm))
        setSettingsPage(1)
      }
      showSuccess('College settings saved successfully.'); await fetchSettingsList()
      setSettingsForm({ ...emptySettingsForm })
    setViewMode('settings')
    } catch (error) {
      setSettingsSubmitError(getApiErrorMessage(error, 'Unable to save college settings. Please try again.'))
    } finally {
      setIsSettingsSaving(false)
    }
  }

  const openCollegeSummary = (status) => {
    setStatusFilter(status || '')
    setCurrentPage(1)
    setViewMode('list')
  }
  const summaryCards = [
    { label: 'Total', value: collegeSummary.total, tone: 'default', active: !statusFilter, onClick: () => openCollegeSummary('') },
    { label: 'Active', value: collegeSummary.active, tone: 'active', active: statusFilter === 'active', onClick: () => openCollegeSummary('active') },
    { label: 'Inactive', value: collegeSummary.inactive, tone: 'inactive', active: statusFilter === 'inactive', onClick: () => openCollegeSummary('inactive') },
  ]

  return (
    <DashboardLayout>
      <div className="college-management">
        {/* LIST VIEW */}
        {['list', 'details'].includes(viewMode) && (
          <>
            <Link className="college-back-link" to="/settings"><FiArrowLeft /> Global Settings</Link>
            <header className="college-config-heading">
              <div>
                <h1>Organization Configuration</h1>
              </div>
              <CompactSummaryImports_default label="Organization summary" items={summaryCards.map(({ label, value, tone, active, onClick }) => ({
                label: `${label} Organizations`,
                value: collegeSummary.loading || value === null ? '—' : Number(value).toLocaleString('en-IN'),
                tone: tone === 'inactive' ? 'danger' : tone,
                active,
                onClick,
              }))} />
            </header>
            {collegeSummary.error && !collegeError && <p role="alert">{collegeSummary.error}</p>}
            {visibleCollegeDraft?.values && canCreateCollege && (
              <aside className="college-config-draft">
                <div><small>Unsaved organization draft</small><strong>{visibleCollegeDraft.values.collegeName || 'New organization draft'}</strong></div>
                <div className="college-config-actions">
                  <button type="button" className="erp-btn erp-btn--primary" onClick={() => setCollegeForm({ resumeDraft: true })}>Resume draft</button>
                  <button type="button" className="erp-btn erp-btn--secondary" onClick={() => { localStorage.removeItem(NEW_COLLEGE_DRAFT_KEY); setCollegeDraft(null) }}>Discard draft</button>
                </div>
              </aside>
            )}
            <section className="college-config-directory" aria-labelledby="college-directory-title">
              <header className="college-config-directory-header">
                <h2 id="college-directory-title">Organization Directory</h2>
                <div className="college-config-actions">
                  {canCreateCollege && <button type="button" className="erp-btn erp-btn--primary" onClick={openAdd}><Plus aria-hidden="true" /> Add Organization</button>}
                </div>
              </header>
              <FilterPanelImports_default
                className="college-config-toolbar-filter"
                dismissOnOutside
                activeCount={activeCollegeFilters.length}
                search={<label className="college-config-search"><FiSearch aria-hidden="true" /><input type="search" placeholder="Search by organization name or code…" value={searchTerm} onChange={handleSearchChange} aria-label="Search organizations" /></label>}
                renderActions={filterToggle => (
                  <div className="college-config-toolbar-actions">
                    <ExportMenu
                      rows={filteredColleges}
                      columns={collegeColumns}
                      title="Organizations"
                      filename="organizations"
                      loading={isCollegesLoading || Boolean(collegeError)}
                      reportType="Excel"
                      onDownload={filteredColleges.length ? exportToXlsx : undefined}
                      includeCsv
                      printLandscape
                    />
                    {filterToggle}
                  </div>
                )}
                filters={<div className="college-config-filter-panel">
                  <div className="college-config-filter-fields">
                    <div className="college-config-filter-field">
                      <label htmlFor="organization-status-filter">Status</label>
                      <ProjectSelect id="organization-status-filter" ref={statusFilterRef} value={statusFilter} onChange={event => { setStatusFilter(event.target.value); setCurrentPage(1) }}>
                        <option value="">All</option>
                        <option value="active">Active</option>
                        <option value="inactive">Inactive</option>
                      </ProjectSelect>
                    </div>
                  </div>
                  {activeCollegeFilters.length > 0 && <div className="college-config-filter-footer">
                    <span className="college-config-filter-summary" role="status">Applied: {activeCollegeFilters.join(' · ')}</span>
                    <button type="button" className="filter-disclosure__clear-btn" onClick={() => {
                      setStatusFilter('')
                      setCurrentPage(1)
                      statusFilterRef.current?.focus()
                    }}><FiRotateCcw aria-hidden="true" /> Clear Filters</button>
                  </div>}
                </div>}
              />
            {isCollegesLoading ? (
              <div className="cm-empty">
                <p>Loading organizations...</p>
              </div>
            ) : collegeError ? (
              <div className="cm-empty cm-empty--error" role="alert">
                <p>{collegeError}</p>
                <button type="button" className="cm-secondary-btn" onClick={() => loadColleges(searchTerm)}>
                  Retry
                </button>
              </div>
            ) : filteredColleges.length === 0 ? (
              <EmptyStateImports_default
                className="college-config-empty"
                title={searchTerm || statusFilter ? 'No matching organizations' : 'No organizations found'}
                description={searchTerm || statusFilter ? 'Try a different search or adjust the filters.' : isAssignedCollegeAdmin ? 'No assigned or created organizations were found.' : visibleCollegeDraft?.values && canCreateCollege ? 'Resume your draft above to finish adding an organization.' : undefined}
              />
            ) : (
              <>
                <DataTable caption="Organizations" tableClassName="college-config-table" rows={filteredColleges} pagination={{ page: currentPage, pageSize: itemsPerPage, onPageChange: setCurrentPage }} columns={[
                  { key:'name', label:'Organization Name', className:'college-col-identity', render:college => <div className="college-config-identity"><div className="college-config-identity-details"><button type="button" className="college-config-name" title={college.name} aria-label={`View details for ${college.name}`} onClick={() => openDetails(college)}>{college.name}</button><small title={college.type}>{college.type}</small></div></div> },
                  { key:'code', label:'Organization Code', className:'college-col-code', render:college => <code className="college-config-truncate" title={college.code}>{college.code}</code> },
                  { key:'contact', label:'Contact', className:'college-col-contact', render:college => <div><span className="college-config-truncate" title={college.contact}>{college.contact || '—'}</span><small className="college-config-email college-config-truncate" title={college.email}>{college.email || '—'}</small></div> },
                  { key:'status', label:'Status', className:'college-col-status', render:college => <StatusBadge value={college.status === 'active' ? 'Active' : 'Inactive'} /> },
                ]} rowActions={college => (
                  <div className="college-config-row-actions">
                    <button type="button" className="table-action-btn" title={`View ${college.name}`} aria-label={`View ${college.name}`} onClick={() => openDetails(college)}><FiEye /></button>
                    {canEditCollege && canManageCollege(college) && <>
                      <button type="button" className="table-action-btn action-edit" title={`Edit ${college.name}`} aria-label={`Edit ${college.name}`} onClick={() => openEdit(college)}><EditIcon /></button>
                      <button type="button" className="table-action-btn" title={`${college.status === 'active' ? 'Deactivate' : 'Activate'} ${college.name}`} aria-label={`${college.status === 'active' ? 'Deactivate' : 'Activate'} ${college.name}`} onClick={() => toggleStatus(college)}>{college.status === 'active' ? <FiToggleRight data-status="active" /> : <FiToggleLeft data-status="inactive" />}</button>
                    </>}
                    {isSuperAdmin && canEditCollege && adminInvitationsByCollege[String(college.id)] && (adminInvitationsByCollege[String(college.id)].canResend || adminInvitationsByCollege[String(college.id)].setupRequired) && (
                      <button
                        type="button"
                        className="table-action-btn action-resend-email"
                        title={`Resend Registration Email for ${college.name}`}
                        aria-label={`Resend Registration Email for ${college.name}`}
                        onClick={() => openResendAdminModal(college)}
                      >
                        <FiMail aria-hidden="true" />
                      </button>
                    )}
                    {canDeleteCollege && <button
                      type="button"
                      className="table-action-btn action-delete"
                      title={`Delete ${college.name}`}
                      aria-label={`Delete ${college.name}`}
                      onClick={() => { setCollegeDeleteError(''); setCollegeToDelete(college) }}
                    ><FiTrash2 /></button>}
                  </div>
                )} />
              </>
            )}
            </section>
          </>
        )}

        {/* EDIT COLLEGE FORM MODAL */}
        {viewMode === 'edit' && (
          <>
            <button type="button" className="cm-modal-backdrop" aria-label="Close form dialog" onClick={backToList} />
            <form className="cm-form cm-modal-card" onSubmit={handleSave} noValidate>
              <header className="cm-header">
                <div>
                  <h1>Edit Organization</h1>
                  <p>Fill in the organization's details below.</p>
                </div>
                <button type="button" className="cm-secondary-btn" onClick={backToList}>
                  <FiArrowLeft /> Back
                </button>
              </header>

              {isCollegeDetailsLoading && <p>Loading organization details...</p>}
              {collegeError && <p className="cm-field-error" role="alert">{collegeError}</p>}

              <div className="cm-form-grid">
                <label>
                  <span>Organization Name *</span>
                  <input type="text" name="name" value={formValues.name} onChange={updateField} placeholder="e.g. Engineering College Name" />
                  {errors.name && <p className="cm-field-error">{errors.name}</p>}
                </label>

                <label>
                  <span>Organization Code *</span>
                  <input type="text" name="code" value={formValues.code} onChange={updateField} placeholder="e.g. ABCE001" />
                  {errors.code && <p className="cm-field-error">{errors.code}</p>}
                </label>

                <label>
                  <span>Organization Type *</span>
                  <ProjectSelect name="type" value={formValues.type} onChange={updateField}>
                    <option value="">Select Organization Type</option>
                    {COLLEGE_TYPES.map((type) => (
                      <option key={type} value={type}>{type}</option>
                    ))}
                  </ProjectSelect>
                </label>

                <label>
                  <span>University Name *</span>
                  <input type="text" name="university" value={formValues.university} onChange={updateField} placeholder="Affiliated university" />
                  {errors.university && <p className="cm-field-error">{errors.university}</p>}
                </label>

                <label className="cm-span-2">
                  <span>Address *</span>
                  <textarea name="address" value={formValues.address} onChange={updateField} rows={2} placeholder="Street, area, landmark" />
                </label>

                <label>
                  <span>City *</span>
                  <input type="text" name="city" value={formValues.city} onChange={updateField} />
                  {errors.city && <p className="cm-field-error">{errors.city}</p>}
                </label>

                <label>
                  <span>State *</span>
                  <input type="text" name="state" value={formValues.state} onChange={updateField} />
                  {errors.state && <p className="cm-field-error">{errors.state}</p>}
                </label>

                <label>
                  <span>Pincode *</span>
                  <input type="text" name="pincode" value={formValues.pincode} onChange={updateField} maxLength={6} placeholder="6-digit pincode" />
                  {errors.pincode && <p className="cm-field-error">{errors.pincode}</p>}
                </label>

                <label>
                  <span>Contact Number *</span>
                  <input type="text" name="contact" value={formValues.contact} onChange={updateField} maxLength={10} placeholder="10-digit mobile number" />
                  {errors.contact && <p className="cm-field-error">{errors.contact}</p>}
                </label>

                <label>
                  <span>Email *</span>
                  <input type="text" name="email" value={formValues.email} onChange={updateField} placeholder="office@example.org" />
                  {errors.email && <p className="cm-field-error">{errors.email}</p>}
                </label>

                <label>
                  <span>Website</span>
                  <input type="text" name="website" value={formValues.website} onChange={updateField} onBlur={normalizeEditWebsite} placeholder="https://organization.org" />
                  {errors.website && <p className="cm-field-error">{errors.website}</p>}
                </label>

                <label>
                  <span>Principal Name *</span>
                  <input type="text" name="principal" value={formValues.principal} onChange={updateField} />
                  {errors.principal && <p className="cm-field-error">{errors.principal}</p>}
                </label>

                <label className="cm-span-2">
                  <span>Accreditation Details</span>
                  <textarea name="accreditation" value={formValues.accreditation} onChange={updateField} rows={2} placeholder="e.g. NAAC A+, NBA accredited programs" />
                </label>

                <label className="cm-span-2">
                  <span>Organization Logo</span>
                  <input type="file" accept="image/*" onChange={handleLogoUpload} />
                  {(formValues.logo || activeId) && <CollegeLogoImage
                    src={formValues.logo}
                    fallbackSrc={activeId ? getCollegeLogoEndpoint(activeId) : ''}
                    alt={formValues.name || 'Organization logo'}
                    code={formValues.code}
                    className="cm-logo-preview"
                  />}
                </label>
              </div>

              <div className="cm-form-actions">
                <button type="button" className="cm-secondary-btn" onClick={backToList}>Cancel</button>
                <button type="submit" className="cm-primary-btn" disabled={isCollegeDetailsLoading || isCollegeSaving}>
                  {isCollegeSaving ? 'Saving Changes...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </>
        )}

        {collegeForm && <AddCollegeScreen.CollegeForm editId={collegeForm.editId} resumeDraft={collegeForm.resumeDraft} onDismiss={closeCollegeForm} onSaved={afterCollegeSave} />}
        {viewMode === 'details' && activeCollege && <ViewDialog className="college-workspace-dialog" title="Organization Details" subtitle={activeCollege.name} onClose={backToList} maxWidth="920px" exportFilename={`organization_${activeCollege.code || activeCollege.id}`} footerActions={canEditCollege && canManageCollege(activeCollege) ? <>
          {isSuperAdmin && (
            <button type="button" className="erp-btn erp-btn--secondary" onClick={() => openResendAdminModal(activeCollege)}>
              <FiMail aria-hidden="true" /> Resend Registration Email
            </button>
          )}
          <button className="erp-btn erp-btn--primary" onClick={() => openEdit(activeCollege)}>Edit organization</button>
        </> : null}>
          {isCollegeDetailsLoading ? <AsyncState status="loading" title="Loading college details…" /> : collegeError ? <AsyncState status="error" message={collegeError} onRetry={() => openDetails(activeCollege)} /> : <><CompletionSummary completion={activeCollege.completion} name={activeCollege.name} onClick={canEditCollege && canManageCollege(activeCollege) ? () => openEdit(activeCollege) : undefined} /><div className="college-config-detail-identity"><CollegeLogoImage src={activeCollege.logo} fallbackSrc={getCollegeLogoEndpoint(activeCollege.id)} alt="" code={activeCollege.code} className="college-config-logo" /><div><h3>{activeCollege.name}</h3><p>{[activeCollege.code, activeCollege.university].filter(value => value && !/^(null|undefined)$/i.test(String(value).trim())).join(' · ')}</p></div><StatusBadge value={activeCollege.status === 'active' ? 'Active' : 'Inactive'} /></div><div className="college-config-detail-grid">
                <InfoCard
                  title="Basic Organization Information"
                  icon={AcademicIcon}
                  items={[
                    { label: 'Organization Name', value: activeCollege.name },
                    { label: 'Organization Code', value: activeCollege.code },
                    { label: 'Organization Type', value: activeCollege.type },
                    { label: 'University Name', value: activeCollege.university },
                    { label: 'Start Date', value: activeCollege.startDate },
                    { label: 'End Date', value: activeCollege.endDate },
                    { label: 'Organization Status', value: activeCollege.status === 'active' ? 'Active' : 'Inactive' },
                  ]}
                />

                <InfoCard
                  title="Address Details"
                  icon={ContactIcon}
                  items={[
                    { label: 'Address', value: [activeCollege.addressLine1, activeCollege.addressLine2].filter(Boolean).join(', ') },
                    { label: 'Area', value: activeCollege.area },
                    { label: 'District', value: activeCollege.district },
                    { label: 'City', value: activeCollege.city },
                    { label: 'State', value: activeCollege.state },
                    { label: 'Pincode', value: activeCollege.pincode },
                    { label: 'Country', value: activeCollege.country },
                  ]}
                />

                <InfoCard
                  title="Contact Details"
                  icon={ContactIcon}
                  items={[
                    { label: 'Contact Person', value: activeCollege.contactPerson },
                    { label: 'Contact Number', value: activeCollege.contact },
                    { label: 'Alternate Contact Number', value: activeCollege.alternateContact },
                    { label: 'Email', value: activeCollege.email },
                    { label: 'Website', value: activeCollege.website },
                  ]}
                />

                <InfoCard
                  title="Administration"
                  icon={AcademicIcon}
                  items={[
                    { label: 'Principal Email', value: activeCollege.principalEmail },
                    { label: 'Principal Contact', value: activeCollege.principalContact },
                    ...(isSuperAdmin && adminInvitationsByCollege[String(activeCollege.id)] ? [
                      { label: 'College Admin Name', value: adminInvitationsByCollege[String(activeCollege.id)].fullName },
                      { label: 'College Admin Email', value: adminInvitationsByCollege[String(activeCollege.id)].email },
                      { label: 'Admin Registration Status', value: adminInvitationsByCollege[String(activeCollege.id)].invitationStatus },
                    ] : []),
                  ]}
                />

                <InfoCard
                  title="Accreditation Details"
                  icon={AcademicIcon}
                  items={[
                    { label: 'Accreditation Status', value: activeCollege.accreditationStatus },
                    { label: 'Accreditation Body', value: activeCollege.accreditationBody },
                    { label: 'Accreditation Grade', value: activeCollege.accreditationGrade },
                    { label: 'Accreditation Number', value: activeCollege.accreditationNumber },
                    { label: 'Valid From', value: activeCollege.validFrom },
                    { label: 'Valid Until', value: activeCollege.validUntil },
                  ]}
                /></div></>}
        </ViewDialog>}

        {/* COLLEGE SETTINGS - LIST VIEW, backed by /api/college-settings */}
        {viewMode === 'settings' && (
          <div className="cm-settings">
            <header className="cm-header">
              <div>
                <h1>Organization Settings</h1>
                <p>Manage academic and organization settings for every organization.</p>
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <ExportMenu rows={settingsList} columns={collegeSettingsColumns} title="Organization Settings" filename="organization-settings" loading={isSettingsLoading || Boolean(settingsListError)} /><button type="button" className="cm-primary-btn" onClick={openAddSettings}>
                  + Add Settings
                </button>
                <button type="button" className="cm-secondary-btn" onClick={backToList}>
                  <FiArrowLeft /> Back
                </button>
              </div>
            </header>

            {isSettingsLoading && <p>Loading organization settings...</p>}

            {!isSettingsLoading && settingsListError && (
              <div className="cm-empty cm-empty--error" role="alert">
                <p>{settingsListError}</p>
                <button type="button" className="cm-secondary-btn" onClick={fetchSettingsList}>
                  Retry
                </button>
              </div>
            )}

            {!isSettingsLoading && !settingsListError && settingsList.length === 0 && (
              <div className="cm-empty">
                <p>No organization settings found.</p>
                <button type="button" className="cm-primary-btn" onClick={openAddSettings}>
                  + Add your first settings record
                </button>
              </div>
            )}

            {!isSettingsLoading && !settingsListError && settingsList.length > 0 && (
              <div className="cm-table-wrap">
                <table className="cm-table">
                  <thead>
                    <tr>
                      <th>Organization Name</th>
                      <th className="table-center">Code</th>
                      <th>Email</th>
                      <th>City / State</th>
                      <th className="table-center">Academic Year</th>
                      <th className="table-center">Semester</th>
                      <th>Type</th>
                      <th className="table-center">Status</th>
                      <th className="table-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayedSettings.map((item) => (
                      <tr key={item.id}>
                        <td>{item.collegeName}</td>
                        <td className="table-center">{item.collegeCode}</td>
                        <td>{item.collegeEmail}</td>
                        <td>{item.city}, {item.state}</td>
                        <td className="table-center">{item.academicYear}</td>
                        <td className="table-center">{item.semester}</td>
                        <td>{item.institutionType}</td>
                        <td className="table-center">
                          <span className={`cm-status-badge ${item.status === 1 ? 'active' : 'inactive'}`}>
                            {item.status === 1 ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td className="table-center">
                            <div className="cm-actions table-actions-group">
                              <button
                                type="button"
                                className="table-action-btn action-edit cm-action-icon-btn cm-edit-action"
                                title="Edit Settings"
                                aria-label="Edit Settings"
                                onClick={() => openEditSettings(item)}
                              >
                                <EditIcon />
                              </button>
                            </div>
                          </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <TablePagination page={currentSettingsPage} totalPages={settingsTotalPages} onPageChange={setSettingsPage} />
              </div>
            )}
          </div>
        )}

        {/* COLLEGE SETTINGS - ADD / EDIT FORM MODAL */}
        {viewMode === 'settings-form' && (
          <>
            <button type="button" className="cm-modal-backdrop" aria-label="Close form dialog" onClick={backToSettingsList} />
            <form className="cm-form cm-modal-card" onSubmit={handleSaveSettings} noValidate>
              <header className="cm-header">
                <div>
                  <h1>{activeSettingsId ? 'Edit Organization Settings' : 'Add Organization Settings'}</h1>
                  <p>Fill in the settings details below.</p>
                </div>
                <button type="button" className="cm-secondary-btn" onClick={backToSettingsList}>
                  <FiArrowLeft /> Back
                </button>
              </header>

              <div className="cm-form-grid">
                <label>
                  <span>Organization Name *</span>
                  <input type="text" name="collegeName" value={settingsForm.collegeName} onChange={updateSettingsField} />
                  {settingsErrors.collegeName && <p className="cm-field-error">{settingsErrors.collegeName}</p>}
                </label>

                <label>
                  <span>Organization Code *</span>
                  <input type="text" name="collegeCode" value={settingsForm.collegeCode} onChange={updateSettingsField} />
                  {settingsErrors.collegeCode && <p className="cm-field-error">{settingsErrors.collegeCode}</p>}
                </label>

                <label>
                  <span>Organization Email *</span>
                  <input type="text" name="collegeEmail" value={settingsForm.collegeEmail} onChange={updateSettingsField} />
                  {settingsErrors.collegeEmail && <p className="cm-field-error">{settingsErrors.collegeEmail}</p>}
                </label>

                <label>
                  <span>Phone Number</span>
                  <input type="text" name="phoneNumber" value={settingsForm.phoneNumber} onChange={updateSettingsField} />
                </label>

                <label>
                  <span>Website</span>
                  <input type="text" name="website" value={settingsForm.website} onChange={updateSettingsField} placeholder="https://organization.org" />
                </label>

                <label>
                  <span>Organization Type</span>
                  <ProjectSelect name="institutionType" value={settingsForm.institutionType} onChange={updateSettingsField}>
                    <option value="">Select Organization Type</option>
                    {COLLEGE_TYPES.map((type) => (
                      <option key={type} value={type}>{type}</option>
                    ))}
                  </ProjectSelect>
                </label>

                <label className="cm-span-2">
                  <span>Address Line 1</span>
                  <input type="text" name="addressLine1" value={settingsForm.addressLine1} onChange={updateSettingsField} />
                </label>

                <label className="cm-span-2">
                  <span>Address Line 2</span>
                  <input type="text" name="addressLine2" value={settingsForm.addressLine2} onChange={updateSettingsField} />
                </label>

                <label>
                  <span>City</span>
                  <input type="text" name="city" value={settingsForm.city} onChange={updateSettingsField} />
                </label>

                <label>
                  <span>State</span>
                  <input type="text" name="state" value={settingsForm.state} onChange={updateSettingsField} />
                </label>

                <label>
                  <span>Pincode</span>
                  <input type="text" name="pincode" value={settingsForm.pincode} onChange={updateSettingsField} />
                </label>

                <label>
                  <span>Academic Year</span>
                  <input type="text" name="academicYear" value={settingsForm.academicYear} onChange={updateSettingsField} placeholder="e.g. 2026-27" />
                </label>

                <label>
                  <span>Semester</span>
                  <input type="text" name="semester" value={settingsForm.semester} onChange={updateSettingsField} placeholder="e.g. Semester 2" />
                </label>

                <label>
                  <span>Date Format</span>
                  <input type="text" name="dateFormat" value={settingsForm.dateFormat} onChange={updateSettingsField} placeholder="e.g. dd-MM-yyyy" />
                </label>

                <label>
                  <span>Time Zone</span>
                  <input type="text" name="timeZone" value={settingsForm.timeZone} onChange={updateSettingsField} placeholder="e.g. Asia/Kolkata" />
                </label>

                <label>
                  <span>Status</span>
                  <ProjectSelect name="status" value={settingsForm.status} onChange={updateSettingsField}>
                    <option value="">Select Status</option>
                    <option value={1}>Active</option>
                    <option value={0}>Deactive</option>
                  </ProjectSelect>
                </label>
              </div>

              {settingsSubmitError && <p className="cm-field-error" role="alert">{settingsSubmitError}</p>}

              <div className="cm-form-actions">
                <button type="button" className="cm-secondary-btn" onClick={backToSettingsList}>Cancel</button>
                <button type="submit" className="cm-primary-btn" disabled={isSettingsSaving}>
                  {isSettingsSaving ? 'Saving...' : 'Save Settings'}
                </button>
              </div>
            </form>
          </>
        )}
      </div>

      {resendAdminModal && <ViewDialog
        title="Resend Registration Email"
        subtitle={`${resendAdminModal.college.name} (${resendAdminModal.college.code})`}
        icon={FiMail}
        showExport={false}
        busy={resendAdminModal.loading || resendAdminModal.busy}
        maxWidth="480px"
        onClose={() => !resendAdminModal.busy && setResendAdminModal(null)}
        footerContent={<>
          <button type="button" className="erp-btn erp-btn--secondary" disabled={resendAdminModal.busy} onClick={() => setResendAdminModal(null)}>Cancel</button>
          <button
            type="button"
            className="erp-btn erp-btn--primary"
            disabled={resendAdminModal.loading || resendAdminModal.busy || !resendAdminModal.admin?.eligible}
            onClick={confirmResendAdminEmail}
          >
            {resendAdminModal.busy ? 'Sending…' : 'Confirm & Send Email'}
          </button>
        </>}
      >
        {resendAdminModal.loading ? (
          <p role="status">Verifying College Admin registration details…</p>
        ) : !resendAdminModal.admin ? (
          <p role="alert">No College Admin user account was found for this organization.</p>
        ) : (
          <div style={{ display: 'grid', gap: '10px' }}>
            <p>
              {resendAdminModal.admin.eligible
                ? <>Send a fresh registration email with a new secure account-activation link to <strong>{resendAdminModal.admin.email}</strong>?</>
                : !resendAdminModal.admin.setupRequired
                  ? <>College Admin <strong>{resendAdminModal.admin.fullName}</strong> ({resendAdminModal.admin.email}) has already completed account setup.</>
                  : <>College Admin <strong>{resendAdminModal.admin.fullName}</strong> ({resendAdminModal.admin.email || 'No email'}) is currently <strong>{resendAdminModal.admin.invitationStatus}</strong> and not eligible for resending.</>}
            </p>
            <dl style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '4px 12px', margin: 0 }}>
              <dt><strong>Admin Name</strong></dt><dd style={{ margin: 0 }}>{resendAdminModal.admin.fullName}</dd>
              <dt><strong>Admin Email</strong></dt><dd style={{ margin: 0 }}>{resendAdminModal.admin.email || 'Not registered'}</dd>
              <dt><strong>Invitation Status</strong></dt><dd style={{ margin: 0 }}>{resendAdminModal.admin.invitationStatus}</dd>
              <dt><strong>Email Delivery</strong></dt><dd style={{ margin: 0 }}>{resendAdminModal.admin.emailStatus}</dd>
            </dl>
          </div>
        )}
        {resendAdminModal.error && <p className="cm-field-error" role="alert" style={{ marginTop: '10px' }}>{resendAdminModal.error}</p>}
      </ViewDialog>}

      {collegeToDelete && <ViewDialog
        title="Delete Organization"
        subtitle={collegeToDelete.name}
        icon={FiTrash2}
        showExport={false}
        busy={isCollegeDeleting}
        maxWidth="440px"
        onClose={() => setCollegeToDelete(null)}
        footerContent={<>
          <button type="button" className="erp-btn erp-btn--secondary" disabled={isCollegeDeleting} onClick={() => setCollegeToDelete(null)}>Cancel</button>
          <button type="button" className="erp-btn erp-btn--danger" disabled={isCollegeDeleting} onClick={confirmCollegeDelete}>{isCollegeDeleting ? 'Deleting…' : 'Delete Organization'}</button>
        </>}
      >
        <p>Delete <strong>{collegeToDelete.name}</strong> from the organization directory?</p>
        {collegeDeleteError && <p role="alert">{collegeDeleteError}</p>}
      </ViewDialog>}

      {pendingStatus && <StatusConfirmDialog entity="College" name={`${pendingStatus.college.name} (${pendingStatus.college.code})`} nextStatus={pendingStatus.nextStatus} onCancel={() => { setPendingStatus(null); setCollegeImpact(null) }} onConfirm={confirmStatusChange} busy={isStatusSaving} error={statusError}
        confirmLabel={pendingStatus.nextStatus === 'active' ? 'Activate College' : 'Deactivate College'}
        details={[
          ['College', pendingStatus.college.name],
          ['Current Status', pendingStatus.college.status === 'active' ? 'Active' : 'Inactive'],
          ...(pendingStatus.nextStatus === 'inactive' ? [['Students', collegeImpact?.studentCount], ['Faculty', collegeImpact?.facultyCount], ['Departments', collegeImpact?.departmentCount], ['Courses', collegeImpact?.courseCount], ['Sections', collegeImpact?.sectionCount], ['Admissions', collegeImpact?.admissionCount]] : []),
        ]}
        description={pendingStatus.nextStatus === 'active'
          ? 'This college will become active again for operations permitted for active colleges.'
          : 'No associated records were found in the dependency check. This college will be marked inactive.'} />}
    </DashboardLayout>
  )
}

function CollegeOwnershipWorkspace(props) {
  const { access, loading } = screenAccessImports_useScreenAccess()
  const { collegeAccess, loading: contextLoading } = AcademicContextImports_useAcademic()
  if (loading || contextLoading) return <DashboardLayout><AsyncState status="loading" title="Loading college access…" /></DashboardLayout>
  if ((access || collegeAccess)?.isSuperAdmin !== true) return <CollegeProfileView EditForm={CollegeProfileEditor} />
  return <CollegeInstitutionManagement {...props} />
}
return { default: CollegeOwnershipWorkspace }
})()

// DepartmentManagement screen and private helpers.
const DepartmentManagementScreen = (() => {
const ProjectSelect = SearchableSelectImports_ProjectSelect
const GENERIC_ERROR_MESSAGE = userErrorImports_GENERIC_ERROR_MESSAGE

const newestFirst = newestFirstImports_newestFirst
const rememberCreated = newestFirstImports_rememberCreated
const showSuccess = toastImports_showSuccess
const showError = toastImports_showError
const userDirectoryApi = apiEndpointsImports_userDirectoryApi
const useToastState = useToastStateImports_default
const useEffect = reactImports_useEffect
const useMemo = reactImports_useMemo
const useState = reactImports_useState

const ExportMenu = ExportMenuImports_default
const departmentColumns = exportColumnsImports_departmentColumns
const DashboardLayout = DashboardLayoutImports_default
const PageHeader = PageHeaderImports_default
const StatusBadge = StatusBadgeImports_default
const FilterPanel = FilterPanelImports_default
const StatusConfirmDialog = StatusConfirmDialogImports_default
const createDepartment = collegeApiImports_createDepartment
const getColleges = collegeApiImports_getColleges
const getDepartmentById = collegeApiImports_getDepartmentById
const getDepartments = collegeApiImports_getDepartments
const searchDepartments = collegeApiImports_searchDepartments
const updateDepartment = collegeApiImports_updateDepartment
const updateDepartmentStatus = collegeApiImports_updateDepartmentStatus
const studentApi = apiEndpointsImports_studentApi
const courseApi = apiEndpointsImports_courseApi
const normalizeFaculty = facultyServiceImports_normalizeFaculty
const facultyService = facultyServiceImports_default
const showDeactivationBlocked = DeactivationBlockedDialogImports_showDeactivationBlocked
const SearchableSelect = SearchableSelectImports_default
const useAcademic = AcademicContextImports_useAcademic

const empty = {
  id: null,
  name: '',
  departmentType: COURSE_DEPARTMENT,
  unitType: '',
  code: '',
  collegeId: '',
  hodUserId: '',
  hodName: '',
  description: '',
  startDate: '',
  endDate: '',
  status: '',
};

const DEPT_DATES_KEY = 'pirnav-department-dates-map';

const readCachedDeptDates = (id, code) => {
  try {
    const raw = localStorage.getItem(DEPT_DATES_KEY);
    const map = raw ? JSON.parse(raw) : {};
    const keyId = String(id || '').trim().toLowerCase();
    const keyCode = String(code || '').trim().toLowerCase();
    return map[keyId] || map[keyCode] || null;
  } catch {
    return null;
  }
};

const cacheDeptDates = (id, code, dates) => {
  try {
    const raw = localStorage.getItem(DEPT_DATES_KEY);
    const map = raw ? JSON.parse(raw) : {};
    const dateObj = {
      startDate: dates?.startDate ? String(dates.startDate).slice(0, 10) : '',
      endDate: dates?.endDate ? String(dates.endDate).slice(0, 10) : '',
    };
    const hasDates = Boolean(dateObj.startDate || dateObj.endDate);
    const keys = [String(id || '').trim().toLowerCase(), String(code || '').trim().toLowerCase()].filter(Boolean);
    keys.forEach((k) => {
      if (hasDates) map[k] = dateObj;
      else delete map[k];
    });
    localStorage.setItem(DEPT_DATES_KEY, JSON.stringify(map));
  } catch {}
};

const apiError = (error, fallback) => {
  const status = error?.response?.status;
  const raw = error?.response?.data;
  let data = raw;
  if (typeof raw === 'string') {
    try {
      data = JSON.parse(raw);
    } catch {
      data = raw;
    }
  }
  if (status >= 500) return GENERIC_ERROR_MESSAGE;
  if (status === 401) return 'Your session has expired. Please sign in again.';
  if (status === 403) return "You don't have permission to manage departments.";
  if (data?.errors && typeof data.errors === 'object') {
    const messages = Object.entries(data.errors)
      .flatMap(([field, values]) => (Array.isArray(values) ? values : [values]).map((v) => `${field}: ${v}`))
      .filter(Boolean);
    if (messages.length) return messages.join(' ');
  }
  return data?.message || data?.detail || (data?.title !== 'One or more validation errors occurred.' ? data?.title : '') || error?.message || fallback;
};

const listFrom = (response) => {
  const data = response?.data ?? response;
  return Array.isArray(data)
    ? data
    : Array.isArray(data?.items)
    ? data.items
    : Array.isArray(data?.data)
    ? data.data
    : data && typeof data === 'object'
    ? [data]
    : [];
};

const recordFrom = (response) => response?.data?.data ?? response?.data ?? response;

const resolveHodName = (record, facultyList = []) => {
  const hodUserId = record.hodUserId ?? record.hodId ?? record.hod?.userId ?? record.hod?.id ?? '';

  if (hodUserId && facultyList && facultyList.length) {
    const matched = facultyList.find((f) =>
      String(f.userId) === String(hodUserId)
    );
    if (matched?.fullName) {
      return matched.fullName;
    }
  }

  if (record.hod && typeof record.hod === 'object' && record.hod.fullName) {
    return record.hod.fullName;
  }

  const rawHodName = String(record.hodName ?? record.hod ?? '').trim();
  if (rawHodName && !['not assigned', 'none', 'null', 'undefined'].includes(rawHodName.toLowerCase())) {
    if (facultyList && facultyList.length) {
      const matchByName = facultyList.find((f) => f.fullName && f.fullName.toLowerCase() === rawHodName.toLowerCase());
      if (matchByName?.fullName) return matchByName.fullName;
    }
    return rawHodName;
  }

  return '';
};

const mapDepartment = (record, facultyList = []) => {
  const rawStatus = record.status ?? record.departmentStatus ?? (record.isActive !== undefined ? record.isActive : '');
  const active = rawStatus === true || Number(rawStatus) === 1 || String(rawStatus).toLowerCase() === 'active';
  const inactive = rawStatus === false || Number(rawStatus) === 0 || String(rawStatus).toLowerCase() === 'inactive';
  const hodUserId = record.hodUserId ?? record.hodId ?? '';
  const departmentId = record.id ?? record.departmentId;
  const hodName = resolveHodName(record, facultyList);
  // Faculty enrichment maps these rows again; preserve their original owner ID.
  const collegeId = record.collegeNumericId ?? record.collegeId ?? '';
  const collegeName = record.collegeName ?? record.college?.name ?? '';
  const cachedDates = readCachedDeptDates(departmentId, record.departmentCode ?? record.code ?? record.name) || {};
  const startDate = String(record.startDate ?? record.StartDate ?? record.start_date ?? cachedDates.startDate ?? '').slice(0, 10);
  const endDate = String(record.endDate ?? record.EndDate ?? record.end_date ?? cachedDates.endDate ?? '').slice(0, 10);
  if (startDate || endDate) {
    cacheDeptDates(departmentId, record.departmentCode ?? record.code ?? record.name, { startDate, endDate });
  }

  return {
    id: departmentId,
    completion: departmentDirectoryCompletion({ ...record, collegeId }),
    name: record.departmentName ?? record.name ?? '',
    departmentType: departmentTypeOf(record),
    unitType: unitTypeOf(record),
    code: record.departmentCode ?? record.code ?? '',
    collegeId,
    collegeNumericId: collegeId,
    collegeName,
    hodUserId,
    hodName,
    description: record.description ?? '',
    startDate,
    endDate,
    hod: hodName || 'Not assigned',
    status: active ? 'Active' : inactive ? 'Inactive' : 'Active',
  };
};

const payloadFor = (value) => ({
  departmentName: value.name.trim(),
  departmentType: value.departmentType,
  ...(value.departmentType === NON_COURSE_DEPARTMENT && value.unitType ? { unitType: value.unitType } : {}),
  departmentCode: value.code.trim().toUpperCase() || null,
  ...((value.collegeNumericId ?? value.collegeId) !== '' ? { collegeId: Number(value.collegeNumericId ?? value.collegeId) } : {}),
  ...(value.hodUserId !== '' ? { hodUserId: Number(value.hodUserId) } : {}),
  description: value.description.trim() || null,
  startDate: value.startDate ? value.startDate.slice(0, 10) : null,
  endDate: value.endDate ? value.endDate.slice(0, 10) : null,
  StartDate: value.startDate ? value.startDate.slice(0, 10) : null,
  EndDate: value.endDate ? value.endDate.slice(0, 10) : null,
  start_date: value.startDate ? value.startDate.slice(0, 10) : null,
  end_date: value.endDate ? value.endDate.slice(0, 10) : null,
});

function DepartmentManagement({ inlineCreate = false, courseOnly = false, onCreated, onDismiss } = {}) {
  const { scopeRecords, selectedCollegeId, selectedCollege, branches, loading: hierarchyLoading, error: hierarchyError } = useAcademic();
  const [departmentParams, setDepartmentParams] = react_router_domImports_useSearchParams();
  const { state: navigationState } = useLocation();
  const { canAction } = screenAccessImports_useScreenAccess();
  const canCreateDepartment = canAction('/department-management', 'create');
  const canEditDepartment = canAction('/department-management', 'edit');
  const canDeleteDepartment = canAction('/department-management', 'delete');
  const detailRequest = reactImports_useRef(0);
  const listRequest = reactImports_useRef(0);
  const [items, setItems] = useState([]);
  const [allDepartments, setAllDepartments] = useState([]);
  const [screen, setScreen] = useState('list'); // 'list' | 'form' | 'assign-hod' | 'details'
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState(() => ({ ...empty, collegeId: selectedCollegeId || '', collegeNumericId: selectedCollegeId || '' }));
  const [query, setQuery] = useState('');
  const [departmentType, setDepartmentType] = useState(COURSE_DEPARTMENT);
  const [statusFilter, setStatusFilter] = useState('');
  const [error, setError] = useToastState('', 'error');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const departmentSaveLock = reactImports_useRef(false);
  const [isHodSaving, setIsHodSaving] = useState(false);
  const [isDetailsLoading, setIsDetailsLoading] = useState(false);
  const [colleges, setColleges] = useState([]);
  const [faculty, setFaculty] = useState([]);
  const [membersLoaded, setMembersLoaded] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [pendingStatus, setPendingStatus] = useState(null);
  const [isStatusSaving, setIsStatusSaving] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const itemsPerPage = 5;

  const loadDepartments = async (searchTerm = query) => {
    const request = ++listRequest.current;
    setIsLoading(true);
    setError('');
    try {
      const response = searchTerm.trim() ? await searchDepartments(searchTerm.trim()) : await getDepartments();
      if (request !== listRequest.current) return;
      const mapped = newestFirst('departments', listFrom(response.data)).map((item) => mapDepartment(item, faculty));
      setAllDepartments(mapped);
      setItems(mapped);
    } catch (requestError) {
      if (request !== listRequest.current) return;
      setItems([]);
      setError(apiError(requestError, 'Unable to load departments right now. Please try again.'));
    } finally {
      if (request === listRequest.current) setIsLoading(false);
    }
  };

  useEffect(() => {
    loadDepartments(query);
    const unsubscribe = eventBusImports_default.subscribe(eventBusImports_ERP_EVENTS.DEPARTMENT_SAVED, event => {
      if (!inlineCreate && event?.departmentId && String(event.collegeId) === String(selectedCollegeId)) {
        setCurrentPage(1);
        loadDepartments(query);
      }
    });
    return () => { unsubscribe(); listRequest.current++; };
  }, [query, selectedCollegeId, inlineCreate]);

  useEffect(() => {
    getColleges()
      .then((response) => {
        const records = listFrom(response.data);
        setColleges(
          records.map((record) => ({
            id: record.id ?? record.collegeId,
            name: record.name ?? record.collegeName ?? 'Unnamed college',
            active: ['1', 'true', 'active'].includes(String(record.status ?? record.collegeStatus ?? record.isActive ?? '').toLowerCase()),
          }))
        );
      })
      .catch(() => setColleges([]));
  }, []);

  const scopedItems = useMemo(() => scopeRecords(items), [items, scopeRecords]);
  const scopedAllDepartments = useMemo(() => scopeRecords(allDepartments), [allDepartments, scopeRecords]);

  const visible = useMemo(
    () =>
      scopedItems.filter(
        (item) =>
          `${item.name} ${item.code} ${item.hod}`.toLowerCase().includes(query.toLowerCase()) &&
          item.departmentType === departmentType &&
          (!statusFilter || item.status === statusFilter)
      ),
    [scopedItems, query, statusFilter, departmentType]
  );

  const closeToList = () => {
    if (inlineCreate) { onDismiss?.(); return; }
    detailRequest.current++;
    setForm({ ...empty, collegeId: selectedCollegeId || '', collegeNumericId: selectedCollegeId || '' });
    setScreen('list');
    setSelected(null);
    setError('');
  };

  useEffect(() => {
    let active = true;
    setFaculty([]);
    setMembersLoaded(false);
    setScreen('list');
    setSelected(null);
    setForm({ ...empty, collegeId: selectedCollegeId || '', collegeNumericId: selectedCollegeId || '' });
    facultyService.list({ collegeId: selectedCollegeId })
      .then((records) => {
        if (!active) return;
        const normalized = facultyForCollege(records.map(normalizeFaculty), selectedCollegeId, allDepartments);
        setFaculty(normalized);
        setMembersLoaded(true);
        setItems((current) => current.map((item) => mapDepartment(item, normalized)));
        setAllDepartments((current) => current.map((item) => mapDepartment(item, normalized)));
      })
      .catch(() => { if (active) setFaculty([]); });
    return () => { active = false; };
  }, [selectedCollegeId]);

  const loadDetail = async (item, nextScreen) => {
    const request = ++detailRequest.current;
    setScreen(nextScreen);
    setSelected(item);
    setForm(nextScreen === 'form' ? { ...item } : item);
    setError('');
    setIsDetailsLoading(true);
    try {
      const response = await getDepartmentById(item.id);
      let currentFaculty = faculty;
      if (nextScreen === 'assign-hod' || !currentFaculty.length) {
        const collegeId = item.collegeNumericId ?? item.collegeId ?? selectedCollegeId;
        const records = await facultyService.list({ collegeId });
        currentFaculty = facultyForCollege(records.map(normalizeFaculty), collegeId, allDepartments);
        setFaculty(currentFaculty);
      }
      if (request !== detailRequest.current) return;
      const detail = mapDepartment(recordFrom(response), currentFaculty);
      setSelected(detail);
      setForm({
        ...detail,
        collegeId: detail.collegeNumericId ?? detail.collegeId,
      });
      setItems((current) => current.map((entry) => (entry.id === detail.id ? detail : entry)));
    } catch (requestError) {
      if (request !== detailRequest.current) return;
      setError(apiError(requestError, 'Unable to load department details. Please try again.'));
    } finally {
      if (request === detailRequest.current) setIsDetailsLoading(false);
    }
  };

  useEffect(() => {
    if (inlineCreate || isLoading) return;
    const id = departmentParams.get('assignHod') || departmentParams.get('departmentId');
    const action = departmentParams.get('assignHod') ? 'assign-hod' : departmentParams.get('departmentAction');
    if (!id) {
      if (action !== 'add' || !canCreateDepartment) return;
      setScreen('form');
    } else {
      const department = scopedAllDepartments.find(item => String(item.id) === id);
      if (!department || ((action === 'assign-hod' || action === 'edit') && !canEditDepartment)) return;
      loadDetail(department, action === 'edit' ? 'form' : action === 'assign-hod' ? 'assign-hod' : 'details');
    }
    const next = new URLSearchParams(departmentParams);
    next.delete('assignHod');
    next.delete('departmentId');
    next.delete('departmentAction');
    setDepartmentParams(next, { replace: true, state: navigationState });
  }, [inlineCreate, departmentParams, navigationState, isLoading, canCreateDepartment, canEditDepartment, scopedAllDepartments]);

  const hodCandidates = useMemo(() => {
    if (!faculty || !faculty.length) return [];

    const targetCollegeId = String(form.collegeNumericId ?? form.collegeId ?? selectedCollegeId ?? selectedCollege?.collegeId ?? selectedCollege?.id ?? '').trim();
    if (!targetCollegeId) return [];

    const activeFaculty = facultyForCollege(faculty, targetCollegeId, allDepartments).filter((member) => {
      const status = String(member.employmentStatus || member.status || '').trim().toLowerCase();
      return !['inactive', 'resigned', 'retired', 'terminated'].includes(status);
    });
    const targetDeptId = form.id !== undefined && form.id !== null ? String(form.id).trim() : '';
    const targetDeptName = String(form.name ?? '').trim().toLowerCase();
    const targetDeptCode = String(form.code ?? '').trim().toLowerCase();
    const directMatches = activeFaculty.filter((member) => {
      const memberDeptId = String(member.departmentId ?? member.department?.departmentId ?? member.department?.id ?? '').trim();
      const memberDeptName = String(member.departmentName ?? member.department ?? '').trim().toLowerCase();

      const matchId = targetDeptId && memberDeptId && memberDeptId === targetDeptId;
      const matchName = targetDeptName && memberDeptName && (
        memberDeptName === targetDeptName ||
        memberDeptName.includes(targetDeptName) ||
        targetDeptName.includes(memberDeptName)
      );
      const matchCode = targetDeptCode && memberDeptName && (
        memberDeptName === targetDeptCode ||
        memberDeptName.includes(`(${targetDeptCode})`) ||
        memberDeptName.includes(targetDeptCode)
      );

      return matchId || matchName || matchCode;
    });

    return directMatches
      .map((member) => ({
        ...member,
        hodId: member.userId,
      }))
      .filter((member) => Number.isSafeInteger(Number(member.hodId)) && Number(member.hodId) > 0);
  }, [faculty, form.id, form.name, form.code, form.collegeNumericId, form.collegeId, selectedCollegeId, selectedCollege, allDepartments]);

  const toggleStatus = async (item) => {
    setError('');
    const nextStatus = item.status === 'Active' ? 'Inactive' : 'Active';
    if (nextStatus === 'Inactive') {
      try {
        const targetDeptId = String(item.id ?? '').trim();
        const targetDeptName = String(item.name ?? '').trim().toLowerCase();
        const targetDeptCode = String(item.code ?? '').trim().toLowerCase();

        // 1. Calculate REAL Faculty assigned to this department
        let currentFaculty = faculty;
        if (!currentFaculty || !currentFaculty.length) {
          try {
            const collegeId = item.collegeNumericId ?? item.collegeId ?? selectedCollegeId;
            const facultyRecords = await facultyService.list({ collegeId });
            currentFaculty = facultyForCollege(facultyRecords.map(normalizeFaculty), collegeId, allDepartments);
            setFaculty(currentFaculty);
          } catch {
            currentFaculty = [];
          }
        }

        const activeDeptFaculty = (currentFaculty || []).filter((member) => {
          const mDeptId = String(member.departmentId ?? member.department?.departmentId ?? member.department?.id ?? '').trim();
          const mDeptName = String(member.departmentName ?? member.department ?? '').trim().toLowerCase();
          const matchesId = targetDeptId && mDeptId && mDeptId === targetDeptId;
          const matchesName = targetDeptName && mDeptName && (mDeptName === targetDeptName || mDeptName.includes(targetDeptName));
          const matchesCode = targetDeptCode && mDeptName && (mDeptName === targetDeptCode || mDeptName.includes(`(${targetDeptCode})`));
          const status = String(member.employmentStatus || member.status || '').trim().toLowerCase();
          const isActive = !['inactive', 'resigned', 'retired', 'terminated'].includes(status);
          return isActive && (matchesId || matchesName || matchesCode);
        });

        // 2. Calculate REAL Students associated with this department (via department courses or direct departmentId)
        let deptStudents = [];
        try {
          const [courseRows, allStudents] = await Promise.all([
            courseApi.getAll().catch(() => []),
            studentApi.getAll().catch(() => []),
          ]);

          const deptCourses = (courseRows || []).filter((c) => {
            const cDeptId = String(c.departmentId ?? c.department?.id ?? c.department?.departmentId ?? '').trim();
            const cDeptName = String(c.department ?? c.departmentName ?? '').trim().toLowerCase();
            return (cDeptId && cDeptId === targetDeptId) || (cDeptName && (cDeptName === targetDeptName || cDeptName === targetDeptCode));
          });

          const deptCourseIds = new Set(deptCourses.map((c) => String(c.id).trim()));

          deptStudents = (allStudents || []).filter((s) => {
            const sDeptId = String(s.departmentId ?? s.department?.id ?? '').trim();
            const sCourseId = String(s.courseId ?? s.course?.id ?? s.academic?.courseId ?? s.academicInformation?.courseId ?? '').trim();
            return (sDeptId && sDeptId === targetDeptId) || (sCourseId && deptCourseIds.has(sCourseId));
          });
        } catch {
          deptStudents = [];
        }

        const facultyCount = activeDeptFaculty.length;
        const studentCount = deptStudents.length;

        if (facultyCount > 0 || studentCount > 0) {
          const parts = [];
          if (facultyCount > 0) parts.push(`${facultyCount} active faculty ${facultyCount === 1 ? 'member' : 'members'}`);
          if (studentCount > 0) parts.push(`${studentCount} enrolled ${studentCount === 1 ? 'student' : 'students'}`);

          showDeactivationBlocked({
            message: `Cannot deactivate ${item.name}. ${parts.join(' and ')} are associated with this department.`,
            facultyCount,
            studentCount,
            name: item.name,
            entity: 'department',
          });
          return;
        }
      } catch (requestError) {
        setError(apiError(requestError, 'Unable to verify department dependencies.'));
        return;
      }
    }
    setPendingStatus({ item, nextStatus });
  };

  const confirmStatusChange = async () => {
    if (!pendingStatus || isStatusSaving) return;
    const { item, nextStatus: status } = pendingStatus;
    setIsStatusSaving(true);
    setError('');
    try {
      const response = await updateDepartmentStatus(item.id, status === 'Active' ? 1 : 0);
      const result = recordFrom(response);
      if (!form.id) { rememberCreated('departments', result); setQuery(''); setStatusFilter(''); setCurrentPage(1); }
      const updated = result?.id || result?.departmentId ? mapDepartment(result) : { ...item, status };
      showSuccess(`Department ${status === 'Active' ? 'activated' : 'deactivated'} successfully.`);
      await loadDepartments(query);
      setItems((current) => current.map((entry) => (entry.id === item.id ? updated : entry)));
      setAllDepartments((current) => current.map((entry) => (entry.id === item.id ? updated : entry)));
      if (selected?.id === item.id) setSelected(updated);
      setPendingStatus(null);
    } catch (requestError) {
      const message = apiError(requestError, 'Unable to update department status. Please try again.');
      setPendingStatus(null);
      if (/dependent|associated|reassign|cannot deactivate/i.test(message)) {
        showDeactivationBlocked(`Cannot deactivate ${item.name}. Active dependent records exist. Reassign or deactivate them first.`);
      } else {
        setError(message);
      }
    } finally {
      setIsStatusSaving(false);
    }
  };

  const save = async (event) => {
    event.preventDefault();
    if (departmentSaveLock.current || !(form.id ? canEditDepartment : canCreateDepartment)) return;
    if (!form.name.trim()) return setError('Department name is required.');
    if (form.departmentType === NON_COURSE_DEPARTMENT && !unitTypeLabels[form.unitType]) return setError('Choose a unit type.');
    if (!form.code.trim()) return setError('Department code is required.');
    const effectiveCollegeId = String(form.collegeNumericId || form.collegeId || selectedCollegeId || colleges[0]?.id || '');
    if (!form.status) return setError('Select a status for this department.');
    if (form.hodUserId !== '' && (!Number.isInteger(Number(form.hodUserId)) || Number(form.hodUserId) < 0))
      return setError('Head / In-Charge user ID must be a valid number.');
    const normalizedName = form.name.trim().toLowerCase();
    const normalizedCode = form.code.trim().toUpperCase();
    const duplicate = allDepartments.find((item) =>
      String(item.id) !== String(form.id) &&
      (!effectiveCollegeId || String(item.collegeNumericId ?? item.collegeId) === effectiveCollegeId) &&
      (String(item.code || '').trim().toUpperCase() === normalizedCode || String(item.name || '').trim().toLowerCase() === normalizedName)
    );
    if (duplicate) {
      return setError(String(duplicate.code || '').trim().toUpperCase() === normalizedCode
        ? 'This department code already exists for this college.'
        : 'This department name already exists for this college.');
    }
    departmentSaveLock.current = true;
    setIsSaving(true);
    setError('');
    try {
      const payload = {
        ...payloadFor(form),
        ...(effectiveCollegeId ? { collegeId: Number(effectiveCollegeId) } : {}),
      };
      const response = form.id ? await updateDepartment(form.id, payload) : await createDepartment(payload);
      const result = recordFrom(response);
      if (!form.id) { rememberCreated('departments', result); setQuery(''); setStatusFilter(''); setCurrentPage(1); }
      const id = result?.id ?? result?.departmentId ?? form.id;
      if (inlineCreate && id) setForm(current => ({ ...current, id }));
      if (id) {
        cacheDeptDates(id, form.code, { startDate: form.startDate, endDate: form.endDate });
      }
      if (form.status === 'Inactive' && id) await updateDepartmentStatus(id, 0);
      showSuccess(`Department ${form.id ? 'updated' : 'created'} successfully.`);
      if (inlineCreate) {
        onCreated?.(id);
        return;
      }
      setDepartmentType(form.departmentType);
      setQuery('');
      setStatusFilter('');
      setCurrentPage(1);
      eventBusImports_default.emit(eventBusImports_ERP_EVENTS.ACADEMIC_UPDATED);
      await loadDepartments('');
      closeToList();
    } catch (requestError) {
      setError(apiError(requestError, `Unable to ${form.id ? 'update' : 'create'} this department. Please try again.`));
    } finally {
      departmentSaveLock.current = false;
      setIsSaving(false);
    }
  };

  const saveHod = async (event) => {
    event.preventDefault();
    if (!String(form.hodUserId || '').trim()) return setError('Select a faculty member as Head / In-Charge.');
    setIsHodSaving(true);
    setError('');
    try {
      const candidate = hodCandidates.find((m) => String(m.hodId) === String(form.hodUserId));
      if (!candidate) throw new Error('Select an eligible faculty member from this department.');
      const chosenHodName = candidate.fullName;

      if (!Number.isSafeInteger(Number(form.hodUserId)) || Number(form.hodUserId) <= 0) throw new Error('The selected faculty member does not have a valid account identifier.');

      let updated = mapDepartment({
        ...form,
        hodUserId: form.hodUserId,
        hodName: chosenHodName,
        hod: chosenHodName,
      }, faculty);

      if (Number(form.hodUserId) > 0) {
        const response = await updateDepartment(form.id, payloadFor({
          ...form,
          hodUserId: Number(form.hodUserId),
          departmentType: undefined,
        }));
        const result = recordFrom(response);
        if (!form.id) { rememberCreated('departments', result); setQuery(''); setStatusFilter(''); setCurrentPage(1); }
        updated = mapDepartment({
          ...form,
          ...(result || {}),
          id: form.id,
          hodUserId: result?.hodUserId ?? Number(form.hodUserId),
          hodName: chosenHodName,
          hod: chosenHodName,
        }, faculty);
      }

      eventBusImports_default.emit(eventBusImports_ERP_EVENTS.ACADEMIC_UPDATED);
      setItems((current) => current.map((item) => (item.id === form.id ? updated : item)));
      setAllDepartments((current) => current.map((item) => (item.id === form.id ? updated : item)));
      setSelected(updated);
      showSuccess('Head / In-Charge assigned successfully.');
      closeToList();
    } catch (requestError) {
      setError(apiError(requestError, 'Unable to assign the Head / In-Charge. Please try again.'));
    } finally {
      setIsHodSaving(false);
    }
  };

  const linkedBranches = id => Array.isArray(branches) && !hierarchyLoading && !hierarchyError
    ? branches.filter(branch => String(branch.departmentId ?? branch.department?.id ?? '') === String(id))
    : null;
  const linkedFaculty = id => faculty.filter(member => String(member.departmentId ?? member.department?.id ?? '') === String(id));
  const confirmDelete = async () => {
    if (!pendingDelete || !canDeleteDepartment || isDeleting) return;
    setIsDeleting(true);
    setError('');
    try {
      await deleteDepartment(pendingDelete.id);
      setPendingDelete(null);
      eventBusImports_default.emit(eventBusImports_ERP_EVENTS.ACADEMIC_UPDATED);
      await loadDepartments(query);
    } catch (requestError) {
      setError(apiError(requestError, 'Unable to delete this department.'));
    } finally {
      setIsDeleting(false);
    }
  };

  const departmentDialog = <ViewDialog className="department-form-dialog" title={form.id ? 'Edit Department' : 'Add Department'} onClose={closeToList} busy={isSaving} showExport={false} hideFooter><div className="erp-form-page" data-without-live-preview="true">{selected?.completion && <CompletionSummary completion={selected.completion} name={selected.name} />}<FormLayout onSubmit={save} busy={isSaving} error={error} actions={<>
                    <button type="button" className="erp-btn erp-btn--secondary" onClick={closeToList} disabled={isSaving}>
                      Cancel
                    </button>
                    <button type="submit" className="erp-btn erp-btn--primary" disabled={isSaving}>
                      {isSaving ? 'Saving...' : form.id ? 'Save Changes' : 'Create Department'}
                    </button>

                </>}>
                  <FormGroup title="Department Information">
                    <FormField label="Department Name" required>
                      <input value={form.name} disabled={Boolean(form.id)} onChange={e => setForm({ ...form, name: e.target.value.replace(/[0-9]/g, '') })} placeholder="e.g. Computer Science & Engineering" />
                    </FormField>
                    <FormField label="Department Type" required>
                      <ProjectSelect value={form.departmentType} disabled={courseOnly || isDetailsLoading} onChange={e => setForm({ ...form, departmentType: e.target.value })}>
                        {Object.entries(departmentTypeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                      </ProjectSelect>
                    </FormField>
                    {form.departmentType === NON_COURSE_DEPARTMENT && <FormField label="Unit Type" required>
                      <ProjectSelect value={form.unitType} onChange={e => setForm({ ...form, unitType: e.target.value })}>
                        <option value="">Select Unit Type</option>
                        {Object.entries(unitTypeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                      </ProjectSelect>
                    </FormField>}
                    <FormField label="Department Code" required>
                      <input value={form.code} onChange={e => setForm({ ...form, code: e.target.value.toUpperCase() })} placeholder="e.g. CSE" />
                    </FormField>
                    <FormField label="Status" required>
                      <ProjectSelect value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}>
                        <option value="">Select Status</option>
                        <option value="Active">Active</option>
                        <option value="Inactive">Inactive</option>
                      </ProjectSelect>
                    </FormField>
                    <FormField label="Description" className="erp-form-field--full"><textarea value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="Describe this organizational department..." rows={2} /></FormField>
                    {inlineCreate && <FormField label="Head / In-Charge (optional)"><ProjectSelect value={form.hodUserId || ''} onChange={event => setForm({ ...form, hodUserId: event.target.value })}><option value="">Not assigned</option>{hodCandidates.map(member => <option key={member.hodId} value={member.hodId}>{member.fullName}</option>)}</ProjectSelect></FormField>}
                  </FormGroup>
                  {isDetailsLoading && <AsyncState status="loading" title="Loading department details..." />}
                </FormLayout></div></ViewDialog>;

  if (inlineCreate) return canCreateDepartment ? departmentDialog : null;

  return (
      <div className="department-management">
        {['list','assign-hod','details','form'].includes(screen) && (
          <>
            <section className="as-programs" aria-label="Departments">
              <header className="as-card-header">
                <h2>Departments</h2>
                <div className="directory-export-actions">
                  <ExportMenu
                    rows={visible.map((row) => ({
                      ...row,
                      collegeName: row.collegeName || colleges.find((c) => String(c.id) === String(row.collegeNumericId))?.name || '',
                    }))}
                    columns={departmentColumns}
                    title="Departments"
                    filename="departments"
                    loading={isLoading || Boolean(error)}
                  />
                  {canCreateDepartment && <button
                    type="button"
                    className="erp-btn erp-btn--primary"
                    onClick={() => {
                      setForm({ ...empty, departmentType, collegeId: selectedCollegeId || '', collegeNumericId: selectedCollegeId || '' });
                      setSelected(null);
                      setError('');
                      setScreen('form');
                    }}
                  >
                    <FiPlus /> Add Department
                  </button>}
                </div>
              </header>

              <div className="department-type-switch" role="group" aria-label="Department type">
                {Object.entries(departmentTypeLabels).map(([value, label]) => (
                  <button key={value} type="button" aria-pressed={departmentType === value}
                    className={`erp-btn erp-btn--${departmentType === value ? 'primary' : 'secondary'}`}
                    onClick={() => { setDepartmentType(value); setCurrentPage(1); }}>
                    {label}
                  </button>
                ))}
              </div>

              <FilterPanel
                active={Boolean(query || statusFilter)}
                appliedFilters={[query && `Search: ${query}`, statusFilter].filter(Boolean)}
                onClear={() => { setQuery(''); setStatusFilter(''); setCurrentPage(1); }}
                search={
                  <label className="course-search">
                    <FiSearch />
                    <input
                      value={query}
                      onChange={(e) => {
                        setQuery(e.target.value);
                        setCurrentPage(1);
                      }}
                      placeholder="Search department name, code, or HOD..."
                      aria-label="Search departments"
                    />
                  </label>
                }
                filters={
                  <ProjectSelect
                    aria-label="Status"
                    value={statusFilter}
                    onChange={(e) => {
                      setStatusFilter(e.target.value);
                      setCurrentPage(1);
                    }}
                  >
                    <option value="">Select Status</option>
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </ProjectSelect>
                }
              />

              <DataTable
                caption="Department directory"
                columns={[
                  { key: 'name', label: 'Department', sortable: true, render: item => <div className="as-directory-record"><strong>{item.name}</strong><small>{item.code}</small></div> },
                  ...(departmentType === NON_COURSE_DEPARTMENT ? [{ key: 'unitType', label: 'Unit Type', render: item => unitTypeLabels[item.unitType] || 'Unclassified' }] : []),
                  { key: 'hod', label: departmentType === NON_COURSE_DEPARTMENT ? 'Head / In-Charge' : 'HOD', sortable: true, render: item => <span title={item.hod || 'Unassigned'}>{item.hod || 'Unassigned'}</span> },
                  departmentType === NON_COURSE_DEPARTMENT
                    ? { key: 'members', label: 'Assigned Members', className: 'table-center', render: item => membersLoaded ? linkedFaculty(item.id).length : 'Unavailable' }
                    : { key: 'branches', label: 'Linked Branches', className: 'table-center', render: item => linkedBranches(item.id)?.length ?? 'Unavailable' },
                  completionColumn,
                  { key: 'status', label: 'Status', sortable: true, render: item => <StatusBadge value={item.status} /> },
                ]}
                rows={visible}
                pagination={{ page: currentPage, pageSize: itemsPerPage, onPageChange: setCurrentPage }}
                loading={isLoading && 'Loading departments...'}
                error={screen === 'list' ? error : ''}
                onRetry={() => loadDepartments(query)}
                emptyState={<AsyncState status="empty" title={items.length ? 'No departments found.' : 'No departments have been added yet.'} action={!items.length && canCreateDepartment && <button type="button" className="erp-btn erp-btn--primary" onClick={() => { setForm({ ...empty, departmentType, collegeId: selectedCollegeId || '', collegeNumericId: selectedCollegeId || '' }); setScreen('form'); }}>Add Department</button>} />}
                rowActions={item => (
                              <div className="erp-row-actions table-actions-group"><button type="button" className="table-action-btn" aria-label={`View ${item.name}`} onClick={() => loadDetail(item, 'details')}><FiEye /></button>{canEditDepartment && <>
                                <button
                                  type="button"
                                  className="table-action-btn action-edit erp-action-btn"
                                  title={`Edit ${item.name}`}
                                  aria-label={`Edit ${item.name}`}
                                  onClick={() => loadDetail(item, 'form')}
                                >
                                  <FiEdit2 />
                                </button>
                                <ResumeSetupAction completion={item.completion} name={item.name} onClick={() => loadDetail(item, 'form')} />
                                <button
                                  type="button"
                                  className="table-action-btn action-assign erp-action-btn"
                                  title={`Assign Head / In-Charge for ${item.name}`}
                                  aria-label={`Assign Head for ${item.name}`}
                                  onClick={() => loadDetail(item, 'assign-hod')}
                                >
                                  <FiUserPlus />
                                </button>
                                <button
                                  type="button"
                                  className={`table-action-btn ${item.status === 'Active' ? 'action-activate erp-action-btn--success' : 'action-deactivate erp-action-btn--danger'}`}
                                  title={item.status === 'Active' ? `Deactivate ${item.name}` : `Activate ${item.name}`}
                                  aria-label={item.status === 'Active' ? `Deactivate ${item.name}` : `Activate ${item.name}`}
                                  onClick={() => toggleStatus(item)}
                                >
                                  {item.status === 'Active' ? (
                                    <FiToggleRight data-status="active" />
                                  ) : (
                                    <FiToggleLeft data-status="inactive" />
                                  )}
                                </button>
                              </>}{canDeleteDepartment && <button type="button" className="table-action-btn" title={`Delete ${item.name}`} aria-label={`Delete ${item.name}`} onClick={() => { setError(''); setPendingDelete(item); }}><FiTrash2 /></button>}</div>
                )}
              />
            </section>
          </>
        )}

        {screen === 'form' && departmentDialog}

        {screen === 'assign-hod' && <ViewDialog className="department-assign-hod-dialog" title="Assign Head / In-Charge" onClose={closeToList} busy={isHodSaving} showExport={false} maxWidth="500px" footerContent={<><button type="button" className="erp-btn erp-btn--secondary" onClick={closeToList} disabled={isHodSaving}>Cancel</button><button type="submit" form="department-hod-assignment-form" className="erp-btn erp-btn--primary" disabled={isHodSaving || isDetailsLoading || !form.hodUserId}>{isHodSaving ? 'Assigning…' : 'Assign'}</button></>}><FormLayout id="department-hod-assignment-form" className="department-assign-hod-form" onSubmit={saveHod} busy={isHodSaving} error={error}>
          <section className="department-hod-context" aria-label="Department assignment details">
            <div><span>Department</span><strong>{form.name || '—'}</strong></div>
            <div><span>College</span><strong>{form.collegeName || selectedCollege?.name || 'Selected college'}</strong></div>
            <div><span>Current Head / In-Charge</span><strong>{selected?.hod || 'Unassigned'}</strong></div>
          </section>
          {isDetailsLoading ? <AsyncState status="loading" title="Loading department leadership…" /> : <>
            <div className="department-hod-field">
              <label htmlFor="hod-faculty-search-select">Faculty Member</label>
              <SearchableSelect
                      id="hod-faculty-search-select"
                      label="Faculty Member"
                      value={form.hodUserId ? String(form.hodUserId) : ''}
                      menuClassName="department-hod-options"
                      options={hodCandidates.map((member) => {
                        const code = member.employeeId ? `[${member.employeeId}]` : '';
                        const subLabel = [member.designation, member.department].filter(Boolean).join('   ');
                        const fullLabel = [
                          member.fullName,
                          code,
                          member.designation,
                          member.department ? `(${member.department})` : ''
                        ].filter(Boolean).join(' - ');

                        return {
                          value: String(member.hodId),
                          name: member.fullName,
                          label: member.fullName,
                          code,
                          subLabel,
                          fullLabel,
                        };
                      })}
                      onChange={(val) => {
                        const candidate = hodCandidates.find((m) => String(m.hodId) === String(val));
                        setForm({
                          ...form,
                          hodUserId: val,
                          hodName: candidate?.fullName || '',
                        });
                      }}
                      placeholder="-- Select or search faculty member --"
                      searchPlaceholder="Search by name, employee code, or designation..."
                      noOptionsMessage="No active faculty members found"
              />
            </div>
            {(() => { const member = hodCandidates.find(m => String(m.hodId) === String(form.hodUserId)); return member ? <p className="department-hod-selected"><strong>Selected:</strong> {member.fullName}{member.employeeId ? ` · ${member.employeeId}` : ''}{member.designation ? ` · ${member.designation}` : ''}</p> : null })()}
          </>}
        </FormLayout></ViewDialog>}

        {screen === 'details' && selected && <DepartmentDetailsDialog
          department={selected}
          typeLabel={departmentTypeLabels[selected.departmentType]}
          unitLabel={selected.departmentType === NON_COURSE_DEPARTMENT ? unitTypeLabels[selected.unitType] || 'Unclassified' : undefined}
          branches={selected.departmentType === COURSE_DEPARTMENT ? linkedBranches(selected.id) : undefined}
          members={linkedFaculty(selected.id)}
          membersLoaded={membersLoaded}
          loading={isDetailsLoading}
          error={error}
          onRetry={() => loadDetail(selected, 'details')}
          onEdit={canEditDepartment ? () => loadDetail(selected, 'form') : undefined}
          onClose={closeToList}
        />}

        {pendingDelete && <ViewDialog title="Delete Department" subtitle={pendingDelete.name} busy={isDeleting} showExport={false}
          onClose={() => { setPendingDelete(null); setError(''); }}
          footerActions={<button type="button" className="erp-btn erp-btn--primary" disabled={isDeleting} onClick={confirmDelete}>Delete Department</button>}>
          <p>Remove this department from the directory?</p>
          {error && <p role="alert">{error}</p>}
        </ViewDialog>}

        {pendingStatus && (
          <StatusConfirmDialog
            entity="Department"
            name={`${pendingStatus.item.name} (${pendingStatus.item.code})`}
            nextStatus={pendingStatus.nextStatus}
            onCancel={() => setPendingStatus(null)}
            onConfirm={confirmStatusChange}
            busy={isStatusSaving}
            description={
              pendingStatus.nextStatus === 'Active'
                ? 'The department will become active and available for college course configurations.'
                : 'Deactivating this department will mark it inactive in the institutional directory.'
            }
            confirmLabel={pendingStatus.nextStatus === 'Active' ? 'Activate Department' : 'Deactivate Department'}
          />
        )}
      </div>
  );
}

return { default: DepartmentManagement }
})()

// RolesAndDesignations screen and private helpers.
const RolesAndDesignationsScreen = (() => {
const ProjectSelect = SearchableSelectImports_ProjectSelect
const useCollegeState = useCollegeStateImports_default

const useCallback = reactImports_useCallback
const useState = reactImports_useState
const useEffect = reactImports_useEffect
const useMemo = reactImports_useMemo
const Fragment = reactImports_Fragment
const DashboardLayout = DashboardLayoutImports_default
const PageHeader = PageHeaderImports_default
const ExportMenu = ExportMenuImports_default
const StatusBadge = StatusBadgeImports_default
const showSuccess = toastImports_showSuccess
const showError = toastImports_showError


const academicService = academicServiceImports_default
const roleApi = apiEndpointsImports_roleApi
const userDirectoryApi = apiEndpointsImports_userDirectoryApi

const isCollegeAdminRole = role => String(role?.code || role?.roleCode || '').toUpperCase().replace(/[^A-Z]/g, '') === 'COLLEGEADMIN'
const organizationRecordsFrom = response => {
  let current = response?.data ?? response
  for (let depth = 0; depth < 5 && current && typeof current === 'object'; depth += 1) {
    if (Array.isArray(current)) return current
    const rows = current.items ?? current.colleges ?? current.organizations ?? current.records
    if (Array.isArray(rows)) return rows
    if (current.data && typeof current.data === 'object') { current = current.data; continue }
    if (current.result && typeof current.result === 'object') { current = current.result; continue }
    break
  }
  return []
}
const grantEnabled = value => value === true || value === 1 || value === '1' || String(value).toLowerCase() === 'true'
const countVisiblePermissions = (permissions, modules = SYSTEM_MODULES) => [...new Set(modules.map(modulePermissionKey))].reduce((count, key) =>
  count + Object.values(permissions?.[key] || {}).filter(grantEnabled).length, 0)
const mergeScopedRolePermissions = (base = {}, scoped = []) => {
  const rows = Array.isArray(scoped) ? scoped : Array.isArray(scoped?.permissions) ? scoped.permissions : []
  return rows.reduce((permissions, row) => {
    const moduleKey = row.moduleKey ?? row.ModuleKey
    if (!moduleKey) return permissions
    permissions[moduleKey] = {
      view: grantEnabled(row.canView ?? row.CanView),
      create: grantEnabled(row.canCreate ?? row.CanCreate),
      edit: grantEnabled(row.canEdit ?? row.CanEdit),
      delete: grantEnabled(row.canDelete ?? row.CanDelete),
      export: grantEnabled(row.canExport ?? row.CanExport),
    }
    return permissions
  }, { ...base })
}

// ==========================================
// SYSTEM MODULES & PERMISSION SCHEMAS
// ==========================================
const SYSTEM_MODULES = systemPermissionModules

const PERMISSION_ACTIONS = [
  { id: 'view', label: 'View', icon: FiEye, desc: 'Read / View records' },
  { id: 'create', label: 'Create', icon: FiPlus, desc: 'Add new records' },
  { id: 'edit', label: 'Edit', icon: FiEdit2, desc: 'Modify existing data' },
  { id: 'delete', label: 'Delete', icon: FiTrash2, desc: 'Remove records' },
  { id: 'export', label: 'Export', icon: FiDownload, desc: 'Download Excel/PDF' },
]

const fullAccessPermissions = () => {
  const perms = {}
  SYSTEM_MODULES.forEach((mod) => {
    perms[mod.id] = { view: true, create: true, edit: true, delete: true, export: true }
  })
  return perms
}

const readOnlyPermissions = () => {
  const perms = {}
  SYSTEM_MODULES.forEach((mod) => {
    perms[mod.id] = { view: true, create: false, edit: false, delete: false, export: true }
  })
  return perms
}

const hodPresetPermissions = () => {
  const perms = {}
  SYSTEM_MODULES.forEach((mod) => {
    const isAcademic = [
      'departments',
      'courses',
      'branches',
      'semesters',
      'sections',
      'subjects',
      'timetable',
      'electives',
      'faculty_directory',
      'faculty_attendance',
      'student_profiles',
      'student_attendance',
      'marks',
      'results',
    ].includes(mod.id)
    perms[mod.id] = {
      view: true,
      create: isAcademic,
      edit: isAcademic,
      delete: false,
      export: true,
    }
  })
  return perms
}

const facultyPresetPermissions = () => {
  const perms = {}
  SYSTEM_MODULES.forEach((mod) => {
    const isTeaching = ['subjects', 'timetable', 'student_attendance', 'marks'].includes(mod.id)
    const isViewable = ['courses', 'branches', 'semesters', 'sections', 'faculty_leaves', 'student_profiles', 'results'].includes(mod.id)
    perms[mod.id] = {
      view: isTeaching || isViewable,
      create: isTeaching,
      edit: isTeaching,
      delete: false,
      export: isTeaching,
    }
  })
  return perms
}

const DEFAULT_SYSTEM_ROLES = [
  {
    id: '1',
    roleId: '1',
    name: 'Super Administrator',
    code: 'SUPER_ADMIN',
    category: 'Administrative',
    level: 'Level 1 (Highest Governance)',
    description: 'Complete unrestricted access across all college entities, master configurations, finance, and security settings.',
    status: 'Active',
    isSystem: true,
    userCount: 3,
    permissions: fullAccessPermissions(),
  },
  {
    id: '2',
    roleId: '2',
    name: 'Academic Dean / Director',
    code: 'ACADEMIC_DEAN',
    category: 'Academic',
    level: 'Level 2 (Executive Leadership)',
    description: 'Institution-wide academic curriculum planning, faculty workload oversight, course approvals, and student promotions.',
    status: 'Active',
    isSystem: true,
    userCount: 2,
    permissions: hodPresetPermissions(),
  },
  {
    id: '3',
    roleId: '3',
    name: 'Department Head (HOD)',
    code: 'HOD_ROLE',
    category: 'Academic',
    level: 'Level 3 (Department Leadership)',
    description: 'Departmental faculty management, subject-period timetables, syllabus coverage, and internal exam approvals.',
    status: 'Active',
    isSystem: true,
    userCount: 8,
    permissions: hodPresetPermissions(),
  },
  {
    id: '4',
    roleId: '4',
    name: 'Teaching Faculty / Professor',
    code: 'TEACHING_FACULTY',
    category: 'Academic',
    level: 'Level 4 (Academic Staff)',
    description: 'Subject-wise class attendance marking, internal assignment & lab evaluations, and student mentoring.',
    status: 'Active',
    isSystem: true,
    userCount: 45,
    permissions: facultyPresetPermissions(),
  },
  {
    id: '5',
    roleId: '5',
    name: 'Examination Controller',
    code: 'EXAM_CONTROLLER',
    category: 'Administrative',
    level: 'Level 2 (Executive Leadership)',
    description: 'Semester examination hall tickets, mid-term & end-term marks entry lock, and SGPA/CGPA result publishing.',
    status: 'Active',
    isSystem: false,
    userCount: 4,
    permissions: readOnlyPermissions(),
  },
  {
    id: '6',
    roleId: '6',
    name: 'Finance & Accounts Officer',
    code: 'FINANCE_OFFICER',
    category: 'Administrative',
    level: 'Level 3 (Department Leadership)',
    description: 'Student fee structure setup, dues tracking, challan verification, and staff payroll disbursal.',
    status: 'Active',
    isSystem: false,
    userCount: 5,
    permissions: readOnlyPermissions(),
  },
]

const buildScopedPermissions = ({ editIds = [], viewIds = [] }) => {
  const editSet = new Set(editIds)
  const viewSet = new Set([...editIds, ...viewIds])
  const perms = {}
  SYSTEM_MODULES.forEach((mod) => {
    const canEdit = editSet.has(mod.id)
    const canView = viewSet.has(mod.id)
    perms[mod.id] = {
      view: canView,
      create: canEdit,
      edit: canEdit,
      delete: false,
      export: canView,
    }
  })
  return perms
}

const executivePresetPermissions = () => buildScopedPermissions({
  editIds: [
    'departments', 'academic_years', 'courses', 'branches', 'semesters', 'sections',
    'subjects', 'syllabus_management', 'timetable', 'credits', 'electives',
    'faculty_directory', 'faculty_attendance', 'faculty_leaves', 'faculty_payroll',
    'student_admissions', 'student_profiles', 'student_attendance', 'student_promotions',
    'marks', 'results', 'fees', 'academic_settings',
  ],
  viewIds: ['colleges', 'roles_permissions'],
})

const examControllerPresetPermissions = () => buildScopedPermissions({
  editIds: ['marks', 'results'],
  viewIds: [
    'departments', 'academic_years', 'courses', 'branches', 'semesters', 'sections',
    'subjects', 'syllabus_management', 'credits', 'electives',
    'student_profiles', 'student_attendance', 'student_promotions',
  ],
})

const financeOfficerPresetPermissions = () => buildScopedPermissions({
  editIds: ['fees', 'faculty_payroll'],
  viewIds: [
    'departments', 'academic_years', 'courses', 'branches', 'semesters',
    'faculty_directory', 'student_admissions', 'student_profiles',
  ],
})

const admissionsOfficerPresetPermissions = () => buildScopedPermissions({
  editIds: ['student_admissions', 'student_profiles'],
  viewIds: [
    'departments', 'academic_years', 'courses', 'branches', 'semesters', 'sections',
    'fees', 'student_promotions',
  ],
})

const operationsCoordinatorPresetPermissions = () => buildScopedPermissions({
  editIds: ['sections', 'timetable'],
  viewIds: [
    'departments', 'academic_years', 'courses', 'branches', 'semesters',
    'subjects', 'faculty_directory', 'student_profiles',
  ],
})

const studentPortalPresetPermissions = () => buildScopedPermissions({
  editIds: [],
  viewIds: [
    'courses', 'branches', 'semesters', 'subjects', 'syllabus_management',
    'timetable', 'credits', 'electives', 'student_attendance', 'marks', 'results', 'fees',
  ],
})

const emptyPermissions = () => {
  const perms = {}
  SYSTEM_MODULES.forEach((mod) => {
    perms[mod.id] = { view: false, create: false, edit: false, delete: false, export: false }
  })
  return perms
}

const placementOfficerPresetPermissions = () => buildScopedPermissions({
  editIds: [],
  viewIds: [
    'departments', 'courses', 'branches', 'semesters', 'credits',
    'student_profiles', 'results',
  ],
})

const campusSupportPresetPermissions = () => buildScopedPermissions({
  editIds: [],
  viewIds: [
    'departments', 'courses', 'branches', 'semesters', 'sections', 'student_profiles',
  ],
})

const getPermissionsByPresetKey = (presetKey) => {
  switch (presetKey) {
    case 'full': return fullAccessPermissions()
    case 'executive': return executivePresetPermissions()
    case 'hod': return hodPresetPermissions()
    case 'faculty': return facultyPresetPermissions()
    case 'exam': return examControllerPresetPermissions()
    case 'finance': return financeOfficerPresetPermissions()
    case 'admissions': return admissionsOfficerPresetPermissions()
    case 'ops': return operationsCoordinatorPresetPermissions()
    case 'placement': return placementOfficerPresetPermissions()
    case 'support': return campusSupportPresetPermissions()
    case 'library': return buildScopedPermissions({ editIds: ['library'], viewIds: [] })
    case 'student': return studentPortalPresetPermissions()
    case 'read': return readOnlyPermissions()
    case 'none':
    default:
      return emptyPermissions()
  }
}

const STANDARD_ROLE_TEMPLATES = [
  {
    name: 'Super Administrator',
    code: 'SUPER_ADMIN',
    category: 'Administrative',
    level: 'Level 1 (Highest Privileges)',
    description: 'Full unrestricted governance across all system configurations, security, faculty, and student records.',
    presetPerms: 'full',
    superAdminOnly: true,
  },
  {
    name: 'Principal',
    code: 'PRINCIPAL',
    category: 'Administrative',
    level: 'Level 2 (Executive Leadership)',
    description: 'Institutional head with oversight over academic departments, admissions, examinations, faculty governance, and finance approvals.',
    presetPerms: 'executive',
  },
  {
    name: 'Academic Administrator',
    code: 'ACADEMIC_ADMIN',
    category: 'Academic',
    level: 'Level 2 (Executive Leadership)',
    description: 'Institution-wide academic curriculum planning, courses, branches, regulations, and semester approvals.',
    presetPerms: 'hod',
  },
  {
    name: 'Examination Controller',
    code: 'EXAM_CONTROLLER',
    category: 'Administrative',
    level: 'Level 2 (Executive Leadership)',
    description: 'Semester examination hall tickets, mid-term & end-term marks entry lock, and SGPA/CGPA result publishing.',
    presetPerms: 'exam',
  },
  {
    name: 'Department Head (HOD)',
    code: 'HOD',
    category: 'Academic',
    level: 'Level 3 (Department Leadership)',
    description: 'Departmental faculty management, subject-period timetables, syllabus tracking, and internal exam approvals.',
    presetPerms: 'hod',
  },
  {
    name: 'Finance & Accounts Officer',
    code: 'FINANCE_OFFICER',
    category: 'Administrative',
    level: 'Level 3 (Department Leadership)',
    description: 'Student fee structure setup, dues tracking, fee receipts verification, and financial reporting.',
    presetPerms: 'finance',
  },
  {
    name: 'Admissions Officer',
    code: 'ADMISSIONS_OFFICER',
    category: 'Administrative',
    level: 'Level 3 (Department Leadership)',
    description: 'Student enrollment, counseling, seat allocation, certificates verification, and branch allotting.',
    presetPerms: 'admissions',
  },
  {
    name: 'Training & Placement Officer (TPO)',
    code: 'TPO_OFFICER',
    category: 'Administrative',
    level: 'Level 3 (Department Leadership)',
    description: 'Campus placement drives, recruiter company relations, student placement eligibility, and internship records.',
    presetPerms: 'placement',
  },
  {
    name: 'Faculty Access',
    code: 'FACULTY_ACCESS',
    category: 'Academic',
    level: 'Level 4 (Academic Staff)',
    description: 'Subject teaching, daily student attendance marking, internal assignments & lab evaluations, and student mentoring.',
    presetPerms: 'faculty',
  },
  {
    name: 'Room Management Coordinator',
    code: 'ROOM_MGMT_COORDINATOR',
    category: 'Administrative',
    level: 'Level 4 (Administrative Staff)',
    description: 'Coordinates campus classrooms, lecture halls, laboratory allocations, and spatial timetable readiness.',
    presetPerms: 'ops',
  },
  {
    name: 'Librarian',
    code: 'LIBRARIAN',
    category: 'Administrative',
    level: 'Level 4 (Administrative Staff)',
    description: 'Library book cataloging, circulation, student issue/return records, and book overdue tracking.',
    presetPerms: 'library',
  },
  {
    name: 'Lab Assistant',
    code: 'LAB_ASSISTANT',
    category: 'Administrative',
    level: 'Level 4 (Administrative Staff)',
    description: 'Supports assigned laboratories, equipment, and practical sessions.',
    presetPerms: 'none',
  },
  {
    name: 'Hostel Warden',
    code: 'HOSTEL_WARDEN',
    category: 'Administrative',
    level: 'Level 4 (Administrative Staff)',
    description: 'Hostel room allotments, resident student attendance, mess coordination, and campus discipline oversight.',
    presetPerms: 'support',
  },
  {
    name: 'Student Access',
    code: 'STUDENT_ACCESS',
    category: 'Student',
    level: 'Level 5 (End User)',
    description: 'Student self-service portal for viewing attendance, syllabus, internal marks, semester results, and dues.',
    presetPerms: 'student',
  },
]

const generateCodeFromName = (name) => {
  if (!name) return ''
  if (/^(?:head of department|department head)(?:\s*\(hod\))?$/i.test(name.trim())) return 'HOD'
  return name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 50)
    .replace(/_+$/g, '')
}

const ROLE_INFERENCE_RULES = [
  {
    test: (n) => /\b(super\s*admin|superadmin|super\s*administrator)\b/i.test(n),
    superAdminOnly: true,
    category: 'Administrative',
    level: 'Level 1 (Highest Privileges)',
    description: 'Full unrestricted governance across all system configurations, security, faculty, and student records.',
    presetPerms: 'full',
  },
  {
    test: (n) => /\b(vice\s*[-\s]?principal)\b/i.test(n),
    category: 'Administrative',
    level: 'Level 2 (Executive Leadership)',
    description: 'Supports the Principal in academic administration, faculty supervision, disciplinary oversight, and institutional operations.',
    presetPerms: 'executive',
  },
  {
    test: (n) => /\bprincipal\b/i.test(n),
    category: 'Administrative',
    level: 'Level 2 (Executive Leadership)',
    description: 'Institutional head with oversight over academic departments, admissions, examinations, faculty governance, and finance approvals.',
    presetPerms: 'executive',
  },
  {
    test: (n) => /\b(college\s*admin|college\s*administrator|registrar)\b/i.test(n),
    category: 'Administrative',
    level: 'Level 2 (Executive Leadership)',
    description: 'Campus-wide administrative control across departments, student lifecycle, staff directories, and institutional configuration.',
    presetPerms: 'executive',
  },
  {
    test: (n) => /\b(academic\s*admin|academic\s*administrator|academic\s*dean|dean\s*academics|academic\s*director)\b/i.test(n),
    category: 'Academic',
    level: 'Level 2 (Executive Leadership)',
    description: 'Institution-wide academic curriculum planning, courses, branches, regulations, and semester approvals.',
    presetPerms: 'hod',
  },
  {
    test: (n) => /\b(examination\s*controller|controller\s*of\s*examinations|exam\s*controller|coe)\b/i.test(n),
    category: 'Administrative',
    level: 'Level 2 (Executive Leadership)',
    description: 'Semester examination hall tickets, mid-term & end-term marks entry lock, and SGPA/CGPA result publishing.',
    presetPerms: 'exam',
  },
  {
    test: (n) => /\b(it\s*admin|system\s*admin|network\s*admin|security\s*admin|erp\s*admin)\b/i.test(n),
    category: 'System',
    level: 'Level 2 (Executive Leadership)',
    description: 'Manages ERP access policies, system integrations, security auditing, and platform configuration.',
    presetPerms: 'support',
  },
  {
    test: (n) => /\b(hod|head\s*of\s*department|department\s*head)\b/i.test(n),
    category: 'Academic',
    level: 'Level 3 (Department Leadership)',
    description: 'Departmental faculty management, subject-period timetables, syllabus tracking, and internal exam approvals.',
    presetPerms: 'hod',
  },
  {
    test: (n) => /\bdean\b/i.test(n),
    category: 'Academic',
    level: 'Level 3 (Department Leadership)',
    description: 'Academic division governance, faculty coordination, curriculum standards, and student progression review.',
    presetPerms: 'hod',
  },
  {
    test: (n) => /\b(finance|accounts?\s*officer|bursar|accountant|payroll)\b/i.test(n),
    category: 'Administrative',
    level: 'Level 3 (Department Leadership)',
    description: 'Student fee structure setup, dues tracking, fee receipts verification, and financial reporting.',
    presetPerms: 'finance',
  },
  {
    test: (n) => /\b(admission|admissions)\b/i.test(n),
    category: 'Administrative',
    level: 'Level 3 (Department Leadership)',
    description: 'Student enrollment, counseling, seat allocation, certificate verification, and branch allotting.',
    presetPerms: 'admissions',
  },
  {
    test: (n) => /\b(tpo|training\s*&?\s*placement|placement\s*officer)\b/i.test(n),
    category: 'Administrative',
    level: 'Level 3 (Department Leadership)',
    description: 'Campus placement drives, recruiter relations, student placement eligibility, and internship records.',
    presetPerms: 'placement',
  },
  {
    test: (n) => /\b(iqac|naac|nba)\b/i.test(n),
    category: 'Academic',
    level: 'Level 3 (Department Leadership)',
    description: 'Institutional accreditation audits, academic quality assurance benchmarks, and outcome-based education reporting.',
    presetPerms: 'placement',
  },
  {
    test: (n) => /\b(exam\s*cell|examination\s*coordinator)\b/i.test(n),
    category: 'Administrative',
    level: 'Level 4 (Administrative Staff)',
    description: 'Supports exam scheduling, seating plans, mark sheet verification, and semester examination operations.',
    presetPerms: 'exam',
  },
  {
    test: (n) => /\b(room\s*management|classroom\s*coordinator|space\s*coordinator|facility\s*coordinator)\b/i.test(n),
    category: 'Administrative',
    level: 'Level 4 (Administrative Staff)',
    description: 'Coordinates campus classrooms, lecture halls, laboratory allocations, and spatial timetable readiness.',
    presetPerms: 'ops',
  },
  {
    test: (n) => /\b(timetable\s*coordinator|academic\s*coordinator|mentor\s*coordinator)\b/i.test(n),
    category: 'Academic',
    level: 'Level 4 (Academic Staff)',
    description: 'Coordinates academic class timetables, faculty subject allocations, and department teaching schedules.',
    presetPerms: 'ops',
  },
  {
    test: (n) => /\b(faculty|professor|assoc(?:iate)?\s*prof|asst\.?\s*prof|lecturer|teaching)\b/i.test(n),
    category: 'Academic',
    level: 'Level 4 (Academic Staff)',
    description: 'Subject teaching, daily student attendance marking, internal assignments & lab evaluations, and student mentoring.',
    presetPerms: 'faculty',
  },
  {
    test: (n) => /\b(lab\s*assistant|lab\s*instructor|lab\s*technician|laboratory)\b/i.test(n),
    category: 'Academic',
    level: 'Level 4 (Academic Staff)',
    description: 'Laboratory session support, equipment readiness, practical attendance logging, and lab evaluation assistance.',
    presetPerms: 'faculty',
  },
  {
    test: (n) => /\blibrar/i.test(n),
    category: 'Administrative',
    level: 'Level 4 (Administrative Staff)',
    description: 'Library book cataloging, circulation, student issue/return records, and book overdue tracking.',
    presetPerms: 'support',
  },
  {
    test: (n) => /\b(warden|hostel)\b/i.test(n),
    category: 'Administrative',
    level: 'Level 4 (Administrative Staff)',
    description: 'Hostel room allotments, resident student attendance, mess coordination, and campus discipline oversight.',
    presetPerms: 'support',
  },
  {
    test: (n) => /\b(transport|bus\s*coordinator|fleet)\b/i.test(n),
    category: 'Administrative',
    level: 'Level 4 (Administrative Staff)',
    description: 'Campus bus routes, transport pass allocation, fleet schedules, and student commute coordination.',
    presetPerms: 'support',
  },
  {
    test: (n) => /\b(student|alumni|scholar|class\s*representative|cr)\b/i.test(n),
    category: 'Student',
    level: 'Level 5 (End User)',
    description: 'Student self-service portal for viewing attendance, syllabus, internal marks, semester results, and dues.',
    presetPerms: 'student',
  },
  {
    test: (n) => /\b(coordinator|clerk|office\s*assistant|front\s*desk|receptionist|operator|non[-\s]?teaching|staff|scholarship)\b/i.test(n),
    category: 'Administrative',
    level: 'Level 4 (Administrative Staff)',
    description: 'Handles day-to-day operational coordination, institutional records maintenance, and assigned administrative workflows.',
    presetPerms: 'support',
  },
  {
    test: (n) => /\b(academic|curriculum|syllabus|mentor|research)\b/i.test(n),
    category: 'Academic',
    level: '',
    description: '',
    presetPerms: 'none',
  },
  {
    test: (n) => /\b(system|technical|support|audit|compliance)\b/i.test(n),
    category: 'System',
    level: '',
    description: '',
    presetPerms: 'none',
  },
]

const inferRoleSuggestionFromName = (name, allowSuperAdmin = false) => {
  const trimmed = String(name || '').trim()
  if (trimmed.length < 2) {
    return {
      category: '',
      level: '',
      description: '',
      presetPerms: 'none',
      matchedLabel: '',
    }
  }

  for (const rule of ROLE_INFERENCE_RULES) {
    if (rule.superAdminOnly && !allowSuperAdmin) continue
    if (rule.test(trimmed)) {
      return {
        category: rule.category || '',
        level: rule.level || '',
        description: rule.description || '',
        presetPerms: rule.presetPerms || 'none',
        matchedLabel: rule.level ? `${rule.category} • ${rule.level}` : rule.category,
      }
    }
  }

  return {
    category: '',
    level: '',
    description: '',
    presetPerms: 'none',
    matchedLabel: '',
  }
}

const validateRoleName = (name, currentRoleId, roleList = []) => {
  const trimmed = (name || '').trim()
  if (!trimmed) return 'Role Name is required.'
  if (trimmed.length < 3) return 'Role Name must be at least 3 characters long.'
  if (trimmed.length > 100) return 'Role Name cannot exceed 100 characters.'
  if (!/[A-Za-z]/.test(trimmed)) return 'Role Name must include at least one letter.'
  if (!/^[A-Za-z0-9\s&/\-_()]+$/.test(trimmed)) return 'Role Name can only contain letters, numbers, spaces, and & / - _ ( )'
  const duplicate = roleList.some((r) => String(r.id) !== String(currentRoleId) && (r.name || '').trim().toLowerCase() === trimmed.toLowerCase())
  if (duplicate) return 'A role with this name already exists.'
  return ''
}

const validateRoleCode = (code, currentRoleId, roleList = []) => {
  const trimmed = (code || '').trim().toUpperCase()
  if (!trimmed) return 'Role Code is required.'
  if (trimmed.length < 2) return 'Role Code must be at least 2 characters long.'
  if (trimmed.length > 50) return 'Role Code cannot exceed 50 characters.'
  if (!/^[A-Z0-9_]+$/.test(trimmed)) return 'Role Code can only contain uppercase letters, numbers, and underscores.'
  const duplicate = roleList.some((r) => String(r.id) !== String(currentRoleId) && (r.code || '').trim().toUpperCase() === trimmed)
  if (duplicate) return 'A role with this code already exists.'
  return ''
}

const DESIGNATION_LEVEL_OPTIONS = [
  { value: 'Band 1 (Executive)', label: 'Band 1 (Executive / Dean / Principal)' },
  { value: 'Band 2 (Senior Academic)', label: 'Band 2 (Senior Academic / Professor / HOD)' },
  { value: 'Band 3 (Faculty)', label: 'Band 3 (Faculty / Associate / Assistant Prof)' },
  { value: 'Band 4 (Technical Support)', label: 'Band 4 (Technical Support / Lab Incharge)' },
  { value: 'Band 4 (Administrative Support)', label: 'Band 4 (Administrative Support / Accounts)' },
  { value: 'Band 5 (Auxiliary Support)', label: 'Band 5 (Auxiliary Support / Clerk)' },
]

const getDesignationBandRank = (des) => {
  const match = String(des?.level || '').match(/band\s*(\d+)/i)
  return match ? Number(match[1]) : 99
}

const inferDesignationSuggestionFromTitle = (title) => {
  const text = String(title || '').trim()
  if (!text) return null
  if (/\b(principal|dean|director|registrar)\b/i.test(text)) {
    return {
      category: /\bregistrar\b/i.test(text) ? 'Non-Teaching' : 'Teaching',
      level: 'Band 1 (Executive)',
    }
  }
  if (/\b(hod|head\s+of\s+department|senior\s*prof(essor)?)\b/i.test(text) || /^professor$/i.test(text)) {
    return {
      category: 'Teaching',
      level: 'Band 2 (Senior Academic)',
    }
  }
  if (/\b(professor|lecturer|faculty|instructor|tutor)\b/i.test(text) && !/\blab\b/i.test(text)) {
    return {
      category: 'Teaching',
      level: 'Band 3 (Faculty)',
    }
  }
  if (/\b(lab|technician|system\s*admin|programmer|workshop)\b/i.test(text)) {
    return {
      category: 'Non-Teaching',
      level: 'Band 4 (Technical Support)',
    }
  }
  if (/\b(admin|officer|accountant|librarian|warden|coordinator|controller|placement)\b/i.test(text)) {
    return {
      category: 'Non-Teaching',
      level: 'Band 4 (Administrative Support)',
    }
  }
  if (/\b(clerk|assistant|attendant|peon|helper|office\s*boy)\b/i.test(text)) {
    return {
      category: 'Non-Teaching',
      level: 'Band 5 (Auxiliary Support)',
    }
  }
  return null
}

const validateDesTitle = (title, currentDesId, desList = []) => {
  const trimmed = (title || '').trim()
  if (!trimmed) return 'Designation Title is required.'
  if (trimmed.length < 3) return 'Designation Title must be at least 3 characters long.'
  if (trimmed.length > 150) return 'Designation Title cannot exceed 150 characters.'
  const duplicate = desList.some((d) => String(d.id) !== String(currentDesId) && (d.title || '').trim().toLowerCase() === trimmed.toLowerCase())
  if (duplicate) return 'A designation with this title already exists.'
  return ''
}

const validateDesCode = (code, currentDesId, desList = []) => {
  const trimmed = (code || '').trim().toUpperCase()
  if (!trimmed) return 'Designation Code is required.'
  if (trimmed.length < 2) return 'Designation Code must be at least 2 characters long.'
  if (trimmed.length > 60) return 'Designation Code cannot exceed 60 characters.'
  if (!/^[A-Z0-9_]+$/.test(trimmed)) return 'Designation Code can only contain uppercase letters, numbers, and underscores.'
  const duplicate = desList.some((d) => String(d.id) !== String(currentDesId) && (d.code || '').trim().toUpperCase() === trimmed)
  if (duplicate) return 'A designation with this code already exists.'
  return ''
}

const DEFAULT_DESIGNATIONS = [
  {
    id: '1',
    title: 'Professor & Head of Department (HOD)',
    code: 'PROF_HOD',
    category: 'Teaching',
    level: 'Band 1 (Leadership)',
    department: 'General / Shared',
    defaultRole: '3',
    status: 'Active',
  },
  {
    id: '2',
    title: 'Professor',
    code: 'PROF',
    category: 'Teaching',
    level: 'Band 2 (Senior Academic)',
    department: 'General / Shared',
    defaultRole: '4',
    status: 'Active',
  },
  {
    id: '3',
    title: 'Associate Professor',
    code: 'ASSOC_PROF',
    category: 'Teaching',
    level: 'Band 3 (Mid-level Academic)',
    department: 'General / Shared',
    defaultRole: '4',
    status: 'Active',
  },
  {
    id: '4',
    title: 'Assistant Professor',
    code: 'ASST_PROF',
    category: 'Teaching',
    level: 'Band 4 (Entry Academic)',
    department: 'General / Shared',
    defaultRole: '4',
    status: 'Active',
  },
  {
    id: '5',
    title: 'Lab Assistant / Instructor',
    code: 'LAB_ASST',
    category: 'Technical',
    level: 'Band 5 (Technical Staff)',
    department: 'General / Shared',
    defaultRole: '4',
    status: 'Active',
  },
  {
    id: '6',
    title: 'Administrative Officer',
    code: 'ADMIN_OFFICER',
    category: 'Administrative',
    level: 'Band 3 (Mid-level Academic)',
    department: 'General / Shared',
    defaultRole: '1',
    status: 'Active',
  },
]

const DEFAULT_DEPARTMENTS = [
  { id: '1', name: 'Computer Science & Engineering', code: 'CSE' },
  { id: '2', name: 'Electronics & Communication', code: 'ECE' },
  { id: '3', name: 'Electrical & Electronics', code: 'EEE' },
  { id: '4', name: 'Mechanical Engineering', code: 'MECH' },
  { id: '5', name: 'Civil Engineering', code: 'CIVIL' },
  { id: '6', name: 'Information Technology', code: 'IT' },
  { id: '7', name: 'Administration', code: 'ADMIN' },
]

const DEFAULT_STAFF_MEMBERS = [
  {
    id: '1',
    facultyId: '1',
    employeeId: 'EMP000001',
    fullName: 'Dr. Ramesh Sharma',
    email: 'ramesh.sharma@pirnav.edu',
    department: 'Computer Science & Engineering',
    departmentId: '1',
    designation: 'Professor & Head of Department (HOD)',
    employeeCategory: 'Teaching',
    status: 'Working',
  },
  {
    id: '2',
    facultyId: '2',
    employeeId: 'EMP000002',
    fullName: 'Dr. Priya Ananth',
    email: 'priya.ananth@pirnav.edu',
    department: 'Electronics & Communication',
    departmentId: '2',
    designation: 'Professor',
    employeeCategory: 'Teaching',
    status: 'Working',
  },
  {
    id: '3',
    facultyId: '3',
    employeeId: 'EMP000003',
    fullName: 'Dr. Suresh Kumar',
    email: 'suresh.kumar@pirnav.edu',
    department: 'Mechanical Engineering',
    departmentId: '3',
    designation: 'Associate Professor',
    employeeCategory: 'Teaching',
    status: 'Working',
  },
  {
    id: '4',
    facultyId: '4',
    employeeId: 'EMP000004',
    fullName: 'Ms. Anjali Verma',
    email: 'anjali.verma@pirnav.edu',
    department: 'Information Technology',
    departmentId: '4',
    designation: 'Assistant Professor',
    employeeCategory: 'Teaching',
    status: 'Working',
  },
  {
    id: '5',
    facultyId: '5',
    employeeId: 'EMP000005',
    fullName: 'Mr. Rajesh Patel',
    email: 'rajesh.patel@pirnav.edu',
    department: 'Computer Science & Engineering',
    departmentId: '1',
    designation: 'Lab Assistant / Instructor',
    employeeCategory: 'Technical',
    status: 'Working',
  },
  {
    id: '6',
    facultyId: '6',
    employeeId: 'EMP000006',
    fullName: 'Mr. Vikram Reddy',
    email: 'vikram.reddy@pirnav.edu',
    department: 'Administration',
    departmentId: '7',
    designation: 'Administrative Officer',
    employeeCategory: 'Administrative',
    status: 'Working',
  },
]





const getRoleWithinLevelRank = (role) => {
  const code = String(role?.code || '').toUpperCase().trim()
  const name = String(role?.name || '').toLowerCase()

  if (code === 'SUPER_ADMIN' || name.includes('super admin')) return 5
  if (code === 'PRINCIPAL' || (name.includes('principal') && !name.includes('vice'))) return 10
  if (code === 'VICE_PRINCIPAL' || name.includes('vice principal') || name.includes('vice-principal')) return 15
  if (code === 'COLLEGE_ADMIN' || code === 'ADMIN' || name.includes('college admin')) return 20
  if (code === 'ACADEMIC_ADMIN' || name.includes('academic admin') || name.includes('dean') || name.includes('administrator')) return 25
  if (code === 'EXAM_CONTROLLER' || name.includes('examination controller') || name.includes('exam controller')) return 30
  if (code === 'HOD' || code === 'HOD_ACCESS' || code === 'HOD_ROLE' || name.includes('hod') || name.includes('head of department')) return 35
  if (code === 'FINANCE_OFFICER' || name.includes('finance') || name.includes('account')) return 40
  if (code === 'ADMISSIONS_OFFICER' || name.includes('admission')) return 42
  if (code === 'TPO_OFFICER' || name.includes('placement') || name.includes('tpo')) return 44
  if (code === 'FACULTY' || code === 'FACULTY_ACCESS' || code === 'PROFESSOR' || name.includes('faculty') || name.includes('professor') || name.includes('lecturer')) return 50
  if (code === 'LIBRARIAN' || name.includes('librarian')) return 55
  if (code === 'EXAM_CELL' || name.includes('exam')) return 60
  if (code.includes('ROOM') || name.includes('room')) return 62
  if (name.includes('coordinator')) return 65
  if (code === 'NON_TEACHING' || code === 'STAFF' || name.includes('staff') || name.includes('technician')) return 70
  if (code === 'STUDENT' || code === 'STUDENT_ACCESS' || name.includes('student')) return 80
  return 90
}

const getRoleHierarchyRank = (role) => {
  const code = String(role?.code || '').toUpperCase().trim()
  const level = String(role?.level || '').toLowerCase()
  const name = String(role?.name || '').toLowerCase()

  // Primary tier strictly tracks explicit Hierarchy Level so the Hierarchy Level column
  // always stays grouped & ordered monotonically from Level 1 -> Level 2 -> Level 3 -> Level 4 -> Level 5.
  let tier = null
  if (level.includes('level 1') || level.includes('highest')) tier = 100
  else if (level.includes('level 2') || level.includes('executive')) tier = 200
  else if (level.includes('level 3') || level.includes('department')) tier = 300
  else if (level.includes('level 4') && level.includes('academic')) tier = 400
  else if (level.includes('level 4')) tier = 450
  else if (level.includes('level 5') || level.includes('end user')) tier = 500

  // Fallback inference only when explicit level text is missing/unstructured
  if (tier === null) {
    if (code === 'SUPER_ADMIN' || name.includes('super admin')) tier = 100
    else if (
      code === 'PRINCIPAL' || code === 'VICE_PRINCIPAL' || code === 'COLLEGE_ADMIN' ||
      code === 'ADMIN' || code === 'ACADEMIC_ADMIN' || code === 'EXAM_CONTROLLER' ||
      name.includes('principal') || name.includes('college admin') ||
      name.includes('academic admin') || name.includes('examination controller')
    ) tier = 200
    else if (
      code === 'HOD' || code === 'DEAN' || code === 'HOD_ACCESS' ||
      name.includes('hod') || name.includes('head of department') || name.includes('dean') ||
      name.includes('finance') || name.includes('admission') || name.includes('placement') || name.includes('tpo')
    ) tier = 300
    else if (
      code === 'FACULTY' || code === 'PROFESSOR' ||
      name.includes('faculty') || name.includes('professor') || name.includes('lecturer')
    ) tier = 400
    else if (code === 'STUDENT' || name.includes('student')) tier = 500
    else tier = 450
  }

  return tier + (getRoleWithinLevelRank(role) / 100)
}

const getRoleVisualConfig = (role) => {
  const code = String(role?.code || '').toUpperCase().trim()
  const name = String(role?.name || '').toLowerCase()
  if (code === 'PRINCIPAL' || name.includes('principal')) {
    return {
      icon: FiAward,
      className: 'is-principal',
      label: 'Executive Leadership',
    }
  }
  if (code === 'COLLEGE_ADMIN' || code === 'ADMIN' || name.includes('admin')) {
    return {
      icon: FiShield,
      className: 'is-admin',
      label: 'College Administration',
    }
  }
  if (code === 'HOD' || code === 'DEAN' || name.includes('hod') || name.includes('dean')) {
    return {
      icon: FiUsers,
      className: 'is-hod',
      label: 'Department Leadership',
    }
  }
  if (code === 'FACULTY' || name.includes('faculty') || name.includes('professor') || name.includes('lecturer')) {
    return {
      icon: FiBookOpen,
      className: 'is-faculty',
      label: 'Teaching Faculty',
    }
  }
  if (code === 'STUDENT' || name.includes('student')) {
    return {
      icon: FiUser,
      className: 'is-student',
      label: 'Student',
    }
  }
  return {
    icon: FiSliders,
    className: 'is-staff',
    label: 'Staff & Operations',
  }
}

function RolesAndDesignations() {
  const { selectedCollegeId, applyAcademicContext } = AcademicContextImports_useAcademic()
  return <RolesAndDesignationsWorkspace key={selectedCollegeId || 'none'} />
}

function RolesAndDesignationsWorkspace() {
  const { canAction, access } = screenAccessImports_useScreenAccess()
  const isSuperAdmin = access?.isSuperAdmin === true
  const isCollegeAdmin = !isSuperAdmin && (access?.isCollegeAdmin === true || (Array.isArray(access?.roleCodes) && access.roleCodes.includes('COLLEGE_ADMIN')))
  const canCreateAccess = canAction('/roles-designations', 'create')
  const canViewAccess = canAction('/roles-designations', 'view')
  const canEditAccess = canAction('/roles-designations', 'edit')
  const canDeleteAccess = canAction('/roles-designations', 'delete')
  const [resendingStaffId, setResendingStaffId] = reactImports_useState(null)
  const [staffCooldowns, setStaffCooldowns] = reactImports_useState({})
  const [staffCooldownTick, setStaffCooldownTick] = reactImports_useState(0)
  reactImports_useEffect(() => {
    const active = Object.values(staffCooldowns).some(until => until > Date.now())
    if (!active) return undefined
    const timer = setInterval(() => setStaffCooldownTick(t => t + 1), 1000)
    return () => clearInterval(timer)
  }, [staffCooldowns, staffCooldownTick])
  const staffCooldownFor = staff => {
    const localUntil = Number(staffCooldowns[String(staff?.id)] || 0)
    const localLeft = localUntil > Date.now() ? Math.ceil((localUntil - Date.now()) / 1000) : 0
    return Math.max(localLeft, Number(staff?.retryAfterSeconds || 0))
  }
  const roleStarterPermissions = preset => {
    const permissions = preset === 'new-hod' ? newHodPermissions() : getPermissionsByPresetKey(preset)
    if (isSuperAdmin) return permissions
    for (const [module, actions] of Object.entries(permissions)) {
      const allowed = access?.permissions?.[module]
      for (const action of Object.keys(actions)) {
        actions[action] = actions[action] && allowed?.view === true && allowed[action] === true
      }
    }
    return permissions
  }
  const [activeTab, setActiveTab] = useState('roles') // 'roles' | 'designations' | 'assignments' | 'students'
  const [query, setQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [studentBranchFilter, setStudentBranchFilter] = useState('')
  const [studentSectionFilter, setStudentSectionFilter] = useState('')
  const [studentYearFilter, setStudentYearFilter] = useState('')
  const [studentAccessStatusFilter, setStudentAccessStatusFilter] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  const { selectedCollegeId, selectedCollege } = AcademicContextImports_useAcademic()
  const [organizations, setOrganizations] = useState([])
  const [selectedOrganizationId, setSelectedOrganizationId] = useState(String(selectedCollegeId || ''))
  const [organizationLoadError, setOrganizationLoadError] = useState('')
  const [organizationAdmin, setOrganizationAdmin] = useState('')
  const [organizationAdminLoading, setOrganizationAdminLoading] = useState(false)
  const [organizationAdminError, setOrganizationAdminError] = useState('')
  const permissionCollegeId = isSuperAdmin ? selectedOrganizationId : selectedCollegeId
  const [roles, setRoles] = useState([]), [designations, setDesignations] = useState([]), [assignments, setAssignments] = useState({})
  const [studentAccessList, setStudentAccessList] = useState([])
  const [isLoadingStudents, setIsLoadingStudents] = useState(false)
  const [studentAccessError, setStudentAccessError] = useState('')
  const [studentActionBusyId, setStudentActionBusyId] = useState(null)
  const [studentRejectTarget, setStudentRejectTarget] = useState(null)
  const [studentRejectReason, setStudentRejectReason] = useState('')
  const [studentRejectError, setStudentRejectError] = useState('')
  const [studentReconsiderTarget, setStudentReconsiderTarget] = useState(null)
  const [studentReconsiderNotes, setStudentReconsiderNotes] = useState('')
  const [studentReconsiderError, setStudentReconsiderError] = useState('')
  const [studentDetailTarget, setStudentDetailTarget] = useState(null)
  const [studentDetailData, setStudentDetailData] = useState(null)
  const [studentDetailLoading, setStudentDetailLoading] = useState(false)
  const [studentDetailError, setStudentDetailError] = useState('')
  const [governanceBusy, setGovernanceBusy] = useState(false)
  const governanceLock = reactImports_useRef(false), activeGovernanceCollege = reactImports_useRef(permissionCollegeId)
  activeGovernanceCollege.current = permissionCollegeId
  const activeRolesLoadRequest = reactImports_useRef(0)
  const activeStudentAccessRequest = reactImports_useRef(0)
  const activeStudentDetailRequest = reactImports_useRef(0)
  const [facultyList, setFacultyList] = useCollegeState([])
  const [departments, setDepartments] = useCollegeState([])
  const [isLoadingFaculty, setIsLoadingFaculty] = useState(false)
  const [rolesLoadError, setRolesLoadError] = useState('')

  // Modals state
  const [isRoleModalOpen, setIsRoleModalOpen] = useState(false)
  const [editingRole, setEditingRole] = useState(null)
  const [isSavingRole, setIsSavingRole] = useState(false)
  const [roleModalError, setRoleModalError] = useState('')
  const [isRoleCodeCustomized, setIsRoleCodeCustomized] = useState(false)
  const [selectedRoleTemplate, setSelectedRoleTemplate] = useState('')
  const [customizedRoleFields, setCustomizedRoleFields] = useState({ category: false, level: false, description: false })
  const [autoFilledRoleFields, setAutoFilledRoleFields] = useState({ category: false, level: false, description: false, matchedLabel: '' })
  const [roleFieldErrors, setRoleFieldErrors] = useState({})

  const [isDesModalOpen, setIsDesModalOpen] = useState(false)
  const [editingDesignation, setEditingDesignation] = useState(null)
  const [isDesCodeCustomized, setIsDesCodeCustomized] = useState(false)
  const [desFieldErrors, setDesFieldErrors] = useState({})
  const [customizedDesFields, setCustomizedDesFields] = useState({ category: false, level: false })

  const [isPermModalOpen, setIsPermModalOpen] = useState(false)
  const [editingPermissionsRole, setEditingPermissionsRole] = useState(null)
  const [isSavingPerms, setIsSavingPerms] = useState(false)
  const [permsModalError, setPermsModalError] = useState('')

  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false)
  const [assigningStaff, setAssigningStaff] = useState(null)
  const [selectedStaffRole, setSelectedStaffRole] = useState('')
  const [selectedStaffDesignation, setSelectedStaffDesignation] = useState('')
  const [selectedStaffScopeType, setSelectedStaffScopeType] = useState('Department') // 'Institution-wide' | 'Department' | 'Self / Assigned Classes'
  const [selectedStaffScopeDept, setSelectedStaffScopeDept] = useState('')
  const [assignModalError, setAssignModalError] = useState('')
  const [accessStaffUser, setAccessStaffUser] = useState(null)

  // Lavender Delete Confirmation Modal State
  const [deletingRole, setDeletingRole] = useState(null)
  const [isDeletingRole, setIsDeletingRole] = useState(false)
  const [roleDeleteError, setRoleDeleteError] = useState('')

  const [deletingDesignation, setDeletingDesignation] = useState(null)
  const [desDeleteError, setDesDeleteError] = useState('')

  useEffect(() => {
    if (!isSuperAdmin) return undefined
    let active = true
    setOrganizationLoadError('')
    collegeApiImports_getColleges()
      .then(response => {
        const records = organizationRecordsFrom(response).map(collegeApiImports_unwrapCollegeRecord)
        const rows = records.map(row => ({
          id: String(row.id ?? row.collegeId ?? row.CollegeId ?? ''),
          name: String(row.name ?? row.collegeName ?? row.CollegeName ?? 'Unnamed organization'),
          // Use the same status rules as AcademicContext.  Some college DTOs
          // expose both `status` and `isActive`, and the former is not always
          // populated consistently across the directory endpoints.
          active: academicRecordIsActive(row),
        })).filter(row => row.id)
        if (!active) return
        setOrganizations(rows)
        setSelectedOrganizationId(current => {
          const preferred = rows.find(row => row.id === String(current || ''))
            || rows.find(row => row.id === String(selectedCollegeId || ''))
            || rows[0]
          return preferred?.id || ''
        })
      })
      .catch(error => { if (active) setOrganizationLoadError(error?.message || 'Organizations could not be loaded.') })
    return () => { active = false }
  }, [isSuperAdmin, selectedCollegeId])

  useEffect(() => {
    if (!isSuperAdmin || !selectedOrganizationId) {
      setOrganizationAdmin('')
      setOrganizationAdminError('')
      setOrganizationAdminLoading(false)
      return undefined
    }
    let active = true
    setOrganizationAdmin('')
    setOrganizationAdminError('')
    setOrganizationAdminLoading(true)
    userDirectoryApi.getAll({ collegeId: selectedOrganizationId, roleCode: 'COLLEGE_ADMIN', pageNumber: 1, pageSize: 200 })
      .then(users => {
        if (!active) return
        const administrators = users.filter(user => {
          const roleValues = [
            ...(Array.isArray(user.roleCodes) ? user.roleCodes : []),
            ...(Array.isArray(user.roleNames) ? user.roleNames : []),
            ...String(user.roleCode || '').split(/[,;]/),
            ...String(user.roleName || '').split(/[,;]/),
          ].filter(Boolean).map(value => typeof value === 'object'
            ? value.code ?? value.roleCode ?? value.name ?? value.roleName ?? ''
            : value)
          return roleValues.some(value => {
            const normalized = String(value).toUpperCase().replace(/[^A-Z]/g, '')
            return normalized === 'COLLEGEADMIN' || normalized === 'COLLEGEADMINISTRATOR'
          })
        })
        setOrganizationAdmin(administrators.map(user => {
          const name = user.fullName || user.name || 'College Admin'
          return user.email ? `${name} (${user.email})` : name
        }).join(', '))
      })
      .catch(error => { if (active) setOrganizationAdminError(error?.message || 'The organization admin could not be loaded.') })
      .finally(() => { if (active) setOrganizationAdminLoading(false) })
    return () => { active = false }
  }, [isSuperAdmin, selectedOrganizationId])

  const loadRoles = useCallback(async () => {
    const requestId = ++activeRolesLoadRequest.current
    setRolesLoadError('');setIsLoadingFaculty(true)
    try {
      if (!permissionCollegeId) { setRoles([]);setDesignations([]);setFacultyList([]);setAssignments({});return }
      // Super Admin role permissions are organization-scoped. Do not call
      // the scoped endpoints until the directory has resolved an active
      // organization; otherwise the API correctly rejects the request with
      // "Choose an active college" while the selector is still initializing.
      const scopedOrganization = organizations.find(row => row.id === String(selectedOrganizationId || ''))
      if (isSuperAdmin && (!selectedOrganizationId || !scopedOrganization || !scopedOrganization.active || organizationLoadError)) {
        setRoles([]); setDesignations([]); setFacultyList([]); setAssignments({}); return
      }
      const data = await accessGovernance.bootstrap(permissionCollegeId)
      if (String(permissionCollegeId) !== String(activeGovernanceCollege.current)) return
      const nextRoles = (data.roles || []).map(row=>({...row,id:String(row.id),roleId:String(row.roleId ?? row.id),permissions:row.permissions || {}}))
      if (isSuperAdmin) {
        const adminRole = nextRoles.find(isCollegeAdminRole)
        if (adminRole) {
          const scopedPermissions = await roleApi.getCollegePermissions(adminRole.id, permissionCollegeId)
          if (String(permissionCollegeId) !== String(activeGovernanceCollege.current)) return
          adminRole.permissions = mergeScopedRolePermissions(adminRole.permissions, scopedPermissions)
          adminRole.includeFutureModules = Array.isArray(scopedPermissions) && scopedPermissions.some(row => grantEnabled(row.includeFutureModules))
        }
      }
      setRoles(nextRoles)
      setDesignations((data.designations || []).map(row=>({...row,id:String(row.id),defaultRole:row.defaultRoleId ? String(row.defaultRoleId):''})))
      setFacultyList((data.staffAssignments || []).map(row=>({...row,id:String(row.employeeProfileId),collegeId:Number(permissionCollegeId)})))
      setAssignments(Object.fromEntries((data.staffAssignments || []).map(row=>[String(row.employeeProfileId),{...row,roleId:row.roleId == null ? '' : String(row.roleId),designationId:row.designationId == null ? '' : String(row.designationId)}])))
      if (Array.isArray(data.studentAccess)) setStudentAccessList(data.studentAccess)
    } catch(error) {if (String(permissionCollegeId) !== String(activeGovernanceCollege.current)) return;setRoles([]);setDesignations([]);setFacultyList([]);setAssignments({});setStudentAccessList([]);setRolesLoadError(error.message || 'Access governance could not be loaded.')}
    finally {if (requestId === activeRolesLoadRequest.current) setIsLoadingFaculty(false)}
  }, [permissionCollegeId, isSuperAdmin, selectedOrganizationId, organizations, organizationLoadError, setFacultyList])

  const loadStudentAccess = useCallback(async () => {
    if (isSuperAdmin || !permissionCollegeId) {
      setStudentAccessList([])
      setStudentAccessError('')
      setIsLoadingStudents(false)
      return
    }
    if (typeof accessGovernance.getStudentAccess !== 'function') return
    const requestId = ++activeStudentAccessRequest.current
    setStudentAccessError('')
    setIsLoadingStudents(true)
    try {
      const rows = await accessGovernance.getStudentAccess(permissionCollegeId)
      if (requestId !== activeStudentAccessRequest.current || String(permissionCollegeId) !== String(activeGovernanceCollege.current)) return
      const nextList = Array.isArray(rows) ? rows : []
      setStudentAccessList(nextList)
      setStudentDetailTarget((current) => {
        if (!current) return current
        const refreshed = nextList.find((row) => String(row.studentId) === String(current.studentId))
        return refreshed ? { ...current, ...refreshed } : current
      })
    } catch (error) {
      if (requestId !== activeStudentAccessRequest.current || String(permissionCollegeId) !== String(activeGovernanceCollege.current)) return
      setStudentAccessError(error?.message || 'Student access records could not be loaded.')
    } finally {
      if (requestId === activeStudentAccessRequest.current) setIsLoadingStudents(false)
    }
  }, [isSuperAdmin, permissionCollegeId])

  useEffect(() => {
    loadRoles()
    if (isSuperAdmin) setDepartments([])
    else academicService.getDepartments().then(setDepartments).catch(()=>setDepartments([]))
  }, [loadRoles, isSuperAdmin, setDepartments])

  useEffect(() => {
    if (!isSuperAdmin && activeTab === 'students') loadStudentAccess()
  }, [activeTab, isSuperAdmin, loadStudentAccess])

  useEffect(() => {
    if (isSuperAdmin) return undefined
    const unsubscribe = eventBusImports_default.on(eventBusImports_ERP_EVENTS.STUDENT_UPDATED, (detail) => {
      if (detail?.source === 'student-access') return
      loadStudentAccess()
    })
    return () => unsubscribe?.()
  }, [isSuperAdmin, loadStudentAccess])

  useEffect(() => {
    if (isSuperAdmin && activeTab !== 'roles') setActiveTab('roles')
  }, [isSuperAdmin, activeTab])

  // Reset pagination on tab / search / filter change
  useEffect(() => {
    setCurrentPage(1)
  }, [activeTab, query, categoryFilter, studentBranchFilter, studentSectionFilter, studentYearFilter, studentAccessStatusFilter, pageSize])

  // Count helper: How many active users (staff and students) have this role assigned
  const countUsersWithRole = (role) => {
    if (!role) return 0
    const roleKey = typeof role === 'object' ? String(role.id ?? role.roleId ?? '') : String(role)
    if (!roleKey) return 0
    if (roleUserCountMap[roleKey] != null) return roleUserCountMap[roleKey]
    return facultyList.filter((staff) => {
      const assigned = assignments[staff.id]
      return String(assigned?.roleId) === roleKey
    }).length
  }

  // Count helper: How many staff members have this designation assigned
  const countStaffWithDesignation = (desId, desTitle) => {
    return facultyList.filter((staff) => {
      const assigned = assignments[staff.id]
      if (String(assigned?.designationId) === String(desId)) return true
      const staffDes = String(staff.designation || '').trim().toLowerCase()
      if (staffDes && desTitle && staffDes === desTitle.toLowerCase()) return true
      return false
    }).length
  }

  // ==========================================
  // 1. ROLES & PERMISSIONS HANDLERS
  // ==========================================
  const availableRoleTemplates = useMemo(() => (
    STANDARD_ROLE_TEMPLATES.filter((tmpl) => isSuperAdmin || !tmpl.superAdminOnly)
  ), [isSuperAdmin])

  const handleOpenCreateRole = () => {
    if (!canCreateAccess) return
    setRoleModalError('')
    setRoleFieldErrors({})
    setIsRoleCodeCustomized(false)
    setSelectedRoleTemplate('')
    setCustomizedRoleFields({ category: false, level: false, description: false })
    setAutoFilledRoleFields({ category: false, level: false, description: false, matchedLabel: '' })
    setEditingRole({
      id: `ROLE-${String(Date.now()).slice(-4)}`,
      name: '',
      code: '',
      category: '',
      level: '',
      description: '',
      status: 'Active',
      isSystem: false,
      userCount: 0,
      permissions: emptyPermissions(),
    })
    setIsRoleModalOpen(true)
  }

  const handleOpenEditRole = (role) => {
    if (!canEditAccess) return
    setRoleModalError('')
    setRoleFieldErrors({})
    setIsRoleCodeCustomized(true)
    setSelectedRoleTemplate('')
    setCustomizedRoleFields({ category: true, level: true, description: true })
    setAutoFilledRoleFields({ category: false, level: false, description: false, matchedLabel: '' })
    setEditingRole({ ...role })
    setIsRoleModalOpen(true)
  }

  const handleRoleNameChange = (val) => {
    const nextName = val
    const isCreateDraft = !editingRole?.isSystem && (!editingRole?.id || String(editingRole.id).startsWith('ROLE-'))
    const autoCode = !isRoleCodeCustomized && !editingRole?.isSystem ? generateCodeFromName(nextName) : (editingRole?.code || '')
    const suggestion = isCreateDraft ? inferRoleSuggestionFromName(nextName, isSuperAdmin) : null

    if (isCreateDraft && selectedRoleTemplate) {
      setSelectedRoleTemplate('')
    }

    let nextCategory = editingRole?.category || ''
    let nextLevel = editingRole?.level || ''
    if (isCreateDraft && suggestion) {
      nextCategory = customizedRoleFields.category ? (editingRole?.category || '') : suggestion.category
      nextLevel = customizedRoleFields.level ? (editingRole?.level || '') : suggestion.level
      setAutoFilledRoleFields({
        category: !customizedRoleFields.category && Boolean(suggestion.category),
        level: !customizedRoleFields.level && Boolean(suggestion.level),
        description: !customizedRoleFields.description && Boolean(suggestion.description),
        matchedLabel: suggestion.matchedLabel || '',
      })
    }

    setEditingRole((prev) => {
      if (!prev) return prev
      const updated = {
        ...prev,
        name: nextName,
        code: autoCode,
      }
      if (isCreateDraft && suggestion) {
        if (!customizedRoleFields.category) updated.category = suggestion.category
        if (!customizedRoleFields.level) updated.level = suggestion.level
        if (!customizedRoleFields.description) updated.description = suggestion.description
        updated.permissions = roleStarterPermissions(autoCode === 'HOD' ? 'new-hod' : suggestion.presetPerms)
      }
      return updated
    })

    // Live validation
    const nameErr = validateRoleName(nextName, editingRole?.id, roles)
    const codeErr = validateRoleCode(autoCode, editingRole?.id, roles)
    setRoleFieldErrors((prev) => ({
      ...prev,
      name: nameErr,
      code: codeErr,
      ...(nextCategory ? { category: '' } : {}),
      ...(nextLevel ? { level: '' } : {}),
    }))
  }

  const handleRoleCodeChange = (val) => {
    const rawVal = val.toUpperCase().replace(/[^A-Z0-9_]/g, '_')
    setIsRoleCodeCustomized(true)
    setEditingRole((prev) => ({
      ...prev,
      code: rawVal,
      ...(!Number(prev.id) && rawVal === 'HOD' ? { permissions: roleStarterPermissions('new-hod') } : {}),
    }))
    const codeErr = validateRoleCode(rawVal, editingRole?.id, roles)
    setRoleFieldErrors((prev) => ({ ...prev, code: codeErr }))
  }

  const handleResetRoleCodeToAuto = () => {
    const autoCode = generateCodeFromName(editingRole?.name || '')
    setIsRoleCodeCustomized(false)
    setEditingRole((prev) => ({
      ...prev,
      code: autoCode,
    }))
    const codeErr = validateRoleCode(autoCode, editingRole?.id, roles)
    setRoleFieldErrors((prev) => ({ ...prev, code: codeErr }))
  }

  const handleSelectRoleTemplate = (tmplName) => {
    setSelectedRoleTemplate(tmplName || '')
    if (!tmplName) {
      setIsRoleCodeCustomized(false)
      setCustomizedRoleFields({ category: false, level: false, description: false })
      setAutoFilledRoleFields({ category: false, level: false, description: false, matchedLabel: '' })
      setEditingRole((prev) => prev ? ({
        ...prev,
        name: '',
        code: '',
        category: '',
        level: '',
        description: '',
        status: 'Active',
        permissions: emptyPermissions(),
      }) : prev)
      setRoleFieldErrors({})
      return
    }
    const tmpl = availableRoleTemplates.find((t) => t.name === tmplName)
    if (!tmpl) return
    const perms = roleStarterPermissions(tmpl.code === 'HOD' ? 'new-hod' : tmpl.presetPerms)

    setIsRoleCodeCustomized(false)
    setCustomizedRoleFields({ category: false, level: false, description: false })
    setAutoFilledRoleFields({
      category: true,
      level: true,
      description: true,
      matchedLabel: `${tmpl.category} • ${tmpl.level}`,
    })
    setEditingRole((prev) => ({
      ...prev,
      name: tmpl.name,
      code: tmpl.code,
      category: tmpl.category,
      level: tmpl.level,
      description: tmpl.description,
      status: 'Active',
      permissions: perms,
    }))
    const nameErr = validateRoleName(tmpl.name, editingRole?.id, roles)
    const codeErr = validateRoleCode(tmpl.code, editingRole?.id, roles)
    setRoleFieldErrors({
      name: nameErr,
      code: codeErr,
    })
  }

  const handleSaveRole = async (e) => {
    e.preventDefault()
    const editingExisting = Number(editingRole?.id) > 0
    if (!(editingExisting ? canEditAccess : canCreateAccess) || isSavingRole || governanceLock.current) return
    setRoleModalError('')

    const nameErr = validateRoleName(editingRole.name, editingRole.id, roles)
    const codeErr = validateRoleCode(editingRole.code, editingRole.id, roles)
    const categoryErr = !editingRole.category ? 'Please select a category.' : ''
    const levelErr = !editingRole.level ? 'Please select a hierarchy level.' : ''
    const statusErr = !editingRole.status ? 'Please select a status.' : ''

    const newErrors = {
      name: nameErr,
      code: codeErr,
      category: categoryErr,
      level: levelErr,
      status: statusErr,
    }
    setRoleFieldErrors(newErrors)

    if (nameErr || codeErr || categoryErr || levelErr || statusErr) {
      const firstErr = nameErr || codeErr || categoryErr || levelErr || statusErr
      return showError(firstErr)
    }

    const normalizedCode = editingRole.code.trim().toUpperCase()
    const creatingHod = !editingExisting && normalizedCode === 'HOD'
    const rolePermissions = creatingHod ? roleStarterPermissions('new-hod') : editingRole.permissions
    if (creatingHod) {
      const missing = ['dashboard', 'departments', 'faculty_directory', 'subjects', 'student_profiles',
        'examinations', 'marks', 'materials', 'notifications'].filter(key => !rolePermissions[key]?.view)
      if (missing.length) {
        const message = 'Your account cannot delegate HOD View access for ' + missing.join(', ') + '. Contact your administrator.'
        setRoleModalError(message)
        return showError(message)
      }
    }
    const isBoolStatus = editingRole.status === 'Active' || editingRole.status === true || editingRole.status === 1
    const payload = {
      name: editingRole.name.trim(),
      roleName: editingRole.name.trim(),
      code: normalizedCode,
      roleCode: normalizedCode,
      category: editingRole.category,
      level: editingRole.level,
      description: editingRole.description || '',
      status: isBoolStatus,
      isActive: isBoolStatus,
      permissions: typeof rolePermissions === 'object' ? JSON.stringify(rolePermissions) : rolePermissions || '{}',
    }

    const isExistingNumeric = Number.isInteger(Number(editingRole.id)) && Number(editingRole.id) > 0
    let savedId = editingRole.id
    let savedCode = normalizedCode

    governanceLock.current = true
    setIsSavingRole(true)
    try {
      if (isExistingNumeric) {
        await roleApi.update(editingRole.id, payload)
      } else {
        const created = await roleApi.create(payload)
        if (!(created?.roleId || created?.id || created?.data?.roleId || created?.data?.id)) { setRoleModalError('The server did not return a saved role identity. Refresh roles before another creation.'); setIsRoleModalOpen(false); await loadRoles(); return }
        if (created?.roleId || created?.id || created?.data?.roleId || created?.data?.id) {
          savedId = String(created.roleId || created.id || created?.data?.roleId || created?.data?.id)
          savedCode = created.roleCode || created.code || created.data?.roleCode || created.data?.code || normalizedCode
        }
      }

      // API succeeded -> Mutate state, notify, and close modal
      setRoles((current) => {
        const exists = current.some((r) => r.id === editingRole.id)
        const finalRole = { ...editingRole, id: savedId, roleId: savedId, code: savedCode, permissions: rolePermissions }
        if (exists) {
          return current.map((r) => (r.id === editingRole.id ? finalRole : r))
        }
        return [...current, finalRole]
      })

      showSuccess(`Role "${editingRole.name}" saved successfully.`)
      setIsRoleModalOpen(false)
    } catch (err) {
      // API FAILED -> Keep modal open, do not mutate state, show proper error message, allow retry
      const errMsg = err?.message || 'Server failed to save role. Please check connection and retry.'
      setRoleModalError(errMsg)
      showError(errMsg)
    } finally {
      governanceLock.current = false
      setIsSavingRole(false)
    }
  }

  const handleDeleteRole = (role) => {
    if (!canDeleteAccess) return
    setRoleDeleteError('')
    if (role.isSystem) return showError('System default roles cannot be deleted.')
    const assignedUserCount = countUsersWithRole(role)
    if (assignedUserCount > 0) {
      return showError(`Cannot delete role "${role.name}" because it is currently assigned to ${assignedUserCount} ${assignedUserCount === 1 ? 'user' : 'users'}. Reassign them first.`)
    }
    setDeletingRole(role)
  }

  const handleConfirmDeleteRole = async () => {
    if (!canDeleteAccess || isDeletingRole || governanceLock.current) return
    if (!deletingRole) return
    if (deletingRole.isSystem) {
      setDeletingRole(null)
      return showError('System default roles cannot be deleted.')
    }

    const assignedUserCount = countUsersWithRole(deletingRole)
    if (assignedUserCount > 0) {
      setRoleDeleteError(`Cannot delete "${deletingRole.name}" because ${assignedUserCount} ${assignedUserCount === 1 ? 'user is' : 'users are'} actively assigned to it.`)
      return showError(`Cannot delete "${deletingRole.name}" because it is currently assigned to ${assignedUserCount} ${assignedUserCount === 1 ? 'user' : 'users'}.`)
    }

    const isNumeric = Number.isInteger(Number(deletingRole.id)) && Number(deletingRole.id) > 0
    governanceLock.current = true
    setIsDeletingRole(true)
    try {
      if (!isNumeric) throw new Error('Reload roles before deleting a record without a backend identity.')
      await roleApi.delete(deletingRole.id)

      // API Succeeded -> Update state, show success, close modal
      setRoles((current) => current.filter((r) => r.id !== deletingRole.id))
      showSuccess(`Role "${deletingRole.name}" deleted successfully.`)
      setDeletingRole(null)
    } catch (err) {
      // API Failed -> Keep modal open, do not remove from UI, display error
      const errMsg = err?.message || 'Failed to delete role on server.'
      setRoleDeleteError(errMsg)
      showError(errMsg)
    } finally {
      governanceLock.current = false
      setIsDeletingRole(false)
    }
  }

  // Permissions Matrix Handlers
  const handleOpenPermissions = (role) => {
    if (!canViewAccess) return
    if (isSuperAdmin && (!isCollegeAdminRole(role) || !selectedOrganization?.active || organizationLoadError || organizationAdminLoading || !permissionCollegeId || isLoadingFaculty)) {
      setPermsModalError('Choose an active organization and wait for its College Admin assignment to finish loading.')
      return
    }
    setPermsModalError('')
    setEditingPermissionsRole(JSON.parse(JSON.stringify(role)))
    setIsPermModalOpen(true)
  }

  const handleTogglePermission = (moduleId, actionId) => {
    if (!canEditAccess) return
    setEditingPermissionsRole((prev) => {
      const currentMod = prev.permissions?.[moduleId] || { view: false, create: false, edit: false, delete: false, export: false }
      const nextVal = !currentMod[actionId]
      return {
        ...prev,
        includeFutureModules: false,
        permissions: {
          ...prev.permissions,
          [moduleId]: {
            ...currentMod,
            [actionId]: nextVal,
            // If Create, Edit, Delete, or Export is enabled, View must automatically be enabled
            ...(nextVal && actionId !== 'view' ? { view: true } : {}),
            // If View is disabled, all dependent permissions must automatically be disabled
            ...(!nextVal && actionId === 'view' ? { create: false, edit: false, delete: false, export: false } : {}),
          },
        },
      }
    })
  }

  const handleToggleRowAll = (mod) => {
    const moduleId = modulePermissionKey(mod)
    if (mod.viewOnly) return handleTogglePermission(moduleId, 'view')
    if (!canEditAccess) return
    setEditingPermissionsRole((prev) => {
      const currentMod = prev.permissions?.[moduleId] || { view: false, create: false, edit: false, delete: false, export: false }
      const allActive = PERMISSION_ACTIONS.every((act) => currentMod[act.id])
      const nextVal = !allActive
      return {
        ...prev,
        includeFutureModules: false,
        permissions: {
          ...prev.permissions,
          [moduleId]: {
            view: nextVal,
            create: nextVal,
            edit: nextVal,
            delete: nextVal,
            export: nextVal,
          },
        },
      }
    })
  }

  const handleToggleCategoryAll = (category) => {
    if (!canEditAccess) return
    setEditingPermissionsRole((prev) => {
      const categoryModules = visibleMatrixModules.filter((m) => m.category === category)
      const allCategoryActive = categoryModules.every((mod) => {
        const modPerm = prev.permissions?.[modulePermissionKey(mod)] || {}
        return mod.viewOnly ? modPerm.view : PERMISSION_ACTIONS.every((act) => modPerm[act.id])
      })
      const nextVal = !allCategoryActive
      const updated = { ...prev.permissions }
      categoryModules.forEach((mod) => {
        updated[modulePermissionKey(mod)] = {
          view: nextVal,
          create: !mod.viewOnly && nextVal,
          edit: !mod.viewOnly && nextVal,
          delete: !mod.viewOnly && nextVal,
          export: !mod.viewOnly && nextVal,
        }
      })
      return {
        ...prev,
        includeFutureModules: false,
        permissions: updated,
      }
    })
  }

  const handleApplyPreset = (presetName) => {
    if (!canEditAccess || !editingPermissionsRole) return
    const portalPresetPerms = buildPortalPresetPermissions(presetName, visibleMatrixModules, SYSTEM_MODULES)
    let newPerms = portalPresetPerms || {}
    if (!portalPresetPerms) {
      if (presetName === 'full') newPerms = fullAccessPermissions()
      if (presetName === 'read') newPerms = readOnlyPermissions()
      if (presetName === 'hod') newPerms = editingPermissionsRole.code === 'HOD'
        ? { ...editingPermissionsRole.permissions, ...roleStarterPermissions('new-hod') }
        : hodPresetPermissions()
      if (presetName === 'faculty') newPerms = facultyPresetPermissions()
    }

    setEditingPermissionsRole((prev) => ({
      ...prev,
      permissions: newPerms,
      includeFutureModules: isSuperAdmin && isCollegeAdminRole(prev) && presetName === 'full',
    }))
    showSuccess('Permissions preset loaded into the draft. Save to apply it.')
  }

  const handleSavePermissions = async () => {
    if (!canEditAccess || isSavingPerms || governanceLock.current) return
    setPermsModalError('')
    const isBoolStatus = editingPermissionsRole.status === 'Active' || editingPermissionsRole.status === true || editingPermissionsRole.status === 1
    // The API accepts only canonical ERP module keys. Preserve visible portal
    // module keys (e.g. dashboard, my_profile, notifications) alongside system modules.
    const allowedPermissionKeys = new Set([...SYSTEM_MODULES, ...visibleMatrixModules].map(modulePermissionKey))
    const supportedPermissions = Object.fromEntries(Object.entries(editingPermissionsRole.permissions || {})
      .filter(([key]) => allowedPermissionKeys.has(key)))
    for (const mod of visibleMatrixModules) {
      const key = modulePermissionKey(mod)
      if (mod.viewOnly && supportedPermissions[key]) {
        supportedPermissions[key] = { view: grantEnabled(supportedPermissions[key].view), create: false, edit: false, delete: false, export: false }
      }
    }
    const payload = {
      name: editingPermissionsRole.name,
      roleName: editingPermissionsRole.name,
      code: editingPermissionsRole.code,
      roleCode: editingPermissionsRole.code,
      category: editingPermissionsRole.category,
      level: editingPermissionsRole.level,
      description: editingPermissionsRole.description || '',
      status: isBoolStatus,
      isActive: isBoolStatus,
      permissions: JSON.stringify(supportedPermissions),
    }
    const isExistingNumeric = Number.isInteger(Number(editingPermissionsRole.id)) && Number(editingPermissionsRole.id) > 0

    governanceLock.current = true
    setIsSavingPerms(true)
    try {
      if (!isExistingNumeric) throw new Error('Reload roles before assigning permissions to an unsaved role.')
      if (isSuperAdmin || isCollegeAdmin) {
        if ((isSuperAdmin && (!isCollegeAdminRole(editingPermissionsRole) || !selectedOrganization?.active || organizationLoadError)) || !permissionCollegeId) {
          throw new Error('Select an active organization before saving permissions.')
        }
        const matrixKeys = new Set([...SYSTEM_MODULES, ...visibleMatrixModules].map(modulePermissionKey))
        const grants = [...matrixKeys].map(moduleKey => {
          const permission = editingPermissionsRole.permissions?.[moduleKey] || {}
          return {
            moduleKey,
            canView: Boolean(permission.view),
            canCreate: Boolean(permission.create),
            canEdit: Boolean(permission.edit),
            canDelete: Boolean(permission.delete),
            canExport: Boolean(permission.export),
          }
        })
        await roleApi.saveCollegePermissions(editingPermissionsRole.id, permissionCollegeId, grants, Boolean(editingPermissionsRole.includeFutureModules))
      } else {
        await roleApi.update(editingPermissionsRole.id, payload)
      }

      // API Succeeded -> Update state, notify, close modal
      setRoles((current) => current.map((r) => (r.id === editingPermissionsRole.id ? { ...editingPermissionsRole, permissions: supportedPermissions } : r)))
      showSuccess(`Access permissions updated for role "${editingPermissionsRole.name}".`)
      setIsPermModalOpen(false)
    } catch (err) {
      // API Failed -> Keep modal open, show error message, allow retry
      const message = err?.message || 'Failed to save permissions on server. Please retry.'
      const labGrant = message.match(/Delegation exceeds your effective permissions at 'lab_operations\.(view|create|edit|delete|export)'/i)
      const errMsg = labGrant
        ? `Ask Super Admin to enable Laboratory Operations ${labGrant[1]} for your College Admin role in this organization, then save the Lab Assistant permissions again.`
        : message
      setPermsModalError(errMsg)
      showError(errMsg)
    } finally {
      governanceLock.current = false
      setIsSavingPerms(false)
    }
  }

  // ==========================================
  // 2. DESIGNATIONS HANDLERS
  // ==========================================
  const handleOpenCreateDesignation = () => {
    if (!canCreateAccess) return
    setDesFieldErrors({})
    setIsDesCodeCustomized(false)
    setCustomizedDesFields({ category: false, level: false })
    setEditingDesignation({
      id: `DES-${String(Date.now()).slice(-4)}`,
      title: '',
      code: '',
      category: '',
      level: '',
      department: 'General / Shared',
      defaultRole: '',
      status: 'Active',
    })
    setIsDesModalOpen(true)
  }

  const handleOpenEditDesignation = (des) => {
    if (!canEditAccess) return
    setDesFieldErrors({})
    setIsDesCodeCustomized(true)
    setCustomizedDesFields({ category: true, level: true })
    setEditingDesignation({ ...des })
    setIsDesModalOpen(true)
  }

  const handleDesTitleChange = (val) => {
    const nextTitle = val
    const isCreateDraft = !editingDesignation?.id || String(editingDesignation.id).startsWith('DES-')
    const autoCode = !isDesCodeCustomized ? generateCodeFromName(nextTitle) : (editingDesignation?.code || '')
    const suggestion = isCreateDraft ? inferDesignationSuggestionFromTitle(nextTitle) : null
    const nextCategory = isCreateDraft && suggestion && !customizedDesFields.category ? suggestion.category : (editingDesignation?.category || '')
    const nextLevel = isCreateDraft && suggestion && !customizedDesFields.level ? suggestion.level : (editingDesignation?.level || '')

    setEditingDesignation((prev) => ({
      ...prev,
      title: nextTitle,
      code: autoCode,
      category: nextCategory,
      level: nextLevel,
    }))

    const titleErr = validateDesTitle(nextTitle, editingDesignation?.id, designations)
    const codeErr = validateDesCode(autoCode, editingDesignation?.id, designations)
    setDesFieldErrors((prev) => ({
      ...prev,
      title: titleErr,
      code: codeErr,
      ...(nextCategory ? { category: '' } : {}),
      ...(nextLevel ? { level: '' } : {}),
      save: '',
    }))
  }

  const handleDesCodeChange = (val) => {
    const rawVal = val.toUpperCase().replace(/[^A-Z0-9_]/g, '_')
    setIsDesCodeCustomized(true)
    setEditingDesignation((prev) => ({
      ...prev,
      code: rawVal,
    }))
    const codeErr = validateDesCode(rawVal, editingDesignation?.id, designations)
    setDesFieldErrors((prev) => ({ ...prev, code: codeErr }))
  }

  const handleResetDesCodeToAuto = () => {
    const autoCode = generateCodeFromName(editingDesignation?.title || '')
    setIsDesCodeCustomized(false)
    setEditingDesignation((prev) => ({
      ...prev,
      code: autoCode,
    }))
    const codeErr = validateDesCode(autoCode, editingDesignation?.id, designations)
    setDesFieldErrors((prev) => ({ ...prev, code: codeErr }))
  }

  const handleSaveDesignation = async (e) => {
    e.preventDefault()
    if (!(Number(editingDesignation?.id) > 0 ? canEditAccess : canCreateAccess) || governanceLock.current) return

    const titleErr = validateDesTitle(editingDesignation.title, editingDesignation.id, designations)
    const codeErr = validateDesCode(editingDesignation.code, editingDesignation.id, designations)
    const categoryErr = !editingDesignation.category ? 'Please select a staff category.' : ''
    const levelErr = !editingDesignation.level ? 'Please select a hierarchy level band.' : ''
    const statusErr = !editingDesignation.status ? 'Please select a status.' : ''

    const newErrors = {
      title: titleErr,
      code: codeErr,
      category: categoryErr,
      level: levelErr,
      status: statusErr,
    }
    setDesFieldErrors(newErrors)

    if (titleErr || codeErr || categoryErr || levelErr || statusErr) {
      const firstErr = titleErr || codeErr || categoryErr || levelErr || statusErr
      return showError(firstErr)
    }

    const normalizedCode = editingDesignation.code.trim().toUpperCase()

    governanceLock.current = true; setGovernanceBusy(true)
    try {
      const saved = await accessGovernance.saveDesignation({
        ...editingDesignation,
        code: normalizedCode,
        defaultRole: isSuperAdmin ? editingDesignation.defaultRole : '',
      }, selectedCollegeId)
      if (!saved?.id && !saved?.designationId) throw new Error('The server did not return the saved designation identity. Refresh before trying again.')
      setEditingDesignation({...editingDesignation,...saved,id:String(saved.id ?? saved.designationId)})
      await loadRoles(); setIsDesModalOpen(false); showSuccess('Designation saved.')
    } catch(error) {
      setDesFieldErrors(prev => ({ ...prev, save: error.message || 'Designation could not be saved.' }))
    } finally {governanceLock.current = false; setGovernanceBusy(false)}
  }

  const handleDeleteDesignation = (des) => {
    if (!canDeleteAccess) return
    const assignedStaffCount = countStaffWithDesignation(des.id, des.title)
    if (assignedStaffCount > 0) {
      return showError(`Cannot delete designation "${des.title}" because it is currently assigned to ${assignedStaffCount} staff member(s). Reassign them first.`)
    }
    setDesDeleteError('')
    setDeletingDesignation(des)
  }

  const handleConfirmDeleteDesignation = async () => {
    if (!deletingDesignation) return
    const assignedStaffCount = countStaffWithDesignation(deletingDesignation.id, deletingDesignation.title)
    if (assignedStaffCount > 0) {
      const msg = `Cannot delete designation "${deletingDesignation.title}" because it is assigned to ${assignedStaffCount} staff member(s).`
      setDesDeleteError(msg)
      return showError(msg)
    }

    if (!canDeleteAccess || governanceLock.current) return
    setDesDeleteError('')
    governanceLock.current = true; setGovernanceBusy(true)
    try { await accessGovernance.deleteDesignation(deletingDesignation.id,selectedCollegeId); await loadRoles();setDeletingDesignation(null);showSuccess('Designation deleted.') }
    catch(error) {
      const msg = error.message || 'Designation could not be deleted.'
      setDesDeleteError(msg)
      showError(msg)
    } finally {governanceLock.current = false; setGovernanceBusy(false)}
  }

  const handleOpenAssignStaff = (staff) => {
    if (!canEditAccess) return
    setAssignModalError('')
    setAssigningStaff(staff)
    const assigned = assignments[staff.id]

    const staffDesText = String(staff.designation || '').trim().toLowerCase()
    const matchedDes = designations.find((d) =>
      (staffDesText && d.title.toLowerCase() === staffDesText) ||
      (staffDesText && d.code.toLowerCase() === staffDesText)
    )

    const initialDesId = assigned?.designationId || matchedDes?.id || ''
    const selectedDesObj = designations.find((d) => d.id === initialDesId) || matchedDes
    const initialRoleId = assigned?.roleId || selectedDesObj?.defaultRole || ''

    setSelectedStaffDesignation(initialDesId)
    setSelectedStaffRole(initialRoleId)

    // Scope resolution
    if (assigned?.scopeType) {
      setSelectedStaffScopeType(assigned.scopeType)
      setSelectedStaffScopeDept(assigned.scopeDepartmentId || assigned.scopeDepartmentName || staff.department || '')
    } else if (assigned?.scope?.startsWith('Department')) {
      setSelectedStaffScopeType('Department')
      setSelectedStaffScopeDept(assigned.scopeDepartmentId || assigned.scopeDepartmentName || (assigned.scope.includes(':') ? assigned.scope.split(':').slice(1).join(':').trim() : '') || staff.department || '')
    } else if (assigned?.scope === 'Institution-wide' || assigned?.scope === 'College-wide') {
      setSelectedStaffScopeType('Institution-wide')
      setSelectedStaffScopeDept('')
    } else if (assigned?.scope === 'Self / Assigned Classes') {
      setSelectedStaffScopeType('Self / Assigned Classes')
      setSelectedStaffScopeDept('')
    } else {
      setSelectedStaffScopeType('Department')
      setSelectedStaffScopeDept(staff.departmentId || staff.department || (departments[0]?.id || departments[0]?.name || ''))
    }

    setIsAssignModalOpen(true)
  }

  const handleDesignationSelect = (desId) => {
    setAssignModalError('')
    setSelectedStaffDesignation(desId)
    const desObj = designations.find((d) => d.id === desId)
    if (desObj?.defaultRole && roles.some((r) => r.id === desObj.defaultRole)) {
      setSelectedStaffRole(desObj.defaultRole)
    }
  }

  const handleSaveStaffAssignment = async (e) => {
    e.preventDefault()
    if (!assigningStaff) return
    setAssignModalError('')
    if (!selectedStaffDesignation) {
      const msg = 'Please select an official designation.'
      setAssignModalError(msg)
      return showError(msg)
    }
    if (!selectedStaffRole) {
      const msg = 'Please select a system access role.'
      setAssignModalError(msg)
      return showError(msg)
    }
    if (!selectedStaffScopeType) {
      const msg = 'Please select an access scope.'
      setAssignModalError(msg)
      return showError(msg)
    }

    let formattedScope = selectedStaffScopeType
    let selectedDeptObj = null
    if (selectedStaffScopeType === 'Department') {
      selectedDeptObj = departments.find(d => String(d.id) === String(selectedStaffScopeDept) || d.name === selectedStaffScopeDept)
      if (!selectedDeptObj) {
        const msg = 'Select a valid department before assigning department-scoped access.'
        setAssignModalError(msg)
        return showError(msg)
      }
      const deptName = selectedDeptObj.name
      formattedScope = `Department: ${deptName}`
    }

    if (!canEditAccess || governanceLock.current) return
    governanceLock.current = true; setGovernanceBusy(true)
    try {
      await accessGovernance.assignStaff(assigningStaff.id,{roleId:selectedStaffRole,designationId:selectedStaffDesignation,scope:formattedScope},selectedCollegeId)
      await loadRoles();setIsAssignModalOpen(false);showSuccess('Staff access updated by the server.')
    } catch(error) {
      const msg = error.message || 'Staff access could not be updated.'
      setAssignModalError(msg)
      showError(msg)
    } finally {governanceLock.current = false; setGovernanceBusy(false)}
  }

  const handleResendStaffRegistrationEmail = async (staff) => {
    if (!staff?.id || !canEditAccess || resendingStaffId === String(staff.id)) return
    setResendingStaffId(String(staff.id))
    try {
      const response = await accessGovernance.resendStaffRegistrationEmail(staff.id, permissionCollegeId)
      const waitSeconds = Number(response?.retryAfterSeconds ?? response?.data?.retryAfterSeconds) || 60
      setStaffCooldowns(prev => ({ ...prev, [String(staff.id)]: Date.now() + waitSeconds * 1000 }))
      showSuccess(response?.message || `Registration email sent to ${staff.email || staff.fullName}.`)
      await loadRoles()
    } catch (error) {
      if (error?.retryAfterSeconds > 0) {
        setStaffCooldowns(prev => ({ ...prev, [String(staff.id)]: Date.now() + error.retryAfterSeconds * 1000 }))
      }
      showError(error?.message || 'Unable to resend registration email.')
    } finally {
      setResendingStaffId(null)
    }
  }

  const loadStudentDetailData = reactImports_useCallback(async (student) => {
    if (!student?.studentId && !student?.admissionId) return
    const requestId = ++activeStudentDetailRequest.current
    setStudentDetailLoading(true)
    setStudentDetailError('')
    try {
      const profilePromise = student?.studentId && typeof apiEndpointsImports_studentProfilesApi?.preview === 'function'
        ? apiEndpointsImports_studentProfilesApi.preview(student.studentId)
        : Promise.resolve(null)
      const admissionPromise = student?.admissionId && typeof apiEndpointsImports_studentAdmissionApi?.getById === 'function'
        ? apiEndpointsImports_studentAdmissionApi.getById(student.admissionId)
        : Promise.resolve(null)
      const parentPromise = student?.studentId && typeof apiEndpointsImports_studentParentApi?.get === 'function'
        ? apiEndpointsImports_studentParentApi.get(student.studentId)
        : Promise.resolve(null)

      const [profileRes, admissionRes, parentRes] = await Promise.allSettled([
        profilePromise,
        admissionPromise,
        parentPromise,
      ])

      if (requestId !== activeStudentDetailRequest.current) return

      const profile = profileRes.status === 'fulfilled' ? profileRes.value : null
      const admission = admissionRes.status === 'fulfilled' ? admissionRes.value : null
      const parents = parentRes.status === 'fulfilled' ? parentRes.value : null

      setStudentDetailData({ profile, admission, parents })

      const attemptedPrimary = Boolean(student?.studentId || student?.admissionId)
      const primaryFailed =
        attemptedPrimary &&
        (!student?.studentId || profileRes.status === 'rejected') &&
        (!student?.admissionId || admissionRes.status === 'rejected')

      if (primaryFailed) {
        const errMsg =
          profileRes.reason?.message ||
          admissionRes.reason?.message ||
          'Complete student details could not be loaded from Student Profiles or Admissions.'
        setStudentDetailError(errMsg)
      }
    } finally {
      if (requestId === activeStudentDetailRequest.current) setStudentDetailLoading(false)
    }
  }, [])

  const handleOpenStudentDetail = (student) => {
    if (!student?.studentId && !student?.admissionId) return
    setStudentDetailTarget(student)
    setStudentDetailData(null)
    setStudentDetailError('')
    loadStudentDetailData(student)
  }

  const handleCloseStudentDetail = () => {
    if (studentActionBusyId) return
    activeStudentDetailRequest.current += 1
    setStudentDetailTarget(null)
    setStudentDetailData(null)
    setStudentDetailError('')
    setStudentDetailLoading(false)
  }

  const isActiveStudentRoleAssignment = (student) => {
    if (!student || student.roleId == null || String(student.roleId).trim() === '') return false
    const approvalStatus = String(student.accessApprovalStatus || '').trim().toLowerCase()
    if (approvalStatus === 'rejected' || approvalStatus === 'resubmitted') return false
    const accountStatus = String(student.accountStatus || '').trim().toLowerCase()
    if (accountStatus === 'suspended' || accountStatus === 'deactivated' || accountStatus === 'not provisioned') return false
    return true
  }

  const formatAssignedUserCount = (count) => {
    const numericCount = Number(count) || 0
    return numericCount === 1 ? '1 User' : `${numericCount} Users`
  }

  const refreshRoleUserCounts = useCallback(async (previousStudent, updatedStudent) => {
    if (typeof accessGovernance.getRoles === 'function') {
      try {
        const latestRoles = await accessGovernance.getRoles(permissionCollegeId)
        if (Array.isArray(latestRoles)) {
          const countById = new Map()
          latestRoles.forEach((r) => {
            const id = r?.id ?? r?.roleId
            if (id != null && typeof r.userCount === 'number') {
              countById.set(String(id), r.userCount)
            }
          })
          setRoles((current) => current.map((role) => {
            const nextCount = countById.get(String(role.id)) ?? countById.get(String(role.roleId))
            return nextCount == null ? role : { ...role, userCount: nextCount }
          }))
          return
        }
      } catch {
        // Keep existing role state if count refresh fails; student access state is already updated.
      }
    }

    const prevActive = isActiveStudentRoleAssignment(previousStudent)
    const nextActive = isActiveStudentRoleAssignment(updatedStudent)
    const prevRoleId = prevActive ? String(previousStudent.roleId) : null
    const nextRoleId = nextActive ? String(updatedStudent.roleId) : null
    if (prevRoleId === nextRoleId) return
    setRoles((current) => current.map((role) => {
      if (typeof role.userCount !== 'number') return role
      const idMatch = (id) => id != null && (String(role.id) === id || String(role.roleId) === id)
      let delta = 0
      if (prevRoleId && idMatch(prevRoleId)) delta -= 1
      if (nextRoleId && idMatch(nextRoleId)) delta += 1
      return delta === 0 ? role : { ...role, userCount: Math.max(0, role.userCount + delta) }
    }))
  }, [permissionCollegeId])

  const applyUpdatedStudentAccess = (updatedRow, fallbackStudent) => {
    if (updatedRow && updatedRow.studentId) {
      setStudentAccessList((prev) => prev.map((row) => (
        String(row.studentId) === String(updatedRow.studentId) ? { ...row, ...updatedRow } : row
      )))
      setStudentDetailTarget((current) => (
        current && String(current.studentId) === String(updatedRow.studentId)
          ? { ...current, ...updatedRow }
          : current
      ))
      eventBusImports_default.emit(eventBusImports_ERP_EVENTS.STUDENT_UPDATED, {
        source: 'student-access',
        studentId: updatedRow.studentId,
        admissionId: updatedRow.admissionId ?? fallbackStudent?.admissionId,
        rollNumber: updatedRow.rollNumber ?? fallbackStudent?.rollNumber,
      })
    }
  }

  const handleApproveStudentAccess = async (student) => {
    if (!canEditAccess || !student?.studentId || !permissionCollegeId || studentActionBusyId) return
    setStudentActionBusyId(String(student.studentId))
    try {
      const updated = await accessGovernance.approveStudentAccess(student.studentId, permissionCollegeId)
      applyUpdatedStudentAccess(updated, student)
      await loadStudentAccess()
      await refreshRoleUserCounts(student, updated)
      showSuccess(`Student access approved for ${student.studentName || 'student'}.`)
    } catch (error) {
      showError(error?.message || 'Unable to approve student access.')
    } finally {
      setStudentActionBusyId(null)
    }
  }

  const handleOpenRejectStudentAccess = (student) => {
    if (!canEditAccess || !student?.studentId) return
    setStudentRejectTarget(student)
    setStudentRejectReason(student.accessRejectionReason || '')
    setStudentRejectError('')
  }

  const handleConfirmRejectStudentAccess = async (e) => {
    e.preventDefault()
    if (!canEditAccess || !studentRejectTarget?.studentId || !permissionCollegeId || studentActionBusyId) return
    const reason = String(studentRejectReason || '').trim()
    if (!reason) {
      setStudentRejectError('Rejection reason is required.')
      return
    }
    if (reason.length > 500) {
      setStudentRejectError('Rejection reason must be 500 characters or fewer.')
      return
    }
    setStudentActionBusyId(String(studentRejectTarget.studentId))
    setStudentRejectError('')
    try {
      const target = studentRejectTarget
      const updated = await accessGovernance.rejectStudentAccess(target.studentId, permissionCollegeId, reason)
      applyUpdatedStudentAccess(updated, target)
      await loadStudentAccess()
      await refreshRoleUserCounts(target, updated)
      showSuccess(`Student access rejected for ${target.studentName || 'student'}.`)
      setStudentRejectTarget(null)
      setStudentRejectReason('')
    } catch (error) {
      setStudentRejectError(error?.message || 'Unable to reject student access.')
    } finally {
      setStudentActionBusyId(null)
    }
  }

  const handleOpenReconsiderStudentAccess = (student) => {
    if (!canEditAccess || !student?.studentId) return
    setStudentReconsiderTarget(student)
    setStudentReconsiderNotes('')
    setStudentReconsiderError('')
  }

  const handleConfirmReconsiderStudentAccess = async (e) => {
    e.preventDefault()
    if (!canEditAccess || !studentReconsiderTarget?.studentId || !permissionCollegeId || studentActionBusyId) return
    const notes = String(studentReconsiderNotes || '').trim()
    if (notes.length > 500) {
      setStudentReconsiderError('Reconsideration notes must be 500 characters or fewer.')
      return
    }
    setStudentActionBusyId(String(studentReconsiderTarget.studentId))
    setStudentReconsiderError('')
    try {
      const target = studentReconsiderTarget
      const updated = await accessGovernance.reconsiderStudentAccess(target.studentId, permissionCollegeId, notes)
      applyUpdatedStudentAccess(updated, target)
      await loadStudentAccess()
      await refreshRoleUserCounts(target, updated)
      showSuccess(`Student access reopened for reconsideration (${target.studentName || 'student'}).`)
      setStudentReconsiderTarget(null)
      setStudentReconsiderNotes('')
    } catch (error) {
      setStudentReconsiderError(error?.message || 'Unable to reconsider student access.')
    } finally {
      setStudentActionBusyId(null)
    }
  }

  // ==========================================
  // FILTERED DATA & PAGINATION
  // ==========================================
  const formatStaffEmployeeId = useCallback((staff, designation, role, index = 0) => {
    const rawId = String(staff?.employeeId || staff?.employeeCode || staff?.facultyCode || '').trim()
    const isHashOrGuid = !rawId || /^[0-9a-fA-F]{16,}$/i.test(rawId) || /^(USR|SYS_)[0-9a-fA-F]{10,}/i.test(rawId) || /^[0-9a-f]{8}-[0-9a-f]{4}/i.test(rawId)
    if (!isHashOrGuid) return rawId

    // Real-world institution ID format:
    // e.g., LIB001 (Librarian), FAC001 (Faculty), LAB001 (Lab Assistant / Tech), ADM001 (Admin), STU001 (Student)
    const numId = staff?.employeeProfileId ?? staff?.id ?? staff?.userId ?? (index + 1)
    const paddedId = /^\d+$/.test(String(numId)) ? String(numId).padStart(3, '0') : String(index + 1).padStart(3, '0')
    const desText = String(designation?.title || staff?.designation || '').toLowerCase()
    const roleText = String(role?.code || role?.name || '').toLowerCase()

    if (desText.includes('librar') || roleText.includes('librar')) return `LIB${paddedId}`
    if (desText.includes('admin') || roleText.includes('admin') || roleText.includes('principal')) return `ADM${paddedId}`
    if (desText.includes('assistant') || desText.includes('lab') || desText.includes('clerk') || desText.includes('technician') || roleText.includes('non_teaching')) return `LAB${paddedId}`
    if (desText.includes('student') || roleText.includes('student')) return `STU${paddedId}`
    if (desText.includes('prof') || desText.includes('facult') || desText.includes('lectur') || desText.includes('hod') || roleText.includes('facult')) return `FAC${paddedId}`
    return `EMP${paddedId}`
  }, [])

  const roleDirectory = useMemo(() => {
    if (isSuperAdmin) {
      return roles.filter(isCollegeAdminRole)
    }
    return roles.filter((role) => {
      const code = String(role.code || '').toUpperCase().trim()
      const name = String(role.name || '').toLowerCase().trim()
      return code !== 'SUPER_ADMIN' && code !== 'SUPERADMIN' && name !== 'super admin'
    })
  }, [roles, isSuperAdmin])
  const selectedOrganization = organizations.find(row => row.id === String(selectedOrganizationId || ''))
  const canConfigureAdminPermissions = !isSuperAdmin || Boolean(selectedOrganization?.active && !organizationLoadError && permissionCollegeId && !isLoadingFaculty)
  const filteredRoles = useMemo(() => {
    return roleDirectory
      .filter((role) => {
        const matchesQuery = `${role.name} ${role.code} ${role.description || ''} ${role.category}`.toLowerCase().includes(query.toLowerCase())
        const matchesCategory = !categoryFilter || role.category === categoryFilter
        return matchesQuery && matchesCategory
      })
      .slice()
      .sort((a, b) => {
        const rankA = getRoleHierarchyRank(a)
        const rankB = getRoleHierarchyRank(b)
        if (rankA !== rankB) return rankA - rankB
        return (a.name || '').localeCompare(b.name || '')
      })
  }, [roleDirectory, query, categoryFilter])

  const filteredDesignations = useMemo(() => {
    return designations.filter((des) => {
      const matchesQuery = `${des.title} ${des.code} ${des.department} ${des.category}`.toLowerCase().includes(query.toLowerCase())
      const matchesCategory = !categoryFilter || des.category === categoryFilter
      return matchesQuery && matchesCategory
    }).sort((a, b) => (
      getDesignationBandRank(a) - getDesignationBandRank(b)
      || (a.title || '').localeCompare(b.title || '')
    ))
  }, [designations, query, categoryFilter])

  const staffAssignmentRows = useMemo(() => {
    return facultyList.map((staff, idx) => {
      const assigned = assignments[staff.id]
      const currentRole = roles.find((r) => r.id === assigned?.roleId) || null
      const currentDesignation = designations.find((d) => d.id === assigned?.designationId) || (staff.designation ? { title: staff.designation } : null)
      const cleanEmployeeId = formatStaffEmployeeId(staff, currentDesignation, currentRole, idx)
      const hasExplicitAssignment = Boolean(
        assigned && (
          typeof assigned.isExplicitlyAssigned === 'boolean'
            ? (assigned.isExplicitlyAssigned || Boolean(assigned.roleId || assigned.designationId))
            : Boolean(assigned.roleId || assigned.designationId)
        )
      )

      return {
        ...staff,
        employeeId: cleanEmployeeId,
        currentRole,
        currentDesignation,
        scope: assigned?.scope || 'Department-scoped',
        isExplicitlyAssigned: hasExplicitAssignment,
      }
    }).filter((s) => {
      if (!isSuperAdmin) {
        const isSuperAdminUser = /super_?admin/i.test(s.currentRole?.code || '') || /super\s*admin/i.test(s.currentRole?.name || '') || /superadmin/i.test(s.email || '')
        if (isSuperAdminUser) return false
      }
      const matchesQuery = `${s.fullName} ${s.employeeId} ${s.department} ${s.currentRole?.name || ''} ${s.currentDesignation?.title || ''}`.toLowerCase().includes(query.toLowerCase())
      return matchesQuery
    })
  }, [facultyList, assignments, roles, designations, query, formatStaffEmployeeId])

  const eligibleStudentAccessList = useMemo(() => {
    const seenStudentIds = new Set()
    const seenAdmissionIds = new Set()
    return (studentAccessList || []).filter((student) => {
      if (!student) return false
      const enrollment = String(student.enrollmentStatus || '').trim().toLowerCase()
      const approval = String(student.approvalStatus || '').trim().toLowerCase()
      if (enrollment !== 'enrolled' || approval !== 'approved') return false
      const sId = student.studentId != null ? String(student.studentId).trim() : ''
      const admId = student.admissionId != null ? String(student.admissionId).trim() : ''
      if (sId && seenStudentIds.has(sId)) return false
      if (admId && seenAdmissionIds.has(admId)) return false
      if (sId) seenStudentIds.add(sId)
      if (admId) seenAdmissionIds.add(admId)
      return true
    })
  }, [studentAccessList])

  const clientRoleUserCountMap = useMemo(() => {
    const userSets = {}
    const addMember = (roleId, memberKey) => {
      if (!roleId) return
      const key = String(roleId)
      if (!userSets[key]) userSets[key] = new Set()
      userSets[key].add(memberKey)
    }
    facultyList.forEach((staff) => {
      const assigned = assignments[staff.id]
      if (assigned?.roleId) {
        const memberKey = staff.userId != null ? `user:${staff.userId}` : `staff:${staff.id}`
        addMember(assigned.roleId, memberKey)
      }
    })
    eligibleStudentAccessList.forEach((student) => {
      if (isActiveStudentRoleAssignment(student)) {
        const memberKey = student.userId != null ? `user:${student.userId}` : `student:${student.studentId}`
        addMember(student.roleId, memberKey)
      }
    })
    const counts = {}
    Object.entries(userSets).forEach(([roleId, members]) => {
      counts[roleId] = members.size
    })
    return counts
  }, [facultyList, assignments, eligibleStudentAccessList])

  const roleUserCountMap = useMemo(() => {
    const counts = { ...clientRoleUserCountMap }
    roles.forEach((role) => {
      if (typeof role?.userCount === 'number' && Number.isFinite(role.userCount)) {
        const normalizedCount = Math.max(0, role.userCount)
        if (role.id != null) counts[String(role.id)] = normalizedCount
        if (role.roleId != null) counts[String(role.roleId)] = normalizedCount
      }
    })
    return counts
  }, [roles, clientRoleUserCountMap])

  const studentBranchOptions = useMemo(() => (
    [...new Set(eligibleStudentAccessList.map((s) => String(s.branch || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b))
  ), [eligibleStudentAccessList])

  const studentSectionOptions = useMemo(() => (
    [...new Set(eligibleStudentAccessList.map((s) => String(s.section || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
  ), [eligibleStudentAccessList])

  const studentYearOptions = useMemo(() => (
    [...new Set(eligibleStudentAccessList.map((s) => String(s.academicYear || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
  ), [eligibleStudentAccessList])

  const studentAccessRows = useMemo(() => {
    const term = query.trim().toLowerCase()
    return eligibleStudentAccessList.filter((student) => {
      if (studentBranchFilter && String(student.branch || '').trim() !== studentBranchFilter) return false
      if (studentSectionFilter && String(student.section || '').trim() !== studentSectionFilter) return false
      if (studentYearFilter && String(student.academicYear || '').trim() !== studentYearFilter) return false
      if (studentAccessStatusFilter && String(student.accessApprovalStatus || 'Pending').trim().toLowerCase() !== studentAccessStatusFilter.toLowerCase()) return false
      if (!term) return true
      const haystack = [
        student.studentName,
        student.rollNumber,
        student.studentCode,
        student.admissionNumber,
        student.registrationNumber,
        student.branch,
        student.department,
        student.section,
        student.academicYear,
        student.mobile,
        student.email,
        student.approvalStatus,
        student.enrollmentStatus,
        student.accessApprovalStatus,
        student.accessRejectionReason,
      ].filter(Boolean).join(' ').toLowerCase()
      return haystack.includes(term)
    })
  }, [eligibleStudentAccessList, query, studentBranchFilter, studentSectionFilter, studentYearFilter, studentAccessStatusFilter])

  // Paginated Slices
  const activeDataset = activeTab === 'roles'
    ? filteredRoles
    : activeTab === 'designations'
      ? filteredDesignations
      : activeTab === 'students'
        ? studentAccessRows
        : staffAssignmentRows
  const exportColumns = activeTab === 'roles' ? [
    { label: 'System Access Role', value: 'name' },
    { label: 'Role Code', value: 'code' },
    { label: 'Category', value: 'category' },
    { label: 'Hierarchy Level', value: 'level' },
    { label: 'Assigned Users', value: (row) => roleUserCountMap[String(row.id)] ?? roleUserCountMap[String(row.roleId)] ?? 0 },
    { label: 'Status', value: 'status' },
  ] : activeTab === 'designations' ? [
    { label: 'Designation', value: 'title' },
    { label: 'Code', value: 'code' },
    { label: 'Category', value: 'category' },
    { label: 'Level', value: 'level' },
    { label: 'Department', value: row => row.department || 'All Departments' },
    { label: 'Status', value: 'status' },
  ] : activeTab === 'students' ? [
    { label: 'Student Name', value: 'studentName' },
    { label: 'Roll Number', value: row => row.rollNumber || 'Not Allotted' },
    { label: 'Admission Number', value: row => row.admissionNumber || '—' },
    { label: 'Branch', value: row => row.branch || '—' },
    { label: 'Section', value: row => row.section || 'Not Assigned' },
    { label: 'Academic Year', value: row => row.academicYear || '—' },
    { label: 'Mobile', value: row => row.mobile || '—' },
    { label: 'Email', value: row => row.email || '—' },
    { label: 'Approval Status', value: 'approvalStatus' },
    { label: 'Enrollment Status', value: 'enrollmentStatus' },
    { label: 'Access Status', value: row => row.accessApprovalStatus || 'Pending' },
    { label: 'Roll Allocation Status', value: row => row.rollNumber ? 'Allotted' : 'Not Allotted' },
    { label: 'Rejection Reason', value: row => row.accessRejectionReason || '—' },
  ] : [
    { label: 'Staff Name', value: 'fullName' },
    { label: 'Email', value: 'email' },
    { label: 'Employee ID', value: 'employeeId' },
    { label: 'Department', value: 'department' },
    { label: 'Designation', value: row => row.currentDesignation?.title || 'Not Assigned' },
    { label: 'Role', value: row => row.currentRole?.name || 'Not Assigned' },
    { label: 'Scope', value: row => row.isExplicitlyAssigned ? row.scope : 'Default Scope' },
  ]
  const totalItems = activeDataset.length
  const totalPages = Math.ceil(totalItems / pageSize) || 1
  const paginatedData = useMemo(() => {
    const start = (currentPage - 1) * pageSize
    return activeDataset.slice(start, start + pageSize)
  }, [activeDataset, currentPage, pageSize])

  const visibleMatrixModules = useMemo(
    () => getRoleEligibleModules(editingPermissionsRole, SYSTEM_MODULES),
    [editingPermissionsRole],
  )

  const roleScopeNotice = useMemo(
    () => getRoleScopeNotice(editingPermissionsRole),
    [editingPermissionsRole],
  )

  const rolePresets = useMemo(
    () => getRolePermissionPresets(editingPermissionsRole),
    [editingPermissionsRole],
  )

  // Group modules for permission modal
  const moduleCategories = useMemo(() => {
    const groups = {}
    visibleMatrixModules.forEach((mod) => {
      if (!groups[mod.category]) groups[mod.category] = []
      groups[mod.category].push(mod)
    })
    return Object.entries(groups)
  }, [visibleMatrixModules])

  // Active permissions count in modal
  const totalPossiblePerms = useMemo(() => {
    return [...new Map(visibleMatrixModules.map(mod => [modulePermissionKey(mod), mod])).values()]
      .reduce((sum, mod) => sum + (mod.viewOnly ? 1 : PERMISSION_ACTIONS.length), 0)
  }, [visibleMatrixModules])

  const grantedPermsCount = useMemo(() => {
    if (!editingPermissionsRole?.permissions) return 0
    return countVisiblePermissions(editingPermissionsRole.permissions, visibleMatrixModules)
  }, [editingPermissionsRole, visibleMatrixModules])

  // Correct ASSIGNED count: represents actual explicitly assigned staff records
  const assignedCount = useMemo(() => {
    return staffAssignmentRows.filter((s) => s.isExplicitlyAssigned || Boolean(s.currentRole)).length
  }, [staffAssignmentRows])

  const compactSummaryItems = useMemo(() => {
    const openAccessList = (tab) => { setActiveTab(tab); setQuery(''); setCategoryFilter('') }
    const rolesSummary = { label: 'ROLES', value: roleDirectory.length, tone: 'default', active: activeTab === 'roles', onClick: () => openAccessList('roles') }
    return isSuperAdmin ? [] : [
      rolesSummary,
      { label: 'DESIGNATIONS', value: designations.length, tone: 'default', active: activeTab === 'designations', onClick: () => openAccessList('designations') },
      { label: 'ASSIGNED', value: assignedCount, tone: 'active', active: false, onClick: () => openAccessList('assignments') },
      { label: 'STAFF', value: facultyList.length, tone: 'default', active: activeTab === 'assignments', onClick: () => openAccessList('assignments') },
      { label: 'STUDENTS', value: eligibleStudentAccessList.length, tone: 'default', active: activeTab === 'students', onClick: () => openAccessList('students') },
    ]
  }, [roleDirectory.length, isSuperAdmin, designations.length, assignedCount, facultyList.length, eligibleStudentAccessList.length, activeTab])

  // Recommended role for currently selected designation in assignment modal
  const recommendedRoleForSelectedDes = useMemo(() => {
    const desObj = designations.find((d) => d.id === selectedStaffDesignation)
    if (!desObj?.defaultRole) return null
    return roles.find((r) => r.id === desObj.defaultRole) || null
  }, [designations, selectedStaffDesignation, roles])

  return (
    <DashboardLayout>
      <div className="rbac-page">
        {/* Page Header with Top-Right Compact Summary */}
        <PageHeader
          title="Permissions"
          subtitle={isSuperAdmin ? 'Configure screen permissions for each organization’s College Admin.' : 'Manage roles, designations, staff access, and eligible student access across modules.'}
          compactSummary={compactSummaryItems}
        />

        {isSuperAdmin && (
          <section className="rbac-org-admin-context" aria-label="Organization admin permissions">
            <label>
              <span>Organization</span>
              <ProjectSelect
                className="rbac-org-select"
                aria-label="Select organization"
                value={selectedOrganizationId}
                disabled={!organizations.length || Boolean(organizationLoadError)}
                onChange={event => {
                  const nextOrganizationId = event.target.value
                  setSelectedOrganizationId(nextOrganizationId)
                  setQuery('')
                  setCurrentPage(1)
                  setIsPermModalOpen(false)
                  setEditingPermissionsRole(null)
                  // The permissions API is college-scoped and relies on the
                  // active academic context as well as the query parameter.
                  // Keep both scopes synchronized when Super Admin changes
                  // the organization selector.
                  if (nextOrganizationId) {
                    applyAcademicContext(nextOrganizationId, '').catch(error => {
                      setOrganizationLoadError(error?.message || 'The selected organization could not be activated.')
                    })
                  }
                }}
              >
                <option value="">{organizations.length ? 'Select an organization' : 'No organizations available'}</option>
                {organizations.map(organization => <option key={organization.id} value={organization.id}>{organization.name}{organization.active ? '' : ' (Inactive)'}</option>)}
              </ProjectSelect>
              {organizationLoadError && <small className="rbac-org-admin-error" role="alert">{organizationLoadError}</small>}
            </label>
            <label>
              <span>Admin</span>
              <input
                aria-label="Organization admin"
                type="text"
                readOnly
                value={organizationAdminLoading ? 'Loading admin…' : organizationAdminError ? 'Admin unavailable' : organizationAdmin || (selectedOrganization ? 'No College Admin assigned' : '')}
                title={organizationAdmin}
                placeholder="Select an organization"
              />
              {organizationAdminError && <small className="rbac-org-admin-error" role="alert">{organizationAdminError}</small>}
            </label>
            <p>{selectedOrganization && !selectedOrganization.active ? 'Activate this organization before changing its College Admin permissions.' : 'Screen permissions here apply only to this organization’s College Admin.'}</p>
          </section>
        )}

        {rolesLoadError && (
          <div className="rbac-load-error-strip" role="alert">
            <span>
              <FiAlertCircle /> Server Notice: {rolesLoadError}
            </span>
            <button type="button" onClick={loadRoles}>
              <FiRotateCcw /> Retry Server Sync
            </button>
          </div>
        )}

        {isLoadingFaculty && <p role="status">Loading access governance…</p>}
        {/* Main Card Container */}
        <div className="sa-directory rbac-main-card">
          {/* Tabs Navigation Header */}
          {!isSuperAdmin && <div className="rbac-tabs-bar">
            <div className="rbac-tabs-list">
              <button
                type="button"
                className={`rbac-tab-btn ${activeTab === 'roles' ? 'is-active' : ''}`}
                onClick={() => { setActiveTab('roles'); setQuery(''); setCategoryFilter('') }}
              >
                <FiShield /> Roles & Permissions <span className="rbac-tab-count">{roleDirectory.length}</span>
              </button>
              {!isSuperAdmin && <button
                type="button"
                className={`rbac-tab-btn ${activeTab === 'designations' ? 'is-active' : ''}`}
                onClick={() => { setActiveTab('designations'); setQuery(''); setCategoryFilter('') }}
              >
                <FiAward /> Designations <span className="rbac-tab-count">{designations.length}</span>
              </button>}
              {!isSuperAdmin && <button
                type="button"
                className={`rbac-tab-btn ${activeTab === 'assignments' ? 'is-active' : ''}`}
                onClick={() => { setActiveTab('assignments'); setQuery(''); setCategoryFilter('') }}
              >
                <FiUserCheck /> Staff Access <span className="rbac-tab-count">{staffAssignmentRows.length}</span>
              </button>}
              {!isSuperAdmin && <button
                type="button"
                className={`rbac-tab-btn ${activeTab === 'students' ? 'is-active' : ''}`}
                onClick={() => {
                  setActiveTab('students')
                  setQuery('')
                  setCategoryFilter('')
                  setStudentBranchFilter('')
                  setStudentSectionFilter('')
                  setStudentYearFilter('')
                  setStudentAccessStatusFilter('')
                }}
              >
                <FiBookOpen /> Student Access <span className="rbac-tab-count">{eligibleStudentAccessList.length}</span>
              </button>}
            </div>

            <div className="rbac-header-actions">
              {activeTab === 'roles' && !isSuperAdmin && (
                <button type="button" className="sa-primary rbac-action-btn" disabled={!canCreateAccess} onClick={handleOpenCreateRole}>
                  <FiPlus /> Create New Role
                </button>
              )}
              {activeTab === 'designations' && !isSuperAdmin && (
                <button type="button" className="sa-primary rbac-action-btn" disabled={!canCreateAccess} onClick={handleOpenCreateDesignation}>
                  <FiPlus /> Add Designation
                </button>
              )}
              {activeTab === 'students' && !isSuperAdmin && (
                <button
                  type="button"
                  className="sa-primary rbac-action-btn"
                  disabled={isLoadingStudents}
                  onClick={loadStudentAccess}
                >
                  <FiRotateCcw /> {isLoadingStudents ? 'Refreshing…' : 'Refresh Students'}
                </button>
              )}
            </div>
          </div>}

          {/* Controls Toolbar */}
          <div className="sa-toolbar rbac-toolbar">
            <div className="rbac-toolbar-left">
              <div className="sa-search rbac-search">
                <FiSearch aria-hidden="true" />
                <input
                  type="search"
                  aria-label={
                    activeTab === 'roles'
                      ? 'Search system roles'
                      : activeTab === 'designations'
                        ? 'Search designations'
                        : activeTab === 'students'
                          ? 'Search students'
                          : 'Search staff'
                  }
                  placeholder={
                    activeTab === 'roles'
                      ? 'Search system roles by name, code, description...'
                      : activeTab === 'designations'
                        ? 'Search designations by title, code...'
                        : activeTab === 'students'
                          ? 'Search students by name, roll no, admission no, branch, contact...'
                          : 'Search staff by name, employee ID, department...'
                  }
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                {query && (
                  <button type="button" className="rbac-clear-search" aria-label="Clear search" onClick={() => setQuery('')}>
                    <FiX />
                  </button>
                )}
              </div>

              {!isSuperAdmin && (activeTab === 'roles' || activeTab === 'designations') && (
                <ProjectSelect
                  className="rbac-filter-select"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  aria-label="Filter by category"
                >
                  <option value="">Select Category / All</option>
                  {activeTab === 'roles' ? (
                    <>
                      <option value="Academic">Academic</option>
                      <option value="Administrative">Administrative</option>
                      <option value="System">System</option>
                      <option value="Student">Student</option>
                    </>
                  ) : (
                    <>
                      <option value="Teaching">Teaching</option>
                      <option value="Non-Teaching">Non-Teaching</option>
                    </>
                  )}
                </ProjectSelect>
              )}

              {!isSuperAdmin && activeTab === 'students' && (
                <>
                  <ProjectSelect
                    className="rbac-filter-select"
                    value={studentBranchFilter}
                    onChange={(e) => setStudentBranchFilter(e.target.value)}
                    aria-label="Filter students by branch"
                  >
                    <option value="">All Branches</option>
                    {studentBranchOptions.map((branch) => (
                      <option key={branch} value={branch}>{branch}</option>
                    ))}
                  </ProjectSelect>
                  <ProjectSelect
                    className="rbac-filter-select"
                    value={studentSectionFilter}
                    onChange={(e) => setStudentSectionFilter(e.target.value)}
                    aria-label="Filter students by section"
                  >
                    <option value="">All Sections</option>
                    {studentSectionOptions.map((section) => (
                      <option key={section} value={section}>{section}</option>
                    ))}
                  </ProjectSelect>
                  <ProjectSelect
                    className="rbac-filter-select"
                    value={studentYearFilter}
                    onChange={(e) => setStudentYearFilter(e.target.value)}
                    aria-label="Filter students by academic year"
                  >
                    <option value="">All Academic Years</option>
                    {studentYearOptions.map((year) => (
                      <option key={year} value={year}>{year}</option>
                    ))}
                  </ProjectSelect>
                  <ProjectSelect
                    className="rbac-filter-select"
                    value={studentAccessStatusFilter}
                    onChange={(e) => setStudentAccessStatusFilter(e.target.value)}
                    aria-label="Filter students by access status"
                  >
                    <option value="">All Access Statuses</option>
                    <option value="Pending">Pending</option>
                    <option value="Approved">Approved</option>
                    <option value="Rejected">Rejected</option>
                    <option value="Resubmitted">Resubmitted</option>
                  </ProjectSelect>
                </>
              )}
            </div>

            <div className="rbac-toolbar-right">
              <ExportMenu
                rows={activeDataset}
                columns={exportColumns}
                filename={`export_${activeTab}_${new Date().toISOString().slice(0, 10)}`}
                title={`${activeTab.toUpperCase()} Directory`}
                reportType="excel"
                includeCsv
                onDownload={activeDataset.length ? exportToXlsx : undefined}
              />
            </div>
          </div>

          {/* ============================================================== */}
          {/* TAB 1: ROLES & PERMISSIONS TABLE */}
          {/* ============================================================== */}
          {activeTab === 'roles' && (
            <div className="sa-table-wrap rbac-table-wrap" role="region" aria-label="Roles and permissions table" tabIndex={0}>
              <table className="rbac-data-table">
                <thead>
                  <tr>
                    <th className="rbac-col-left">System Access Role</th>
                    <th className="rbac-col-center">Role Code</th>
                    <th className="rbac-col-center">Category</th>
                    <th className="rbac-col-left">Hierarchy Level</th>
                    <th className="rbac-col-center">Assigned Users</th>
                    <th className="rbac-col-center">Permission Matrix</th>
                    <th className="rbac-col-center">Status</th>
                    <th className="rbac-col-center">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedData.map((role) => {
                    const roleEligibleMods = getRoleEligibleModules(role, SYSTEM_MODULES)
                    const activePermCount = countVisiblePermissions(role.permissions, roleEligibleMods)
                    const visual = getRoleVisualConfig(role)
                    const RoleIcon = visual.icon
                    const assignedUserCount = roleUserCountMap[String(role.id)] ?? roleUserCountMap[String(role.roleId)] ?? 0
                    return (
                      <tr key={role.id}>
                        <td className="rbac-col-left">
                          <div className="rbac-profile-cell">
                            <div className={`rbac-avatar-box ${visual.className}`} title={visual.label}>
                              <RoleIcon />
                            </div>
                            <div className="rbac-profile-info">
                              <strong className="rbac-profile-title">{role.name}</strong>
                            </div>
                          </div>
                        </td>
                        <td className="rbac-col-center">
                          <span className="rbac-code-badge" title={role.code}>{role.code}</span>
                        </td>
                        <td className="rbac-col-center">
                          <span className={`rbac-tag rbac-tag--${role.category ? role.category.toLowerCase() : 'academic'}`}>
                            {role.category || 'N/A'}
                          </span>
                        </td>
                        <td className="rbac-col-left">
                          <span className="rbac-level-text">{role.level}</span>
                        </td>
                        <td className="rbac-col-center">
                          <span className={`rbac-assigned-pill ${assignedUserCount > 0 ? 'is-assigned' : 'is-unassigned'}`}>
                            {formatAssignedUserCount(assignedUserCount)}
                          </span>
                        </td>
                        <td className="rbac-col-center">
                          <button
                            type="button"
                            className={`rbac-perm-pill-btn ${activePermCount > 0 ? 'has-perms' : 'is-zero'}`}
                            disabled={!canViewAccess || !canConfigureAdminPermissions || (!isSuperAdmin && isCollegeAdminRole(role))}
                            onClick={() => handleOpenPermissions(role)}
                            title={
                              isSuperAdmin
                                ? 'Configure this organization’s College Admin permissions'
                                : isCollegeAdminRole(role)
                                  ? 'College Admin permissions are configured by Super Admin only'
                                  : 'Configure granular permissions matrix'
                            }
                          >
                            <FiSliders /> {activePermCount > 0 ? `${activePermCount} Active Permissions` : 'Default (0 Custom)'}
                          </button>
                        </td>
                        <td className="rbac-col-center">
                          <StatusBadge status={role.status} />
                        </td>
                        <td className="rbac-col-center">
                          <div className="rbac-table-row-actions">
                            <button
                              type="button"
                              aria-label="Configure Permissions"
                              disabled={!canViewAccess || !canConfigureAdminPermissions || (!isSuperAdmin && isCollegeAdminRole(role))}
                              onClick={() => handleOpenPermissions(role)}
                              title={(!isSuperAdmin && isCollegeAdminRole(role)) ? 'College Admin permissions are configured by Super Admin only' : 'Configure Permissions Matrix'}
                              className="rbac-icon-btn is-matrix"
                            >
                              <FiKey />
                            </button>
                            {!isSuperAdmin && (
                              <button
                                type="button"
                                disabled={!canEditAccess || isCollegeAdminRole(role) || role.isSystem}
                                onClick={() => handleOpenEditRole(role)}
                                title={isCollegeAdminRole(role) || role.isSystem ? 'System role details are managed by Super Admin only (use Key icon for Permissions Matrix)' : 'Edit Role Details'}
                                className="rbac-icon-btn is-edit"
                              >
                                <FiEdit2 />
                              </button>
                            )}
                            {!isSuperAdmin && !role.isSystem && (
                              <button
                                type="button"
                                disabled={!canDeleteAccess}
                                onClick={() => handleDeleteRole(role)}
                                title="Delete Custom Role"
                                className="rbac-icon-btn is-delete"
                              >
                                <FiTrash2 />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                  {!paginatedData.length && (
                    <tr>
                      <td colSpan={8} className="rbac-empty-td">
                        <div className="sa-empty rbac-clean-empty">
                          <FiShield />
                          <h3>No Roles Created Yet</h3>
                          <p>Click "Create New Role" above to define system access profiles.</p>
                          
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 2: DESIGNATIONS TABLE */}
          {/* ============================================================== */}
          {activeTab === 'designations' && (
            <div className="sa-table-wrap rbac-table-wrap" role="region" aria-label="Designations table" tabIndex={0}>
              <table className="rbac-data-table">
                <thead>
                  <tr>
                    <th className="rbac-col-left">Official Designation</th>
                    <th className="rbac-col-center">Code</th>
                    <th className="rbac-col-center">Category</th>
                    <th className="rbac-col-left">Hierarchy Band</th>
                    <th className="rbac-col-left">Applicable Department</th>
                    <th className="rbac-col-center">Default / Recommended Role</th>
                    <th className="rbac-col-center">Status</th>
                    <th className="rbac-col-center">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedData.map((des) => {
                    const mappedRole = roles.find((r) => r.id === des.defaultRole)
                    return (
                      <tr key={des.id}>
                        <td className="rbac-col-left">
                          <div className="rbac-profile-cell">
                            <div className={`rbac-avatar-box ${des.category === 'Teaching' ? 'is-teaching' : 'is-nonteaching'}`}>
                              <FiAward />
                            </div>
                            <div className="rbac-profile-info">
                              <strong className="rbac-profile-title">{des.title}</strong>
                            </div>
                          </div>
                        </td>
                        <td className="rbac-col-center">
                          <span className="rbac-code-badge">{des.code}</span>
                        </td>
                        <td className="rbac-col-center">
                          <span className={`rbac-tag ${des.category === 'Teaching' ? 'rbac-tag--teaching' : 'rbac-tag--nonteaching'}`}>
                            {des.category || 'N/A'}
                          </span>
                        </td>
                        <td className="rbac-col-left">
                          <span className="rbac-level-text">{des.level}</span>
                        </td>
                        <td className="rbac-col-left">
                          <span className="rbac-dept-pill">{des.department || 'All Departments'}</span>
                        </td>
                        <td className="rbac-col-center">
                          {mappedRole ? (
                            <div className="rbac-role-preview-pill" title="Recommended system access role">
                              <FiShield /> {mappedRole.name}
                            </div>
                          ) : (
                            <span className="rbac-unassigned-tag">None</span>
                          )}
                        </td>
                        <td className="rbac-col-center">
                          <StatusBadge status={des.status} />
                        </td>
                        <td className="rbac-col-center">
                          <div className="rbac-table-row-actions">
                            <button
                              type="button"
                              disabled={!canEditAccess} onClick={() => handleOpenEditDesignation(des)}
                              title="Edit Designation"
                              className="rbac-icon-btn is-edit"
                            >
                              <FiEdit2 />
                            </button>
                            <button
                              type="button"
                              disabled={!canDeleteAccess} onClick={() => handleDeleteDesignation(des)}
                              title="Delete Designation"
                              className="rbac-icon-btn is-delete"
                            >
                              <FiTrash2 />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                  {!paginatedData.length && (
                    <tr>
                      <td colSpan={8} className="rbac-empty-td">
                        <div className="sa-empty rbac-clean-empty">
                          <FiAward />
                          <h3>No Designations Created Yet</h3>
                          <p>Click "Add Designation" above to define official job titles and hierarchy levels.</p>
                          
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 3: STAFF ACCESS ASSIGNMENTS TABLE */}
          {/* ============================================================== */}
          {activeTab === 'assignments' && (
            <div className="sa-table-wrap rbac-table-wrap" role="region" aria-label="Staff access table" tabIndex={0}>
              <table className="rbac-data-table">
                <thead>
                  <tr>
                    <th className="rbac-col-left">Academic Staff Member</th>
                    <th className="rbac-col-center">Employee ID</th>
                    <th className="rbac-col-left">Department</th>
                    <th className="rbac-col-left">Official Designation</th>
                    <th className="rbac-col-left">System Access Role</th>
                    <th className="rbac-col-center">Access Scope</th>
                    <th className="rbac-col-center">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedData.map((staff) => (
                    <tr key={staff.id}>
                      <td className="rbac-col-left">
                        <div className="sa-student rbac-staff-profile-cell">
                          <div className="sa-profile-avatar rbac-staff-avatar">
                            {(staff.fullName || 'ST').slice(0, 2).toUpperCase()}
                          </div>
                          <div className="rbac-profile-info">
                            <strong className="rbac-profile-title">{staff.fullName}</strong>
                            <small className="rbac-profile-subtitle">{staff.email || 'No email registered'}</small>
                          </div>
                        </div>
                      </td>
                      <td className="rbac-col-center">
                        <span className="rbac-code-badge">{staff.employeeId || 'N/A'}</span>
                      </td>
                      <td className="rbac-col-left">
                        <span className="rbac-dept-name">{staff.department || '—'}</span>
                      </td>
                      <td className="rbac-col-left">
                        {staff.currentDesignation?.title ? (
                          <span className={`rbac-tag ${staff.currentDesignation.category && staff.currentDesignation.category !== 'Teaching' ? 'rbac-tag--nonteaching' : 'rbac-tag--teaching'}`}>
                            {staff.currentDesignation.title}
                          </span>
                        ) : (
                          <span className="rbac-unassigned-tag">Not Assigned</span>
                        )}
                      </td>
                      <td className="rbac-col-left">
                        {staff.currentRole ? (
                          <div className="rbac-role-pill-assigned">
                            <FiShield />
                            <strong>{staff.currentRole.name}</strong>
                          </div>
                        ) : (
                          <span className="rbac-unassigned-tag">Not Assigned</span>
                        )}
                      </td>
                      <td className="rbac-col-center">
                        {staff.isExplicitlyAssigned ? (
                          <span className="rbac-scope-pill is-scoped">
                            {staff.scope}
                          </span>
                        ) : (
                          <span className="rbac-unassigned-tag">Default Scope</span>
                        )}
                      </td>
                      <td className="rbac-col-center">
                        <div className="rbac-table-row-actions" style={{ display: 'flex', gap: '8px', justifyContent: 'center', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="rbac-action-assign-btn"
                            disabled={!canEditAccess} onClick={() => handleOpenAssignStaff(staff)}
                          >
                            <FiUserCheck /> Assign Access
                          </button>
                          <button
                            type="button"
                            className="rbac-action-assign-btn"
                            disabled={!canEditAccess || !staff.userId}
                            title={staff.userId ? 'Grant or override module permissions for this individual user' : 'User account not linked'}
                            onClick={() => setAccessStaffUser({
                              userId: staff.userId,
                              fullName: staff.fullName,
                              collegeId: Number(permissionCollegeId || staff.collegeId),
                              collegeName: selectedCollege?.collegeName || String(permissionCollegeId || staff.collegeId || ''),
                            })}
                          >
                            <FiKey /> User Permissions
                          </button>
                          {canEditAccess && (staff.canResendRegistrationEmail || staff.mustChangePassword) && (() => {
                            const cooldown = staffCooldownFor(staff)
                            const sending = resendingStaffId === String(staff.id)
                            const normalizedRole = String(staff.roleCode || staff.currentRole?.code || '').toUpperCase().replace(/[^A-Z]/g, '')
                            const targetForbidden = !isSuperAdmin && !isCollegeAdmin && normalizedRole === 'COLLEGEADMIN'
                            return (
                              <button
                                type="button"
                                className="rbac-icon-btn is-matrix is-resend"
                                disabled={sending || cooldown > 0 || targetForbidden}
                                onClick={() => handleResendStaffRegistrationEmail(staff)}
                                aria-label={'Resend Registration Email: ' + staff.fullName}
                                title={targetForbidden ? 'Only Super Admin or College Admin can resend for Admin accounts' : sending ? 'Sending registration email...' : cooldown > 0 ? `Resend available in ${cooldown}s` : 'Resend Registration Email'}
                              >
                                <FiMail aria-hidden="true" />
                              </button>
                            )
                          })()}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {!paginatedData.length && (
                    <tr>
                      <td colSpan={7} className="rbac-empty-td">
                        <div className="sa-empty rbac-clean-empty">
                          <FiUsers />
                          <h3>{isLoadingFaculty ? 'Loading Faculty Directory...' : 'No Staff Members Found'}</h3>
                          <p>{isLoadingFaculty ? 'Fetching active faculty records from backend...' : 'No faculty records matching filter criteria in directory.'}</p>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 4: STUDENT ACCESS DIRECTORY TABLE */}
          {/* ============================================================== */}
          {activeTab === 'students' && (
            <>
              {studentAccessError && (
                <div className="rbac-load-error-strip" role="alert">
                  <span>
                    <FiAlertCircle /> Server Notice: {studentAccessError}
                  </span>
                  <button type="button" onClick={loadStudentAccess}>
                    <FiRotateCcw /> Retry Student Sync
                  </button>
                </div>
              )}
              <div className="sa-table-wrap rbac-table-wrap rbac-table-wrap--students" role="region" aria-label="Student access table" tabIndex={0}>
                <table className="rbac-data-table rbac-student-access-table">
                  <thead>
                    <tr>
                      <th className="rbac-col-left">Student Name</th>
                      <th className="rbac-col-center">Roll Number</th>
                      <th className="rbac-col-center">Admission Number</th>
                      <th className="rbac-col-left">Branch</th>
                      <th className="rbac-col-center">Section</th>
                      <th className="rbac-col-center">Academic Year</th>
                      <th className="rbac-col-left">Student Contact Details</th>
                      <th className="rbac-col-center">Approval / Enrollment Status</th>
                      <th className="rbac-col-center">Access Status</th>
                      <th className="rbac-col-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedData.map((student) => {
                      const initials = String(student.studentName || 'ST')
                        .split(/\s+/)
                        .filter(Boolean)
                        .slice(0, 2)
                        .map((part) => part[0])
                        .join('')
                        .toUpperCase() || 'ST'
                      const accessStatus = String(student.accessApprovalStatus || 'Pending').trim() || 'Pending'
                      const isRejected = accessStatus.toLowerCase() === 'rejected'
                      const isAccessApproved = accessStatus.toLowerCase() === 'approved'
                      const isBusy = studentActionBusyId === String(student.studentId)
                      return (
                        <tr key={student.studentId || student.admissionId}>
                          <td className="rbac-col-left">
                            <div className="sa-student rbac-staff-profile-cell">
                              <div className="sa-profile-avatar rbac-staff-avatar">
                                {initials}
                              </div>
                              <div className="rbac-profile-info">
                                <button
                                  type="button"
                                  className="rbac-student-name-btn rbac-profile-title"
                                  onClick={() => handleOpenStudentDetail(student)}
                                  aria-label={`View student details for ${student.studentName || 'student'}`}
                                  title="Click to inspect complete student profile & access details"
                                >
                                  {student.studentName || 'Unnamed Student'}
                                </button>
                                {student.registrationNumber ? (
                                  <small className="rbac-profile-subtitle">Reg: {student.registrationNumber}</small>
                                ) : null}
                              </div>
                            </div>
                          </td>
                          <td className="rbac-col-center">
                            {String(student.rollNumber || '').trim() ? (
                              <span className="rbac-code-badge">{String(student.rollNumber).trim()}</span>
                            ) : (
                              <span className="rbac-unassigned-tag">Not Allotted</span>
                            )}
                          </td>
                          <td className="rbac-col-center">
                            <span className="rbac-code-badge">{student.admissionNumber || '—'}</span>
                          </td>
                          <td className="rbac-col-left">
                            <div className="rbac-profile-info">
                              <span className="rbac-dept-name">{student.branch || '—'}</span>
                              {student.department ? (
                                <small className="rbac-profile-subtitle">{student.department}</small>
                              ) : null}
                            </div>
                          </td>
                          <td className="rbac-col-center">
                            {student.section ? (
                              <span className="rbac-tag rbac-tag--academic">{student.section}</span>
                            ) : (
                              <span className="rbac-unassigned-tag">Not Assigned</span>
                            )}
                          </td>
                          <td className="rbac-col-center">
                            <div className="rbac-student-year-cell">
                              <span className="rbac-dept-name">{student.academicYear || '—'}</span>
                              {student.semester ? (
                                <small className="rbac-profile-subtitle">Semester {student.semester}</small>
                              ) : null}
                            </div>
                          </td>
                          <td className="rbac-col-left">
                            <div className="rbac-profile-info">
                              <strong className="rbac-dept-name">{student.mobile || 'No mobile'}</strong>
                              <small className="rbac-profile-subtitle">{student.email || 'No email registered'}</small>
                            </div>
                          </td>
                          <td className="rbac-col-center">
                            <div className="rbac-student-status-stack">
                              <span className="rbac-tag rbac-tag--student">{student.approvalStatus || 'Approved'}</span>
                              <span className="rbac-tag rbac-tag--nonteaching">{student.enrollmentStatus || 'Enrolled'}</span>
                            </div>
                          </td>
                          <td className="rbac-col-center">
                            <div className="rbac-student-access-status-cell">
                              <span className={`rbac-tag ${isAccessApproved ? 'rbac-tag--student' : isRejected ? 'rbac-tag--admin' : 'rbac-tag--academic'}`}>
                                Access: {accessStatus}
                              </span>
                              {isRejected && student.accessRejectionReason ? (
                                <small className="rbac-profile-subtitle" title={student.accessRejectionReason}>
                                  {student.accessRejectionReason}
                                </small>
                              ) : null}
                              {!isRejected && student.accessResubmissionNotes ? (
                                <small className="rbac-profile-subtitle" title={student.accessResubmissionNotes}>
                                  {student.accessResubmissionNotes}
                                </small>
                              ) : null}
                            </div>
                          </td>
                          <td className="rbac-col-center rbac-action-cell">
                            <div className="rbac-actions-cell">
                              {!isAccessApproved && (
                                <button
                                  type="button"
                                  className="rbac-icon-btn is-matrix"
                                  disabled={!canEditAccess || isBusy}
                                  onClick={() => handleApproveStudentAccess(student)}
                                  aria-label={`Approve access for ${student.studentName}`}
                                  title="Approve Student Access"
                                >
                                  <FiCheck aria-hidden="true" />
                                </button>
                              )}
                              {!isRejected ? (
                                <button
                                  type="button"
                                  className="rbac-icon-btn is-delete"
                                  disabled={!canEditAccess || isBusy}
                                  onClick={() => handleOpenRejectStudentAccess(student)}
                                  aria-label={`Reject access for ${student.studentName}`}
                                  title="Reject Student Access"
                                >
                                  <FiX aria-hidden="true" />
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  className="rbac-action-assign-btn"
                                  disabled={!canEditAccess || isBusy}
                                  onClick={() => handleOpenReconsiderStudentAccess(student)}
                                  aria-label={`Reconsider access for ${student.studentName}`}
                                  title="Resubmit / Reconsider Student Access"
                                >
                                  <FiRotateCcw aria-hidden="true" /> Reconsider
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                    {!paginatedData.length && (
                      <tr>
                        <td colSpan={10} className="rbac-empty-td">
                          <div className="sa-empty rbac-clean-empty">
                            <FiBookOpen />
                            <h3>{isLoadingStudents ? 'Loading Eligible Students...' : 'No Eligible Students Found'}</h3>
                            <p>
                              {isLoadingStudents
                                ? 'Fetching enrolled and approved students from Student Profiles Directory...'
                                : 'Only students with Enrollment Status = Enrolled and Admission Status = Approved appear under Student Access.'}
                            </p>
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* ============================================================== */}
          {/* PAGINATION BAR */}
          {/* ============================================================== */}
          <div className="sa-pagination rbac-pagination">
            <div className="rbac-pagination-left">
              <span className="rbac-pagination-info">
                Showing <strong>{totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1}</strong> to <strong>{Math.min(currentPage * pageSize, totalItems)}</strong> of <strong>{totalItems}</strong> entries
              </span>
              <div className="rbac-pagination-size">
                <span>Show</span>
                <ProjectSelect
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value))
                    setCurrentPage(1)
                  }}
                  aria-label="Select entries per page"
                >
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                </ProjectSelect>
                <span>per page</span>
              </div>
            </div>

            <div className="rbac-pagination-controls">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
                aria-label="Previous Page"
              >
                <FiChevronLeft />
              </button>

              {Array.from({ length: totalPages }, (_, i) => i + 1).map((pg) => {
                if (pg === 1 || pg === totalPages || (pg >= currentPage - 1 && pg <= currentPage + 1)) {
                  return (
                    <button
                      key={pg}
                      type="button"
                      className={currentPage === pg ? 'active' : ''}
                      onClick={() => setCurrentPage(pg)}
                    >
                      {pg}
                    </button>
                  )
                }
                if (pg === currentPage - 2 || pg === currentPage + 2) {
                  return <span key={pg} className="rbac-page-dots">...</span>
                }
                return null
              })}

              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
                aria-label="Next Page"
              >
                <FiChevronRight />
              </button>
            </div>
          </div>
        </div>

        {/* ============================================================== */}
        {/* ============================================================== */}
        {/* MODAL 1: CREATE / EDIT ROLE */}
        {/* ============================================================== */}
        {isRoleModalOpen && editingRole && (() => {
          const isEditingExistingRole = Boolean(editingRole.id && !String(editingRole.id).startsWith('ROLE-'))
          const starterPermCount = countVisiblePermissions(editingRole.permissions, getRoleEligibleModules(editingRole, SYSTEM_MODULES))
          const showLevel1Option = isSuperAdmin || editingRole.level === 'Level 1 (Highest Privileges)'
          return (
          <ViewDialog
            title="Access Role"
            subtitle={editingRole.isSystem
              ? 'View or refine permissions for a built-in system access role.'
              : isEditingExistingRole
                ? 'Update access profile metadata and hierarchy placement.'
                : 'Define a college access role — code, level, and permissions auto-fill from recognized titles.'}
            icon={FiShield}
            onClose={() => { if (!isSavingRole) setIsRoleModalOpen(false) }}
            busy={isSavingRole}
            showExport={false}
            hideFooter
            maxWidth="760px"
          >
            <div className="rbac-modal-window">
              <button type="button" className="rbac-modal-close" disabled={isSavingRole} onClick={() => setIsRoleModalOpen(false)}>
                <FiX />
              </button>

              <div className="rbac-modal-header">
                <span className="cm-eyebrow">SYSTEM ACCESS CONTROL</span>
                <h2>{editingRole.isSystem ? 'Edit System Role' : isEditingExistingRole ? 'Edit Access Role' : 'Create Access Role'}</h2>
                <p>A Role represents system application access and permissions, distinct from employee job titles.</p>
              </div>

              {roleModalError && (
                <div className="rbac-modal-error-banner" role="alert">
                  <FiAlertCircle />
                  <span>{roleModalError}</span>
                </div>
              )}

              {!editingRole.isSystem && !isEditingExistingRole && (
                <div className="rbac-template-banner">
                  <div className="rbac-template-header">
                    <FiShield />
                    <div>
                      <strong>Quick Select Standard Role Template</strong>
                      <p>Pick a predefined college access role to auto-populate settings, or type any Role Name below for smart auto-fill.</p>
                    </div>
                  </div>
                  <ProjectSelect
                    className="rbac-template-select"
                    aria-label="Quick Select Standard Role Template"
                    onChange={(e) => handleSelectRoleTemplate(e.target.value)}
                    value={selectedRoleTemplate}
                  >
                    <option value="">-- Choose Standard Role Preset (e.g. HOD, Faculty, Exam Controller) --</option>
                    {availableRoleTemplates.map((tmpl) => {
                      const alreadyInDirectory = roles.some((r) => (
                        String(r.code || '').trim().toUpperCase() === tmpl.code ||
                        String(r.name || '').trim().toLowerCase() === tmpl.name.toLowerCase()
                      ))
                      return (
                        <option key={tmpl.code} value={tmpl.name}>
                          {tmpl.name} ({tmpl.code}) | {tmpl.category} | {tmpl.level}{alreadyInDirectory ? ' — Already Added' : ''}
                        </option>
                      )
                    })}
                  </ProjectSelect>
                </div>
              )}

              <form onSubmit={handleSaveRole} noValidate>
                <div className="rbac-modal-grid">
                  <div className={`sa-field ${roleFieldErrors.name ? 'has-error' : ''}`}>
                    <label htmlFor="access-role-name">Role Name <b>*</b></label>
                    <input
                      type="text"
                      aria-required="true"
                      maxLength={100}
                      autoComplete="off"
                      id="access-role-name" aria-label="Role Name" value={editingRole.name}
                      onChange={(e) => handleRoleNameChange(e.target.value)}
                      placeholder="e.g. Examination Controller, Librarian, HOD"
                    />
                    {roleFieldErrors.name && (
                      <span className="rbac-field-error">
                        <FiAlertCircle /> {roleFieldErrors.name}
                      </span>
                    )}
                    {!roleFieldErrors.name && autoFilledRoleFields.matchedLabel && !isEditingExistingRole && (
                      <span className="rbac-auto-detect-hint">
                        <FiZap /> Smart match: {autoFilledRoleFields.matchedLabel}
                      </span>
                    )}
                  </div>

                  <div className={`sa-field ${roleFieldErrors.code ? 'has-error' : ''}`}>
                    <div className="rbac-field-label-row">
                      <label htmlFor="access-role-code">Role Code <b>*</b></label>
                      {!editingRole.isSystem && (
                        <span className={`rbac-code-badge-hint ${isRoleCodeCustomized ? 'is-custom' : 'is-auto'}`}>
                          {isRoleCodeCustomized ? (
                            <>
                              Manual Edit Active |{' '}
                              <button type="button" onClick={handleResetRoleCodeToAuto}>
                                Reset to Auto
                              </button>
                            </>
                          ) : (
                            'Auto-generating'
                          )}
                        </span>
                      )}
                    </div>
                    <input
                      type="text"
                      aria-required="true"
                      maxLength={50}
                      autoComplete="off"
                      id="access-role-code" aria-label="Role Code" value={editingRole.code}
                      onChange={(e) => handleRoleCodeChange(e.target.value)}
                      placeholder="e.g. EXAM_CONTROLLER"
                      disabled={editingRole.isSystem}
                    />
                    {roleFieldErrors.code && (
                      <span className="rbac-field-error">
                        <FiAlertCircle /> {roleFieldErrors.code}
                      </span>
                    )}
                    {!roleFieldErrors.code && (
                      <span className="rbac-field-tip">
                        Backend key (max 50 chars). Auto-generated from Role Name—edit freely to shorten (e.g. ROOM_MGMT_COORD).
                      </span>
                    )}
                  </div>

                  <div className={`sa-field ${roleFieldErrors.category ? 'has-error' : ''}`}>
                    <div className="rbac-field-label-row">
                      <label htmlFor="access-role-category">Category <b>*</b></label>
                      {autoFilledRoleFields.category && !isEditingExistingRole && (
                        <span className="rbac-code-badge-hint is-auto">Auto-filled</span>
                      )}
                    </div>
                    <ProjectSelect
                      required
                      id="access-role-category" aria-label="Role Category" value={editingRole.category}
                      onChange={(e) => {
                        setCustomizedRoleFields((prev) => ({ ...prev, category: true }))
                        setAutoFilledRoleFields((prev) => ({ ...prev, category: false }))
                        setEditingRole({ ...editingRole, category: e.target.value })
                        setRoleFieldErrors((prev) => ({ ...prev, category: '' }))
                      }}
                    >
                      <option value="">Select Category</option>
                      <option value="Academic">Academic</option>
                      <option value="Administrative">Administrative</option>
                      <option value="System">System</option>
                      <option value="Student">Student</option>
                    </ProjectSelect>
                    {roleFieldErrors.category && (
                      <span className="rbac-field-error">
                        <FiAlertCircle /> {roleFieldErrors.category}
                      </span>
                    )}
                  </div>

                  <div className={`sa-field ${roleFieldErrors.status ? 'has-error' : ''}`}>
                    <label htmlFor="access-role-status">Status <b>*</b></label>
                    <ProjectSelect
                      aria-required="true"
                      id="access-role-status" aria-label="Role Status" value={editingRole.status}
                      onChange={(e) => {
                        setEditingRole({ ...editingRole, status: e.target.value })
                        setRoleFieldErrors((prev) => ({ ...prev, status: '' }))
                      }}
                    >
                      <option value="">Select Status</option>
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive</option>
                    </ProjectSelect>
                    {roleFieldErrors.status && (
                      <span className="rbac-field-error">
                        <FiAlertCircle /> {roleFieldErrors.status}
                      </span>
                    )}
                  </div>

                  <div className={`sa-field wide ${roleFieldErrors.level ? 'has-error' : ''}`}>
                    <div className="rbac-field-label-row">
                      <label htmlFor="access-role-level">Hierarchy Level <b>*</b></label>
                      {autoFilledRoleFields.level && !isEditingExistingRole && (
                        <span className="rbac-code-badge-hint is-auto">Auto-filled</span>
                      )}
                    </div>
                    <ProjectSelect
                      aria-required="true"
                      id="access-role-level" aria-label="Role Hierarchy Level" value={editingRole.level}
                      onChange={(e) => {
                        setCustomizedRoleFields((prev) => ({ ...prev, level: true }))
                        setAutoFilledRoleFields((prev) => ({ ...prev, level: false }))
                        setEditingRole({ ...editingRole, level: e.target.value })
                        setRoleFieldErrors((prev) => ({ ...prev, level: '' }))
                      }}
                    >
                      <option value="">Select Hierarchy Level</option>
                      {showLevel1Option && (
                        <option value="Level 1 (Highest Privileges)">Level 1 (Highest Privileges)</option>
                      )}
                      <option value="Level 2 (Executive Leadership)">Level 2 (Executive Leadership)</option>
                      <option value="Level 3 (Department Leadership)">Level 3 (Department Leadership)</option>
                      <option value="Level 4 (Academic Staff)">Level 4 (Academic Staff)</option>
                      <option value="Level 4 (Administrative Staff)">Level 4 (Administrative Staff)</option>
                      <option value="Level 5 (End User)">Level 5 (End User)</option>
                    </ProjectSelect>
                    {roleFieldErrors.level && (
                      <span className="rbac-field-error">
                        <FiAlertCircle /> {roleFieldErrors.level}
                      </span>
                    )}
                  </div>

                  <div className="sa-field wide">
                    <div className="rbac-field-label-row">
                      <label htmlFor="access-role-description">Role Description</label>
                      {autoFilledRoleFields.description && !isEditingExistingRole && (
                        <span className="rbac-code-badge-hint is-auto">Auto-filled</span>
                      )}
                    </div>
                    <textarea
                      id="access-role-description"
                      rows={2}
                      maxLength={255}
                      value={editingRole.description}
                      onChange={(e) => {
                        setCustomizedRoleFields((prev) => ({ ...prev, description: true }))
                        setAutoFilledRoleFields((prev) => ({ ...prev, description: false }))
                        setEditingRole({ ...editingRole, description: e.target.value })
                      }}
                      placeholder="Brief summary of duties and permissions for this access role..."
                    />
                  </div>
                </div>

                {!editingRole.isSystem && !isEditingExistingRole && (
                  <div className="rbac-starter-perms-strip">
                    <FiKey />
                    <span>
                      <strong>Starter Permission Scope:</strong>{' '}
                      {starterPermCount > 0
                        ? `${starterPermCount} role-appropriate module permissions will be initialized (editable anytime from the Permission Matrix).`
                        : 'Default (0 Custom — Least Privilege). Grant exact screen permissions via the Permission Matrix after saving.'}
                    </span>
                  </div>
                )}

                <footer className="rbac-modal-footer">
                  <button type="button" className="sa-secondary" disabled={isSavingRole} onClick={() => setIsRoleModalOpen(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="sa-primary" disabled={isSavingRole}>
                    <FiCheck /> {isSavingRole ? 'Saving Role...' : 'Save Role Profile'}
                  </button>
                </footer>
              </form>
            </div>
          </ViewDialog>
          )
        })()}

        {/* ============================================================== */}
        {/* MODAL 2: CREATE / EDIT DESIGNATION */}
        {/* ============================================================== */}
        {isDesModalOpen && editingDesignation && (
          <ViewDialog title="Designation" onClose={() => { if (!governanceBusy) setIsDesModalOpen(false) }} busy={governanceBusy} showExport={false} hideFooter maxWidth="760px">
            <div className="rbac-modal-window">
              <button type="button" className="rbac-modal-close" disabled={governanceBusy} onClick={() => setIsDesModalOpen(false)}>
                <FiX />
              </button>

              <div className="rbac-modal-header">
                <span className="cm-eyebrow">ORGANIZATIONAL JOB TITLE</span>
                <h2>{editingDesignation.id && !editingDesignation.id.startsWith('DES-') ? 'Edit Designation' : 'Add Designation'}</h2>
                <p>A Designation is an employment job title. Category and hierarchy band auto-suggest from recognized titles.</p>
              </div>

              {desFieldErrors.save && (
                <div className="rbac-modal-error-banner" role="alert">
                  <FiAlertCircle />
                  <span>{desFieldErrors.save}</span>
                </div>
              )}

              <form onSubmit={handleSaveDesignation}>
                <div className="rbac-modal-grid">
                  <div className={`sa-field ${desFieldErrors.title ? 'has-error' : ''}`}>
                    <label>Designation Title <b>*</b></label>
                    <input
                      type="text"
                      required
                      maxLength={150}
                      id="access-designation-title" aria-label="Designation Title" value={editingDesignation.title}
                      onChange={(e) => handleDesTitleChange(e.target.value)}
                      placeholder="e.g. Associate Professor"
                    />
                    {desFieldErrors.title && (
                      <span className="rbac-field-error">
                        <FiAlertCircle /> {desFieldErrors.title}
                      </span>
                    )}
                  </div>

                  <div className={`sa-field ${desFieldErrors.code ? 'has-error' : ''}`}>
                    <div className="rbac-field-label-row">
                      <label>Designation Code <b>*</b></label>
                      <span className={`rbac-code-badge-hint ${isDesCodeCustomized ? 'is-custom' : 'is-auto'}`}>
                        {isDesCodeCustomized ? (
                          <>
                            Manual Edit Active |{' '}
                            <button type="button" onClick={handleResetDesCodeToAuto}>
                              Reset to Auto
                            </button>
                          </>
                        ) : (
                          'Auto-generating'
                        )}
                      </span>
                    </div>
                    <input
                      type="text"
                      required
                      maxLength={60}
                      id="access-designation-code" aria-label="Designation Code" value={editingDesignation.code}
                      onChange={(e) => handleDesCodeChange(e.target.value)}
                      placeholder="e.g. ASSOC_PROF"
                    />
                    {desFieldErrors.code && (
                      <span className="rbac-field-error">
                        <FiAlertCircle /> {desFieldErrors.code}
                      </span>
                    )}
                    {!desFieldErrors.code && (
                      <span className="rbac-field-tip">
                        Designation identifier code (max 60 chars, e.g. ASSOC_PROF).
                      </span>
                    )}
                  </div>

                  <div className={`sa-field ${desFieldErrors.category ? 'has-error' : ''}`}>
                    <label>Staff Category <b>*</b></label>
                    <ProjectSelect
                      required
                      id="access-designation-category" aria-label="Designation Category" value={editingDesignation.category}
                      onChange={(e) => {
                        setCustomizedDesFields((prev) => ({ ...prev, category: true }))
                        setEditingDesignation({ ...editingDesignation, category: e.target.value })
                        setDesFieldErrors((prev) => ({ ...prev, category: '', save: '' }))
                      }}
                    >
                      <option value="">Select Staff Category</option>
                      <option value="Teaching">Teaching Faculty</option>
                      <option value="Non-Teaching">Non-Teaching / Administrative Staff</option>
                    </ProjectSelect>
                    {desFieldErrors.category && (
                      <span className="rbac-field-error">
                        <FiAlertCircle /> {desFieldErrors.category}
                      </span>
                    )}
                  </div>

                  <div className={`sa-field ${desFieldErrors.level ? 'has-error' : ''}`}>
                    <label>Hierarchy Level Band <b>*</b></label>
                    <ProjectSelect
                      required
                      id="access-designation-level" aria-label="Designation Hierarchy Level" value={editingDesignation.level}
                      onChange={(e) => {
                        setCustomizedDesFields((prev) => ({ ...prev, level: true }))
                        setEditingDesignation({ ...editingDesignation, level: e.target.value })
                        setDesFieldErrors((prev) => ({ ...prev, level: '', save: '' }))
                      }}
                    >
                      <option value="">Select Hierarchy Level Band</option>
                      {editingDesignation.level && !DESIGNATION_LEVEL_OPTIONS.some((opt) => opt.value === editingDesignation.level) && (
                        <option value={editingDesignation.level}>{editingDesignation.level}</option>
                      )}
                      {DESIGNATION_LEVEL_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </ProjectSelect>
                    {desFieldErrors.level && (
                      <span className="rbac-field-error">
                        <FiAlertCircle /> {desFieldErrors.level}
                      </span>
                    )}
                  </div>

                  <div className="sa-field">
                    <label>Applicable Department</label>
                    <ProjectSelect
                      value={editingDesignation.department}
                      onChange={(e) => setEditingDesignation({ ...editingDesignation, department: e.target.value })}
                    >
                      <option value="General / Shared">General / All Departments</option>
                      {departments.map((dept) => (
                        <option key={dept.id || dept.name} value={dept.name}>
                          {dept.name} {dept.code ? `(${dept.code})` : ''}
                        </option>
                      ))}
                    </ProjectSelect>
                  </div>

                  {isSuperAdmin && <div className="sa-field">
                    <label>Default / Recommended Role</label>
                    <ProjectSelect
                      aria-label="Default / Recommended Role"
                      value={editingDesignation.defaultRole}
                      onChange={(e) => setEditingDesignation({ ...editingDesignation, defaultRole: e.target.value })}
                    >
                      <option value="">Select Default Role (Optional)</option>
                      {roles.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name} ({r.code})
                        </option>
                      ))}
                    </ProjectSelect>
                    <small style={{ color: '#64748B', fontSize: '11px', marginTop: '4px', display: 'block' }}>
                      Recommended access profile. Can be overridden during staff access assignment.
                    </small>
                  </div>}

                  <div className={`sa-field ${desFieldErrors.status ? 'has-error' : ''}`}>
                    <label>Status <b>*</b></label>
                    <ProjectSelect
                      required
                      id="access-designation-status" aria-label="Designation Status" value={editingDesignation.status}
                      onChange={(e) => {
                        setEditingDesignation({ ...editingDesignation, status: e.target.value })
                        setDesFieldErrors((prev) => ({ ...prev, status: '', save: '' }))
                      }}
                    >
                      <option value="">Select Status</option>
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive</option>
                    </ProjectSelect>
                    {desFieldErrors.status && (
                      <span className="rbac-field-error">
                        <FiAlertCircle /> {desFieldErrors.status}
                      </span>
                    )}
                  </div>
                </div>

                <footer className="rbac-modal-footer">
                  <button type="button" className="sa-secondary" disabled={governanceBusy} onClick={() => setIsDesModalOpen(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="sa-primary" disabled={governanceBusy}>
                    <FiCheck /> {governanceBusy ? 'Saving...' : 'Save Designation'}
                  </button>
                </footer>
              </form>
            </div>
          </ViewDialog>
        )}

        {/* ============================================================== */}
        {/* MODAL 3: GRANULAR PERMISSIONS MATRIX */}
        {/* ============================================================== */}
        {isPermModalOpen && editingPermissionsRole && (
          <ViewDialog title="Module Permissions" onClose={() => { if (!isSavingPerms) setIsPermModalOpen(false) }} busy={isSavingPerms} showExport={false} hideFooter maxWidth="1200px" className="rbac-permissions-dialog">
            <div className="rbac-matrix-dialog">
              {/* Header Bar */}
              <div className="rbac-matrix-top-bar">
                <div className="rbac-matrix-title-group">
                  <span className="rbac-matrix-eyebrow">GRANULAR RBAC PERMISSIONS</span>
                  <div className="rbac-matrix-title-row">
                    <h2>Role: {editingPermissionsRole.name}</h2>
                    <span className="rbac-matrix-stats-badge">
                      <FiKey /> {grantedPermsCount} of {totalPossiblePerms} Actions Granted
                    </span>
                  </div>
                </div>

                <button type="button" className="rbac-modal-close" disabled={isSavingPerms} onClick={() => setIsPermModalOpen(false)}>
                  <FiX />
                </button>
              </div>

              {permsModalError && (
                <div className="rbac-modal-error-banner" style={{ margin: '10px 16px 0' }} role="alert">
                  <FiAlertCircle />
                  <span>{permsModalError}</span>
                </div>
              )}

              <div className="rbac-matrix-sub-toolbar">
                <div className="rbac-presets-strip" role="group" aria-label="Permission presets">
                  <span className="rbac-preset-caption">Quick Presets:</span>
                  {rolePresets.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      className="rbac-preset-chip"
                      disabled={!canEditAccess || isSavingPerms}
                      onClick={() => handleApplyPreset(preset.id)}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <div className="rbac-legend-strip">
                  <span>Granting Create/Edit/Delete/Export auto-enables View</span>
                </div>
              </div>

              {roleScopeNotice && (
                <div className="rbac-modal-info-banner" style={{ margin: '10px 16px 0', padding: '10px 14px', borderRadius: '8px', background: '#f0f7ff', border: '1px solid #bfdbfe', color: '#1e3a8a', fontSize: '13px' }}>
                  <span>{roleScopeNotice}</span>
                </div>
              )}

              {isSuperAdmin && (
                <table className="rbac-org-admin-modal-context" aria-label="Organization permission assignment">
                  <colgroup><col style={{ width: '28%' }} /><col style={{ width: '37%' }} /><col style={{ width: '35%' }} /></colgroup>
                  <thead><tr><th scope="col">Organization</th><th scope="col">Admin</th><th scope="col">Permission scope</th></tr></thead>
                  <tbody><tr>
                    <td>{selectedOrganization?.name || 'Not selected'}</td>
                    <td>{organizationAdmin || 'No College Admin assigned'}</td>
                    <td className="rbac-org-admin-modal-scope">This matrix is saved for this organization’s College Admin role only.</td>
                  </tr></tbody>
                </table>
              )}

              {/* Matrix Table Viewport */}
              <div className="rbac-matrix-viewport">
                <table className="rbac-matrix-grid-table">
                  <colgroup>
                    <col style={{ width: '24rem' }} />
                    <col style={{ width: '7rem' }} />
                    <col style={{ width: '7rem' }} />
                    <col style={{ width: '7rem' }} />
                    <col style={{ width: '7rem' }} />
                    <col style={{ width: '7rem' }} />
                    <col style={{ width: '12rem' }} />
                  </colgroup>
                  <thead>
                    <tr>
                      <th className="th-mod-name">ERP Module & Scope Description</th>
                      <th className="th-action-col">VIEW</th>
                      <th className="th-action-col">CREATE</th>
                      <th className="th-action-col">EDIT</th>
                      <th className="th-action-col">DELETE</th>
                      <th className="th-action-col">EXPORT</th>
                      <th className="th-toggle-col">MODULE QUICK ALL</th>
                    </tr>
                  </thead>
                  <tbody>
                    {moduleCategories.map(([category, modules]) => {
                      const allCatChecked = modules.every((mod) => {
                        const perm = editingPermissionsRole.permissions?.[modulePermissionKey(mod)] || {}
                        return mod.viewOnly ? perm.view : PERMISSION_ACTIONS.every((act) => perm[act.id])
                      })

                      return (
                        <Fragment key={category}>
                          <tr className="rbac-cat-header-row">
                            <td colSpan={7}>
                              <div className="rbac-cat-banner">
                                <div className="rbac-cat-title">
                                  <strong>{category}</strong>
                                  <span>({modules.length} Modules in Category)</span>
                                </div>
                                <button
                                  type="button"
                                  className="rbac-cat-bulk-btn"
                                  disabled={!canEditAccess} onClick={() => handleToggleCategoryAll(category)}
                                >
                                  {allCatChecked ? <><FiX size={16} aria-hidden="true" /> Deselect All in Category</> : <><FiCheck size={16} aria-hidden="true" /> Grant All in Category</>}
                                </button>
                              </div>
                            </td>
                          </tr>

                          {modules.map((mod) => {
                            const permissionKey = modulePermissionKey(mod)
                            const modPerm = editingPermissionsRole.permissions?.[permissionKey] || {
                              view: false,
                              create: false,
                              edit: false,
                              delete: false,
                              export: false,
                            }
                            const isAllRowActive = mod.viewOnly ? modPerm.view : PERMISSION_ACTIONS.every((act) => modPerm[act.id])

                            return (
                              <tr key={mod.id} className="rbac-mod-item-row">
                                <td className="rbac-mod-cell">
                                  <div className="rbac-mod-info-card">
                                    <strong className="rbac-mod-name-text">{mod.name}</strong>
                                    <p className="rbac-mod-desc-text">{mod.description}</p>
                                  </div>
                                </td>

                                {PERMISSION_ACTIONS.map((act) => {
                                  const available = !mod.viewOnly || act.id === 'view'
                                  const isChecked = available && Boolean(modPerm[act.id])
                                  return (
                                    <td key={act.id} className="rbac-action-cell">
                                      <label className="rbac-custom-checkbox-wrapper" title={`${act.label} permission for ${mod.name}`}>
                                        <input
                                          type="checkbox"
                                          checked={isChecked}
                                          aria-label={`${mod.name} ${act.label}`}
                                          disabled={!available || !canEditAccess || isSavingPerms}
                                          onChange={() => handleTogglePermission(permissionKey, act.id)}
                                        />
                                        <span className={`rbac-checkbox-custom-mark ${isChecked ? 'is-granted' : ''}`}>
                                          {isChecked ? <FiCheck /> : null}
                                        </span>
                                      </label>
                                    </td>
                                  )
                                })}

                                <td className="rbac-toggle-cell">
                                  <button
                                    type="button"
                                    className={`rbac-module-toggle-btn ${isAllRowActive ? 'is-all-granted' : ''}`}
                                    disabled={!canEditAccess || isSavingPerms} onClick={() => handleToggleRowAll(mod)}
                                  >
                                    {mod.viewOnly ? (isAllRowActive ? 'Revoke View' : 'Grant View') : isAllRowActive ? 'All Granted' : 'Toggle All'}
                                  </button>
                                </td>
                              </tr>
                            )
                          })}
                        </Fragment>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              {/* Footer Actions */}
              <footer className="rbac-matrix-footer">
                <div className="rbac-footer-summary">
                  <strong>{grantedPermsCount}</strong> active permissions assigned out of <strong>{totalPossiblePerms}</strong> total module actions.
                </div>
                <div className="rbac-footer-btn-group">
                  <button type="button" className="sa-secondary rbac-btn-cancel" disabled={isSavingPerms} onClick={() => setIsPermModalOpen(false)}>
                    Cancel
                  </button>
                  <button type="button" className="sa-primary rbac-btn-save-matrix" disabled={!canEditAccess || isSavingPerms} onClick={handleSavePermissions}>
                    <FiCheck /> {isSavingPerms ? 'Saving Matrix...' : 'Save & Apply Permission Matrix'}
                  </button>
                </div>
              </footer>
            </div>
          </ViewDialog>
        )}

        {/* ============================================================== */}
        {/* MODAL 4: ASSIGN ROLE & SCOPE TO STAFF */}
        {/* ============================================================== */}
        {isAssignModalOpen && assigningStaff && (
          <ViewDialog title="Assign Staff Access" onClose={() => { if (!governanceBusy) setIsAssignModalOpen(false) }} busy={governanceBusy} showExport={false} hideFooter maxWidth="760px">
            <div className="rbac-modal-window">
              <button type="button" className="rbac-modal-close" disabled={governanceBusy} onClick={() => setIsAssignModalOpen(false)}>
                <FiX />
              </button>

              <div className="rbac-modal-header">
                <span className="cm-eyebrow">STAFF ACCESS GOVERNANCE</span>
                <h2>Staff Access Assignment</h2>
                <p>Authorize job designation, system access role, and departmental boundary for staff.</p>
              </div>

              {assignModalError && (
                <div className="rbac-modal-error-banner" role="alert">
                  <FiAlertCircle />
                  <span>{assignModalError}</span>
                </div>
              )}

              {/* Staff Member Preview Card */}
              <div className="rbac-staff-preview-box">
                <div className="sa-profile-avatar">
                  {(assigningStaff.fullName || 'ST').slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <strong>{assigningStaff.fullName}</strong>
                  <p>{assigningStaff.email || 'No email registered'} | Emp ID: {assigningStaff.employeeId || 'N/A'}</p>
                  <small>Department: {assigningStaff.department || 'Not Assigned'}</small>
                </div>
              </div>

              {roles.length === 0 || designations.length === 0 ? (
                <div className="rbac-no-roles-notice">
                  <FiAlertCircle />
                  <div>
                    <strong>Prerequisites Missing</strong>
                    <p>Please configure at least one Role and one Designation before assigning access to staff members.</p>
                  </div>
                </div>
              ) : null}

              <form onSubmit={handleSaveStaffAssignment}>
                <div className="rbac-modal-grid">
                  <div className="sa-field wide">
                    <label>Official Designation (Job Title) <b>*</b></label>
                    <ProjectSelect
                      required
                      id="access-staff-designation" aria-label="Official Designation" value={selectedStaffDesignation}
                      onChange={(e) => handleDesignationSelect(e.target.value)}
                    >
                      <option value="">Select Official Designation</option>
                      {designations.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.title} ({d.category} | {d.level})
                        </option>
                      ))}
                    </ProjectSelect>
                  </div>

                  <div className="sa-field wide">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <label style={{ margin: 0 }}>System Access Role (Permissions) <b>*</b></label>
                      {recommendedRoleForSelectedDes && (
                        <span style={{ fontSize: '11px', color: '#125AA8', fontWeight: 600 }}>
                          Recommended: {recommendedRoleForSelectedDes.name}
                        </span>
                      )}
                    </div>
                    <ProjectSelect
                      required
                      id="access-staff-role" aria-label="System Access Role" value={selectedStaffRole}
                      onChange={(e) => { setAssignModalError(''); setSelectedStaffRole(e.target.value) }}
                    >
                      <option value="">Select System Access Role</option>
                      {roles
                        .filter((r) => isSuperAdmin || !['SUPER_ADMIN', 'SUPERADMIN', 'COLLEGE_ADMIN', 'COLLEGEADMIN'].includes(String(r.code || '').toUpperCase().trim()))
                        .map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name} ({r.category} | {r.code})
                          </option>
                        ))}
                    </ProjectSelect>
                    <small style={{ color: '#64748B', fontSize: '11px', marginTop: '4px', display: 'block' }}>
                      System roles grant granular module permissions regardless of employee title.
                    </small>
                  </div>

                  <div className="sa-field wide">
                    <label>Access Scope <b>*</b></label>
                    <div className="rbac-scope-toggle-grid">
                      <label className={`rbac-scope-option ${selectedStaffScopeType === 'Institution-wide' ? 'is-selected' : ''}`}>
                        <input
                          type="radio"
                          name="staffScopeType"
                          value="Institution-wide"
                          checked={selectedStaffScopeType === 'Institution-wide'}
                          onChange={() => { setAssignModalError(''); setSelectedStaffScopeType('Institution-wide') }}
                        />
                        <div className="rbac-scope-info">
                          <strong>Institution-wide Scope (Unrestricted)</strong>
                          <p>Permissions apply campus-wide across all departments, courses, and academic units.</p>
                        </div>
                      </label>

                      <label className={`rbac-scope-option ${selectedStaffScopeType === 'Department' ? 'is-selected' : ''}`}>
                        <input
                          type="radio"
                          name="staffScopeType"
                          value="Department"
                          checked={selectedStaffScopeType === 'Department'}
                          onChange={() => { setAssignModalError(''); setSelectedStaffScopeType('Department') }}
                        />
                        <div className="rbac-scope-info">
                          <strong>Department-scoped Access (Standard)</strong>
                          <p>Permissions apply strictly to records within the selected academic/administrative department.</p>
                          {selectedStaffScopeType === 'Department' && (
                            <div className="rbac-scope-dept-select-wrap" onClick={(e) => e.stopPropagation()}>
                              <label>Select Target Department:</label>
                              <ProjectSelect
                                value={selectedStaffScopeDept}
                                onChange={(e) => { setAssignModalError(''); setSelectedStaffScopeDept(e.target.value) }}
                              >
                                <option value="">{departments.length ? 'Select Department' : 'No Departments Available'}</option>
                                {departments.map((dept) => (
                                  <option key={dept.id || dept.name} value={dept.id || dept.name}>
                                    {dept.name} {dept.code ? `(${dept.code})` : ''}
                                  </option>
                                ))}
                              </ProjectSelect>
                              {departments.length === 0 && (
                                <small style={{ color: '#B54708', fontSize: '11px', marginTop: '4px', display: 'block' }}>
                                  Departments directory did not return any departments. Choose Institution-wide or add departments first.
                                </small>
                              )}
                            </div>
                          )}
                        </div>
                      </label>

                      <label className={`rbac-scope-option ${selectedStaffScopeType === 'Self / Assigned Classes' ? 'is-selected' : ''}`}>
                        <input
                          type="radio"
                          name="staffScopeType"
                          value="Self / Assigned Classes"
                          checked={selectedStaffScopeType === 'Self / Assigned Classes'}
                          onChange={() => { setAssignModalError(''); setSelectedStaffScopeType('Self / Assigned Classes') }}
                        />
                        <div className="rbac-scope-info">
                          <strong>Self / Assigned Classes Scope</strong>
                          <p>Permissions restricted solely to self-assigned subject classes, timetable slots, and student evaluations.</p>
                        </div>
                      </label>
                    </div>
                  </div>
                </div>

                <footer className="rbac-modal-footer">
                  <button type="button" className="sa-secondary" disabled={governanceBusy} onClick={() => setIsAssignModalOpen(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="sa-primary" disabled={governanceBusy || roles.length === 0 || designations.length === 0}>
                    <FiCheck /> {governanceBusy ? 'Saving...' : 'Save Assignment'}
                  </button>
                </footer>
              </form>
            </div>
          </ViewDialog>
        )}

        {/* ============================================================== */}
        {/* MODAL 5: DELETE ROLE CONFIRMATION */}
        {/* ============================================================== */}
        {deletingRole && (
          <ViewDialog title="Delete Role" onClose={() => { if (!isDeletingRole) setDeletingRole(null) }} busy={isDeletingRole} showExport={false} hideFooter maxWidth="600px">
            <div className="rbac-delete-modal-window" onClick={(e) => e.stopPropagation()}>
              <div className="rbac-delete-modal-header">
                <div className="rbac-delete-icon-badge">
                  <FiTrash2 />
                </div>
                <div className="rbac-delete-header-texts">
                  <h3>Delete Role Confirmation</h3>
                  <p>Security access role governance & privilege revocation.</p>
                </div>
                <button
                  type="button"
                  className="rbac-modal-close"
                  disabled={isDeletingRole}
                  onClick={() => setDeletingRole(null)}
                >
                  <FiX />
                </button>
              </div>

              {roleDeleteError && (
                <div className="rbac-modal-error-banner" style={{ margin: '12px 16px 0' }} role="alert">
                  <FiAlertCircle />
                  <span>{roleDeleteError}</span>
                </div>
              )}

              <div className="rbac-delete-modal-body">
                <div className="rbac-delete-target-card">
                  <div className="rbac-delete-target-info">
                    <strong>{deletingRole.name}</strong>
                    <span>{deletingRole.category} | {deletingRole.level}</span>
                  </div>
                  <span className="rbac-delete-code-tag">{deletingRole.code}</span>
                </div>

                <p className="rbac-delete-prompt-text">
                  Are you sure you want to permanently delete role <strong>"{deletingRole.name}"</strong>? This action will remove the access profile from the system.
                </p>

                {countUsersWithRole(deletingRole) > 0 && (
                  <div className="rbac-delete-warning-banner">
                    <FiAlertCircle />
                    <span>
                      Notice: <strong>{countUsersWithRole(deletingRole)} {countUsersWithRole(deletingRole) === 1 ? 'user' : 'users'}</strong> currently {countUsersWithRole(deletingRole) === 1 ? 'has' : 'have'} this role assigned. Deletion is blocked until they are reassigned.
                    </span>
                  </div>
                )}
              </div>

              <div className="rbac-delete-modal-footer">
                <button
                  type="button"
                  className="rbac-btn-cancel"
                  disabled={isDeletingRole}
                  onClick={() => setDeletingRole(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="rbac-btn-delete-confirm"
                  disabled={isDeletingRole || countUsersWithRole(deletingRole) > 0}
                  onClick={handleConfirmDeleteRole}
                >
                  <FiTrash2 /> {isDeletingRole ? 'Deleting on Server…' : 'Confirm & Delete'}
                </button>
              </div>
            </div>
          </ViewDialog>
        )}

        {accessStaffUser && (
          <AccountAccessDialog
            key={`${accessStaffUser.userId}:${accessStaffUser.collegeId}`}
            user={accessStaffUser}
            canEdit={canEditAccess}
            onClose={() => setAccessStaffUser(null)}
            onSaved={message => toastImports_showSuccess(message)}
          />
        )}

        {/* ============================================================== */}
        {/* MODAL 6: DELETE DESIGNATION CONFIRMATION */}
        {/* ============================================================== */}
        {deletingDesignation && (
          <ViewDialog title="Delete Designation" onClose={() => { if (!governanceBusy) { setDesDeleteError(''); setDeletingDesignation(null) } }} busy={governanceBusy} showExport={false} hideFooter maxWidth="600px">
            <div className="rbac-delete-modal-window" onClick={(e) => e.stopPropagation()}>
              <div className="rbac-delete-modal-header">
                <div className="rbac-delete-icon-badge">
                  <FiTrash2 />
                </div>
                <div className="rbac-delete-header-texts">
                  <h3>Delete Designation Confirmation</h3>
                  <p>Official institutional designation & hierarchy removal.</p>
                </div>
                <button
                  type="button"
                  className="rbac-modal-close"
                  disabled={governanceBusy}
                  onClick={() => { setDesDeleteError(''); setDeletingDesignation(null) }}
                >
                  <FiX />
                </button>
              </div>

              <div className="rbac-delete-modal-body">
                {desDeleteError && (
                  <div className="rbac-modal-error-banner" role="alert">
                    <FiAlertCircle />
                    <span>{desDeleteError}</span>
                  </div>
                )}

                <div className="rbac-delete-target-card">
                  <div className="rbac-delete-target-info">
                    <strong>{deletingDesignation.title}</strong>
                    <span>{deletingDesignation.category} | {deletingDesignation.level}</span>
                  </div>
                  <span className="rbac-delete-code-tag">{deletingDesignation.code}</span>
                </div>

                <p className="rbac-delete-prompt-text">
                  Are you sure you want to permanently delete designation <strong>"{deletingDesignation.title}"</strong>?
                </p>

                {countStaffWithDesignation(deletingDesignation.id, deletingDesignation.title) > 0 && (
                  <div className="rbac-delete-warning-banner">
                    <FiAlertCircle />
                    <span>
                      Notice: <strong>{countStaffWithDesignation(deletingDesignation.id, deletingDesignation.title)} staff members</strong> currently have this designation. Deletion is blocked until they are reassigned.
                    </span>
                  </div>
                )}
              </div>

              <div className="rbac-delete-modal-footer">
                <button
                  type="button"
                  className="rbac-btn-cancel"
                  disabled={governanceBusy}
                  onClick={() => { setDesDeleteError(''); setDeletingDesignation(null) }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="rbac-btn-delete-confirm"
                  disabled={governanceBusy || countStaffWithDesignation(deletingDesignation.id, deletingDesignation.title) > 0}
                  onClick={handleConfirmDeleteDesignation}
                >
                  <FiTrash2 /> {governanceBusy ? 'Deleting...' : 'Confirm & Delete'}
                </button>
              </div>
            </div>
          </ViewDialog>
        )}

        {/* MODAL 6B: STUDENT ACCESS DETAILS */}
        {studentDetailTarget && (() => {
          const profile = studentDetailData?.profile || null
          const admission = studentDetailData?.admission || null
          const pick = (...vals) => {
            for (const val of vals) {
              if (val !== undefined && val !== null && String(val).trim() !== '') return String(val).trim()
            }
            return ''
          }

          const sName = pick(profile?.personal?.fullName, profile?.personalInformation?.fullName, profile?.header?.studentName, admission?.personal?.fullName, studentDetailTarget.studentName, 'Unnamed Student')
          const admNo = pick(profile?.application?.admissionNumber, profile?.summary?.admissionNumber, admission?.application?.admissionNumber, admission?.admissionNumber, studentDetailTarget.admissionNumber)
          const regNo = pick(profile?.application?.registrationNumber, profile?.summary?.registrationNumber, admission?.application?.registrationNumber, admission?.registrationNumber, studentDetailTarget.registrationNumber)
          const rawRoll = pick(
            profile?.summary?.rollNumber,
            profile?.academicInformation?.rollNumber,
            profile?.academic?.rollNumber,
            profile?.rollNumber,
            studentDetailTarget.rollNumber,
            studentCanonicalImports_isAllocatedRollNumber(studentDetailTarget.studentCode, admNo, regNo) ? studentDetailTarget.studentCode : ''
          )
          const allocatedRoll = studentCanonicalImports_isAllocatedRollNumber(rawRoll, admNo, regNo) ? rawRoll : ''

          const course = pick(profile?.academic?.course, profile?.academicInformation?.course, admission?.academic?.course, studentDetailTarget.course)
          const department = pick(profile?.academic?.department, profile?.academicInformation?.department, admission?.academic?.department, studentDetailTarget.department)
          const branch = pick(profile?.academic?.branch, profile?.academicInformation?.branch, admission?.academic?.branch, studentDetailTarget.branch)
          const section = pick(profile?.academic?.section, profile?.academicInformation?.section, admission?.academic?.section, studentDetailTarget.section)
          const academicYear = pick(profile?.academic?.academicYear, profile?.academicInformation?.academicYear, admission?.academic?.academicYear, studentDetailTarget.academicYear)
          const rawSem = pick(profile?.academic?.semester, profile?.academicInformation?.semester, admission?.academic?.semester, studentDetailTarget.semester)
          const semesterLabel = rawSem ? (/semester/i.test(rawSem) ? rawSem : `Semester ${rawSem}`) : ''
          const admissionType = pick(profile?.academic?.admissionType, admission?.academic?.admissionType)
          const quota = pick(profile?.academic?.quotaOther || profile?.academic?.quota, admission?.academic?.quotaOther || admission?.academic?.quota)
          const regulation = pick(profile?.academic?.regulation, admission?.academic?.regulation)
          const batch = pick(profile?.admission?.batch, admission?.admission?.batch)
          const studentCategory = pick(profile?.academic?.studentCategory, admission?.academic?.studentCategory)

          const accessStatus = String(studentDetailTarget.accessApprovalStatus || 'Pending').trim() || 'Pending'
          const isAccessApproved = accessStatus.toLowerCase() === 'approved'
          const isRejected = accessStatus.toLowerCase() === 'rejected'
          const isBusy = studentActionBusyId === String(studentDetailTarget.studentId)
          const initials = sName.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase() || 'ST'
          const photo = pick(profile?.personal?.photo, profile?.header?.profilePhoto, admission?.personal?.photo)
          const canShowPhoto = /^(https?:\/\/|\/|data:image\/)/i.test(photo)

          return (
            <ViewDialog
              title="Student Details"
              subtitle="Student Profiles & Admission Details"
              icon={FiUser}
              onClose={handleCloseStudentDetail}
              busy={isBusy}
              showExport={false}
              hideFooter
              maxWidth="780px"
            >
              <div className="rbac-modal-window rbac-student-detail-modal" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  className="rbac-modal-close"
                  aria-label="Close student details"
                  disabled={isBusy}
                  onClick={handleCloseStudentDetail}
                >
                  <FiX />
                </button>

                <div className="rbac-student-detail-hero">
                  <div className="rbac-student-detail-avatar">
                    {canShowPhoto ? <img src={photo} alt={sName} /> : <span>{initials}</span>}
                  </div>
                  <div className="rbac-student-detail-hero-info">
                    <span className="cm-eyebrow">STUDENT ACCESS PROFILE</span>
                    <h2>{sName}</h2>
                    <div className="rbac-student-detail-badges">
                      <span className={`rbac-tag ${isAccessApproved ? 'rbac-tag--student' : isRejected ? 'rbac-tag--admin' : 'rbac-tag--academic'}`}>
                        Access: {accessStatus}
                      </span>
                      <span className="rbac-tag rbac-tag--student">
                        Admission: {studentDetailTarget.approvalStatus || 'Approved'}
                      </span>
                      <span className="rbac-tag rbac-tag--nonteaching">
                        {studentDetailTarget.enrollmentStatus || 'Enrolled'}
                      </span>
                    </div>
                  </div>
                </div>

                {studentDetailLoading && (
                  <div className="rbac-student-detail-loading" role="status">
                    <FiClock /> <span>Fetching student details from Student Profiles &amp; Admissions...</span>
                  </div>
                )}

                {studentDetailError && (
                  <div className="rbac-modal-error-banner" role="alert">
                    <FiAlertCircle />
                    <span>{studentDetailError}</span>
                    <button
                      type="button"
                      className="sa-secondary rbac-detail-retry-btn"
                      onClick={() => loadStudentDetailData(studentDetailTarget)}
                    >
                      Retry
                    </button>
                  </div>
                )}

                <div className="rbac-student-detail-sections">
                  <section className="rbac-student-detail-section">
                    <h3>Academic &amp; Enrollment</h3>
                    <dl className="rbac-student-detail-grid">
                      <div><dt>Roll Number</dt><dd>{allocatedRoll || 'Not Allotted'}</dd></div>
                      <div><dt>Admission Number</dt><dd>{admNo || '—'}</dd></div>
                      <div><dt>Registration Number</dt><dd>{regNo || '—'}</dd></div>
                      <div><dt>Course</dt><dd>{course || '—'}</dd></div>
                      <div><dt>Department</dt><dd>{department || '—'}</dd></div>
                      <div><dt>Branch</dt><dd>{branch || '—'}</dd></div>
                      <div><dt>Section</dt><dd>{section || 'Not Assigned'}</dd></div>
                      <div><dt>Academic Year</dt><dd>{academicYear || '—'}</dd></div>
                      <div><dt>Semester</dt><dd>{semesterLabel || 'Not Assigned'}</dd></div>
                      {admissionType && <div><dt>Admission Type</dt><dd>{admissionType}</dd></div>}
                      {quota && <div><dt>Quota</dt><dd>{quota}</dd></div>}
                      {regulation && <div><dt>Regulation</dt><dd>{regulation}</dd></div>}
                      {batch && <div><dt>Batch</dt><dd>{batch}</dd></div>}
                      {studentCategory && <div><dt>Category</dt><dd>{studentCategory}</dd></div>}
                    </dl>
                  </section>

                  <section className="rbac-student-detail-section">
                    <h3>Access Governance</h3>
                    <dl className="rbac-student-detail-grid">
                      <div><dt>Current Approval Status</dt><dd>Access: {accessStatus}</dd></div>
                      <div><dt>Account Status</dt><dd>{studentDetailTarget.accountStatus || '—'}</dd></div>
                      {studentDetailTarget.accessRejectionReason && (
                        <div className="wide"><dt>Rejection Reason</dt><dd>{studentDetailTarget.accessRejectionReason}</dd></div>
                      )}
                      {studentDetailTarget.accessResubmissionNotes && (
                        <div className="wide"><dt>Resubmission Notes</dt><dd>{studentDetailTarget.accessResubmissionNotes}</dd></div>
                      )}
                    </dl>
                  </section>
                </div>

                <footer className="rbac-modal-footer rbac-student-detail-footer">
                  <button
                    type="button"
                    className="sa-secondary"
                    disabled={isBusy}
                    onClick={handleCloseStudentDetail}
                  >
                    Close
                  </button>
                  <div className="rbac-student-detail-actions">
                    {isRejected && (
                      <button
                        type="button"
                        className="sa-secondary"
                        disabled={!canEditAccess || isBusy}
                        onClick={() => handleOpenReconsiderStudentAccess(studentDetailTarget)}
                      >
                        <FiRotateCcw /> Reconsider
                      </button>
                    )}
                    <button
                      type="button"
                      className="rbac-btn-delete-confirm"
                      disabled={!canEditAccess || isBusy || isRejected}
                      onClick={() => handleOpenRejectStudentAccess(studentDetailTarget)}
                    >
                      <FiX /> {isRejected ? 'Rejected' : 'Reject'}
                    </button>
                    <button
                      type="button"
                      className="sa-primary"
                      disabled={!canEditAccess || isBusy || isAccessApproved}
                      onClick={() => handleApproveStudentAccess(studentDetailTarget)}
                    >
                      <FiCheck /> {isBusy && !isAccessApproved ? 'Approving...' : isAccessApproved ? 'Approved' : 'Approve'}
                    </button>
                  </div>
                </footer>
              </div>
            </ViewDialog>
          )
        })()}

        {/* MODAL 7: REJECT STUDENT ACCESS */}
        {studentRejectTarget && (
          <ViewDialog
            title="Reject Student Access"
            onClose={() => { if (!studentActionBusyId) setStudentRejectTarget(null) }}
            busy={Boolean(studentActionBusyId)}
            showExport={false}
            hideFooter
            maxWidth="560px"
          >
            <div className="rbac-modal-window" onClick={(e) => e.stopPropagation()}>
              <button type="button" className="rbac-modal-close" disabled={Boolean(studentActionBusyId)} onClick={() => setStudentRejectTarget(null)}>
                <FiX />
              </button>
              <div className="rbac-modal-header">
                <span className="cm-eyebrow">STUDENT ACCESS GOVERNANCE</span>
                <h2>Reject Student Access</h2>
                <p>
                  Reject access for <strong>{studentRejectTarget.studentName}</strong> without altering their Admission Approval status.
                </p>
              </div>
              {studentRejectError && (
                <div className="rbac-modal-error-banner" role="alert">
                  <FiAlertCircle />
                  <span>{studentRejectError}</span>
                </div>
              )}
              <form onSubmit={handleConfirmRejectStudentAccess}>
                <div className="rbac-modal-grid">
                  <div className="sa-field wide">
                    <label htmlFor="student-access-reject-reason">Rejection Reason <b>*</b></label>
                    <textarea
                      id="student-access-reject-reason"
                      aria-label="Rejection Reason"
                      rows={3}
                      maxLength={500}
                      value={studentRejectReason}
                      onChange={(e) => { setStudentRejectError(''); setStudentRejectReason(e.target.value) }}
                      placeholder="Provide the reason for rejecting student access..."
                    />
                  </div>
                </div>
                <footer className="rbac-modal-footer">
                  <button type="button" className="sa-secondary" disabled={Boolean(studentActionBusyId)} onClick={() => setStudentRejectTarget(null)}>
                    Cancel
                  </button>
                  <button type="submit" className="rbac-btn-delete-confirm" disabled={Boolean(studentActionBusyId)}>
                    <FiX /> {studentActionBusyId ? 'Rejecting...' : 'Confirm Rejection'}
                  </button>
                </footer>
              </form>
            </div>
          </ViewDialog>
        )}

        {/* MODAL 9: RECONSIDER / RESUBMIT STUDENT ACCESS */}
        {studentReconsiderTarget && (
          <ViewDialog
            title="Reconsider Student Access"
            onClose={() => { if (!studentActionBusyId) setStudentReconsiderTarget(null) }}
            busy={Boolean(studentActionBusyId)}
            showExport={false}
            hideFooter
            maxWidth="560px"
          >
            <div className="rbac-modal-window" onClick={(e) => e.stopPropagation()}>
              <button type="button" className="rbac-modal-close" disabled={Boolean(studentActionBusyId)} onClick={() => setStudentReconsiderTarget(null)}>
                <FiX />
              </button>
              <div className="rbac-modal-header">
                <span className="cm-eyebrow">STUDENT ACCESS GOVERNANCE</span>
                <h2>Reopen for Reconsideration</h2>
                <p>
                  Reopen <strong>{studentReconsiderTarget.studentName}</strong> for access review and approval.
                  {studentReconsiderTarget.accessRejectionReason ? ` Previous rejection reason: "${studentReconsiderTarget.accessRejectionReason}"` : ''}
                </p>
              </div>
              {studentReconsiderError && (
                <div className="rbac-modal-error-banner" role="alert">
                  <FiAlertCircle />
                  <span>{studentReconsiderError}</span>
                </div>
              )}
              <form onSubmit={handleConfirmReconsiderStudentAccess}>
                <div className="rbac-modal-grid">
                  <div className="sa-field wide">
                    <label htmlFor="student-access-reconsider-notes">Resubmission / Reconsideration Notes</label>
                    <textarea
                      id="student-access-reconsider-notes"
                      aria-label="Resubmission Notes"
                      rows={3}
                      maxLength={500}
                      value={studentReconsiderNotes}
                      onChange={(e) => { setStudentReconsiderError(''); setStudentReconsiderNotes(e.target.value) }}
                      placeholder="Optional clarification or notes for reconsideration..."
                    />
                  </div>
                </div>
                <footer className="rbac-modal-footer">
                  <button type="button" className="sa-secondary" disabled={Boolean(studentActionBusyId)} onClick={() => setStudentReconsiderTarget(null)}>
                    Cancel
                  </button>
                  <button type="submit" className="sa-primary" disabled={Boolean(studentActionBusyId)}>
                    <FiRotateCcw /> {studentActionBusyId ? 'Reopening...' : 'Resubmit for Review'}
                  </button>
                </footer>
              </form>
            </div>
          </ViewDialog>
        )}
      </div>
    </DashboardLayout>
  )
}

return { SYSTEM_MODULES, PERMISSION_ACTIONS, fullAccessPermissions, readOnlyPermissions, hodPresetPermissions, facultyPresetPermissions, DEFAULT_SYSTEM_ROLES, STANDARD_ROLE_TEMPLATES, generateCodeFromName, validateRoleName, validateRoleCode, validateDesTitle, validateDesCode, DEFAULT_DESIGNATIONS, DEFAULT_DEPARTMENTS, DEFAULT_STAFF_MEMBERS, default: RolesAndDesignations }
})()

// RoomsManagement screen and private helpers.
const RoomsManagementScreen = (() => {
const ProjectSelect = SearchableSelectImports_ProjectSelect
const useCollegeState = useCollegeStateImports_default
const useState = reactImports_useState
const useEffect = reactImports_useEffect
const useMemo = reactImports_useMemo
const useCallback = reactImports_useCallback
const useNavigate = react_router_domImports_useNavigate
const useParams = react_router_domImports_useParams
const DashboardLayout = DashboardLayoutImports_default
const PageHeader = PageHeaderImports_default
const ExportMenu = ExportMenuImports_default
const FilterPanel = FilterPanelImports_default
const StatusBadge = StatusBadgeImports_default
const EmptyState = EmptyStateImports_default
const PAGE_SIZE = TablePaginationImports_PAGE_SIZE
const TablePagination = TablePaginationImports_default
const SearchableSelect = SearchableSelectImports_default
const sectionApi = apiEndpointsImports_sectionApi
const sectionAssignmentApi = apiEndpointsImports_sectionAssignmentApi
const ROOM_TYPES = roomServiceImports_ROOM_TYPES
const BUILDING_BLOCKS = roomServiceImports_BUILDING_BLOCKS
const FLOORS = roomServiceImports_FLOORS
const ROOM_FACILITIES = roomServiceImports_ROOM_FACILITIES
const roomService = roomServiceImports_default
const normalizeRoomType = value => {
  const type = String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
  const aliases = {
    'class room': 'classroom',
    'lab': 'laboratory',
    'computer laboratory': 'computer lab',
    'computing lab': 'computer lab',
    'electronics laboratory': 'electronics lab',
    'mechanical lab': 'mechanical workshop',
    'workshop': 'mechanical workshop',
    'lecture theatre': 'lecture hall',
    'auditorium hall': 'auditorium',
  }
  return aliases[type] || type
}
const showSuccess = toastImports_showSuccess
const showError = toastImports_showError

// Export column definitions for ExportMenu
const roomExportColumns = [
  { label: 'Room Number', value: (r) => r.roomNumber },
  { label: 'Room Name', value: (r) => r.roomName },
  { label: 'Room Type', value: (r) => r.roomType },
  { label: 'Building Block', value: (r) => r.buildingBlock },
  { label: 'Floor Level', value: (r) => r.floor },
  { label: 'Capacity', value: (r) => r.capacity },
  { label: 'Allocated Section', value: (r) => r.assignedSection || 'None (Available)' },
  { label: 'Status', value: (r) => r.status },
  { label: 'Facilities', value: (r) => (r.facilities || []).join(', ') },
  { label: 'Remarks / Notes', value: (r) => r.description || '' },
]

const clean = (value) => value !== null && value !== undefined && !['', 'null', 'undefined', 'not provided', 'not set', '?'].includes(String(value).trim().toLowerCase())

function InfoRows({ rows }) {
  const visible = rows.filter(([, value]) => clean(value))
  if (!visible.length) return null
  return (
    <div className="cm-info-rows sa-detail-kv-grid erp-view-grid">
      {visible.map(([label, value]) => (
        <div className="cm-info-row sa-kv-cell erp-view-field" key={label}>
          <span className="cm-info-label sa-kv-label erp-view-label">{label}</span>
          <strong className="cm-info-val sa-kv-val erp-view-value">{value}</strong>
        </div>
      ))}
    </div>
  )
}

function InfoCard({ icon: Icon, title, rows, children }) {
  const visible = rows ? rows.filter(([, value]) => clean(value)) : []
  return (
    <section className="cm-info-card sa-detail-panel sa-modern-panel erp-view-section">
      <div className="cm-info-card-header sa-panel-header">
        <div className="sa-panel-title-wrap">
          {Icon && <span className="sa-panel-icon"><Icon aria-hidden="true" /></span>}
          <h2>{title}</h2>
        </div>
        {visible.length > 0 && <span className="sa-card-count-badge">{visible.length} items</span>}
      </div>
      {rows && <InfoRows rows={visible} />}
      {children}
    </section>
  )
}

function RoomsManagement({ formMode = false, viewMode = false }) {
  const navigate = useNavigate()
  const { roomId } = useParams()
  const [roomsLoaded, setRoomsLoaded] = useState(false)
  const [saving, setSaving] = useState(false)
  const closeForm = () => navigate('/rooms-management')
  const [rooms, setRooms] = useCollegeState([])
  const [sections, setSections] = useCollegeState([])
  const [assignments, setAssignments] = useCollegeState([])
  const [query, setQuery] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [blockFilter, setBlockFilter] = useState('')
  const [floorFilter, setFloorFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [summaryFilter, setSummaryFilter] = useState('')
  const [currentPage, setCurrentPage] = useState(1)

  // Modals state
  const [editingRoom, setEditingRoom] = useState(null)
  const roomCapacityValue = Number(editingRoom?.capacity)
  const roomCapacityError = editingRoom?.capacity === '' || editingRoom?.capacity == null
    ? ''
    : roomCapacityValue > 60
      ? 'Seating capacity cannot exceed 60 seats.'
      : (!Number.isInteger(roomCapacityValue) || roomCapacityValue < 1)
        ? 'Enter a positive whole number of seats.'
        : ''
  const [customRoomType, setCustomRoomType] = useState(false)
  const [customBuildingBlock, setCustomBuildingBlock] = useState(false)
  const [viewingRoom, setViewingRoom] = useState(null)
  const [allocatingRoom, setAllocatingRoom] = useState(null)
  const [selectedSectionId, setSelectedSectionId] = useState('')
  const [labSectionIds, setLabSectionIds] = useState([])
  const [labCandidates, setLabCandidates] = useState([])
  const [allocationBusy, setAllocationBusy] = useState(false)
  const [labReady, setLabReady] = useState(false)
  const [labAllocationError, setLabAllocationError] = useState('')
  const [deletingRoom, setDeletingRoom] = useState(null)
  const [deallocatingRoom, setDeallocatingRoom] = useState(null)
  const [showRoomGenerator, setShowRoomGenerator] = useState(false)
  const [generatingRooms, setGeneratingRooms] = useState(false)
  const [roomGeneration, setRoomGeneration] = useState({ block: '', floorCount: 1, roomPrefix: 'A', roomsPerFloor: 10, roomType: 'Classroom', capacity: 60 })

  // Load Rooms, Sections, and Student Assignments
  const loadRooms = async () => {
    try {
      const list = await roomService.getRooms()
      setRooms(Array.isArray(list) ? list : [])
    } catch {
      setRooms(roomService.getStoredRooms())
    } finally {
      setRoomsLoaded(true)
    }
  }

  const loadData = async () => {
    try {
      const [secData, assignData] = await Promise.all([
        sectionApi.getAll().catch(() => []),
        sectionAssignmentApi.list().catch(() => []),
      ])
      if (Array.isArray(secData)) setSections(secData)
      if (Array.isArray(assignData)) setAssignments(assignData)
    } catch {
      setSections([])
      setAssignments([])
    }
  }

  useEffect(() => {
    loadRooms()
    loadData()
  }, [])

  // Section Student Count Map
  const sectionStudentCountMap = useMemo(() => {
    const map = new Map()
    if (Array.isArray(assignments)) {
      assignments.forEach((a) => {
        const secId = String(a.sectionId || a.section_id || '')
        if (secId) map.set(secId, (map.get(secId) || 0) + 1)
      })
    }
    if (Array.isArray(sections)) {
      sections.forEach((s) => {
        const id = String(s.id || s.sectionId || '')
        const count = Math.max(
          map.get(id) || 0,
          Number(s.currentStrength ?? s.assignedStudents ?? s.studentCount ?? 0)
        )
        if (id) map.set(id, count)
      })
    }
    return map
  }, [assignments, sections])

  // Section Meta Map (Course, Branch, Semester Details)
  const sectionMetaMap = useMemo(() => {
    const map = new Map()
    if (Array.isArray(sections)) {
      sections.forEach((s) => {
        const name = String(s.sectionName || s.name || '').trim()
        const id = String(s.id || s.sectionId || '')
        const rawCourse = s.courseCode || s.courseName || s.course || ''
        const rawBranch = s.branchCode || s.branchName || s.branch || ''
        const sem = s.semesterName || s.semester || (s.semesterNumber ? `Sem ${s.semesterNumber}` : '')

        // Clean compact display (e.g. B.Tech - ECE - Sem 1)
        const compactCourse = /bachelor of technology/i.test(rawCourse) ? 'B.Tech' : rawCourse
        let compactBranch = rawBranch
        if (/electronics and communication/i.test(rawBranch)) compactBranch = 'ECE'
        else if (/computer science/i.test(rawBranch)) compactBranch = 'CSE'
        else if (/mechanical/i.test(rawBranch)) compactBranch = 'ME'
        else if (/civil/i.test(rawBranch)) compactBranch = 'Civil'
        else if (/electrical and electronics/i.test(rawBranch)) compactBranch = 'EEE'
        else if (/information technology/i.test(rawBranch)) compactBranch = 'IT'
        else if (/artificial intelligence/i.test(rawBranch)) compactBranch = 'AI&ML'

        const metaStr = [compactCourse, compactBranch, sem].filter(Boolean).join(' - ')
        const fullTitle = [s.courseName || rawCourse, s.branchName || rawBranch, sem].filter(Boolean).join(' - ')

        const info = {
          id,
          name,
          code: s.sectionCode || s.code || '',
          course: compactCourse,
          branch: compactBranch,
          sem,
          metaStr,
          fullTitle,
          capacity: s.capacity,
        }
        if (name) {
          const key = name.toLowerCase()
          map.set(key, map.has(key) ? null : info)
        }
        if (id) map.set(id, info)
      })
    }
    return map
  }, [sections])

  const getRoomSection = useCallback((room) => {
    const key = room?.sectionId ?? room?.assignedSection?.trim().toLowerCase()
    return key == null ? null : sectionMetaMap.get(String(key))
  }, [sectionMetaMap])

  const getRoomStudentCount = (room) => {
    const sectionId = room?.sectionId ?? getRoomSection(room)?.id
    return sectionStudentCountMap.get(String(sectionId)) ?? room?.assignedStudentCount ?? 0
  }

  // Older section saves can contain a room label without a classroom allocation.
  const pendingSectionByRoom = useMemo(() => {
    const linkedSectionIds = new Set(rooms.filter(room => room.sectionId).map(room => String(room.sectionId)))
    const sectionByRoom = new Map()
    for (const section of sections) {
      const id = section.sectionId ?? section.id
      const name = section.sectionName ?? section.name
      const label = String(section.room ?? section.classRoom ?? '').trim().toLowerCase()
      if (!id || !name || !label || linkedSectionIds.has(String(id)) || ['false', '0', 'inactive'].includes(String(section.status).toLowerCase())) continue
      const matches = rooms.filter(room => {
        const code = String(room.roomNumber || room.roomName || room.id).trim().toLowerCase()
        const path = [room.buildingBlock, room.floor, code].join(' / ').toLowerCase()
        return path === label || code === label
      })
      if (matches.length === 1 && !matches[0].assignedSection && !matches[0].sectionId) {
        const roomId = matches[0].id
        sectionByRoom.set(roomId, sectionByRoom.has(roomId) ? null : { id, name })
      }
    }
    return sectionByRoom
  }, [rooms, sections])

  // Filtered Records
  const filteredRooms = useMemo(() => {
    const q = query.trim().toLowerCase()
    return rooms.filter((r) => {
      const secMeta = getRoomSection(r)
      const secMetaText = secMeta ? `${secMeta.course} ${secMeta.branch} ${secMeta.sem}`.toLowerCase() : ''

      const matchesSearch =
        !q ||
        (r.roomNumber && r.roomNumber.toLowerCase().includes(q)) ||
        (r.roomName && r.roomName.toLowerCase().includes(q)) ||
        (r.buildingBlock && r.buildingBlock.toLowerCase().includes(q)) ||
        (r.floor && r.floor.toLowerCase().includes(q)) ||
        (r.roomType && r.roomType.toLowerCase().includes(q)) ||
        (r.assignedSection && r.assignedSection.toLowerCase().includes(q)) ||
        secMetaText.includes(q)

      const matchesType = !typeFilter || normalizeRoomType(r.roomType) === normalizeRoomType(typeFilter)
      const matchesBlock = !blockFilter || r.buildingBlock === blockFilter
      const matchesFloor = !floorFilter || r.floor === floorFilter
      const matchesStatus = (!statusFilter || r.status === statusFilter) &&
        (summaryFilter !== 'available' || r.status === 'Available') &&
        (summaryFilter !== 'allocated' || r.status === 'Allocated' || Boolean(r.assignedSection)) &&
        (summaryFilter !== 'labs' || /lab|workshop/i.test(r.roomType))

      return matchesSearch && matchesType && matchesBlock && matchesFloor && matchesStatus
    })
  }, [rooms, query, typeFilter, blockFilter, floorFilter, statusFilter, summaryFilter, getRoomSection])

  // Pagination
  const totalPages = Math.max(1, Math.ceil(filteredRooms.length / PAGE_SIZE))
  const visiblePage = Math.min(currentPage, totalPages)
  const paginatedRooms = useMemo(() => {
    const start = (visiblePage - 1) * PAGE_SIZE
    return filteredRooms.slice(start, start + PAGE_SIZE)
  }, [filteredRooms, visiblePage])

  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages)
  }, [currentPage, totalPages])

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1)
  }, [query, typeFilter, blockFilter, floorFilter, statusFilter, summaryFilter])

  // Header Compact Summary
  const openRoomSummary = (filter) => {
    setSummaryFilter(current => current === filter || filter === 'total' ? '' : filter)
    setQuery('')
    setTypeFilter('')
    setBlockFilter('')
    setFloorFilter('')
    setStatusFilter('')
    setCurrentPage(1)
  }
  const compactSummaryItems = useMemo(() => {
    const total = rooms.length
    const available = rooms.filter((r) => r.status === 'Available').length
    const allocated = rooms.filter((r) => r.status === 'Allocated' || r.assignedSection).length
    const labs = rooms.filter((r) => /lab|workshop/i.test(r.roomType)).length

    return [
      { label: 'TOTAL', value: total, tone: 'default', active: !summaryFilter, onClick: () => openRoomSummary('total') },
      { label: 'AVAILABLE', value: available, tone: 'active', active: summaryFilter === 'available', onClick: () => openRoomSummary('available') },
      { label: 'ALLOCATED', value: allocated, tone: 'upcoming', active: summaryFilter === 'allocated', onClick: () => openRoomSummary('allocated') },
      { label: 'LABS', value: labs, tone: 'default', active: summaryFilter === 'labs', onClick: () => openRoomSummary('labs') },
    ]
  }, [rooms, summaryFilter])

  const savedBuildings = useMemo(() => [...new Set(rooms.map((room) => String(room.buildingBlock || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [rooms])
  const maxGeneratedFloors = 50
  const generationFloorLabel = (index) => {
    if (index === 0) return 'Ground Floor'
    const floor = index
    const lastTwo = floor % 100
    const suffix = lastTwo >= 11 && lastTwo <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[floor % 10] || 'th')
    return `${floor}${suffix} Floor`
  }
  const previewFloorCount = Math.min(maxGeneratedFloors, Math.max(0, Number(roomGeneration.floorCount) || 0))
  const previewFloorIndexes = previewFloorCount <= 2
    ? Array.from({ length: previewFloorCount }, (_, index) => index)
    : [0, previewFloorCount - 1]
  const capacityExceedsLimit = Number(roomGeneration.capacity) > 500
  const handleGenerateRooms = async (event) => {
    event.preventDefault()
    const block = roomGeneration.block.trim()
    const floorCount = Number(roomGeneration.floorCount)
    const roomsPerFloor = Number(roomGeneration.roomsPerFloor)
    const roomPrefix = roomGeneration.roomPrefix.trim().toUpperCase()
    const capacity = Number(roomGeneration.capacity)
    if (capacityExceedsLimit) return
    if (!block || !Number.isInteger(floorCount) || floorCount < 1 || floorCount > maxGeneratedFloors || !/^[A-Z0-9]{1,8}$/.test(roomPrefix) || !Number.isInteger(roomsPerFloor) || roomsPerFloor < 1 || roomsPerFloor > 99 || !Number.isInteger(capacity) || capacity < 1) {
      showError(`Review the block, floor count (1–${maxGeneratedFloors}), room prefix, rooms per floor (1–99), and capacity.`)
      return
    }
    const existingNumbers = new Set(rooms.filter((room) => String(room.buildingBlock || '').trim().toLowerCase() === block.toLowerCase()).map((room) => String(room.roomNumber).trim().toLowerCase()))
    const planned = []
    for (let floorIndex = 0; floorIndex < floorCount; floorIndex += 1) {
      const floorNumber = floorIndex + 1
      const floorLabel = generationFloorLabel(floorIndex)
      for (let offset = 0; offset < roomsPerFloor; offset += 1) {
        const roomNumber = `${roomPrefix}-${floorNumber * 100 + 1 + offset}`
        if (existingNumbers.has(roomNumber.toLowerCase())) continue
        planned.push({ roomNumber, roomName: `${roomGeneration.roomType} ${roomNumber}`, buildingBlock: block, floor: floorLabel, roomType: roomGeneration.roomType, capacity, department: 'General / Shared', status: 'Available', facilities: [], description: '' })
      }
    }
    if (!planned.length) return showError('All room numbers in this generation range already exist.')
    if (planned.length > 300) return showError('Generate up to 300 rooms at a time. Reduce the floors, divisions, or rooms per division.')
    setGeneratingRooms(true)
    let created = 0
    const failures = []
    try {
      for (const room of planned) {
        try { await roomService.createRoomPersisted(room); created += 1 } catch (error) { failures.push(`${room.roomNumber}: ${error?.message || 'save failed'}`) }
      }
      await loadRooms()
      if (failures.length) showError(`Created ${created} of ${planned.length} rooms. Failed: ${failures.slice(0, 3).join('; ')}${failures.length > 3 ? '…' : ''}`)
      else { showSuccess(`${created} rooms generated in ${block}.`); setShowRoomGenerator(false) }
    } finally {
      setGeneratingRooms(false)
    }
  }

  // Helper to generate section dropdown options without allowing double-allocation
  // Helper to generate section dropdown options without allowing double-allocation
  const getSectionDropdownOptions = (currentRoomId) => {
    // Collect sections already assigned to other rooms
    const otherAllocatedMap = new Map()
    rooms.forEach((r) => {
      if (r.id !== currentRoomId && !isLaboratoryRoom(r) && r.assignedSection) {
        const sectionId = r.sectionId ?? getRoomSection(r)?.id
        if (sectionId) otherAllocatedMap.set(String(sectionId), r.roomNumber)
      }
    })

    return sections
      .filter((s) => s.status !== 'Inactive' && s.status !== 0 && s.status !== false && s.isActive !== false)
      .map((s) => {
        const secId = s.sectionId ?? s.id
        const name = s.sectionName || s.name || `Section ${secId}`
        const code = s.sectionCode || s.code || ''
        const branch = s.branchName || s.branch || ''
        const course = s.courseName || s.course || ''
        const sem = s.semesterName || s.semester || (s.semesterNumber ? `Sem ${s.semesterNumber}` : '')
        const count = sectionStudentCountMap.get(String(secId)) || 0
        const allocatedRoomNum = secId ? otherAllocatedMap.get(String(secId)) : otherAllocatedMap.get(name.trim().toLowerCase())

        const details = [course, branch, sem].filter(Boolean).join(' - ')
        const isAlreadyAllocated = Boolean(allocatedRoomNum)

        return {
          id: String(secId || name),
          value: String(secId || name),
          name: isAlreadyAllocated
            ? `${name} ${code ? `(${code})` : ''} - ${details} [${count} Students] (Already Allocated to ${allocatedRoomNum})`
            : `${name} ${code ? `(${code})` : ''} - ${details} [${count} Students]`,
          code: details || 'Section',
          disabled: isAlreadyAllocated,
        }
      })
  }

  // Form Handlers
  const handleOpenCreate = () => navigate('/rooms-management/add')
  const initializeCreate = useCallback(() => {
    setCustomBuildingBlock(false)
    setCustomRoomType(false)
    setEditingRoom({
      id: '',
      roomNumber: '',
      roomName: '',
      buildingBlock: '',
      floor: '',
      roomType: '',
      capacity: '',
      facilities: [],
      department: 'General / Shared',
      status: '',
      assignedSection: '',
      sectionId: null,
      description: '',
    })
  }, [])

  const handleOpenEdit = (room) => navigate(`/rooms-management/${room.id}/edit`)
  const initializeEdit = useCallback((room) => {
    setCustomBuildingBlock(Boolean(room.buildingBlock && !BUILDING_BLOCKS.includes(room.buildingBlock)))
    setCustomRoomType(Boolean(room.roomType && !ROOM_TYPES.includes(room.roomType)))
    const foundSec = getRoomSection(room)
    setEditingRoom({
      ...room,
      sectionId: foundSec ? (foundSec.sectionId ?? foundSec.id) : (room.sectionId || null),
      facilities: Array.isArray(room.facilities) ? [...room.facilities] : [],
    })
  }, [getRoomSection])

  useEffect(() => {
    if (!formMode || editingRoom) return
    if (!roomId) initializeCreate()
    else if (roomsLoaded) {
      const room = rooms.find(item => String(item.id) === String(roomId))
      if (room) initializeEdit(room)
    }
  }, [formMode, roomId, roomsLoaded, rooms, editingRoom, initializeCreate, initializeEdit])

  const handleToggleFacility = (facility) => {
    setEditingRoom((prev) => {
      if (!prev) return prev
      const current = prev.facilities || []
      const exists = current.includes(facility)
      return {
        ...prev,
        facilities: exists ? current.filter((f) => f !== facility) : [...current, facility],
      }
    })
  }

  const handleSaveRoom = async (e) => {
    e.preventDefault()
    if (saving) return
    if (!editingRoom.capacity || roomCapacityError) return showError(roomCapacityError || 'Please enter a seating capacity between 1 and 60.')
    if (!editingRoom.buildingBlock?.trim()) return showError(customBuildingBlock ? 'Please enter the building block.' : 'Please select a building block.')
    if (!editingRoom.floor) return showError('Please select a floor.')
    if (!editingRoom.roomType?.trim()) return showError(customRoomType ? 'Please enter the room type.' : 'Please select a room type.')
    if (!editingRoom.status) return showError('Please select room availability status.')

    const roomToSave = editingRoom.id ? editingRoom : (() => {
      const existingCodes = new Set(rooms.map(room => String(room.roomNumber || '').trim().toUpperCase()))
      let sequence = 1
      let roomNumber = ''
      do {
        roomNumber = `ROOM-${String(sequence).padStart(3, '0')}`
        sequence += 1
      } while (existingCodes.has(roomNumber))
      const suffix = String(sequence - 1).padStart(3, '0')
      return { ...editingRoom, roomNumber, roomName: `${editingRoom.roomType} ${suffix}` }
    })()

    // Rule 1: Prevent double allocation of the same section to multiple rooms
    if (editingRoom.assignedSection) {
      const conflictRoom = rooms.find(
        (r) => r.id !== editingRoom.id && !isLaboratoryRoom(r) && (editingRoom.sectionId && String(r.sectionId ?? getRoomSection(r)?.id) === String(editingRoom.sectionId))
      )
      if (conflictRoom) {
        return showError(
          `Cannot allocate section "${editingRoom.assignedSection}": It is already assigned to room "${conflictRoom.roomNumber} (${conflictRoom.roomName})". A section can only have one assigned classroom.`
        )
      }
    }

    // Rule 2: Cannot set room to Inactive/Maintenance if assigned section has active enrolled students
    if (editingRoom.assignedSection && (editingRoom.status === 'Inactive' || editingRoom.status === 'Maintenance')) {
      const studentCount = getRoomStudentCount(editingRoom)
      if (studentCount > 0) {
        return showError(
          `Cannot deactivate room: Section "${editingRoom.assignedSection}" currently has ${studentCount} enrolled student${studentCount === 1 ? '' : 's'}. Please reallocate or transfer the section first.`
        )
      }
    }

    setSaving(true)
    try {
      let savedRoom = null
      if (editingRoom.id) {
        savedRoom = await roomService.updateRoomPersisted(editingRoom.id, roomToSave)
      } else {
        savedRoom = isLaboratoryRoom(roomToSave) ? await roomService.createRoomPersisted(roomToSave) : await roomService.createRoom(roomToSave)
      }

      const targetRoomId = savedRoom?.classroomId || savedRoom?.id || editingRoom.id
      if (editingRoom.sectionId) {
        const secId = Number(editingRoom.sectionId)
        if (secId > 0) {
          try {
            await roomService.allocateRoom(targetRoomId, editingRoom.assignedSection, secId)
          } catch (allocErr) {
            console.warn('Room saved, but section allocation API fallback:', allocErr)
          }
        }
      }

      showSuccess(`Room "${roomToSave.roomNumber}" saved successfully.`)
      await loadRooms()
      closeForm()
    } catch (err) {
      showError(err.message || 'Failed to save room.')
    } finally {
      setSaving(false)
    }
  }

  // Delete Room via Modal
  const handleConfirmDeleteRoom = async () => {
    if (!deletingRoom) return
    if (deletingRoom.labSections?.length) return showError('Clear laboratory section allocations before deleting.')
    if (pendingSectionByRoom.get(deletingRoom.id)) return showError('Remove the room from its section before deleting it.')
    if (deletingRoom.assignedSection && deletingRoom.assignedSection.trim()) {
      const studentCount = getRoomStudentCount(deletingRoom)
      return showError(
        `Cannot delete room "${deletingRoom.roomNumber}": Section "${deletingRoom.assignedSection}" is currently allocated to this room${studentCount > 0 ? ` (${studentCount} students)` : ''}. Please deallocate or transfer the section first.`
      )
    }
    try {
      const targetRoomId = deletingRoom.classroomId || deletingRoom.id
      await roomService.deleteRoom(targetRoomId)
      setDeletingRoom(null)
      await loadRooms()
      showSuccess(`Room "${deletingRoom.roomNumber} - ${deletingRoom.roomName}" deleted successfully.`)
    } catch (err) {
      showError(err.message || 'Failed to delete room.')
    }
  }

  // Quick Allocation Handlers
  const handleOpenAllocate = async (room) => {
    setAllocatingRoom(room)
    setLabReady(false)
    setLabAllocationError('')
    setLabCandidates([])
    setLabSectionIds([])
    if (isLaboratoryRoom(room)) {
      setAllocationBusy(true)
      try {
        const fresh = await roomService.getRoomPersisted(room.classroomId || room.id)
        if (!isLaboratoryRoom(fresh)) {
          // The list/cache can contain an older room type. Use the persisted
          // record so the modal cannot show a laboratory workflow for a
          // normal classroom.
          setAllocatingRoom(fresh)
          const foundSec = getRoomSection(fresh)
          const secIdVal = foundSec ? (foundSec.sectionId ?? foundSec.id) : (fresh.sectionId || '')
          setSelectedSectionId(secIdVal ? String(secIdVal) : '')
          return
        }
        const candidates = await sectionApi.getAll()
        if (!Array.isArray(candidates)) throw new Error('Section details are unavailable. Reopen the room.')
        const selected = [...fresh.labSections.map(x => String(x.sectionId ?? x.SectionId)), ...(fresh.sectionId ? [String(fresh.sectionId)] : [])]
        setLabSectionIds([...new Set(selected)])
        setLabCandidates(candidates.filter(sec => {
          const secId = Number(sec.sectionId ?? sec.id)
          const campus = sec.campusId ?? sec.CampusId
          const college = sec.collegeId ?? sec.CollegeId
          return Number.isSafeInteger(secId) && secId > 0 && !['inactive','0','false'].includes(String(sec.status).toLowerCase()) && sec.isActive !== false && !sec.isArchived &&
            (!college || String(college) === String(fresh.collegeId || readSelectedCollegeId())) &&
            (!fresh.campusId || !campus || String(campus) === String(fresh.campusId))
        }))
        setAllocatingRoom(fresh)
        setLabReady(true)
      } catch (err) { setLabAllocationError(err.message || 'Unable to load shared-room allocations.') }
      finally { setAllocationBusy(false) }
      return
    }
    const foundSec = getRoomSection(room)
    const secIdVal = foundSec ? (foundSec.sectionId ?? foundSec.id) : (room.sectionId || '')
    setSelectedSectionId(secIdVal ? String(secIdVal) : '')
  }

  const handleSaveAllocation = async (e) => {
    e.preventDefault()
    if (!allocatingRoom) return

    const targetRoomId = allocatingRoom.classroomId || allocatingRoom.id
    if (isLaboratoryRoom(allocatingRoom)) {
      if (!labReady || allocationBusy) return
      setLabAllocationError('')
      setAllocationBusy(true)
      try {
        const saved = await roomService.allocateLabSections(targetRoomId, labSectionIds)
        setRooms(old => old.map(room => room.id === saved.id ? saved : room))
        showSuccess(`${saved.labSections.length} section(s) allocated to ${saved.roomNumber}.`)
        setAllocatingRoom(null)
        await loadRooms()
      } catch (err) { setLabAllocationError(err.message || 'Failed to save laboratory allocations.') }
      finally { setAllocationBusy(false) }
      return
    }

    if (!selectedSectionId) {
      try {
        await roomService.allocateRoom(targetRoomId, '', null)
        showSuccess(`Room "${allocatingRoom.roomNumber}" is now unallocated and available.`)
        setAllocatingRoom(null)
        await loadRooms()
      } catch (err) {
        showError(err.message || 'Failed to update section allocation.')
      }
      return
    }

    const secObj = sections.find((s) => String(s.sectionId ?? s.id) === String(selectedSectionId) || String(s.sectionName || s.name) === String(selectedSectionId))
    const secId = Number(secObj?.sectionId ?? secObj?.id ?? selectedSectionId)
    const secName = secObj?.sectionName || secObj?.name || `Section ${secId}`

    if (!secId || isNaN(secId) || secId <= 0) {
      return showError('A valid section ID is required.')
    }

    // Rule: Prevent double allocation of the same section to multiple rooms
    const conflictRoom = rooms.find(
      (r) => r.id !== allocatingRoom.id && !isLaboratoryRoom(r) && Number(r.sectionId ?? getRoomSection(r)?.id) === secId
    )
    if (conflictRoom) {
      return showError(
        `Section "${secName}" is already allocated to Room "${conflictRoom.roomNumber} (${conflictRoom.roomName})". Please choose an unallocated section.`
      )
    }

    try {
      await roomService.allocateRoom(targetRoomId, secName, secId)
      showSuccess(`Room "${allocatingRoom.roomNumber}" allocated to "${secName}".`)
      setAllocatingRoom(null)
      await loadRooms()
    } catch (err) {
      showError(err.message || 'Failed to update section allocation.')
    }
  }

  // Deallocate Room via Modal
  const handleConfirmDeallocate = async () => {
    if (!deallocatingRoom) return
    try {
      const targetRoomId = deallocatingRoom.classroomId || deallocatingRoom.id
      await roomService.allocateRoom(targetRoomId, '', null)
      showSuccess(`Room "${deallocatingRoom.roomNumber}" is now unallocated and available.`)
      setDeallocatingRoom(null)
      await loadRooms()
    } catch (err) {
      showError(err.message || 'Failed to free room.')
    }
  }

  const clearFilters = () => {
    setQuery('')
    setTypeFilter('')
    setBlockFilter('')
    setFloorFilter('')
    setStatusFilter('')
    setSummaryFilter('')
  }

  const getRoomIcon = (type) => {
    const t = String(type || '').toLowerCase()
    if (t.includes('computer') || t.includes('computing')) return FiMonitor
    if (t.includes('electronic') || t.includes('dsp') || t.includes('vlsi')) return FiCpu
    if (t.includes('lab') || t.includes('workshop')) return FiLayers
    if (t.includes('staff')) return FiUsers
    if (t.includes('seminar') || t.includes('auditorium')) return FiBookmark
    if (t.includes('lecture') || t.includes('tutorial') || t.includes('drawing')) return FiBookOpen
    return FiHome
  }

  const getRoomTypeTagClass = type => {
    const t = normalizeRoomType(type)
    if (t.includes('lab')) return 'is-lab'
    if (t.includes('workshop')) return 'is-workshop'
    if (t.includes('seminar')) return 'is-seminar'
    if (t.includes('auditorium') || t.includes('lecture hall')) return 'is-hall'
    if (t.includes('staff')) return 'is-staff'
    if (t.includes('tutorial') || t.includes('drawing')) return 'is-special'
    if (t.includes('classroom')) return 'is-class'
    return 'is-other'
  }

  const isDetailsView = viewMode || (Boolean(roomId) && !formMode)
  const targetRoom = isDetailsView
    ? (rooms.find((r) => String(r.id) === String(roomId) || String(r.classroomId) === String(roomId)) || viewingRoom)
    : viewingRoom

  if (isDetailsView) {
    const RoomIcon = getRoomIcon(targetRoom?.roomType)
    const assignedStudentsCount = getRoomStudentCount(targetRoom)
    const sectionMeta = getRoomSection(targetRoom)

    return (
      <DashboardLayout>
        <div className="rooms-page cm-profile-view" data-export-record>
          {/* Top Actions Bar */}
          <div className="cm-profile-top-bar">
            {targetRoom && (
              <ExportMenu
                mode="single"
                title={`Room Details - ${targetRoom.roomNumber}`}
                filename={`room_${targetRoom.roomNumber}`}
                rows={[targetRoom]}
                columns={roomExportColumns}
              />
            )}
            <button
              type="button"
              className="cm-button secondary"
              onClick={() => navigate('/rooms-management')}
            >
              &larr; Back
            </button>
            {targetRoom && (
              <button
                type="button"
                className="rooms-submit-btn"
                onClick={() => handleOpenEdit(targetRoom)}
              >
                <FiEdit2 /> Edit Room
              </button>
            )}
          </div>

          {!targetRoom ? (
            <div className="erp-directory-card" style={{ padding: '40px' }}>
              <EmptyState
                icon={FiGrid}
                title={roomsLoaded ? 'Room Not Found' : 'Loading Room Details...'}
                description={roomsLoaded ? 'The requested classroom record does not exist in the spatial directory.' : 'Retrieving classroom information from campus directory...'}
              />
            </div>
          ) : (
            <article className="cm-profile-card">
              {/* Hero Banner with Lavender Palette & Gold Emblem */}
              <div className="cm-profile-banner">
                <div className="cm-profile-avatar-wrap">
                  <div className="cm-profile-placeholder">
                    <RoomIcon />
                  </div>
                </div>
                <div className="cm-profile-header-info">
                  <div className="cm-profile-badges">
                    <span className="cm-badge cm-badge-code">ROOM {targetRoom.roomNumber}</span>
                    <span className="cm-badge cm-badge-type">{targetRoom.roomType}</span>
                    <StatusBadge status={targetRoom.status} />
                  </div>
                  <h1 className="cm-profile-title">{targetRoom.roomNumber} - {targetRoom.roomName}</h1>
                  <p className="cm-profile-subtitle">
                    {[targetRoom.buildingBlock, targetRoom.floor, targetRoom.department || 'General / Shared Campus Facility'].filter(Boolean).join(' - ')}
                  </p>
                </div>
              </div>

              {/* Metric Summary Cards Bar */}
              <div className="rooms-detail-summary-bar">
                <div className="rooms-detail-metric-card">
                  <div className="metric-icon-box is-lavender">
                    <FiUsers />
                  </div>
                  <div>
                    <span className="metric-label">SEATING CAPACITY</span>
                    <strong className="metric-val">{targetRoom.capacity} Students</strong>
                  </div>
                </div>
                <div className="rooms-detail-metric-card">
                  <div className="metric-icon-box is-amber">
                    <FiLink />
                  </div>
                  <div>
                    <span className="metric-label">ALLOCATED SECTION</span>
                    <strong className="metric-val">{isLaboratoryRoom(targetRoom) ? `${targetRoom.labSections?.length || 0} eligible sections` : targetRoom.assignedSection || 'None (Available)'}</strong>
                  </div>
                </div>
                <div className="rooms-detail-metric-card">
                  <div className="metric-icon-box is-emerald">
                    <FiCheckCircle />
                  </div>
                  <div>
                    <span className="metric-label">ENROLLED STUDENTS</span>
                    <strong className="metric-val">{assignedStudentsCount} Enrolled</strong>
                  </div>
                </div>
                <div className="rooms-detail-metric-card">
                  <div className="metric-icon-box is-indigo">
                    <FiLayers />
                  </div>
                  <div>
                    <span className="metric-label">FACILITIES EQUIPPED</span>
                    <strong className="metric-val">{targetRoom.facilities?.length || 0} Amenities</strong>
                  </div>
                </div>
              </div>

              {/* Information Panels Grid */}
              <div className="cm-profile-grid" style={{ padding: '24px' }}>
                {/* 1. Spatial & Location Details */}
                <InfoCard
                  icon={FiHome}
                  title="Spatial & Location Details"
                  rows={[
                    ['Room Code / Number', targetRoom.roomNumber],
                    ['Display Name', targetRoom.roomName],
                    ['Room Classification', targetRoom.roomType],
                    ['Building Block', targetRoom.buildingBlock],
                    ['Floor Level', targetRoom.floor],
                    ['Managing Department', targetRoom.department || 'General / Shared'],
                    ['Seating Capacity', `${targetRoom.capacity} Seats`],
                    ['Operational Status', targetRoom.status],
                  ]}
                />

                {/* 2. Academic Section Allocation */}
                <section className="cm-info-card sa-detail-panel sa-modern-panel erp-view-section">
                  <div className="cm-info-card-header sa-panel-header">
                    <div className="sa-panel-title-wrap">
                      <span className="sa-panel-icon"><FiLink aria-hidden="true" /></span>
                      <h2>Academic Section Allocation</h2>
                    </div>
                    <span className="sa-card-count-badge">
                      {isLaboratoryRoom(targetRoom) ? `${targetRoom.labSections?.length || 0} eligible sections` : targetRoom.assignedSection ? 'Allocated' : 'Unallocated'}
                    </span>
                  </div>

                  <div className="cm-info-rows sa-detail-kv-grid erp-view-grid">
                    <div className="cm-info-row sa-kv-cell erp-view-field">
                      <span className="cm-info-label sa-kv-label erp-view-label">Assigned Section</span>
                      <strong className="cm-info-val sa-kv-val erp-view-value">
                        {isLaboratoryRoom(targetRoom) ? (
                          <span>{(targetRoom.labSections || []).map(sec => sec.sectionCode || sec.sectionName).join(', ') || 'No eligible sections'}</span>
                        ) : targetRoom.assignedSection ? (
                          <span className="rooms-allocated-badge" style={{ fontSize: '13px', padding: '4px 10px' }}>
                            <FiCheckCircle /> {targetRoom.assignedSection}
                          </span>
                        ) : (
                          <span style={{ color: '#64748B' }}>None (Available for allocation)</span>
                        )}
                      </strong>
                    </div>

                    {sectionMeta?.metaStr && (
                      <div className="cm-info-row sa-kv-cell erp-view-field">
                        <span className="cm-info-label sa-kv-label erp-view-label">Academic Program Mapping</span>
                        <strong className="cm-info-val sa-kv-val erp-view-value">{sectionMeta.metaStr}</strong>
                      </div>
                    )}

                    <div className="cm-info-row sa-kv-cell erp-view-field">
                      <span className="cm-info-label sa-kv-label erp-view-label">Active Enrolled Students</span>
                      <strong className="cm-info-val sa-kv-val erp-view-value">
                        {assignedStudentsCount > 0 ? (
                          <span className="rooms-student-count-chip" style={{ fontSize: '12px', padding: '3px 10px' }}>
                            <FiUsers /> {assignedStudentsCount} Enrolled Students
                          </span>
                        ) : (
                          '0 Students'
                        )}
                      </strong>
                    </div>

                    <div className="cm-info-row sa-kv-cell erp-view-field">
                      <span className="cm-info-label sa-kv-label erp-view-label">Allocation Actions</span>
                      <div className="cm-info-val sa-kv-val erp-view-value" style={{ marginTop: '4px' }}>
                        {isLaboratoryRoom(targetRoom) ? (
                          <div className="rooms-allocated-details">
                            <span>{(targetRoom.labSections || []).map(sec => sec.sectionCode || sec.sectionName).join(', ') || 'No eligible sections'}</span>
                            <div className="rooms-lab-actions">
                              <button type="button" className="rooms-lab-action-btn" aria-haspopup="dialog" onClick={() => handleOpenAllocate(targetRoom)}><FiLink aria-hidden="true" /> Manage Sections</button>
                              <LabSubjectMappings key={targetRoom.classroomId ?? targetRoom.id} room={targetRoom} />
                            </div>
                          </div>
                        ) : targetRoom.assignedSection ? (
                          <button
                            type="button"
                            className="rooms-deallocate-link"
                            onClick={() => setDeallocatingRoom(targetRoom)}
                            style={{ fontSize: '12px', padding: '6px 14px', borderRadius: '8px' }}
                          >
                            <FiUnlock /> Free / Deallocate Room
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="rooms-allocate-action-btn"
                            onClick={() => handleOpenAllocate(targetRoom)}
                            style={{ fontSize: '12px', padding: '6px 14px', borderRadius: '8px' }}
                          >
                            <FiLink /> Allocate Class Section
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </section>

                {/* 3. Equipped Facilities & Amenities */}
                <section className="cm-info-card sa-detail-panel sa-modern-panel erp-view-section" style={{ gridColumn: '1 / -1' }}>
                  <div className="cm-info-card-header sa-panel-header">
                    <div className="sa-panel-title-wrap">
                      <span className="sa-panel-icon"><FiCheckCircle aria-hidden="true" /></span>
                      <h2>Equipped Facilities & Amenities</h2>
                    </div>
                    <span className="sa-card-count-badge">
                      {targetRoom.facilities?.length || 0} Equipped
                    </span>
                  </div>

                  <div style={{ padding: '16px 20px' }}>
                    {targetRoom.facilities && targetRoom.facilities.length > 0 ? (
                      <div className="facility-tags-list" style={{ gap: '10px' }}>
                        {targetRoom.facilities.map((f) => (
                          <span key={f} className="facility-tag-item" style={{ fontSize: '13px', padding: '6px 14px', borderRadius: '8px' }}>
                            <FiCheckCircle /> {f}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p style={{ margin: 0, color: '#64748B', fontSize: '13px' }}>
                        No specific facilities or special equipment tagged for this classroom.
                      </p>
                    )}
                  </div>
                </section>

                {/* 4. Description & Remarks */}
                {targetRoom.description && (
                  <section className="cm-info-card sa-detail-panel sa-modern-panel erp-view-section" style={{ gridColumn: '1 / -1' }}>
                    <div className="cm-info-card-header sa-panel-header">
                      <div className="sa-panel-title-wrap">
                        <span className="sa-panel-icon"><FiInfo aria-hidden="true" /></span>
                        <h2>Room Remarks & Equipment Notes</h2>
                      </div>
                    </div>
                    <div style={{ padding: '16px 20px' }}>
                      <p style={{ margin: 0, fontSize: '13.5px', color: '#334155', lineHeight: 1.6, background: '#F8FAFC', padding: '12px 16px', borderRadius: '10px', border: '1px solid #E2E8F0' }}>
                        {targetRoom.description}
                      </p>
                    </div>
                  </section>
                )}
              </div>
            </article>
          )}

          {/* Quick Allocate Modal */}
          {allocatingRoom && (
            <div className="rooms-modal-backdrop" onClick={() => { if (!allocationBusy) setAllocatingRoom(null) }}>
              <div className="rooms-modal-card rooms-allocate-modal" onClick={(e) => e.stopPropagation()}>
                <div className="rooms-modal-header">
                  <div className="rooms-modal-header-icon">
                    <FiLink />
                  </div>
                  <div>
                    <h3 className="rooms-modal-title">{isLaboratoryRoom(allocatingRoom) ? 'Allocate Sections to Shared Facility' : 'Allocate Section to Room'}</h3>
                    <p className="rooms-modal-subtitle">
                      {isLaboratoryRoom(allocatingRoom) ? 'Select all sections eligible to use this facility at different periods.' : `Assign ${allocatingRoom.roomNumber} (${allocatingRoom.roomName}) to a B.Tech class section.`}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="rooms-modal-close"
                    onClick={() => { if (!allocationBusy) setAllocatingRoom(null) }}
                  >
                    <FiX />
                  </button>
                </div>

                <form onSubmit={handleSaveAllocation}>
                  <div className="rooms-modal-body">
                    <div className="rooms-room-preview-box">
                      <div className="rooms-preview-left">
                        <span className="room-code-badge">{allocatingRoom.roomNumber}</span>
                        <strong>{allocatingRoom.roomName}</strong>
                      </div>
                      <div className="room-preview-meta">
                        <span>{allocatingRoom.buildingBlock} | {allocatingRoom.floor}</span>
                        <span><FiUsers /> Capacity: {allocatingRoom.capacity} Seats</span>
                      </div>
                    </div>

                    <div className="rooms-form-group" style={{ marginTop: '16px' }}>
                      {isLaboratoryRoom(allocatingRoom) ? (
                        <div>
                          {labAllocationError && <p role="alert">{labAllocationError}</p>}
                          {labReady ? (
                            <LabSectionPicker candidates={labCandidates} selectedIds={labSectionIds} setSelectedIds={setLabSectionIds} busy={allocationBusy} />
                          ) : allocationBusy && <p role="status">Loading sections…</p>}
                        </div>
                      ) : (<> <label>Select Section to Allocate</label>
                      <SearchableSelect
                        label="Section"
                        value={selectedSectionId}
                        options={[
                          { id: '', value: '', name: '- None (Leave Available / Unallocated) -', code: 'Free Room' },
                          ...getSectionDropdownOptions(allocatingRoom.id),
                        ]}
                        onChange={(value) => setSelectedSectionId(value)}
                        placeholder="Select an unallocated class section..."
                        searchPlaceholder="Search section, course, or branch..."
                        noOptionsMessage="No matching sections available."
                      /> </>)}
                    </div>
                  </div>

                  <div className="rooms-modal-footer">
                    <button
                      type="button"
                      className="rooms-cancel-btn"
                      onClick={() => { if (!allocationBusy) setAllocatingRoom(null) }}
                    >
                      Cancel
                    </button>
                    <button type="submit" className="rooms-submit-btn" disabled={allocationBusy || (isLaboratoryRoom(allocatingRoom) && !labReady)}>
                      <FiCheck /> {allocationBusy ? 'Saving / Loading…' : 'Confirm Allocation'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Delete confirmation modal */}
          {deletingRoom && (() => {
            const studentCount = getRoomStudentCount(deletingRoom)
            const hasAssignedSection = Boolean(deletingRoom.assignedSection && deletingRoom.assignedSection.trim())
            const isBlocked = hasAssignedSection
            return (
              <div className="rooms-modal-backdrop" onClick={() => setDeletingRoom(null)}>
                <div className="rooms-modal-card rooms-confirm-modal" onClick={(e) => e.stopPropagation()}>
                  <div className="rooms-modal-header delete-header">
                    <div className="rooms-modal-header-icon delete-icon">
                      <FiTrash2 />
                    </div>
                    <div>
                      <h3 className="rooms-modal-title">{isBlocked ? 'Deletion Blocked' : 'Delete Room Confirmation'}</h3>
                      <p className="rooms-modal-subtitle">
                        Campus spatial directory deletion governance.
                      </p>
                    </div>
                    <button
                      type="button"
                      className="rooms-modal-close"
                      onClick={() => setDeletingRoom(null)}
                    >
                      <FiX />
                    </button>
                  </div>

                  <div className="rooms-modal-body">
                    <div className="rooms-confirm-box">
                      <div className="rooms-confirm-room-info">
                        <span className="room-code-badge">{deletingRoom.roomNumber}</span>
                        <div>
                          <strong>{deletingRoom.roomName}</strong>
                          <p>{deletingRoom.buildingBlock} | {deletingRoom.floor} | {deletingRoom.roomType}</p>
                        </div>
                      </div>

                      {deletingRoom.assignedSection && (
                        <div className="rooms-confirm-section-tag">
                          <span>Allocated Section:</span>
                          <strong>
                            <FiCheckCircle /> {deletingRoom.assignedSection}
                            {studentCount > 0 ? (
                              <span className="rooms-student-count-chip">
                                <FiUsers /> {studentCount} Enrolled
                              </span>
                            ) : (
                              <span style={{ fontSize: '11.5px', color: '#64748B', fontWeight: 600, marginLeft: '6px' }}>
                                (Assigned Section)
                              </span>
                            )}
                          </strong>
                        </div>
                      )}
                    </div>

                    {isBlocked ? (
                      <div className="rooms-confirm-blocked-banner">
                        <div className="rooms-blocked-icon-box">
                          <FiSlash className="blocked-icon" />
                        </div>
                        <div className="rooms-blocked-text-content">
                          <strong>Deletion Blocked by Academic Governance</strong>
                          <p>
                            Room <strong>"{deletingRoom.roomName}"</strong> is currently allocated to Section <strong>"{deletingRoom.assignedSection}"</strong>{studentCount > 0 ? ` with ${studentCount} active enrolled student${studentCount === 1 ? '' : 's'}` : ''}.
                            You cannot delete this room while a section is allocated. Please deallocate or transfer the section to another room first.
                          </p>
                        </div>
                      </div>
                    ) : (
                      <p className="rooms-confirm-text">
                        Are you sure you want to permanently delete room <strong>"{deletingRoom.roomName}"</strong> ({deletingRoom.roomNumber})? This action cannot be undone.
                      </p>
                    )}
                  </div>

                  <div className="rooms-modal-footer">
                    <button
                      type="button"
                      className="rooms-cancel-btn"
                      onClick={() => setDeletingRoom(null)}
                    >
                      {isBlocked ? 'Close' : 'Cancel'}
                    </button>
                    {isBlocked ? (
                      <button
                        type="button"
                        className="rooms-submit-btn"
                        onClick={() => {
                          const target = deletingRoom
                          setDeletingRoom(null)
                          handleOpenDeallocate(target)
                        }}
                      >
                        <FiUnlock /> Deallocate Section First
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="rooms-submit-btn is-delete-confirm"
                        title="Delete Room"
                        onClick={async () => {
                          await handleConfirmDeleteRoom()
                          navigate('/rooms-management')
                        }}
                      >
                        <FiTrash2 /> Confirm & Delete Room
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )
          })()}

          {/* Deallocate confirmation modal */}
          {deallocatingRoom && (() => {
            const studentCount = getRoomStudentCount(deallocatingRoom)
            return (
              <div className="rooms-modal-backdrop" onClick={() => setDeallocatingRoom(null)}>
                <div className="rooms-modal-card rooms-confirm-modal" onClick={(e) => e.stopPropagation()}>
                  <div className="rooms-modal-header">
                    <div className="rooms-modal-header-icon">
                      <FiUnlock />
                    </div>
                    <div>
                      <h3 className="rooms-modal-title">Free / Deallocate Room</h3>
                      <p className="rooms-modal-subtitle">
                        Release the assigned class section from this room.
                      </p>
                    </div>
                    <button
                      type="button"
                      className="rooms-modal-close"
                      onClick={() => setDeallocatingRoom(null)}
                    >
                      <FiX />
                    </button>
                  </div>

                  <div className="rooms-modal-body">
                    <div className="rooms-confirm-box">
                      <div className="rooms-confirm-room-info">
                        <span className="room-code-badge">{deallocatingRoom.roomNumber}</span>
                        <div>
                          <strong>{deallocatingRoom.roomName}</strong>
                          <p>{deallocatingRoom.buildingBlock} | {deallocatingRoom.floor}</p>
                        </div>
                      </div>
                      <div className="rooms-confirm-section-tag">
                        <span>Currently Assigned to:</span>
                        <strong>
                          <FiCheckCircle /> {deallocatingRoom.assignedSection}
                          {studentCount > 0 && (
                            <span className="rooms-student-count-chip">
                              <FiUsers /> {studentCount} Students
                            </span>
                          )}
                        </strong>
                      </div>
                    </div>

                    {studentCount > 0 && (
                      <div className="rooms-confirm-warning" style={{ marginTop: '12px' }}>
                        <FiAlertTriangle />
                        <span>
                          Notice: <strong>{studentCount} students</strong> are currently taking classes in this section. Freeing the room will leave this section without a designated classroom until a new room is allocated.
                        </span>
                      </div>
                    )}

                    <p className="rooms-confirm-text">
                      Are you sure you want to free room <strong>{deallocatingRoom.roomNumber}</strong> from <strong>{deallocatingRoom.assignedSection}</strong>? The room status will return to Available.
                    </p>
                  </div>

                  <div className="rooms-modal-footer">
                    <button
                      type="button"
                      className="rooms-cancel-btn"
                      onClick={() => setDeallocatingRoom(null)}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="rooms-submit-btn"
                      onClick={handleConfirmDeallocate}
                    >
                      <FiUnlock /> Confirm & Free Room
                    </button>
                  </div>
                </div>
              </div>
            )
          })()}
        </div>
      </DashboardLayout>
    )
  }

  if (formMode) return (
    <DashboardLayout>
      <div className="rooms-page">
        <ViewDialog
          title={roomId ? 'Edit Room / Classroom' : 'Add Room / Classroom'}
          subtitle="Set room details, seating, and available equipment."
          icon={FiGrid}
          maxWidth="820px"
          showExport={false}
          busy={saving}
          className="rooms-compact-dialog"
          onClose={closeForm}
          footerContent={<><button type="button" className="erp-btn erp-btn--secondary" onClick={closeForm} disabled={saving}>Cancel</button><button type="submit" form="room-editor-form" className="erp-btn erp-btn--primary" disabled={saving}>{saving ? 'Saving...' : editingRoom?.id ? 'Save Changes' : 'Create Room'}</button></>}
        >
        {!editingRoom ? <EmptyState title={roomsLoaded ? 'Room not found' : 'Loading room...'} /> : (
              <form id="room-editor-form" className="rooms-compact-form" onSubmit={handleSaveRoom}>
                <div className="rooms-modal-body">
                    <div className="rooms-form-grid">
                      <div className="rooms-form-group">
                        <label>Room Type <span className="req-mark">*</span></label>
                        <SearchableSelect label="Room Type" value={customRoomType ? '__other__' : editingRoom.roomType} options={[...ROOM_TYPES, { value: '__other__', label: 'Others' }]} placeholder="Select Room Type" searchPlaceholder="Search room types..." noOptionsMessage="No matching room types. Select Others to enter a custom type." onChange={(value) => {
                          const other = value === '__other__'
                          setCustomRoomType(other)
                          setEditingRoom({ ...editingRoom, roomType: other ? '' : value })
                        }} required />
                      </div>
                      {customRoomType && <div className="rooms-form-group">
                        <label htmlFor="other-room-type">Other Room Type <span className="req-mark">*</span></label>
                        <input id="other-room-type" className="rooms-input" type="text" value={editingRoom.roomType} onChange={(e) => setEditingRoom({ ...editingRoom, roomType: e.target.value })} onBlur={() => setEditingRoom((room) => ({ ...room, roomType: room.roomType.trim() }))} placeholder="Enter room type" required />
                      </div>}
                      <div className="rooms-form-group">
                        <label>Building Block <span className="req-mark">*</span></label>
                        <SearchableSelect label="Building Block" value={customBuildingBlock ? '__other__' : editingRoom.buildingBlock} options={[...new Set([...BUILDING_BLOCKS, ...savedBuildings]), { value: '__other__', label: 'Others' }]} placeholder="Select Building Block" searchPlaceholder="Search building blocks..." noOptionsMessage="No matching building blocks. Clear the search and select Others to enter a custom block." onChange={(value) => {
                          const other = value === '__other__'
                          setCustomBuildingBlock(other)
                          setEditingRoom({ ...editingRoom, buildingBlock: other ? '' : value })
                        }} required />
                      </div>
                      {customBuildingBlock && <div className="rooms-form-group">
                        <label htmlFor="other-building-block">Other Building Block <span className="req-mark">*</span></label>
                        <input id="other-building-block" className="rooms-input" type="text" value={editingRoom.buildingBlock} onChange={(e) => setEditingRoom({ ...editingRoom, buildingBlock: e.target.value })} onBlur={() => setEditingRoom((room) => ({ ...room, buildingBlock: room.buildingBlock.trim() }))} placeholder="Enter building block" required />
                      </div>}
                      <div className="rooms-form-group">
                        <label>Floor <span className="req-mark">*</span></label>
                        <ProjectSelect className="rooms-select" value={editingRoom.floor} onChange={(e) => setEditingRoom({ ...editingRoom, floor: e.target.value })} required>
                          <option value="" disabled>Select Floor</option>
                          {FLOORS.map((f) => <option key={f} value={f}>{f}</option>)}
                        </ProjectSelect>
                      </div>
                      <div className="rooms-form-group">
                        <label>Seating Capacity <span className="req-mark">*</span></label>
                        <div className="rooms-capacity-input"><input type="number" min="1" max="60" step="1" className="rooms-input" placeholder="e.g. 60" value={editingRoom.capacity} aria-invalid={Boolean(roomCapacityError)} aria-describedby={roomCapacityError ? 'room-capacity-error' : undefined} onChange={(e) => setEditingRoom({ ...editingRoom, capacity: e.target.value === '' ? '' : Number(e.target.value) })} required /><span>seats</span></div>
                        {roomCapacityError && <small id="room-capacity-error" className="cm-field-error" role="alert">{roomCapacityError}</small>}
                      </div>
                      <div className="rooms-form-group">
                        <label>Availability Status <span className="req-mark">*</span></label>
                        <ProjectSelect className="rooms-select" value={editingRoom.status} onChange={(e) => setEditingRoom({ ...editingRoom, status: e.target.value })} required>
                          <option value="" disabled>Select Availability Status</option>
                          <option value="Available">Available</option>
                          <option value="Allocated">Allocated</option>
                          <option value="Maintenance">Maintenance</option>
                          <option value="Inactive">Inactive</option>
                        </ProjectSelect>
                      </div>
                    </div>
                    <fieldset className="rooms-form-group rooms-equipment-group">
                    <legend>Facilities & equipment</legend>
                    <div className="rooms-facilities-picker">
                      {ROOM_FACILITIES.map((facility) => {
                        const isSelected = editingRoom.facilities?.includes(facility)
                        return <button type="button" key={facility} className={`facility-chip-btn ${isSelected ? 'is-selected' : ''}`} aria-pressed={isSelected} onClick={() => handleToggleFacility(facility)}>
                          {isSelected ? <FiCheck /> : <FiPlus />} {facility}
                        </button>
                      })}
                    </div>
                    </fieldset>
                    <div className="rooms-form-group">
                      <label htmlFor="room-editor-notes">Room Notes / Remarks</label>
                      <textarea id="room-editor-notes" className="rooms-textarea" rows={2} placeholder="Equipment or layout notes" value={editingRoom.description || ''} onChange={(e) => setEditingRoom({ ...editingRoom, description: e.target.value })} />
                    </div>
                  </div>

              </form>
        )}
        </ViewDialog>
      </div>
    </DashboardLayout>
  )

  return (
    <DashboardLayout>
      <div className="rooms-page">
        <SectionsRoomsHeader view="rooms" compactSummary={compactSummaryItems} />

        <section className="rooms-block-overview" aria-label="Academic block overview">
          <div className="rooms-block-overview__intro">
            <div><span>ACADEMIC SPACE</span><h2>Blocks & floor plan</h2><p>Blocks and floor divisions are grouped from saved room records.</p></div>
            <button type="button" className="rooms-add-btn" onClick={() => { const block = savedBuildings[0] || ''; const inferredPrefix = block.match(/([A-Za-z0-9]+)\s*$/)?.[1]?.toUpperCase() || 'A'; setRoomGeneration((current) => ({ ...current, block, roomPrefix: inferredPrefix })); setShowRoomGenerator(true) }}><FiZap /> Generate rooms</button>
          </div>
          <div className="rooms-block-overview__list">
            {savedBuildings.length ? savedBuildings.map((block) => {
              const blockRooms = rooms.filter((room) => room.buildingBlock === block)
              const floors = new Set(blockRooms.map((room) => room.floor).filter(Boolean))
              return <button type="button" key={block} className={`rooms-block-overview__item ${blockFilter === block ? 'is-selected' : ''}`} onClick={() => { setBlockFilter((current) => current === block ? '' : block); setCurrentPage(1) }}><FiHome /><span><strong>{block}</strong><small>{blockRooms.length} rooms · {floors.size} floors</small></span></button>
            }) : <div className="rooms-block-overview__empty">No saved blocks yet. Generate rooms to create the first block.</div>}
          </div>
        </section>

        {showRoomGenerator && <ViewDialog title="Generate rooms by floor" subtitle="Create configurable room ranges and save each room through the existing room service." icon={FiGrid} maxWidth="720px" showExport={false} busy={generatingRooms} className="rooms-generator-dialog" onClose={() => !generatingRooms && setShowRoomGenerator(false)} footerContent={<><button type="button" className="erp-btn erp-btn--secondary" onClick={() => setShowRoomGenerator(false)} disabled={generatingRooms}>Cancel</button><button type="submit" form="room-generator-form" className="erp-btn erp-btn--primary" disabled={generatingRooms || capacityExceedsLimit}>{generatingRooms ? 'Generating…' : 'Generate rooms'}</button></>}>
          <form id="room-generator-form" className="rooms-generator-form" onSubmit={handleGenerateRooms} noValidate>
            <div className="rooms-generator-note"><FiInfo /> Codes start at <strong>{roomGeneration.roomPrefix || 'A'}-101</strong> on the ground floor and continue based on rooms per floor. The next floor starts at {roomGeneration.roomPrefix || 'A'}-201. Existing codes are skipped.</div>
            <label>Academic block<input value={roomGeneration.block} onChange={(event) => { const block = event.target.value; const inferredPrefix = block.match(/([A-Za-z0-9]+)\s*$/)?.[1]?.toUpperCase(); setRoomGeneration((current) => ({ ...current, block, ...(inferredPrefix ? { roomPrefix: inferredPrefix } : {}) })) }} placeholder="e.g. Mechanical Block-A" required list="saved-academic-blocks" /><datalist id="saved-academic-blocks">{savedBuildings.map((block) => <option key={block} value={block} />)}</datalist></label>
            <div className="rooms-generator-form__grid">
              <label>Number of floors<input type="number" min="1" max={maxGeneratedFloors} step="1" value={roomGeneration.floorCount} onChange={(event) => setRoomGeneration((current) => ({ ...current, floorCount: event.target.value === '' ? '' : Number(event.target.value) }))} required /><small>Enter 1–{maxGeneratedFloors}; floor names are assigned in order.</small></label>
              <label>Room code prefix<input value={roomGeneration.roomPrefix} onChange={(event) => setRoomGeneration((current) => ({ ...current, roomPrefix: event.target.value }))} placeholder="A" maxLength={8} required /><small>You can edit this manually.</small></label>
              <label>Rooms per floor<input type="number" min="1" max="99" value={roomGeneration.roomsPerFloor} onChange={(event) => setRoomGeneration((current) => ({ ...current, roomsPerFloor: event.target.value === '' ? '' : Number(event.target.value) }))} /></label>
              <label>Room type<select value={roomGeneration.roomType} onChange={(event) => setRoomGeneration((current) => ({ ...current, roomType: event.target.value }))}>{ROOM_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}</select></label>
              <label>Capacity<input type="number" min="1" max="500" value={roomGeneration.capacity} aria-invalid={capacityExceedsLimit} aria-describedby={capacityExceedsLimit ? 'rooms-generator-capacity-warning' : undefined} onChange={(event) => setRoomGeneration((current) => ({ ...current, capacity: event.target.value === '' ? '' : Number(event.target.value) }))} />{capacityExceedsLimit && <small id="rooms-generator-capacity-warning" className="rooms-generator-capacity-warning" role="alert">Capacity cannot exceed 500 seats.</small>}</label>
            </div>
            <p className="rooms-generator-preview">{previewFloorCount * Math.max(0, Number(roomGeneration.roomsPerFloor) || 0)} rooms planned · {previewFloorIndexes.map((index) => `${generationFloorLabel(index)}: ${roomGeneration.roomPrefix || 'A'}-${(index + 1) * 100 + 1} to ${roomGeneration.roomPrefix || 'A'}-${(index + 1) * 100 + (Number(roomGeneration.roomsPerFloor) || 0)}`).join(previewFloorCount > 2 ? ' · … · ' : ' · ') || 'Choose floors'}</p>
          </form>
        </ViewDialog>}

        {/* Main Directory Card */}
        <div className="erp-directory-card rooms-directory-card">
          <div className="course-directory-heading rooms-heading">
            <div className="rooms-heading-left">
              <div className="rooms-heading-icon">
                <FiGrid />
              </div>
              <div>
                <h2>Room Directory</h2>
                <p>{filteredRooms.length} records</p>
              </div>
            </div>
            <div className="directory-export-actions">
              <ExportMenu
                rows={filteredRooms}
                columns={roomExportColumns}
                filename="rooms_directory"
                title="Classrooms & Spatial Directory"
              />
              <button type="button" className="rooms-add-btn" onClick={handleOpenCreate}>
                <FiPlus aria-hidden="true" /> Add Room
              </button>
            </div>
          </div>

          {/* Controls Toolbar */}
          <FilterPanel
            className="rooms-directory-filters"
            active={Boolean(query || typeFilter || blockFilter || floorFilter || statusFilter || summaryFilter)}
            onClear={clearFilters}
            search={<label className="rooms-search">
              <FiSearch aria-hidden="true" />
              <input
                type="search"
                aria-label="Search rooms and classrooms"
                placeholder="Search rooms or sections…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {query && (
                <button type="button" className="rooms-clear-search" aria-label="Clear room search" onClick={() => setQuery('')}>
                  <FiX />
                </button>
              )}
            </label>}
            filters={<div className="rooms-filters-group">
              <ProjectSelect
                className="rooms-filter"
                forceCustom
                aria-label="Filter by room type"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
              >
                <option value="">All Room Types</option>
                {ROOM_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </ProjectSelect>

              <ProjectSelect
                className="rooms-filter"
                forceCustom
                aria-label="Filter by building block"
                value={blockFilter}
                onChange={(e) => { setBlockFilter(e.target.value); setFloorFilter('') }}
              >
                <option value="">All Building Blocks</option>
                {[...new Set([...BUILDING_BLOCKS, ...savedBuildings])].map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </ProjectSelect>

              <ProjectSelect className="rooms-filter" forceCustom aria-label="Filter by floor" value={floorFilter} onChange={(e) => setFloorFilter(e.target.value)}>
                <option value="">All Floors</option>
                {[...new Set(rooms.filter((room) => !blockFilter || room.buildingBlock === blockFilter).map((room) => room.floor).filter(Boolean))].sort((a, b) => a.localeCompare(b)).map((floor) => <option key={floor} value={floor}>{floor}</option>)}
              </ProjectSelect>

              <ProjectSelect
                className="rooms-filter"
                forceCustom
                aria-label="Filter by room status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="">All Statuses</option>
                <option value="Available">Available</option>
                <option value="Allocated">Allocated</option>
                <option value="Maintenance">Maintenance</option>
                <option value="Inactive">Inactive</option>
              </ProjectSelect>

            </div>}
          />

          {/* Rooms Data Table */}
          <div className="rooms-table-wrap">
            <table className="rooms-table">
              <thead>
                <tr>
                  <th className="table-center" style={{ minWidth: '200px' }}>Room</th>
                  <th className="table-center" style={{ minWidth: '130px' }}>Room Type</th>
                  <th className="table-center" style={{ minWidth: '160px' }}>Building & Floor</th>
                  <th className="table-center" style={{ minWidth: '105px' }}>Capacity</th>
                  <th className="table-center" style={{ minWidth: '220px' }}>Section Allocation</th>
                  <th className="table-center" style={{ minWidth: '100px' }}>Status</th>
                  <th className="table-center" style={{ width: '110px' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {paginatedRooms.length === 0 ? (
                  <tr>
                    <td colSpan={7}>
                      <EmptyState
                        icon={FiGrid}
                        title="No rooms found"
                        description="Add a room or classroom to get started."
                      />
                    </td>
                  </tr>
                ) : (
                  paginatedRooms.map((room) => {
                    const RoomIcon = getRoomIcon(room.roomType)
                    const pendingSection = pendingSectionByRoom.get(room.id)
                    const assignedStudentsCount = getRoomStudentCount(room)
                    const sectionMeta = getRoomSection(room)

                    return (
                      <tr key={room.id}>
                        {/* Room Identity */}
                        <td className="table-center">
                          <div className="rooms-identity-cell">
                            <div className="rooms-icon-box">
                              <RoomIcon />
                            </div>
                            <div className="rooms-identity-info">
                              <div className="rooms-title-row">
                                <span className="room-code-badge">{room.roomNumber}</span>
                                <button
                                  type="button"
                                  className="room-name-link table-cell-truncate"
                                  onClick={() => navigate(`/rooms-management/${room.id}`)}
                                  title={room.roomName}
                                  aria-label={`View details for ${room.roomName}`}
                                >
                                  {room.roomName}
                                </button>
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Type */}
                        <td className="table-center">
                          <span className={`room-type-tag ${getRoomTypeTagClass(room.roomType)}`}>
                            <RoomIcon /> {room.roomType}
                          </span>
                        </td>

                        {/* Building & Floor */}
                        <td className="table-center">
                          <div className="rooms-location-cell">
                            <div className="rooms-building-row">
                              <FiHome className="rooms-loc-icon" />
                              <span>{room.buildingBlock}</span>
                            </div>
                            <div className="rooms-floor-row">
                              <FiMapPin className="rooms-floor-icon" />
                              <small className="floor-badge">{room.floor}</small>
                            </div>
                          </div>
                        </td>

                        {/* Capacity */}
                        <td className="table-center">
                          <span className="rooms-capacity-badge">
                            <FiUsers /> {room.capacity}
                          </span>
                        </td>

                        {/* Section Allocation & Details (Course, Branch, Semester, Students) */}
                        <td className="table-center" data-no-overflow-tooltip title="">
                          {isLaboratoryRoom(room) ? (
                            <div className="rooms-allocated-details">
                              <span>{room.labSections?.length || 0} eligible sections</span>
                              {!!room.labSections?.length && <small>{room.labSections.map(sec => sec.sectionCode || sec.sectionName).join(', ')}</small>}
                              <div className="rooms-lab-actions">
                                <button type="button" className="rooms-lab-action-btn" aria-haspopup="dialog" onClick={() => handleOpenAllocate(room)}><FiLink aria-hidden="true" /> Manage Sections</button>
                                <LabSubjectMappings key={room.classroomId ?? room.id} room={room} />
                              </div>
                            </div>
                          ) : room.assignedSection ? (
                            <div className="rooms-allocated-wrapper">
                              <div className="rooms-allocated-details">
                                <div className="rooms-allocated-top">
                                  <span className="rooms-allocated-badge">
                                    <FiCheckCircle /> {room.assignedSection}
                                  </span>
                                  {assignedStudentsCount > 0 && (
                                    <span className="rooms-student-count-chip">
                                      <FiUsers /> {assignedStudentsCount}
                                    </span>
                                  )}
                                </div>
                                {sectionMeta?.metaStr && (
                                  <small className="rooms-allocated-meta">
                                    {sectionMeta.metaStr}
                                  </small>
                                )}
                              </div>
                              <button
                                type="button"
                                className="rooms-deallocate-link"
                                title="Deallocate / Free room"
                                onClick={() => setDeallocatingRoom(room)}
                              >
                                <FiUnlock /> Free
                              </button>
                            </div>
                          ) : pendingSection ? (
                            <div className="rooms-allocated-details">
                              <span className="rooms-allocated-badge">{pendingSection.name}</span>
                              <button type="button" className="rooms-deallocate-link" onClick={() => navigate(`/section-management/${pendingSection.id}/edit`)}>
                                Confirm allocation in Sections
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              className="rooms-allocate-action-btn"
                              onClick={() => handleOpenAllocate(room)}
                            >
                              <FiLink /> Allocate Section
                            </button>
                          )}
                        </td>

                        {/* Status */}
                        <td className="table-center">
                          <StatusBadge status={pendingSection && room.status === 'Available' ? 'Pending' : room.status} />
                        </td>

                        {/* Actions */}
                        <td className="table-center">
                          <div className="rooms-row-actions">
                            <button
                              type="button"
                              className="rooms-icon-btn is-edit"
                              title="Edit Room"
                              onClick={() => handleOpenEdit(room)}
                            >
                              <FiEdit2 />
                            </button>
                            <button
                              type="button"
                              className="rooms-icon-btn is-delete"
                              title="Delete Room"
                              onClick={() => setDeletingRoom(room)}
                            >
                              <FiTrash2 />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Table Pagination */}
          <TablePagination
            currentPage={visiblePage}
            totalPages={totalPages}
            totalRecords={filteredRooms.length}
            onPageChange={setCurrentPage}
          />
        </div>

        {/* ============================================================== */}
        {/* QUICK ALLOCATE SECTION MODAL */}
        {/* ============================================================== */}
        {allocatingRoom && (
          <div className="rooms-modal-backdrop" onClick={() => { if (!allocationBusy) setAllocatingRoom(null) }}>
            <div className="rooms-modal-card rooms-allocate-modal" onClick={(e) => e.stopPropagation()}>
              <div className="rooms-modal-header">
                <div className="rooms-modal-header-icon">
                  <FiLink />
                </div>
                <div>
                <h3 className="rooms-modal-title">{isLaboratoryRoom(allocatingRoom) ? 'Allocate Sections to Shared Facility' : 'Allocate Section to Room'}</h3>
                  <p className="rooms-modal-subtitle">
                    {isLaboratoryRoom(allocatingRoom) ? 'Select all sections eligible to use this facility at different periods.' : `Assign ${allocatingRoom.roomNumber} (${allocatingRoom.roomName}) to a B.Tech class section.`}
                  </p>
                </div>
                <button
                  type="button"
                  className="rooms-modal-close"
                  onClick={() => { if (!allocationBusy) setAllocatingRoom(null) }}
                >
                  <FiX />
                </button>
              </div>

              <form onSubmit={handleSaveAllocation}>
                <div className="rooms-modal-body">
                  <div className="rooms-room-preview-box">
                    <div className="rooms-preview-left">
                      <span className="room-code-badge">{allocatingRoom.roomNumber}</span>
                      <strong>{allocatingRoom.roomName}</strong>
                    </div>
                    <div className="room-preview-meta">
                      <span>{allocatingRoom.buildingBlock} | {allocatingRoom.floor}</span>
                      <span><FiUsers /> Capacity: {allocatingRoom.capacity} Seats</span>
                    </div>
                  </div>

                  <div className="rooms-form-group" style={{ marginTop: '16px' }}>
                    {isLaboratoryRoom(allocatingRoom) ? (
                        <div>
                          {labAllocationError && <p role="alert">{labAllocationError}</p>}
                          {labReady ? (
                            <LabSectionPicker candidates={labCandidates} selectedIds={labSectionIds} setSelectedIds={setLabSectionIds} busy={allocationBusy} />
                          ) : allocationBusy && <p role="status">Loading sections…</p>}
                        </div>
                      ) : (<> <label>Select Section to Allocate</label>
                    <SearchableSelect
                      label="Section"
                      value={selectedSectionId}
                      options={[
                        { id: '', value: '', name: '- None (Leave Available / Unallocated) -', code: 'Free Room' },
                        ...getSectionDropdownOptions(allocatingRoom.id),
                      ]}
                      onChange={(value) => setSelectedSectionId(value)}
                      placeholder="Select an unallocated class section..."
                      searchPlaceholder="Search section, course, or branch..."
                      noOptionsMessage="No matching sections available."
                    /> </>)}
                  </div>
                </div>

                <div className="rooms-modal-footer">
                  <button
                    type="button"
                    className="rooms-cancel-btn"
                    onClick={() => { if (!allocationBusy) setAllocatingRoom(null) }}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="rooms-submit-btn" disabled={allocationBusy || (isLaboratoryRoom(allocatingRoom) && !labReady)}>
                    <FiCheck /> {allocationBusy ? 'Saving / Loading…' : 'Confirm Allocation'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* CREATE / EDIT ROOM MODAL */}
        {/* ============================================================== */}


        {/* ============================================================== */}
        {/* DELETE CONFIRMATION MODAL POPUP */}
        {/* ============================================================== */}
        {deletingRoom && (() => {
          const studentCount = getRoomStudentCount(deletingRoom)
          const hasAssignedSection = Boolean(deletingRoom.assignedSection && deletingRoom.assignedSection.trim())
          const isBlocked = hasAssignedSection
          return (
            <div className="rooms-modal-backdrop" onClick={() => setDeletingRoom(null)}>
              <div className="rooms-modal-card rooms-confirm-modal" onClick={(e) => e.stopPropagation()}>
                <div className="rooms-modal-header delete-header">
                  <div className="rooms-modal-header-icon delete-icon">
                    <FiTrash2 />
                  </div>
                  <div>
                    <h3 className="rooms-modal-title">{isBlocked ? 'Deletion Blocked' : 'Delete Room Confirmation'}</h3>
                    <p className="rooms-modal-subtitle">
                      Campus spatial directory deletion governance.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="rooms-modal-close"
                    onClick={() => setDeletingRoom(null)}
                  >
                    <FiX />
                  </button>
                </div>

                <div className="rooms-modal-body">
                  <div className="rooms-confirm-box">
                    <div className="rooms-confirm-room-info">
                      <span className="room-code-badge">{deletingRoom.roomNumber}</span>
                      <div>
                        <strong>{deletingRoom.roomName}</strong>
                        <p>{deletingRoom.buildingBlock} | {deletingRoom.floor} | {deletingRoom.roomType}</p>
                      </div>
                    </div>

                    {deletingRoom.assignedSection && (
                      <div className="rooms-confirm-section-tag">
                        <span>Allocated Section:</span>
                        <strong>
                          <FiCheckCircle /> {deletingRoom.assignedSection}
                          {studentCount > 0 ? (
                            <span className="rooms-student-count-chip">
                              <FiUsers /> {studentCount} Enrolled
                            </span>
                          ) : (
                            <span style={{ fontSize: '11.5px', color: '#64748B', fontWeight: 600, marginLeft: '6px' }}>
                              (Assigned Section)
                            </span>
                          )}
                        </strong>
                      </div>
                    )}
                  </div>

                  {isBlocked ? (
                    <div className="rooms-confirm-blocked-banner">
                      <div className="rooms-blocked-icon-box">
                        <FiSlash className="blocked-icon" />
                      </div>
                      <div className="rooms-blocked-text-content">
                        <strong>Deletion Blocked by Academic Governance</strong>
                        <p>
                          Room <strong>"{deletingRoom.roomName}"</strong> is currently allocated to Section <strong>"{deletingRoom.assignedSection}"</strong>{studentCount > 0 ? ` with ${studentCount} active enrolled student${studentCount === 1 ? '' : 's'}` : ''}.
                          You cannot delete this room while a section is allocated. Please deallocate or transfer the section to another room first.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <p className="rooms-confirm-text">
                      Are you sure you want to permanently delete room <strong>"{deletingRoom.roomName}"</strong> ({deletingRoom.roomNumber})? This action cannot be undone.
                    </p>
                  )}
                </div>

                <div className="rooms-modal-footer">
                  <button
                    type="button"
                    className="rooms-cancel-btn"
                    onClick={() => setDeletingRoom(null)}
                  >
                    {isBlocked ? 'Close' : 'Cancel'}
                  </button>
                  {isBlocked ? (
                    <button
                      type="button"
                      className="rooms-submit-btn"
                      onClick={() => {
                        const target = deletingRoom
                        setDeletingRoom(null)
                        handleOpenDeallocate(target)
                      }}
                    >
                      <FiUnlock /> Deallocate Section First
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="rooms-submit-btn is-delete-confirm"
                      title="Delete Room"
                      onClick={handleConfirmDeleteRoom}
                    >
                      <FiTrash2 /> Confirm & Delete Room
                    </button>
                  )}
                </div>
              </div>
            </div>
          )
        })()}

        {/* ============================================================== */}
        {/* DEALLOCATE / FREE CONFIRMATION MODAL POPUP */}
        {/* ============================================================== */}
        {deallocatingRoom && (() => {
          const studentCount = getRoomStudentCount(deallocatingRoom)
          return (
            <div className="rooms-modal-backdrop" onClick={() => setDeallocatingRoom(null)}>
              <div className="rooms-modal-card rooms-confirm-modal" onClick={(e) => e.stopPropagation()}>
                <div className="rooms-modal-header">
                  <div className="rooms-modal-header-icon">
                    <FiUnlock />
                  </div>
                  <div>
                    <h3 className="rooms-modal-title">Free / Deallocate Room</h3>
                    <p className="rooms-modal-subtitle">
                      Release the assigned class section from this room.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="rooms-modal-close"
                    onClick={() => setDeallocatingRoom(null)}
                  >
                    <FiX />
                  </button>
                </div>

                <div className="rooms-modal-body">
                  <div className="rooms-confirm-box">
                    <div className="rooms-confirm-room-info">
                      <span className="room-code-badge">{deallocatingRoom.roomNumber}</span>
                      <div>
                        <strong>{deallocatingRoom.roomName}</strong>
                        <p>{deallocatingRoom.buildingBlock} | {deallocatingRoom.floor}</p>
                      </div>
                    </div>
                    <div className="rooms-confirm-section-tag">
                      <span>Currently Assigned to:</span>
                      <strong>
                        <FiCheckCircle /> {deallocatingRoom.assignedSection}
                        {studentCount > 0 && (
                          <span className="rooms-student-count-chip">
                            <FiUsers /> {studentCount} Students
                          </span>
                        )}
                      </strong>
                    </div>
                  </div>

                  {studentCount > 0 && (
                    <div className="rooms-confirm-warning" style={{ marginTop: '12px' }}>
                      <FiAlertTriangle />
                      <span>
                        Notice: <strong>{studentCount} students</strong> are currently taking classes in this section. Freeing the room will leave this section without a designated classroom until a new room is allocated.
                      </span>
                    </div>
                  )}

                  <p className="rooms-confirm-text">
                    Are you sure you want to free room <strong>{deallocatingRoom.roomNumber}</strong> from <strong>{deallocatingRoom.assignedSection}</strong>? The room status will return to Available.
                  </p>
                </div>

                <div className="rooms-modal-footer">
                  <button
                    type="button"
                    className="rooms-cancel-btn"
                    onClick={() => setDeallocatingRoom(null)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="rooms-submit-btn"
                    onClick={handleConfirmDeallocate}
                  >
                    <FiUnlock /> Confirm & Free Room
                  </button>
                </div>
              </div>
            </div>
          )
        })()}
      </div>
    </DashboardLayout>
  )
}

return { default: RoomsManagement }
})()

export const AcademicYearManagement = AcademicYearManagementScreen.default
export const AddCollege = AddCollegeScreen.default
export const CollegeInstitutionManagement = CollegeInstitutionManagementScreen.default
export const DepartmentManagement = DepartmentManagementScreen.default
export const RolesAndDesignations = RolesAndDesignationsScreen.default
export const SYSTEM_MODULES = RolesAndDesignationsScreen.SYSTEM_MODULES
export const PERMISSION_ACTIONS = RolesAndDesignationsScreen.PERMISSION_ACTIONS
export const fullAccessPermissions = RolesAndDesignationsScreen.fullAccessPermissions
export const readOnlyPermissions = RolesAndDesignationsScreen.readOnlyPermissions
export const hodPresetPermissions = RolesAndDesignationsScreen.hodPresetPermissions
export const facultyPresetPermissions = RolesAndDesignationsScreen.facultyPresetPermissions
export const DEFAULT_SYSTEM_ROLES = RolesAndDesignationsScreen.DEFAULT_SYSTEM_ROLES
export const STANDARD_ROLE_TEMPLATES = RolesAndDesignationsScreen.STANDARD_ROLE_TEMPLATES
export const generateCodeFromName = RolesAndDesignationsScreen.generateCodeFromName
export const validateRoleName = RolesAndDesignationsScreen.validateRoleName
export const validateRoleCode = RolesAndDesignationsScreen.validateRoleCode
export const validateDesTitle = RolesAndDesignationsScreen.validateDesTitle
export const validateDesCode = RolesAndDesignationsScreen.validateDesCode
export const DEFAULT_DESIGNATIONS = RolesAndDesignationsScreen.DEFAULT_DESIGNATIONS
export const DEFAULT_DEPARTMENTS = RolesAndDesignationsScreen.DEFAULT_DEPARTMENTS
export const DEFAULT_STAFF_MEMBERS = RolesAndDesignationsScreen.DEFAULT_STAFF_MEMBERS
export const RoomsManagement = RoomsManagementScreen.default
export default CollegeInstitutionManagement
