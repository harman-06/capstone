import { fetchAllocationQueue, fetchEquipmentSources, submitEquipmentNeed, submitSupplyEnquiry } from '../api.js';
import { openModal } from '../modal.js';
import { toast } from '../toast.js';

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g,
  char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

export async function openEquipmentNeed(item, host, button) {
  const route = location.hash;
  const active = () => host.isConnected !== false && location.hash === route;
  if (button) button.disabled = true;
  try {
    const category = item.id.slice(-36);
    const [{destination, sources}, queue] = await Promise.all([
      fetchEquipmentSources(category),
      fetchAllocationQueue().catch(() => [])
    ]);
    if (!active()) return;
    const ranked = [...sources].sort((a, b) => (b.transferable ?? b.quantity) - (a.transferable ?? a.quantity));
    const suggested = ranked.find(source => (source.transferable ?? source.quantity) > 0);
    const shortage = !suggested;
    const options = ranked.map(source => `<option value="${escapeHtml(source.id)}"${source === suggested ? ' selected' : ''}>${escapeHtml(source.unit)} · ${escapeHtml(source.quantity)} available${source.transferable == null ? '' : ` · ${escapeHtml(source.transferable)} transferable`}${source === suggested ? ' · Suggested' : ''}</option>`).join('');
    const matching = (rows, source) => rows.find(row => row.status === 'queued'
      && row.destination_unit === destination && `EQ-${row.source_id}-${row.category_id}` === source);
    const requestLink = id => '#/requests?request=' + encodeURIComponent(id);
    const modal = openModal({
      title: `Request ${escapeHtml(item.name)}`,
      submitLabel: 'Save request',
      bodyHtml: `
        <p>Request one item for <strong>${escapeHtml(destination)}</strong>.</p>
        <label>Source<select name="source" required>${shortage ? ' <option value="supplier">Ask a supplier</option>' : ''}${options}</select></label>
        ${shortage ? '<p>No internal stock can be transferred now. A coordinator must review a supplier enquiry before sending it.</p>' : ''}
        <fieldset data-request-details>
        <label>Required by (local time)<input type="datetime-local" name="neededBy" required aria-describedby="equipment-need-deadline"></label>
        <p id="equipment-need-deadline" class="muted">Choose a date and time in the future.</p>
        <label>Operational reason (omit patient details)<textarea name="reason" maxlength="2000" required></textarea></label>
        </fieldset>
        <p data-existing-request hidden>This request is already queued. <a href="#/requests">View existing request</a></p>`,
      onMount(form) {
        const existing = form.querySelector('[data-existing-request]');
        const link = existing.querySelector('a');
        const details = form.querySelector('[data-request-details]');
        const save = form.closest('.modal').querySelector('.modal-submit');
        const update = () => {
          const match = matching(queue, form.source.value);
          existing.hidden = !match;
          details.hidden = details.disabled = save.hidden = Boolean(match);
          if (match) link.href = requestLink(match.id);
        };
        link.onclick = () => modal.close();
        form.source.onchange = update;
        update();
      },
      async onSubmit(form) {
        const existing = form.querySelector('[data-existing-request]');
        existing.hidden = true;
        const due = new Date(form.neededBy.value);
        const reason = form.reason.value.trim();
        if (!Number.isFinite(due.getTime()) || !reason) {
          throw new Error('Enter a required-by time and operational reason.');
        }
        if (due.getTime() <= Date.now()) {
          throw new Error('Required-by time has passed. Choose a date and time in the future.');
        }
        const source = form.source.value;
        const supplier = source === 'supplier';
        if (supplier) await submitSupplyEnquiry(category, 1, reason, due.toISOString());
        else {
          try {
            const id = await submitEquipmentNeed(source, reason, due.toISOString());
            if (active()) {
              location.hash = requestLink(id);
              toast('Request saved. Waiting for coordinator review.');
            }
            return;
          } catch (error) {
            if (error.code === 'equipment_request_already_queued') {
              const match = matching(await fetchAllocationQueue().catch(() => []), source);
              if (form.source.value === source) {
                existing.querySelector('a').href = match ? requestLink(match.id) : '#/requests';
                existing.hidden = false;
              }
            }
            throw error;
          }
        }
        if (active()) location.hash = supplier ? '#/supplies' : '#/requests';
      }
    });
  } catch (error) {
    if (active()) toast(error.message, { error: true });
  } finally {
    if (button) button.disabled = false;
  }
}
