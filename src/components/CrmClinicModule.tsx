import React, { useCallback, useEffect, useState } from 'react';
import { Calendar, Clock, Pencil, Trash2, UserPlus, Sparkles } from 'lucide-react';
import { apiRequest, formatRupiah } from '../api';
import type {
  AppointmentStatus,
  ClinicAppointment,
  ClinicLead,
  ClinicStats,
  ClinicTreatment,
  LeadSource,
  LeadStatus,
} from '../types';

const LEAD_SOURCES: LeadSource[] = ['INSTAGRAM', 'WHATSAPP', 'WEBSITE', 'PHONE', 'REFERRAL', 'OTHER'];
const LEAD_STATUSES: LeadStatus[] = [
  'NEW_MESSAGE',
  'INFO_SENT',
  'WAITING_APPOINTMENT',
  'APPOINTMENT_BOOKED',
  'NO_SHOW',
  'COMPLETED',
];
const APPOINTMENT_STATUSES: AppointmentStatus[] = [
  'SCHEDULED',
  'CONFIRMED',
  'COMPLETED',
  'CANCELLED',
  'NO_SHOW',
];

const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  NEW_MESSAGE: 'Pesan Baru',
  INFO_SENT: 'Info Terkirim',
  WAITING_APPOINTMENT: 'Menunggu Jadwal',
  APPOINTMENT_BOOKED: 'Jadwal Dibuat',
  NO_SHOW: 'Tidak Hadir',
  COMPLETED: 'Selesai',
};

const APPT_STATUS_LABELS: Record<AppointmentStatus, string> = {
  SCHEDULED: 'Terjadwal',
  CONFIRMED: 'Dikonfirmasi',
  COMPLETED: 'Selesai',
  CANCELLED: 'Dibatalkan',
  NO_SHOW: 'Tidak Hadir',
};

interface CrmClinicModuleProps {
  mode: 'leads' | 'treatments' | 'appointments';
  onNotify: (msg: string) => void;
}

export const CrmClinicModule: React.FC<CrmClinicModuleProps> = ({ mode, onNotify }) => {
  const [leads, setLeads] = useState<ClinicLead[]>([]);
  const [treatments, setTreatments] = useState<ClinicTreatment[]>([]);
  const [appointments, setAppointments] = useState<ClinicAppointment[]>([]);
  const [stats, setStats] = useState<ClinicStats | null>(null);
  const [loading, setLoading] = useState(true);

  // Lead form
  const [editingLeadId, setEditingLeadId] = useState<number | null>(null);
  const [leadForm, setLeadForm] = useState({
    full_name: '',
    phone: '',
    instagram_username: '',
    interested_treatment: '',
    source: 'INSTAGRAM' as LeadSource,
    status: 'NEW_MESSAGE' as LeadStatus,
    notes: '',
  });

  // Treatment form
  const [editingTreatmentId, setEditingTreatmentId] = useState<number | null>(null);
  const [treatForm, setTreatForm] = useState({
    name: '',
    category: '',
    description: '',
    duration_minutes: 60,
    base_price: 300000,
    active: true,
  });

  // Appointment form
  const [editingApptId, setEditingApptId] = useState<number | null>(null);
  const [apptForm, setApptForm] = useState({
    lead_id: '',
    treatment_id: '',
    appointment_date: new Date().toISOString().slice(0, 10),
    appointment_time: '10:00',
    assigned_staff: '',
    status: 'SCHEDULED' as AppointmentStatus,
    note: '',
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [lRes, tRes, aRes, sRes] = await Promise.all([
        apiRequest<{ leads: ClinicLead[] }>('/api/crm/clinic/leads'),
        apiRequest<{ treatments: ClinicTreatment[] }>('/api/crm/clinic/treatments'),
        apiRequest<{ appointments: ClinicAppointment[] }>('/api/crm/clinic/appointments'),
        apiRequest<ClinicStats>('/api/crm/clinic/stats'),
      ]);
      setLeads(lRes.leads);
      setTreatments(tRes.treatments);
      setAppointments(aRes.appointments);
      setStats(sRes);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleLeadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingLeadId) {
      await apiRequest(`/api/crm/clinic/leads/${editingLeadId}`, {
        method: 'PUT',
        body: JSON.stringify(leadForm),
      });
      onNotify('Data prospek (lead) diperbarui.');
    } else {
      await apiRequest('/api/crm/clinic/leads', {
        method: 'POST',
        body: JSON.stringify(leadForm),
      });
      onNotify('Prospek baru berhasil ditambahkan ke pipeline CRM.');
    }
    setEditingLeadId(null);
    setLeadForm({
      full_name: '',
      phone: '',
      instagram_username: '',
      interested_treatment: '',
      source: 'INSTAGRAM',
      status: 'NEW_MESSAGE',
      notes: '',
    });
    loadAll();
  };

  const handleLeadStatusPatch = async (id: number, status: LeadStatus) => {
    await apiRequest(`/api/crm/clinic/leads/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    onNotify(`Status prospek diubah ke ${LEAD_STATUS_LABELS[status]}.`);
    loadAll();
  };

  const handleDeleteLead = async (id: number) => {
    await apiRequest(`/api/crm/clinic/leads/${id}`, { method: 'DELETE' });
    onNotify('Data prospek dihapus.');
    loadAll();
  };

  const handleTreatmentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingTreatmentId) {
      await apiRequest(`/api/crm/clinic/treatments/${editingTreatmentId}`, {
        method: 'PUT',
        body: JSON.stringify(treatForm),
      });
      onNotify('Layanan treatment diperbarui.');
    } else {
      await apiRequest('/api/crm/clinic/treatments', {
        method: 'POST',
        body: JSON.stringify(treatForm),
      });
      onNotify('Layanan treatment klinik baru ditambahkan.');
    }
    setEditingTreatmentId(null);
    setTreatForm({
      name: '',
      category: '',
      description: '',
      duration_minutes: 60,
      base_price: 300000,
      active: true,
    });
    loadAll();
  };

  const handleDeleteTreatment = async (id: number) => {
    await apiRequest(`/api/crm/clinic/treatments/${id}`, { method: 'DELETE' });
    onNotify('Layanan treatment dihapus atau dinonaktifkan.');
    loadAll();
  };

  const handleApptSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      ...apptForm,
      lead_id: Number(apptForm.lead_id),
      treatment_id: Number(apptForm.treatment_id),
    };
    if (editingApptId) {
      await apiRequest(`/api/crm/clinic/appointments/${editingApptId}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      onNotify('Jadwal janji temu diperbarui.');
    } else {
      await apiRequest('/api/crm/clinic/appointments', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      onNotify('Janji temu baru berhasil dijadwalkan.');
    }
    setEditingApptId(null);
    setApptForm({
      lead_id: '',
      treatment_id: '',
      appointment_date: new Date().toISOString().slice(0, 10),
      appointment_time: '10:00',
      assigned_staff: '',
      status: 'SCHEDULED',
      note: '',
    });
    loadAll();
  };

  const handleApptStatusPatch = async (id: number, status: AppointmentStatus) => {
    await apiRequest(`/api/crm/clinic/appointments/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    onNotify(`Status janji temu diperbarui ke ${APPT_STATUS_LABELS[status]}.`);
    loadAll();
  };

  const handleDeleteAppt = async (id: number) => {
    await apiRequest(`/api/crm/clinic/appointments/${id}`, { method: 'DELETE' });
    onNotify('Janji temu dihapus.');
    loadAll();
  };

  return (
    <div className="space-y-6">
      {/* Conversion KPI Strip (from beauty-clinic-crm) */}
      {stats && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-xl border border-[#EFE7EE] bg-white p-4">
            <p className="text-xs text-[#6B5E76]">Total Prospek (Leads)</p>
            <p className="mt-1.5 font-mono text-xl font-semibold text-[#1F1926] tabular-nums">
              {stats.totalLeads}
            </p>
          </div>
          <div className="rounded-xl border border-[#EFE7EE] bg-white p-4">
            <p className="text-xs text-[#6B5E76]">Perlu Follow-Up</p>
            <p className="mt-1.5 font-mono text-xl font-semibold text-[#DB2777] tabular-nums">
              {stats.pendingLeads}
            </p>
          </div>
          <div className="rounded-xl border border-[#EFE7EE] bg-white p-4">
            <p className="text-xs text-[#6B5E76]">Janji Temu Hari Ini</p>
            <p className="mt-1.5 font-mono text-xl font-semibold text-[#9333EA] tabular-nums">
              {stats.todayAppointments}
            </p>
          </div>
          <div className="rounded-xl border border-[#EFE7EE] bg-white p-4">
            <p className="text-xs text-[#6B5E76]">Tingkat Konversi</p>
            <p className="mt-1.5 font-mono text-xl font-semibold text-emerald-700 tabular-nums">
              {stats.conversionRate}%
            </p>
          </div>
        </div>
      )}

      {/* LEADS MANAGEMENT */}
      {mode === 'leads' && (
        <>
          <form onSubmit={handleLeadSubmit} className="rounded-xl border border-[#EFE7EE] bg-white p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-[#1F1926]">
                <UserPlus className="h-4 w-4 text-[#DB2777]" />
                {editingLeadId ? 'Edit Prospek Pelanggan' : 'Tambah Prospek (Lead) Baru'}
              </h2>
              {editingLeadId && (
                <button
                  type="button"
                  onClick={() => setEditingLeadId(null)}
                  className="text-xs text-[#6B5E76] hover:underline"
                >
                  Batal Edit
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <input
                type="text"
                required
                value={leadForm.full_name}
                onChange={(e) => setLeadForm({ ...leadForm, full_name: e.target.value })}
                placeholder="Nama lengkap prospek"
                className="rounded-lg border border-[#E6DCE6] px-3 py-2 text-sm"
              />
              <input
                type="tel"
                required
                value={leadForm.phone}
                onChange={(e) => setLeadForm({ ...leadForm, phone: e.target.value })}
                placeholder="No. Telepon / WhatsApp"
                className="rounded-lg border border-[#E6DCE6] px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={leadForm.instagram_username}
                onChange={(e) => setLeadForm({ ...leadForm, instagram_username: e.target.value })}
                placeholder="Username Instagram (opsional)"
                className="rounded-lg border border-[#E6DCE6] px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                value={leadForm.interested_treatment}
                onChange={(e) => setLeadForm({ ...leadForm, interested_treatment: e.target.value })}
                placeholder="Treatment yang diminati"
                className="rounded-lg border border-[#E6DCE6] px-3 py-2 text-sm"
              />
              <select
                value={leadForm.source}
                onChange={(e) => setLeadForm({ ...leadForm, source: e.target.value as LeadSource })}
                className="rounded-lg border border-[#E6DCE6] bg-white px-3 py-2 text-sm"
              >
                {LEAD_SOURCES.map((s) => (
                  <option key={s} value={s}>
                    Sumber: {s}
                  </option>
                ))}
              </select>
              <select
                value={leadForm.status}
                onChange={(e) => setLeadForm({ ...leadForm, status: e.target.value as LeadStatus })}
                className="rounded-lg border border-[#E6DCE6] bg-white px-3 py-2 text-sm"
              >
                {LEAD_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {LEAD_STATUS_LABELS[st]}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap gap-3">
              <input
                type="text"
                value={leadForm.notes}
                onChange={(e) => setLeadForm({ ...leadForm, notes: e.target.value })}
                placeholder="Catatan follow-up atau kebutuhan kulit pelanggan..."
                className="flex-1 min-w-[240px] rounded-lg border border-[#E6DCE6] px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="rounded-lg bg-[#DB2777] px-5 py-2 text-xs font-semibold text-white hover:bg-[#BE185D]"
              >
                {editingLeadId ? 'Simpan Perubahan' : 'Simpan Lead'}
              </button>
            </div>
          </form>

          <div className="overflow-x-auto rounded-xl border border-[#EFE7EE] bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#EFE7EE] bg-[#FDFBFC] text-xs text-[#6B5E76]">
                <tr>
                  <th className="px-4 py-3 font-medium">Nama Prospek</th>
                  <th className="px-4 py-3 font-medium">Kontak</th>
                  <th className="px-4 py-3 font-medium">Minat Treatment</th>
                  <th className="px-4 py-3 font-medium">Sumber</th>
                  <th className="px-4 py-3 font-medium">Status Funnel</th>
                  <th className="px-4 py-3 font-medium text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE7EE]">
                {leads.map((lead) => (
                  <tr key={lead.id} className="hover:bg-[#FDFBFC]">
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#1F1926]">{lead.full_name}</p>
                      {lead.notes && <p className="mt-0.5 text-xs text-[#6B5E76]">{lead.notes}</p>}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-mono text-[#1F1926]">{lead.phone}</p>
                      {lead.instagram_username && <p className="text-[#9333EA]">{lead.instagram_username}</p>}
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-[#4A3F55]">{lead.interested_treatment}</td>
                    <td className="px-4 py-3 font-mono text-xs text-[#6B5E76]">{lead.source}</td>
                    <td className="px-4 py-3">
                      <select
                        value={lead.status}
                        onChange={(e) => handleLeadStatusPatch(lead.id, e.target.value as LeadStatus)}
                        className="rounded-md border border-[#E6DCE6] bg-white px-2 py-1 text-xs font-medium text-[#7C3AED]"
                      >
                        {LEAD_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {LEAD_STATUS_LABELS[st]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingLeadId(lead.id);
                          setLeadForm({
                            full_name: lead.full_name,
                            phone: lead.phone,
                            instagram_username: lead.instagram_username,
                            interested_treatment: lead.interested_treatment,
                            source: lead.source,
                            status: lead.status,
                            notes: lead.notes,
                          });
                        }}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#7C3AED] hover:underline"
                      >
                        <Pencil className="h-3.5 w-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteLead(lead.id)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:underline"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Hapus
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* TREATMENTS MANAGEMENT */}
      {mode === 'treatments' && (
        <>
          <form onSubmit={handleTreatmentSubmit} className="rounded-xl border border-[#EFE7EE] bg-white p-5 space-y-4">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-[#1F1926]">
              <Sparkles className="h-4 w-4 text-[#9333EA]" />
              {editingTreatmentId ? 'Edit Layanan Treatment' : 'Tambah Layanan Treatment Klinik'}
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <input
                type="text"
                required
                value={treatForm.name}
                onChange={(e) => setTreatForm({ ...treatForm, name: e.target.value })}
                placeholder="Nama treatment"
                className="rounded-lg border border-[#E6DCE6] px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                value={treatForm.category}
                onChange={(e) => setTreatForm({ ...treatForm, category: e.target.value })}
                placeholder="Kategori (mis. Facial & Hydration)"
                className="rounded-lg border border-[#E6DCE6] px-3 py-2 text-sm"
              />
              <input
                type="number"
                required
                min={15}
                value={treatForm.duration_minutes}
                onChange={(e) => setTreatForm({ ...treatForm, duration_minutes: Number(e.target.value) })}
                placeholder="Durasi (menit)"
                className="rounded-lg border border-[#E6DCE6] px-3 py-2 font-mono text-sm"
              />
              <input
                type="number"
                required
                min={0}
                value={treatForm.base_price}
                onChange={(e) => setTreatForm({ ...treatForm, base_price: Number(e.target.value) })}
                placeholder="Tarif dasar (Rp)"
                className="rounded-lg border border-[#E6DCE6] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="text"
                value={treatForm.description}
                onChange={(e) => setTreatForm({ ...treatForm, description: e.target.value })}
                placeholder="Deskripsi manfaat dan prosedur singkat..."
                className="flex-1 min-w-[240px] rounded-lg border border-[#E6DCE6] px-3 py-2 text-sm"
              />
              <label className="flex items-center gap-2 text-xs text-[#4A3F55]">
                <input
                  type="checkbox"
                  checked={treatForm.active}
                  onChange={(e) => setTreatForm({ ...treatForm, active: e.target.checked })}
                  className="accent-[#9333EA]"
                />
                Layanan Aktif
              </label>
              <button
                type="submit"
                className="rounded-lg bg-[#9333EA] px-5 py-2 text-xs font-semibold text-white hover:bg-[#7E22CE]"
              >
                {editingTreatmentId ? 'Simpan Treatment' : 'Tambah Treatment'}
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {treatments.map((tr) => (
              <div key={tr.id} className="flex flex-col justify-between rounded-xl border border-[#EFE7EE] bg-white p-5">
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#9333EA]">{tr.category}</span>
                    <span className={tr.active === 1 ? 'text-emerald-700 font-medium' : 'text-[#8F809B]'}>
                      {tr.active === 1 ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-base font-semibold text-[#1F1926]">{tr.name}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#6B5E76]">{tr.description}</p>
                </div>
                <div className="mt-4 border-t border-[#EFE7EE] pt-3 flex items-center justify-between">
                  <div className="text-xs">
                    <span className="font-mono font-semibold text-[#DB2777]">{formatRupiah(tr.base_price)}</span>
                    <span className="mx-1.5 text-[#9B8CA6]">·</span>
                    <span className="font-mono text-[#6B5E76]">{tr.duration_minutes} menit</span>
                  </div>
                  <div className="space-x-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTreatmentId(tr.id);
                        setTreatForm({
                          name: tr.name,
                          category: tr.category,
                          description: tr.description,
                          duration_minutes: tr.duration_minutes,
                          base_price: tr.base_price,
                          active: tr.active === 1,
                        });
                      }}
                      className="text-xs font-medium text-[#7C3AED] hover:underline"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteTreatment(tr.id)}
                      className="text-xs font-medium text-red-600 hover:underline"
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* APPOINTMENTS SCHEDULING */}
      {mode === 'appointments' && (
        <>
          <form onSubmit={handleApptSubmit} className="rounded-xl border border-[#EFE7EE] bg-white p-5 space-y-4">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-[#1F1926]">
              <Calendar className="h-4 w-4 text-[#9333EA]" />
              {editingApptId ? 'Edit Jadwal Janji Temu' : 'Buat Janji Temu Klinik Baru'}
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <select
                required
                value={apptForm.lead_id}
                onChange={(e) => setApptForm({ ...apptForm, lead_id: e.target.value })}
                className="rounded-lg border border-[#E6DCE6] bg-white px-3 py-2 text-sm"
              >
                <option value="">Pilih Prospek / Pelanggan</option>
                {leads.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.full_name} ({l.interested_treatment})
                  </option>
                ))}
              </select>
              <select
                required
                value={apptForm.treatment_id}
                onChange={(e) => setApptForm({ ...apptForm, treatment_id: e.target.value })}
                className="rounded-lg border border-[#E6DCE6] bg-white px-3 py-2 text-sm"
              >
                <option value="">Pilih Layanan Treatment</option>
                {treatments
                  .filter((t) => t.active === 1)
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.duration_minutes}m)
                    </option>
                  ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  required
                  value={apptForm.appointment_date}
                  onChange={(e) => setApptForm({ ...apptForm, appointment_date: e.target.value })}
                  className="rounded-lg border border-[#E6DCE6] px-2.5 py-2 font-mono text-xs"
                />
                <input
                  type="time"
                  required
                  value={apptForm.appointment_time}
                  onChange={(e) => setApptForm({ ...apptForm, appointment_time: e.target.value })}
                  className="rounded-lg border border-[#E6DCE6] px-2.5 py-2 font-mono text-xs"
                />
              </div>
              <input
                type="text"
                value={apptForm.assigned_staff}
                onChange={(e) => setApptForm({ ...apptForm, assigned_staff: e.target.value })}
                placeholder="Dokter / Beautician bertugas"
                className="rounded-lg border border-[#E6DCE6] px-3 py-2 text-sm"
              />
              <select
                value={apptForm.status}
                onChange={(e) => setApptForm({ ...apptForm, status: e.target.value as AppointmentStatus })}
                className="rounded-lg border border-[#E6DCE6] bg-white px-3 py-2 text-sm"
              >
                {APPOINTMENT_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {APPT_STATUS_LABELS[st]}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={apptForm.note}
                onChange={(e) => setApptForm({ ...apptForm, note: e.target.value })}
                placeholder="Catatan janji temu"
                className="rounded-lg border border-[#E6DCE6] px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="rounded-lg bg-[#DB2777] px-5 py-2 text-xs font-semibold text-white hover:bg-[#BE185D]"
            >
              {editingApptId ? 'Simpan Jadwal' : 'Jadwalkan Janji Temu'}
            </button>
          </form>

          <div className="overflow-x-auto rounded-xl border border-[#EFE7EE] bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#EFE7EE] bg-[#FDFBFC] text-xs text-[#6B5E76]">
                <tr>
                  <th className="px-4 py-3 font-medium">Tanggal &amp; Jam</th>
                  <th className="px-4 py-3 font-medium">Pelanggan / Prospek</th>
                  <th className="px-4 py-3 font-medium">Treatment</th>
                  <th className="px-4 py-3 font-medium">Staf Bertugas</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE7EE]">
                {appointments.map((appt) => (
                  <tr key={appt.id} className="hover:bg-[#FDFBFC]">
                    <td className="px-4 py-3 font-mono text-xs text-[#1F1926]">
                      <div>{appt.appointment_date}</div>
                      <div className="mt-0.5 flex items-center gap-1 text-[#6B5E76]">
                        <Clock className="h-3 w-3" /> {appt.appointment_time}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-xs font-semibold text-[#1F1926]">{appt.lead_name}</p>
                      <p className="font-mono text-[11px] text-[#6B5E76]">{appt.lead_phone}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#4A3F55]">{appt.treatment_name}</td>
                    <td className="px-4 py-3 text-xs text-[#4A3F55]">{appt.assigned_staff || '-'}</td>
                    <td className="px-4 py-3">
                      <select
                        value={appt.status}
                        onChange={(e) => handleApptStatusPatch(appt.id, e.target.value as AppointmentStatus)}
                        className="rounded-md border border-[#E6DCE6] bg-white px-2 py-1 text-xs font-medium text-[#9333EA]"
                      >
                        {APPOINTMENT_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {APPT_STATUS_LABELS[st]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingApptId(appt.id);
                          setApptForm({
                            lead_id: String(appt.lead_id),
                            treatment_id: String(appt.treatment_id),
                            appointment_date: appt.appointment_date,
                            appointment_time: appt.appointment_time,
                            assigned_staff: appt.assigned_staff,
                            status: appt.status,
                            note: appt.note,
                          });
                        }}
                        className="text-xs font-medium text-[#7C3AED] hover:underline"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteAppt(appt.id)}
                        className="text-xs font-medium text-red-600 hover:underline"
                      >
                        Hapus
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {loading && appointments.length === 0 && (
              <p className="p-6 text-center text-xs text-[#6B5E76]">Memuat jadwal klinik...</p>
            )}
          </div>
        </>
      )}
    </div>
  );
};
