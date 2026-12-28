'use client';

import {useEffect,useState} from 'react';
import {reminderPreference,saveReminderPreference} from '@/app/(app)/profile/reminders';
import {reminderNotice} from '@/lib/lifecycle/notice';

export default function PracticeReminders(){
  const [on,setOn]=useState<boolean|null>(null);
  const [busy,setBusy]=useState(false);
  const [note,setNote]=useState('');
  useEffect(()=>{let cancelled=false;
    reminderPreference().then(x=>{if(!cancelled)setOn(x);}).catch(()=>{});
    return ()=>{cancelled=true;};
  },[]);
  if(on===null)return null;
  async function save(){
    setBusy(true);setNote('');
    try{
      const result=await saveReminderPreference(!on);
      if(result!==!on)throw Error();
      setOn(result);setNote(result?'Practice reminders enabled.':'Marketing emails turned off.');
    }catch{setNote('We could not confirm the change. Refresh to check your preference.');}
    finally{setBusy(false);}
  }
  return <section aria-label="Practice reminders" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
    <div className="max-w-xl"><h2 className="text-body font-semibold">Practice reminders</h2>
      <p className="mt-1 text-small text-muted-foreground">{on?'You have email updates enabled. Turning these off stops marketing emails. Account and payment messages continue.':reminderNotice}</p>
      <p role="status" className="text-small">{note}</p>
    </div>
    <button type="button" disabled={busy} onClick={save} className="min-h-11 rounded-lg border border-border px-3 text-small font-semibold hover:bg-muted">
      {busy?'Saving...':on?'Turn off emails':'Enable reminders'}
    </button>
  </section>;
}
