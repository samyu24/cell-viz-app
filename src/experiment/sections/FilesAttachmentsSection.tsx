import React, { useState } from 'react';
import { Experiment } from '../../types/index.js';
import { UploadCloud, FileText, Image as ImageIcon, FileSpreadsheet, Trash2, Download, Check, HardDrive } from 'lucide-react';

interface FilesAttachmentsSectionProps {
  experiment: Experiment;
}

interface AttachmentFile {
  id: string;
  name: string;
  size: string;
  type: 'tiff' | 'csv' | 'pdf' | 'png' | 'raw';
  uploadedAt: string;
}

export const FilesAttachmentsSection: React.FC<FilesAttachmentsSectionProps> = ({
  experiment,
}) => {
  const [files, setFiles] = useState<AttachmentFile[]>([
    {
      id: 'f1',
      name: `${experiment.title.replace(/\s+/g, '_')}_raw_absorbance.csv`,
      size: '142 KB',
      type: 'csv',
      uploadedAt: new Date(experiment.created_at).toLocaleDateString(),
    },
    {
      id: 'f2',
      name: `Field_01_Calcein_PI_Merged_40X.tiff`,
      size: '18.4 MB',
      type: 'tiff',
      uploadedAt: new Date(experiment.created_at).toLocaleDateString(),
    },
    {
      id: 'f3',
      name: `CellViability_Protocol_SOP_2026.pdf`,
      size: '1.2 MB',
      type: 'pdf',
      uploadedAt: new Date(experiment.created_at).toLocaleDateString(),
    },
  ]);

  const [uploading, setUploading] = useState<boolean>(false);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    setUploading(true);
    setTimeout(() => {
      const newFileObj: AttachmentFile = {
        id: 'file_' + Date.now(),
        name: e.target.files![0].name,
        size: `${(e.target.files![0].size / 1024).toFixed(1)} KB`,
        type: e.target.files![0].name.endsWith('.csv') ? 'csv' : 'raw',
        uploadedAt: new Date().toLocaleDateString(),
      };
      setFiles([newFileObj, ...files]);
      setUploading(false);
    }, 800);
  };

  const handleDeleteFile = (id: string) => {
    setFiles(files.filter((f) => f.id !== id));
  };

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Upload Box */}
      <div className="bg-white p-6 rounded-2xl border border-[#d1e0d6] shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-[#f0f4f1] pb-3">
          <div>
            <h2 className="text-base font-bold text-[#1a3321] flex items-center gap-2">
              <HardDrive className="w-5 h-5 text-[#2d5a3c]" /> Files & Experimental Attachments
            </h2>
            <p className="text-xs text-[#8da494] mt-0.5">
              Upload raw microplate reader CSVs, microscopy TIFF files, protocols, or analytical attachments.
            </p>
          </div>
          <span className="text-xs font-mono font-bold text-[#2d5a3c] bg-[#eef5f1] border border-[#d1e0d6] px-2.5 py-1 rounded">
            {files.length} Files Attached
          </span>
        </div>

        <div className="border-2 border-dashed border-[#d1e0d6] hover:border-[#2d5a3c] bg-[#f9fbf9] p-8 rounded-xl text-center space-y-3 transition">
          <UploadCloud className="w-10 h-10 text-[#2d5a3c] mx-auto" />
          <div className="text-xs font-bold text-[#1a3321]">
            {uploading ? 'Uploading Attachment...' : 'Drag and drop lab files here, or browse'}
          </div>
          <p className="text-[11px] text-[#8da494]">
            Supports TIFF, PNG, CSV, TXT, PDF up to 50 MB per file.
          </p>
          <label className="inline-block px-4 py-2 bg-[#0d1f13] hover:bg-[#1a3321] text-white text-xs font-mono font-bold rounded-lg cursor-pointer transition shadow-sm border border-[#1a3321]">
            BROWSE FILES
            <input type="file" className="hidden" onChange={handleFileUpload} />
          </label>
        </div>
      </div>

      {/* Files List */}
      <div className="bg-white rounded-xl border border-[#d1e0d6] shadow-sm overflow-hidden">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#f9fbf9] border-b border-[#d1e0d6] text-[#8da494] uppercase tracking-wider font-mono text-[10px] font-bold">
            <tr>
              <th className="px-5 py-3">File Name</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Size</th>
              <th className="px-4 py-3">Uploaded Date</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#f0f4f1]">
            {files.map((file) => (
              <tr key={file.id} className="hover:bg-[#f4f8f5] transition">
                <td className="px-5 py-3.5 font-bold text-[#1a3321] flex items-center gap-2">
                  {file.type === 'csv' ? (
                    <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : file.type === 'tiff' || file.type === 'png' ? (
                    <ImageIcon className="w-4 h-4 text-blue-600 shrink-0" />
                  ) : (
                    <FileText className="w-4 h-4 text-slate-600 shrink-0" />
                  )}
                  <span>{file.name}</span>
                </td>

                <td className="px-4 py-3.5 whitespace-nowrap">
                  <span className="px-2 py-0.5 rounded bg-[#eef5f1] text-[#2d5a3c] border border-[#d1e0d6] text-[10px] font-mono font-bold uppercase">
                    {file.type}
                  </span>
                </td>

                <td className="px-4 py-3.5 font-mono text-[#8da494]">{file.size}</td>

                <td className="px-4 py-3.5 font-mono text-[#8da494]">{file.uploadedAt}</td>

                <td className="px-4 py-3.5 text-right whitespace-nowrap">
                  <div className="flex items-center justify-end gap-2">
                    <button
                      onClick={() => alert(`Downloading ${file.name}`)}
                      className="p-1.5 text-[#2d5a3c] hover:bg-[#eef5f1] rounded transition"
                      title="Download File"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDeleteFile(file.id)}
                      className="p-1.5 text-[#8da494] hover:text-red-600 hover:bg-red-50 rounded transition"
                      title="Delete File"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
