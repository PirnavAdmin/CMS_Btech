import { useEffect, useState } from 'react'
import { profileApi } from '../../api/apiEndpoints.js'
import EmployeeInventoryPortal from '../../components/inventory/EmployeeInventoryPortal.jsx'
import './staff-leave.css'
import './placement-coordinator.css'

const isGenericDepartment = value => /^(administration|system\s*administrator)$/i.test(String(value || '').trim())

export default function PlacementInventoryScreen({ identity = {} }) {
  const [deptName, setDeptName] = useState(
    () => (identity.department && !isGenericDepartment(identity.department) ? identity.department : 'Training & Placement Cell'),
  )

  useEffect(() => {
    let active = true
    profileApi.getProfile()
      .then(profile => {
        if (!active) return
        const resolved = String(profile?.departmentName || profile?.department || '').trim()
        if (resolved && !isGenericDepartment(resolved)) setDeptName(resolved)
      })
      .catch(() => {})
    return () => { active = false }
  }, [])

  return (
    <div className="sl-root pc-dashboard pc-inventory-wrap">
      <p className="sl-eyebrow pc-inventory-eyebrow">
        {/^training\s*(?:&|and)\s*placement/i.test(deptName)
          ? 'TRAINING & PLACEMENT CELL / INVENTORY'
          : `TRAINING & PLACEMENT CELL / ${deptName.toUpperCase()}`}
      </p>
      <EmployeeInventoryPortal
        key="placement-head-inventory"
        defaultTab="issued"
        visibleTabs={['issued', 'assets', 'requests', 'supplies']}
        title="Placement Inventory & Supplies"
        subtitle={`Track ${deptName} interview kits, stationery, assessment materials, assigned equipment, repairs, and supply requests to Admin.`}
        assetsTabLabel="Placement Assets"
        defaultDepartment={deptName}
        defaultLocation="Placement"
        locationGroupLabel="Placement locations"
        requestPrefix="PLC-PR"
        issuedBannerNote="Consumables issued by Admin for placements (interview folders, badges, guest stationery, A4 paper, pens, markers, brochures, printer toner) appear here with live location stock and transfer history. Fixed assets (laptops, projectors, printers, microphones, cameras, podiums, seminar furniture) appear under Placement Assets."
        suppliesNote="Request placement drive materials and consumables (interview folders, badges, stationery, brochures, A4 paper, toner) from the Central Store. Admin reviews your request and either issues stock from the Central Store or raises a Purchase Order."
        requestModalSubtitle={`Submit a supply or purchase request for ${deptName}.`}
        purposePlaceholder="e.g. Campus recruitment drive folders, candidate badges, guest stationery, and printed brochures."
        issuePlaceholder="e.g. Placement seminar hall projector lamp flickering during pre-placement talk."
        returnPlaceholder="e.g. Returned after campus recruitment drive concluded."
        emptySuppliesHint="Click Request supplies at the top right to ask Admin Inventory for placement kits, stationery, or equipment."
      />
    </div>
  )
}
