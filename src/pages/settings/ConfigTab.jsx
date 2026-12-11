import { useState, useEffect } from 'react';
import { Download } from 'lucide-react';
import { getGlobalSettings, updateGlobalSettings } from '../../services/settingsService';
import { DEFAULT_LOAN_POLICY, normalizePolicy } from '../../lib/loanPolicy';
import { useToast } from '../../context/ToastContext';
import { Field, SectionTitle } from '../../components/ui';
import { BTN_PRIMARY, BTN_SECONDARY, CARD, INPUT } from '../../components/styles';

function fmtDateTime(value) {
  return value ? (value.toDate ? value.toDate() : new Date(value)).toLocaleString() : '';
}

export default function ConfigTab({ admin }) {
  const { txns, loading } = admin;
  const showToast = useToast();
  const [settings, setSettings] = useState({ libraryName: '', contactNumber: '', ...DEFAULT_LOAN_POLICY });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getGlobalSettings()
      .then((s) => { if (s) setSettings((prev) => ({ ...prev, ...s, ...normalizePolicy(s) })); })
      .catch((err) => console.error('Failed to load settings', err));
  }, []);

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const { libraryName = '', contactNumber = '' } = settings;
      await updateGlobalSettings({ libraryName, contactNumber, ...normalizePolicy(settings) });
      showToast('Settings saved. A new loan period applies to books borrowed from now on.');
    } catch (err) {
      showToast('Failed to save the settings: ' + err.message, 'error');
    }
    setSaving(false);
  }

  async function handleExportExcel() {
    try {
      const xlsx = await import('xlsx');
      const exportData = txns.map(t => ({
        'Book Title': t.bookTitle,
        'Member': t.userName,
        'Member ID': t.userId,
        'Borrowed Date': fmtDateTime(t.borrowedAt) || 'N/A',
        'Due Date': fmtDateTime(t.dueDate) || 'N/A',
        'Returned Date': fmtDateTime(t.returnedAt) || 'Not Returned',
        'Status': t.isReturned ? 'Returned' : (t.isOverdue ? 'Overdue' : 'Active'),
        'Fine Recorded (₹)': t.fineAmount ?? '',
        'Fine Outstanding (₹)': t.fineDue || 0,
      }));

      const worksheet = xlsx.utils.json_to_sheet(exportData);
      const workbook = xlsx.utils.book_new();
      xlsx.utils.book_append_sheet(workbook, worksheet, "Borrow History");
      xlsx.writeFile(workbook, "Library_Transactions_Export.xlsx");
    } catch (err) {
      showToast('Failed to export: ' + err.message, 'error');
    }
  }

  const set = (key) => (e) => setSettings({ ...settings, [key]: e.target.value });

  return (
    <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
      <section className={CARD}>
        <SectionTitle>Library settings</SectionTitle>
        <form onSubmit={handleSave} className="space-y-4">
          <Field label="Library name">
            <input type="text" value={settings.libraryName} onChange={set('libraryName')} className={INPUT} />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Loan period (days)">
              <input type="number" min="1" value={settings.loanDays} onChange={set('loanDays')} className={INPUT} />
            </Field>
            <Field label="Overdue fine (₹)">
              <input type="number" min="0" value={settings.fineAmount} onChange={set('fineAmount')} className={INPUT} />
            </Field>
          </div>
          <Field label="Admin WhatsApp number">
            <input type="tel" value={settings.contactNumber} onChange={set('contactNumber')} className={INPUT} />
          </Field>
          <button type="submit" disabled={saving} className={BTN_PRIMARY}>{saving ? 'Saving…' : 'Save settings'}</button>
        </form>
      </section>

      <section className={CARD}>
        <SectionTitle>Export</SectionTitle>
        <p className="mb-4 text-[15px] text-soft">Every loan, return and fine in one Excel file</p>
        <button onClick={handleExportExcel} disabled={loading} className={BTN_SECONDARY}>
          <Download size={18} strokeWidth={1.5} />
          Export transactions
        </button>
      </section>
    </div>
  );
}
