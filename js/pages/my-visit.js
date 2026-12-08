import { fetchMyVisit } from '../api.js';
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
  el.innerHTML = '<h1>My Visit</h1><p role="status">Loading your demo visit…</p>';
  try {
    const visit = await fetchMyVisit();
    if (workspace !== account || !el.isConnected || location.hash !== '#/my-health') return;
    if (!visit) {
      el.innerHTML = `<div class="patient-visit"><h1>My Visit</h1>
        ${account?.name ? `<p>Signed in as <strong>${escapeHtml(account.name)}</strong></p>` : ''}
        <section class="card"><h2>No visit assigned</h2>
          <p>Ask your demo coordinator to assign a fictional appointment to this account.</p></section></div>`;
      return;
    }
    const start = new Date(visit.starts_at);
    const when = new Intl.DateTimeFormat('en-CA', {
      dateStyle:'long', timeStyle:'short', timeZone:'America/Edmonton'
    }).format(start);
    const upcoming = start.getTime() > Date.now();
    const checklist = Array.isArray(visit.checklist) ? visit.checklist : [];
    el.innerHTML = `<div class="patient-visit">
      <h1>My Visit</h1>
      <p class="muted">This visit is fictional and for demonstration only.</p>
      <div class="patient-visit-grid">
        <section class="card patient-visit-appointment" aria-labelledby="visit-appointment">
          <h2 id="visit-appointment">${upcoming ? 'Upcoming appointment' : 'Past appointment'}</h2>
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
      </div>
    </div>`;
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
    el.innerHTML = '<h1>My Visit</h1><p role="alert">Your demo visit could not be loaded.</p><button type="button" data-visit-retry>Retry</button>';
    el.querySelector('[data-visit-retry]').onclick = () => myVisit(el);
  }
}
