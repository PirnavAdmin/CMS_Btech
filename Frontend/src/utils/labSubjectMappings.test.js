import test from 'node:test'
import assert from 'node:assert/strict'
import { roomOptions, suitableRoom, subjectRequirements } from './timetablePlanner.js'
const sectionA = {sectionId: 33, academicYearId:1, courseId:2, branchId:3, semesterId:4}
const sectionB = {...sectionA, sectionId:34}
const python = {id:7, subjectType:'Practical', name:'Python Lab', courseId:2, branchId:3, semesterId:4}
const java = {...python, id:8, name:'Java Lab'}
const sources = {sections:[], subjects:[python], allocations:[], faculty:[], classrooms:[
  {classroomId:101, classroomName:'LAB-101', roomType:'Computer Lab', active:true, eligiblePairs:[{sectionId:33, subjectId:7},{sectionId:34, subjectId:8}]},
  {classroomId:102, classroomName:'LAB-102', roomType:'Computer Lab', active:true, eligiblePairs:[]},
  {classroomId:103, classroomName:'C-103', roomType:'Classroom', active:true, assignedSectionId:33, eligiblePairs:[]},
]}
test('same lab can serve different subjects for different sections',()=>{
 const [classroom,lab,empty] = roomOptions(sources)
 assert.equal(lab.roomId,'101')
 assert.equal(suitableRoom(python,lab,sectionA),true)
 assert.equal(suitableRoom(java,lab,sectionB),true)
 assert.equal(suitableRoom(java,lab,sectionA),false)
 assert.equal(suitableRoom(python,lab,sectionB),false)
 assert.equal(suitableRoom(python,empty,sectionA),false)
 assert.equal(suitableRoom({subjectType:'Theory'},classroom,sectionA),true)
 assert.equal(suitableRoom({subjectType:'Theory'},classroom,sectionB),false)
})
test('explicit block size takes precedence over the lab default',()=>{
 const req = subjectRequirements(sources,sectionA,{7:{periodsPerWeek:6,blockSize:3}})
 assert.equal(req.length,1)
 assert.equal(req[0].blockSize,3)
 assert.equal(subjectRequirements(sources,sectionA,{7:{periodsPerWeek:4}})[0].blockSize,2)
})
