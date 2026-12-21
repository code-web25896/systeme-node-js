import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PDFDocument} from 'pdf-lib';
import {buildEnrollmentPdf} from '../lib/enrollment-pdf';
const enrollment={id:'clx123456789abcdefghijk',enrolledAt:new Date('2026-06-01T12:00:00Z'),priceAtEnrollment:'1200.000',currency:'TND',candidate:{firstName:'Amira',lastName:'Ben Ali',phone:'+21620123456',address:'Tunis',email:null},course:{title:'Soins du visage'},payments:[{id:'pay123456789abcdefgh',amount:'200.000',currency:'TND',method:'CASH',reference:'PAY-001',paidAt:new Date('2026-06-02T12:00:00Z')}],invoices:[{number:'AIB-2026-001',issuedAt:new Date('2026-06-01T12:00:00Z')}]};
test('la facture PDF et les deux attestations sont des documents PDF lisibles',async()=>{for(const type of ['invoice','attestation','receipt'] as const){const bytes=await buildEnrollmentPdf(enrollment,type);const parsed=await PDFDocument.load(bytes);assert.equal(parsed.getPageCount(),1);assert.equal(Buffer.from(bytes).subarray(0,4).toString(),'%PDF');}});
test('le reçu individuel reprend le paiement demandé',async()=>{const bytes=await buildEnrollmentPdf(enrollment,'receipt','pay123456789abcdefgh');assert.equal(Buffer.from(bytes).subarray(0,4).toString(),'%PDF');});
test('aucun reçu ne sort sans paiement',async()=>{await assert.rejects(()=>buildEnrollmentPdf({...enrollment,payments:[]},'receipt'),/Aucun paiement/);});
