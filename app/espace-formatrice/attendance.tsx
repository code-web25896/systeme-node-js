'use client';

import { useState } from 'react';
import { Check, X } from 'lucide-react';

export default function AttendanceActions({assignmentId,status}:{assignmentId:string;status:string}) {
  const [pending,setPending]=useState(false);
  const [error,setError]=useState('');
  async function save(status:'ATTENDED'|'ABSENT') {
    setPending(true);setError('');
    const response=await fetch('/api/trainer/assignments',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({assignmentId,status})});
    const result=await response.json();setPending(false);
    if(!response.ok){setError(result.error||'Erreur');return;}
    window.location.reload();
  }
  return <div className="attendance-actions"><span>{status==='ATTENDED'?'Présente':status==='ABSENT'?'Absente':'À pointer'}</span><button disabled={pending} aria-label="Marquer présente" title="Présente" onClick={()=>void save('ATTENDED')}><Check size={13}/></button><button disabled={pending} aria-label="Marquer absente" title="Absente" onClick={()=>void save('ABSENT')}><X size={13}/></button>{error&&<span role="alert">{error}</span>}</div>;
}
