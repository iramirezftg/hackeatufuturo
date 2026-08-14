import React, { useState } from 'react';
import Editor from '@monaco-editor/react';
import { Play, Loader2, Terminal, Code2, AlertTriangle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function CodeSandbox() {
  const { token } = useAuth();
  
  const [code, setCode] = useState('// Escribe tu código JavaScript aquí...\nconsole.log("¡Hola desde Hackea Tu Futuro!");\n');
  const [language, setLanguage] = useState('javascript');
  const [output, setOutput] = useState('');
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState(false);

  const handleRunCode = async () => {
    setIsRunning(true);
    setOutput('');
    setError(false);

    try {
      const res = await fetch('/api/code/execute', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          language,
          sourceCode: code
        })
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setOutput(data.output);
      } else {
        setError(true);
        setOutput(data.output || data.error || 'Error desconocido al ejecutar el código.');
      }
    } catch (err) {
      console.error(err);
      setError(true);
      setOutput('Error de red. No se pudo conectar con el servidor de ejecución.');
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <div className="flex flex-col h-[600px] border border-slate-800 rounded-2xl overflow-hidden bg-[#0d1117]">
      {/* Sandbox Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-[#161b22] border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-1.5 bg-cyan-500/20 rounded-lg text-cyan-400">
            <Code2 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">Sandbox de Código</h3>
            <p className="text-xs text-slate-400">Ejecuta código en un entorno aislado</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <select 
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="bg-slate-900 border border-slate-700 rounded-lg text-xs text-slate-300 px-3 py-1.5 focus:outline-none focus:border-cyan-500"
          >
            <option value="javascript">JavaScript (Node.js)</option>
            <option value="python">Python 3 (Mock)</option>
          </select>

          <button
            onClick={handleRunCode}
            disabled={isRunning}
            className="flex items-center gap-2 bg-emerald-500 hover:bg-emerald-400 text-white px-4 py-1.5 rounded-lg text-xs font-bold transition-colors disabled:opacity-50"
          >
            {isRunning ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Play className="w-4 h-4 fill-current" />
            )}
            Ejecutar
          </button>
        </div>
      </div>

      <div className="flex flex-1 flex-col lg:flex-row overflow-hidden">
        {/* Editor Area */}
        <div className="flex-1 border-r border-slate-800">
          <Editor
            height="100%"
            defaultLanguage="javascript"
            language={language}
            theme="vs-dark"
            value={code}
            onChange={(val) => setCode(val)}
            options={{
              minimap: { enabled: false },
              fontSize: 14,
              fontFamily: '"Fira Code", monospace',
              padding: { top: 16 },
              scrollBeyondLastLine: false,
              smoothScrolling: true,
            }}
            loading={<div className="p-4 text-slate-400 text-sm flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin"/> Cargando editor...</div>}
          />
        </div>

        {/* Output Area */}
        <div className="w-full lg:w-1/3 flex flex-col bg-[#010409]">
          <div className="flex items-center gap-2 px-4 py-2 bg-[#161b22] border-b border-slate-800">
            <Terminal className="w-4 h-4 text-slate-400" />
            <span className="text-xs font-semibold text-slate-300 uppercase tracking-wider">Consola (Salida)</span>
          </div>
          
          <div className="flex-1 p-4 overflow-auto">
            {output ? (
              <pre className={`text-sm font-mono whitespace-pre-wrap ${error ? 'text-rose-400' : 'text-emerald-400'}`}>
                {output}
              </pre>
            ) : (
              <div className="flex flex-col items-center justify-center h-full text-slate-600 space-y-3">
                <Terminal className="w-8 h-8 opacity-20" />
                <p className="text-xs text-center">Presiona "Ejecutar" para ver<br/>la salida de tu programa aquí.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
