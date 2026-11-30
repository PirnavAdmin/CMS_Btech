export const COURSE_DEPARTMENT = 'COURSE'
export const NON_COURSE_DEPARTMENT = 'NON_COURSE'

export const departmentTypeOf = row => row?.departmentType ?? row?.DepartmentType ?? COURSE_DEPARTMENT
export const isCourseDepartment = row => departmentTypeOf(row) === COURSE_DEPARTMENT

export const departmentTypeLabels = {
  [COURSE_DEPARTMENT]: 'Course Departments',
  [NON_COURSE_DEPARTMENT]: 'Non-Course Departments',
}


export const COMMON_TEACHING_UNIT = 'COMMON_TEACHING'
export const unitTypeOf = row => row?.unitType ?? row?.UnitType ?? ''
export const isCommonTeachingDepartment = row =>
  departmentTypeOf(row) === NON_COURSE_DEPARTMENT && unitTypeOf(row) === COMMON_TEACHING_UNIT

export const unitTypeLabels = {
  [COMMON_TEACHING_UNIT]: 'Common Teaching',
  SUPPORT: 'Support',
}
