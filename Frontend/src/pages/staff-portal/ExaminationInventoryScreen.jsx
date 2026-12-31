import { useEffect, useState } from 'react'
import { profileApi } from '../../api/apiEndpoints.js'
import EmployeeInventoryPortal from '../../components/inventory/EmployeeInventoryPortal.jsx'
import './examination-workspaces.css'

export default function ExaminationInventoryScreen({ identity = {} }) {
  const [deptName, setDeptName] = useState(
    () => (identity.department && !/^administration$/i.test(identity.department) ? identity.department : 'Examination Branch'),
  )

  useEffect(() => {
    let active = true
    profileApi.getProfile()
      .then(profile => {
        if (!active) return
        const resolved = String(profile?.departmentName || profile?.department || '').trim()
        if (resolved && !/^administration$/i.test(resolved)) setDeptName(resolved)
      })
      .catch(() => {})
    return () => { active = false }
  }, [])

  return (
    <div className="exam-workspace exam-inventory-wrap">
      <p className="exam-dedicated__eyebrow exam-inventory-eyebrow">
        EXAMINATION WORKSPACE / {deptName.toUpperCase()}
      </p>
      <EmployeeInventoryPortal
        key="exam-head-inventory"
        defaultTab="issued"
        visibleTabs={['issued', 'assets', 'requests', 'supplies']}
        title="Exam Inventory & Supplies"
        subtitle={`Track ${deptName} answer booklets, OMR sheets, envelopes, stationery, assigned equipment, repairs, and supply requests to Admin.`}
        assetsTabLabel="Exam Assets"
        defaultDepartment={deptName}
        defaultLocation="Exam"
        locationGroupLabel="Exam locations"
        requestPrefix="EXM-PR"
        issuedBannerNote="Consumables issued by Admin for examinations (answer booklets, OMR sheets, question-paper envelopes, security seals, graph sheets, pens, A4 paper, toner) appear here with live location stock and transfer history. Fixed assets (scanners, printers, photocopiers, laminators, safes, PCs) appear under Exam Assets."
        suppliesNote="Request examination materials and consumables (answer booklets, OMR sheets, envelopes, seals, pens, A4 paper, toner) from the Central Store. Admin reviews your request and either issues stock from the Central Store or raises a Purchase Order."
        requestModalSubtitle={`Submit a supply or purchase request for ${deptName}.`}
        purposePlaceholder="e.g. Semester end exam answer booklets, OMR sheets, question-paper envelopes, and tamper-evident seals."
        issuePlaceholder="e.g. Exam room photocopier paper feed roller jammed, needs servicing before exams."
        returnPlaceholder="e.g. Returned after examination session concluded."
        emptySuppliesHint="Click Request supplies at the top right to ask Admin Inventory for answer booklets, OMR sheets, envelopes, or equipment."
      />
    </div>
  )
}
