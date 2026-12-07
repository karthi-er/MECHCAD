import { useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import {
  generateCadQueryScript,
  generateStreamlitAppScript,
} from '../cad/cadqueryGenerator';
import type { MaterialId, ParamMap, PresetId } from '../cad/types';

interface CadQueryScriptViewProps {
  presetId: PresetId;
  params: ParamMap;
  materialId: MaterialId;
}

export default function CadQueryScriptView({
  presetId,
  params,
  materialId,
}: CadQueryScriptViewProps) {
  const [scriptTab, setScriptTab] = useState<'cadquery' | 'streamlit'>('cadquery');
  const [copied, setCopied] = useState(false);

  const code =
    scriptTab === 'cadquery'
      ? generateCadQueryScript(presetId, params, materialId)
      : generateStreamlitAppScript();

  const fileName = scriptTab === 'cadquery' ? `${presetId}.py` : 'app.py';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    const blob = new Blob([code], { type: 'text/x-python;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  const lines = code.split('\n');

  return (
    <div className="flex-1 overflow-y-auto p-6 lg:p-8">
      <div className="max-w-5xl mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h1 className="text-xl font-semibold text-slate-900">
              CadQuery Python 3.11 Source
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Live-synchronized OpenCascade script matching your current parametric dimensions
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 bg-slate-200/70 p-1 rounded-lg">
              <button
                type="button"
                onClick={() => setScriptTab('cadquery')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  scriptTab === 'cadquery'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Part Script (.py)
              </button>
              <button
                type="button"
                onClick={() => setScriptTab('streamlit')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  scriptTab === 'streamlit'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Streamlit + Plotly App
              </button>
            </div>

            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy Code'}
            </button>

            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download {fileName}
            </button>
          </div>
        </div>

        <div className="bg-[#0f172a] text-slate-100 rounded-xl border border-slate-800 overflow-hidden shadow-sm">
          <div className="px-4 py-2.5 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between text-xs text-slate-400 font-mono">
            <span>{fileName}</span>
            <span className="tabular-nums">{lines.length} lines · Python 3.11</span>
          </div>
          <pre className="p-4 overflow-x-auto text-xs leading-6 font-mono">
            <code>
              {lines.map((line, idx) => (
                <div key={idx} className="flex">
                  <span className="select-none w-10 pr-4 text-right text-slate-500 tabular-nums shrink-0">
                    {idx + 1}
                  </span>
                  <span className="text-slate-100 whitespace-pre">{line}</span>
                </div>
              ))}
            </code>
          </pre>
        </div>
      </div>
    </div>
  );
}
