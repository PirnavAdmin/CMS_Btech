import { useOptionalAcademic } from './AcademicContext.jsx'
export function useCampusContext() {
  // Canteen-only workspaces intentionally do not mount AcademicProvider.
  // Keep campus filtering available without making those pages depend on
  // unrelated academic context initialization.
  const academic = useOptionalAcademic?.() || {}
  const campuses = academic.campuses || academic.campusDirectory || []
  return { campuses, activeCampuses: campuses, selectedCampus: academic.selectedCampus, selectedCampusId: academic.selectedCampusId || '', setSelectedCampus: academic.setSelectedCampus || (() => {}) }
}
export default useCampusContext
