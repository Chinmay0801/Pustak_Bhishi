import { useState, useEffect } from 'react';
import { Download } from 'lucide-react';
import { getGlobalSettings, updateGlobalSettings } from '../../services/settingsService';
import { DEFAULT_LOAN_POLICY, normalizePolicy, todayIST } from '../../lib/loanPolicy';
import { bookRows, loanRows } from '../../lib/excelExport';
import { useToast } from '../../context/ToastContext';
import { Field, SectionTitle } from '../../components/ui';
import { BTN_PRIMARY, BTN_SECONDARY, CARD, INPUT } from '../../components/styles';

export default function ConfigTab({ admin }) {
  const { books, txns, ownerPhones, loading } = admin;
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
      const workbook = xlsx.utils.book_new();
      xlsx.utils.book_append_sheet(workbook, xlsx.utils.aoa_to_sheet(bookRows(books, ownerPhones)), 'Books');
      xlsx.utils.book_append_sheet(workbook, xlsx.utils.aoa_to_sheet(loanRows(txns.filter(t => !t.isReturned))), 'On loan');
      xlsx.utils.book_append_sheet(workbook, xlsx.utils.aoa_to_sheet(loanRows(txns)), 'Borrow history');
      xlsx.writeFile(workbook, `Pustak_Bhishi_backup_${todayIST()}.xlsx`);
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
        <SectionTitle>Backup to Excel</SectionTitle>
        <p className="mb-4 text-[15px] text-soft">
          One Excel file with every book and its owner, who has what right now, and every loan, return and fine. The Books sheet can be imported again in Books → Import from Excel.
        </p>
        <button onClick={handleExportExcel} disabled={loading} className={BTN_SECONDARY}>
          <Download size={18} strokeWidth={1.5} />
          Download backup
        </button>
      </section>
    </div>
  );
}
