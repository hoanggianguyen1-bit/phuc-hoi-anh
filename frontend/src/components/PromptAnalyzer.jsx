import React from 'react';

export default function PromptAnalyzer({
  customPrompt,
  setCustomPrompt,
  overridePrompt,
  setOverridePrompt,
  promptAnalysis,
  isAnalyzing,
  onAnalyze,
}) {
  return (
    <div className="p-4 rounded-xl bg-zinc-900/70 border border-zinc-800 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-semibold text-zinc-300">
          3. Ghi chú &amp; Phân tích Prompt AI
        </label>
        <button
          onClick={onAnalyze}
          disabled={isAnalyzing}
          className="text-[11px] px-2.5 py-1 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 border border-indigo-500/30 font-medium transition disabled:opacity-50"
        >
          {isAnalyzing ? 'Đang phân tích...' : '🧠 Phân tích & Tối ưu Prompt'}
        </button>
      </div>

      <textarea
        rows="2"
        value={customPrompt}
        onChange={(e) => {
          setCustomPrompt(e.target.value);
          if (overridePrompt) setOverridePrompt('');
        }}
        placeholder="Ví dụ: Giữ nguyên nốt ruồi bên má trái, làm rõ chi tiết mắt và tóc..."
        className="w-full bg-zinc-950 border border-zinc-800 rounded-lg p-2.5 text-xs text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-amber-500"
      />

      {overridePrompt && (
        <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-[11px] text-emerald-300">
          <span>✓ Đang áp dụng lệnh chuẩn AI (không bị lặp prompt)</span>
          <button
            onClick={() => setOverridePrompt('')}
            className="text-zinc-300 hover:text-white underline shrink-0"
          >
            Bỏ khóa
          </button>
        </div>
      )}

      {promptAnalysis && (
        <div className="p-3 rounded-lg bg-zinc-950 border border-indigo-500/30 space-y-1.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-indigo-300">
              Điểm tối ưu:{' '}
              <span className="text-amber-400">{promptAnalysis.score}/100</span>
              {promptAnalysis.source === 'gemini-vision' && (
                <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-200">
                  Gemini Vision
                </span>
              )}
            </span>
            <button
              onClick={() => setOverridePrompt(promptAnalysis.promptEn)}
              className="text-[11px] text-emerald-400 hover:underline font-medium"
            >
              Áp dụng lệnh chuẩn
            </button>
          </div>
          <p className="text-[11px] text-zinc-300">{promptAnalysis.summary}</p>
          {promptAnalysis.recommendations?.length > 0 && (
            <ul className="list-disc list-inside text-[11px] text-zinc-400 space-y-0.5">
              {promptAnalysis.recommendations.map((rec, i) => (
                <li key={i}>{rec}</li>
              ))}
            </ul>
          )}
          <p className="text-[10px] text-zinc-500 font-mono break-words pt-1 border-t border-zinc-800/80">
            {promptAnalysis.promptEn}
          </p>
        </div>
      )}
    </div>
  );
}
