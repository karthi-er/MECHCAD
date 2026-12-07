import { useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { generateStreamlitAppScript } from '../cad/cadqueryGenerator';

const CONDA_STEPS = [
  {
    step: '01',
    title: 'Create a Python 3.11 environment for CAD',
    command: 'conda create -n mechcad python=3.11 -y',
    notes: 'Pins Python 3.11 for clean OpenCascade / CadQuery ABI compatibility.',
  },
  {
    step: '02',
    title: 'Activate the environment',
    command: 'conda activate mechcad',
    notes: 'Switches your shell to the isolated mechcad Conda environment.',
  },
  {
    step: '03',
    title: 'Install CadQuery cleanly via conda-forge',
    command: 'conda install -c conda-forge cadquery -y',
    notes: 'Resolves OCP and C++ geometric kernel binaries from conda-forge, avoiding Windows DLL conflicts.',
  },
  {
    step: '04',
    title: 'Install Streamlit, Plotly, and STL mesh libraries',
    command: 'pip install streamlit plotly numpy-stl',
    notes: 'Adds interactive web controls, 3D mesh plotting, and fast STL mass-property analysis.',
  },
  {
    step: '05',
    title: 'Launch the local Streamlit CAD workbench',
    command: 'streamlit run app.py',
    notes: 'Download app.py below into your working folder and run this command inside the mechcad environment.',
  },
];

export default function SetupGuideView() {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const fullShellBlock = CONDA_STEPS.slice(0, 4)
    .map((s) => `# ${s.step}. ${s.title}\n${s.command}`)
    .join('\n\n');

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setCopiedKey(null);
    }
  };

  const downloadAppPy = () => {
    const blob = new Blob([generateStreamlitAppScript()], {
      type: 'text/x-python;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'app.py';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 lg:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h1 className="text-xl font-semibold text-slate-900">
              Local Python 3.11 + CadQuery Environment Setup
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Run the full CadQuery, Streamlit, Plotly, and numpy-stl stack locally on Windows, macOS, or Linux
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => copyText('all', fullShellBlock)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedKey === 'all' ? (
                <Check className="w-3.5 h-3.5 text-emerald-700" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copiedKey === 'all' ? 'Commands Copied' : 'Copy All Commands'}
            </button>

            <button
              type="button"
              onClick={downloadAppPy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download app.py
            </button>
          </div>
        </div>

        <div className="space-y-3">
          {CONDA_STEPS.map((item) => (
            <div
              key={item.step}
              className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="text-xs font-semibold text-slate-900">
                  {item.step}. {item.title}
                </div>
                <pre className="bg-slate-900 text-slate-100 px-3 py-2 rounded-lg text-xs font-mono overflow-x-auto">
                  <code>{item.command}</code>
                </pre>
                <p className="text-xs text-slate-500">{item.notes}</p>
              </div>

              <button
                type="button"
                onClick={() => copyText(item.step, item.command)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-center"
              >
                {copiedKey === item.step ? (
                  <Check className="w-3.5 h-3.5 text-emerald-700" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedKey === item.step ? 'Copied' : 'Copy'}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
