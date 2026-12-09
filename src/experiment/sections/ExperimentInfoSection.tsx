import React, { useState, useEffect, useRef } from 'react';
import { Experiment } from '../../types/index.js';
import { useAuth } from '../../auth/AuthContext';
import { Check, FlaskConical, Microscope, RotateCcw } from 'lucide-react';

export const ExperimentInfoSection: React.FC<{
  experiment: Experiment;
  onUpdateExperiment: (updatedExp: Experiment) => void;
}> = ({ experiment, onUpdateExperiment }) => {
  const { token } = useAuth();
  const storageKey = `cellviz_exp_info_meta_${experiment.id}`;

  const getInitialState = () => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return {
      title: experiment.title || '',
      researcherName: experiment.principal_investigator || 'Dr. Alex Rivera',
      experimentDate: new Date(experiment.created_at).toISOString().split('T')[0],
      cellLine: experiment.cell_line || '',
      compoundName: experiment.compound || '',
      concentrationUnit: 'µM',
      replicates: 3,
      plateFormat: '96-Well',
      incubationTime: '24 Hours',
      notes: experiment.description || '',
    };
  };

  const [form, setForm] = useState(getInitialState);
  const [savingStatus, setSavingStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const isInitialMount = useRef(true);

  useEffect(() => {
    setForm(getInitialState());
  }, [experiment.id]);

  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }
    if (!form.title.trim()) return;
    setSavingStatus('saving');

    const timer = setTimeout(async () => {
      try {
        localStorage.setItem(storageKey, JSON.stringify(form));
        const updatedExp = {
          ...experiment,
          title: form.title.trim(),
          cell_line: form.cellLine.trim(),
          compound: form.compoundName.trim(),
          principal_investigator: form.researcherName.trim(),
          description: form.notes.trim(),
          updated_at: new Date().toISOString(),
        };
        onUpdateExperiment(updatedExp);

        await fetch(`/api/experiments/${experiment.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            title: form.title.trim(),
            cell_line: form.cellLine.trim(),
            compound: form.compoundName.trim(),
            principal_investigator: form.researcherName.trim(),
            description: form.notes.trim(),
          }),
        });
        setSavingStatus('saved');
        setTimeout(() => setSavingStatus('idle'), 1500);
      } catch (e) {
        setSavingStatus('idle');
      }
    }, 500);

    return () => clearTimeout(timer);
  }, [form]);

  const handleChange = (field: string, value: any) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const isMtt = experiment.type === 'mtt';

  return (
    <div className="max-w-2xl mx-auto space-y-4 font-sans text-xs">
      <div className="flex items-center justify-between bg-white px-4 py-3 rounded-xl border border-slate-200 shadow-sm">
        <h2 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
          {isMtt ? <FlaskConical className="w-4 h-4 text-emerald-800" /> : <Microscope className="w-4 h-4 text-emerald-800" />}
          Assay Specifications
        </h2>
        <div className="font-mono text-[10px]">
          {savingStatus === 'saving' && <span className="text-amber-700 flex items-center gap-1"><RotateCcw className="w-3 h-3 animate-spin" /> Saving...</span>}
          {savingStatus === 'saved' && <span className="text-emerald-800 flex items-center gap-1"><Check className="w-3 h-3" /> Saved</span>}
          {savingStatus === 'idle' && <span className="text-slate-400">Auto-saved</span>}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-5">
        <div className="space-y-3">
          <h3 className="font-bold text-slate-800 border-b border-slate-100 pb-1.5 uppercase font-mono">1. Experiment Details</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block font-bold text-slate-400 uppercase mb-1">Experiment Name *</label>
              <input type="text" required value={form.title} onChange={(e) => handleChange('title', e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:ring-1 focus:ring-emerald-700 text-slate-900" />
            </div>
            <div>
              <label className="block font-bold text-slate-400 uppercase mb-1">Experiment ID</label>
              <input type="text" readOnly value={experiment.id} className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-slate-500 font-mono cursor-not-allowed" />
            </div>
            <div>
              <label className="block font-bold text-slate-400 uppercase mb-1">Experiment Date</label>
              <input type="date" value={form.experimentDate} onChange={(e) => handleChange('experimentDate', e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-slate-900 focus:ring-1 focus:ring-emerald-700" />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-bold text-slate-400 uppercase mb-1">Researcher Name</label>
              <input type="text" value={form.researcherName} onChange={(e) => handleChange('researcherName', e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-slate-900 focus:ring-1 focus:ring-emerald-700" />
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <h3 className="font-bold text-slate-800 border-b border-slate-100 pb-1.5 uppercase font-mono">{isMtt ? '2. MTT Setup' : '2. Microscopy Setup'}</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-400 uppercase mb-1">Cell Line *</label>
              <input type="text" required value={form.cellLine} onChange={(e) => handleChange('cellLine', e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-slate-900 focus:ring-1 focus:ring-emerald-700 font-bold" />
            </div>
            <div>
              <label className="block font-bold text-slate-400 uppercase mb-1">Compound/Drug Name *</label>
              <input type="text" required value={form.compoundName} onChange={(e) => handleChange('compoundName', e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-slate-900 focus:ring-1 focus:ring-emerald-700 font-bold" />
            </div>
            {isMtt && (
              <>
                <div>
                  <label className="block font-bold text-slate-400 uppercase mb-1">Concentration Unit</label>
                  <select value={form.concentrationUnit} onChange={(e) => handleChange('concentrationUnit', e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-slate-900 bg-white focus:ring-1 focus:ring-emerald-700">
                    <option value="µM">µM</option>
                    <option value="nM">nM</option>
                    <option value="mM">mM</option>
                    <option value="µg/mL">µg/mL</option>
                    <option value="mg/mL">mg/mL</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-400 uppercase mb-1">Number of Replicates</label>
                  <select value={form.replicates} onChange={(e) => handleChange('replicates', Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-slate-900 bg-white focus:ring-1 focus:ring-emerald-700">
                    <option value={3}>3</option>
                    <option value={4}>4</option>
                    <option value={5}>5</option>
                    <option value={6}>6</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-400 uppercase mb-1">Plate Format</label>
                  <select value={form.plateFormat} onChange={(e) => handleChange('plateFormat', e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-slate-900 bg-white focus:ring-1 focus:ring-emerald-700">
                    <option value="96-Well">96-Well</option>
                    <option value="384-Well">384-Well</option>
                  </select>
                </div>
              </>
            )}
            <div className={isMtt ? '' : 'sm:col-span-2'}>
              <label className="block font-bold text-slate-400 uppercase mb-1">Incubation Time</label>
              <select value={form.incubationTime} onChange={(e) => handleChange('incubationTime', e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-slate-900 bg-white focus:ring-1 focus:ring-emerald-700">
                <option value="24 Hours">24 Hours</option>
                <option value="48 Hours">48 Hours</option>
                <option value="72 Hours">72 Hours</option>
              </select>
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <h3 className="font-bold text-slate-800 border-b border-slate-100 pb-1.5 uppercase font-mono">3. Notes (Optional)</h3>
          <textarea rows={2} value={form.notes} onChange={(e) => handleChange('notes', e.target.value)} placeholder="Observations or laboratory remarks..." className="w-full px-3 py-2 rounded-lg border border-slate-200 text-slate-900 focus:ring-1 focus:ring-emerald-700" />
        </div>
      </div>
    </div>
  );
};
