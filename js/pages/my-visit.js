import { fetchMyVisit, signedInEmail } from '../api.js';
import { workspace } from '../workspace.js';

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g,
  ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));

function downloadVisit(start) {
  const calendarTime = date => date.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const stamp = calendarTime(start);
  const calendar = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Nexora Health//Demo Visit//EN',
    'BEGIN:VEVENT', `UID:demo-visit-${stamp}@nexora.example`,
    `DTSTAMP:${calendarTime(new Date())}`, `DTSTART:${stamp}`,
    'SUMMARY:Nexora Health demo appointment',
    'DESCRIPTION:Fictional appointment for demonstration only.',
    'END:VEVENT', 'END:VCALENDAR', ''
  ].join('\r\n');
  const url = URL.createObjectURL(new Blob([calendar], {type:'text/calendar;charset=utf-8'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'nexora-demo-visit.ics';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function myVisit(el) {
  const account = workspace;
  const email = account?.kind === 'patient' ? signedInEmail() : null;
  const profile = account?.kind === 'patient' ? `<section class="card patient-visit-profile" aria-labelledby="visit-profile">
    <h2 id="visit-profile">My profile</h2>
    <dl>${account.name ? `<div><dt>Name</dt><dd>${escapeHtml(account.name)}</dd></div>` : ''}
      ${email ? `<div><dt>Sign-in email</dt><dd>${escapeHtml(email)}</dd></div>` : ''}
      <div><dt>Account type</dt><dd>Demo patient</dd></div>
    </dl>
  </section>` : '';
  const medicalSummary = email?.toLowerCase() === 'patient.demo@nexora.example' ? `
    <section class="card patient-visit-profile" aria-labelledby="visit-medical">
      <h2 id="visit-medical">My medical summary</h2>
      <p>Fictional demo record. Do not use for care decisions.</p>
      <dl>
        <div><dt>Allergies</dt><dd>Latex</dd></div>
        <div><dt>Medications</dt><dd>None listed in this demo record</dd></div>
        <div><dt>Conditions</dt><dd>Seasonal allergies</dd></div>
      </dl>
    </section>` : '';
  const render = content => {
    el.innerHTML = `<div class="patient-visit"><h1>My Visit</h1><div class="patient-visit-grid">${profile}${medicalSummary}${content}</div></div>`;
  };
  render('<p role="status">Loading your demo visit…</p>');
  try {
    const visit = await fetchMyVisit();
    if (workspace !== account || !el.isConnected || location.hash !== '#/my-health') return;
    if (!visit) {
      render('<section class="card"><h2>No visit assigned</h2><p>Ask your demo coordinator to assign a fictional appointment to this account.</p></section>');
      return;
    }
    const start = new Date(visit.starts_at);
    const when = new Intl.DateTimeFormat('en-CA', {
      dateStyle:'long', timeStyle:'short', timeZone:'America/Edmonton'
    }).format(start);
    const upcoming = start.getTime() > Date.now();
    const checklist = Array.isArray(visit.checklist) ? visit.checklist : [];
    render(`
        <section class="card patient-visit-appointment" aria-labelledby="visit-appointment">
          <h2 id="visit-appointment">${upcoming ? 'Upcoming appointment' : 'Past appointment'}</h2>
          <p class="muted">Fictional appointment for demonstration only.</p>
          <p class="patient-visit-date"><time datetime="${escapeHtml(start.toISOString())}">${escapeHtml(when)}</time>
            <span>Edmonton time</span></p>
          <dl>
            ${account?.name ? `<div><dt>Patient</dt><dd>${escapeHtml(account.name)}</dd></div>` : ''}
            <div><dt>Clinic</dt><dd>${escapeHtml(visit.clinic)}</dd></div>
          </dl>
          <div class="patient-visit-actions">
            ${upcoming ? '<button type="button" data-visit-calendar>Download calendar event</button>' : ''}
            <button type="button" data-visit-print>Print visit summary</button>
          </div>
        </section>
        <section class="card" aria-labelledby="visit-preparation">
          <h2 id="visit-preparation">${upcoming ? 'Before your visit' : 'Visit preparation notes'}</h2>
          ${checklist.length && upcoming ? `<p class="muted">Check items as you prepare. Checkmarks reset when you leave this page.</p>
          <ul class="patient-visit-checklist">${checklist.map(item => `<li><label><input type="checkbox" data-visit-check> <span>${escapeHtml(item)}</span></label></li>`).join('')}</ul>
          <p role="status" data-visit-progress>0 of ${checklist.length} preparation items checked</p>
          <button type="button" data-visit-reset disabled>Reset checklist</button>`
          : checklist.length ? `<ul>${checklist.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`
          : '<p>No preparation items are listed for this visit.</p>'}
        </section>
    `);
    const calendar = el.querySelector('[data-visit-calendar]');
    if (calendar) calendar.onclick = () => downloadVisit(start);
    el.querySelector('[data-visit-print]').onclick = () => window.print();
    const progress = el.querySelector('[data-visit-progress]');
    if (progress) {
      const checks = [...el.querySelectorAll('[data-visit-check]')];
      const reset = el.querySelector('[data-visit-reset]');
      const update = () => {
        const count = checks.filter(item => item.checked).length;
        progress.textContent = `${count} of ${checks.length} preparation items checked`;
        reset.disabled = count === 0;
      };
      for (const check of checks) check.onchange = update;
      reset.onclick = () => {
        for (const check of checks) check.checked = false;
        update();
        checks[0].focus();
      };
    }
  } catch (error) {
    if (workspace !== account || !el.isConnected || location.hash !== '#/my-health') return;
    render('<section class="card"><h2>Appointment unavailable</h2><p role="alert">Your demo visit could not be loaded.</p><button type="button" data-visit-retry>Retry</button></section>');
    el.querySelector('[data-visit-retry]').onclick = () => myVisit(el);
  }
}
