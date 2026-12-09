import React, { useState, useEffect } from 'react';
import { FlaskConical, Microscope, Search, X } from 'lucide-react';
import { Experiment } from '../types/index.js';

interface NewExperimentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreateSuccess: (createdExp: Experiment) => void;
  token: string | null;
  lockedType?: 'mtt' | 'fluorescence';
}

export const NewExperimentModal: React.FC<NewExperimentModalProps> = ({
  isOpen,
  onClose,
  onCreateSuccess,
  token,
  lockedType,
}) => {
  const [experimentType, setExperimentType] = useState<'mtt' | 'fluorescence'>(lockedType || 'mtt');
  const [title, setTitle] = useState<string>('');
  const [cellLineSearch, setCellLineSearch] = useState<string>('');
  const [selectedCellLine, setSelectedCellLine] = useState<string>('MCF-7');
  const [customCellLine, setCustomCellLine] = useState<string>('');
  const [compound, setCompound] = useState<string>('');
  const [unit, setUnit] = useState<string>('µM');
  const [replicates, setReplicates] = useState<number>(3);
  const [plateFormat, setPlateFormat] = useState<number>(96);
  const [incubationTime, setIncubationTime] = useState<string>('24 Hours');
  const [notes, setNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [showCellLineDropdown, setShowCellLineDropdown] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      if (lockedType) {
        setExperimentType(lockedType);
      }
      setTitle('');
      setCompound('');
      setNotes('');
      setShowCellLineDropdown(false);
    }
  }, [isOpen, lockedType]);

  if (!isOpen) return null;

  const cellLinesList = ['MCF-7', 'HeLa', 'A549', 'HCT116', 'HepG2', 'U87', 'PC3', 'Other'];

  const filteredCellLines = cellLinesList.filter(cl =>
    cl.toLowerCase().includes(cellLineSearch.toLowerCase())
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !compound.trim()) return;

    const finalCellLine = selectedCellLine === 'Other' ? customCellLine.trim() || 'Other' : selectedCellLine;

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/experiments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: title.trim(),
          description: notes.trim(),
          type: experimentType,
          cell_line: finalCellLine,
          compound: compound.trim(),
          principal_investigator: 'S. Samyuktha', // Standard PI
          status: 'In Progress',
          num_concentrations: 8, // Standard Default
          num_replicates: experimentType === 'mtt' ? Number(replicates) : 1,
        }),
      });

      if (res.ok) {
        const createdExp = await res.json();
        createdExp.concentration_unit = unit;
        createdExp.incubation_time = incubationTime;
        createdExp.plate_format = plateFormat;
        try {
          localStorage.setItem(
            `cellviz_exp_info_meta_${createdExp.id}`,
            JSON.stringify({
              title: createdExp.title,
              researcherName: createdExp.principal_investigator || 'S. Samyuktha',
              experimentDate: new Date().toISOString().split('T')[0],
              cellLine: finalCellLine,
              compound: compound.trim(),
              concentrationUnit: unit,
              replicates: Number(replicates),
              plateFormat: `${plateFormat}-Well`,
              incubationTime,
              notes: notes.trim(),
            })
          );
        } catch {}
        onCreateSuccess(createdExp);
        onClose();
      } else {
        const data = await res.json();
        alert(data.error || 'Failed to create experiment');
      }
    } catch (err) {
      console.error('Failed to create experiment:', err);
      alert('An error occurred while creating the experiment.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto font-sans relative">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1 text-slate-400 hover:text-slate-600 rounded-lg transition"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header */}
        <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3 pr-8">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center border shrink-0 ${
              lockedType === 'fluorescence'
                ? 'bg-teal-50 text-teal-700 border-teal-100'
                : 'bg-emerald-50 text-emerald-700 border-emerald-100'
            }`}
          >
            {lockedType === 'fluorescence' ? (
              <Microscope className="w-5 h-5" />
            ) : (
              <FlaskConical className="w-5 h-5" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base font-bold text-slate-900">
                {lockedType === 'mtt'
                  ? 'New MTT Experiment'
                  : lockedType === 'fluorescence'
                  ? 'New Fluorescence Experiment'
                  : 'Create New Experiment'}
              </h3>
              {lockedType === 'mtt' && (
                <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold uppercase tracking-wider bg-emerald-50 text-emerald-800 border border-emerald-200">
                  MTT Assay
                </span>
              )}
              {lockedType === 'fluorescence' && (
                <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold uppercase tracking-wider bg-teal-50 text-teal-800 border border-teal-200">
                  Fluorescence
                </span>
              )}
            </div>
            <p className="text-[10px] text-slate-500 uppercase tracking-widest font-mono">
              Laboratory Specification Sheet
            </p>
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4 text-xs font-sans">
          
          {/* Assay Methodology Type (only shown when unlocked, e.g. from Dashboard) */}
          {!lockedType && (
            <div>
              <label className="block font-bold text-slate-500 uppercase tracking-wider mb-1">
                Assay Methodology *
              </label>
              <div className="grid grid-cols-2 gap-2 bg-slate-50 p-1 rounded-xl border border-slate-200 text-center font-mono">
                <button
                  type="button"
                  onClick={() => setExperimentType('mtt')}
                  className={`py-2 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                    experimentType === 'mtt'
                      ? 'bg-emerald-800 text-white shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  MTT ASSAY
                </button>
                <button
                  type="button"
                  onClick={() => setExperimentType('fluorescence')}
                  className={`py-2 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                    experimentType === 'fluorescence'
                      ? 'bg-emerald-800 text-white shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  MICROSCOPY ANALYSIS
                </button>
              </div>
            </div>
          )}

          {/* Experiment Title */}
          <div>
            <label className="block font-bold text-slate-500 uppercase tracking-wider mb-1">
              Experiment Name *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. U87 Glioblastoma Cytotoxicity Assay"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-emerald-700 focus:border-transparent text-slate-900 shadow-sm"
            />
          </div>

          {/* Cell Line Searchable Selection */}
          <div className="relative">
            <label className="block font-bold text-slate-500 uppercase tracking-wider mb-1">
              Cell Line *
            </label>
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowCellLineDropdown(!showCellLineDropdown)}
                className="w-full text-left px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-emerald-700 bg-white text-slate-900 flex justify-between items-center shadow-sm"
              >
                <span>{selectedCellLine}</span>
                <span className="text-slate-400">▼</span>
              </button>

              {showCellLineDropdown && (
                <div className="absolute left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl z-50 p-2 space-y-2 max-h-56 overflow-y-auto">
                  <div className="relative flex items-center">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2" />
                    <input
                      type="text"
                      placeholder="Search cell line..."
                      value={cellLineSearch}
                      onChange={(e) => setCellLineSearch(e.target.value)}
                      className="w-full pl-8 pr-2.5 py-1.5 text-[11px] border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-700"
                    />
                  </div>
                  <div className="space-y-0.5">
                    {filteredCellLines.map((cl) => (
                      <button
                        key={cl}
                        type="button"
                        onClick={() => {
                          setSelectedCellLine(cl);
                          setShowCellLineDropdown(false);
                          setCellLineSearch('');
                        }}
                        className={`w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] transition ${
                          selectedCellLine === cl
                            ? 'bg-emerald-50 text-emerald-800 font-bold'
                            : 'hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        {cl}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {selectedCellLine === 'Other' && (
              <input
                type="text"
                required
                value={customCellLine}
                onChange={(e) => setCustomCellLine(e.target.value)}
                placeholder="Enter custom cell line name"
                className="w-full mt-2 px-3 py-2 rounded-lg border border-slate-200 text-xs focus:ring-1 focus:ring-emerald-700 text-slate-900"
              />
            )}
          </div>

          {/* Compound Name */}
          <div>
            <label className="block font-bold text-slate-500 uppercase tracking-wider mb-1">
              Compound Name *
            </label>
            <input
              type="text"
              required
              value={compound}
              onChange={(e) => setCompound(e.target.value)}
              placeholder="e.g. Doxorubicin"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-emerald-700 focus:border-transparent text-slate-900 shadow-sm"
            />
          </div>

          {/* Concentration Unit & Number of Replicates (MTT Only) */}
          {experimentType === 'mtt' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Concentration Unit
                </label>
                <select
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs focus:ring-1 focus:ring-emerald-700 text-slate-900 bg-white"
                >
                  <option value="µM">µM</option>
                  <option value="nM">nM</option>
                  <option value="mM">mM</option>
                  <option value="mg/mL">mg/mL</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Number of Replicates
                </label>
                <select
                  value={replicates}
                  onChange={(e) => setReplicates(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs focus:ring-1 focus:ring-emerald-700 text-slate-900 bg-white"
                >
                  <option value={3}>3 Replicates</option>
                  <option value={4}>4 Replicates</option>
                  <option value={5}>5 Replicates</option>
                  <option value={6}>6 Replicates</option>
                </select>
              </div>
            </div>
          )}

          {/* Plate Format & Incubation Time */}
          <div className="grid grid-cols-2 gap-3">
            {experimentType === 'mtt' && (
              <div>
                <label className="block font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Plate Format
                </label>
                <select
                  value={plateFormat}
                  onChange={(e) => setPlateFormat(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs focus:ring-1 focus:ring-emerald-700 text-slate-900 bg-white"
                >
                  <option value={96}>96 Well</option>
                  <option value={384}>384 Well</option>
                </select>
              </div>
            )}

            <div className={experimentType === 'mtt' ? '' : 'col-span-2'}>
              <label className="block font-bold text-slate-500 uppercase tracking-wider mb-1">
                Incubation Time
              </label>
              <select
                value={incubationTime}
                onChange={(e) => setIncubationTime(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs focus:ring-1 focus:ring-emerald-700 text-slate-900 bg-white"
              >
                <option value="24 Hours">24 Hours</option>
                <option value="48 Hours">48 Hours</option>
                <option value="72 Hours">72 Hours</option>
              </select>
            </div>
          </div>

          {/* Notes (Optional) */}
          <div>
            <label className="block font-bold text-slate-500 uppercase tracking-wider mb-1">
              Notes (Optional)
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Enter optional description or notes about the study..."
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs focus:ring-1 focus:ring-emerald-700 text-slate-900"
            />
          </div>

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-slate-400 hover:bg-slate-50 rounded-lg transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2.5 bg-[#0d1f13] hover:bg-[#1a3321] text-white font-mono font-bold rounded-lg transition shadow-md flex items-center gap-2 border border-[#1a3321]"
            >
              {isSubmitting ? 'Creating...' : 'CREATE EXPERIMENT'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
