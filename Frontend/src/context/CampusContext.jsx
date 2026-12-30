import { useAcademic } from './AcademicContext.jsx'
export function useCampusContext() {
  const academic = useAcademic?.() || {}
  const campuses = academic.campuses || academic.campusDirectory || []
  return { campuses, activeCampuses: campuses, selectedCampus: academic.selectedCampus, selectedCampusId: academic.selectedCampusId || '', setSelectedCampus: academic.setSelectedCampus || (() => {}) }
}
export default useCampusContext
